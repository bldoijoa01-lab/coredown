import * as THREE from 'three';
import { clamp, hash } from '../render/pixelRefine';
import { pixelMap } from './shade';
import { SKIN, type Skin } from './skins';

export type V3 = readonly [number, number, number];
const color = new THREE.Color();

const autos = new Map<string, number>();
/** 색에서 짐작한 겉면: 갈색은 나무, 잿빛은 쇠, 밝은 색은 칠한 판. */
function skinOf(tint: string | THREE.Color): number {
  if (typeof tint !== 'string') return SKIN.plain;
  let skin = autos.get(tint);
  if (skin === undefined) {
    const { h, s, l } = color.set(tint).getHSL({ h: 0, s: 0, l: 0 }, THREE.SRGBColorSpace);
    autos.set(tint, skin = h > 0.03 && h < 0.14 && s > 0.22 && s < 0.62 && l < 0.62 ? SKIN.wood : s < 0.3 ? SKIN.metal : SKIN.rust);
  }
  return skin;
}
interface Wrap { /** 이어 붙일 그림의 자리(칸). */ readonly u?: number; readonly v?: number; /** 옆 모서리를 긋지 않는다. */ readonly round?: boolean; /** 어느 모서리도 긋지 않는다. */ readonly open?: boolean; /** 꼭짓점마다의 방향. */ readonly normals?: readonly [V3, V3, V3, V3]; readonly tints?: readonly [THREE.Color, THREE.Color, THREE.Color, THREE.Color] }

/** 삼각형을 모아 하나의 모양으로 만든다. 면마다 색과 결이 하나다. */
export class Sculpt {
  private readonly at: number[] = [];
  private readonly normals: number[] = [];
  private readonly tints: number[] = [];
  private readonly uvs: number[] = [];
  private readonly faces: number[] = [];
  private readonly skins: number[] = [];
  private skin: number | null = null;
  /** 지금 붙이는 마디(`rig.ts`)와 그 자리. */
  protected limb = 0;
  protected origin: V3 = [0, 0, 0];
  protected readonly limbs: number[] = [];

  /** 다음부터 붙이는 것의 결. 비우면 색에서 짐작한다. */
  public as(skin?: Skin): this { this.skin = skin ? SKIN[skin] : null; return this; }

  public quad(a: V3, b: V3, c: V3, d: V3, tint: string | THREE.Color, light = 1, wrap: Wrap = {}): void {
    const ab = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), ad = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]), w = ab.length(), h = ad.length(), n = ab.cross(ad).normalize();
    const skin = this.skin ?? skinOf(tint), u = wrap.u ?? Math.floor(hash(a[0] * 37, a[2] * 41, 7) * 64) / 32, v = wrap.v ?? (skin === SKIN.brick || skin === SKIN.shingle ? 0 : Math.floor(hash(a[1] * 43, b[0] * 31, 8) * 8) / 4);
    // 나뭇결은 긴 쪽을 따라 흐른다.
    const along = skin === SKIN.wood && h > w * 1.15, corners = [[a, 0, 0, 0], [b, w, 0, 1], [c, w, h, 2], [a, 0, 0, 0], [c, w, h, 2], [d, 0, h, 3]] as const;
    color.set(tint).multiplyScalar(light);
    const [ox, oy, oz] = this.origin;
    for (const [p, s, t, k] of corners) {
      const m = wrap.normals?.[k], q = wrap.tints?.[k] ?? color;
      this.at.push(p[0] + ox, p[1] + oy, p[2] + oz); if (m) this.normals.push(...m); else this.normals.push(n.x, n.y, n.z);
      this.tints.push(q.r, q.g, q.b); this.uvs.push(u + (along ? t : s), v + (along ? s : t));
      if (wrap.open) this.faces.push(9, 9, 18, 18); else if (wrap.round) this.faces.push(9, t, 18, h); else this.faces.push(s, t, w, h);
      this.skins.push(skin); this.limbs.push(this.limb);
    }
  }

  /** 위가 조금 좁은 상자. (x, z)는 가운데, y는 바닥이다. */
  public box(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, inset = 0, turn = 0, wobble?: (k: number) => number): this {
    const c = Math.cos(turn), s = Math.sin(turn), j = wobble ?? (() => 0);
    const point = (sx: number, sz: number, up: number, k: number): V3 => {
      const px = sx * (w / 2 - (up ? inset : 0)) + j(k), pz = sz * (d / 2 - (up ? inset : 0)) + j(k + 1);
      return [x + px * c - pz * s, y + up * h + (up ? j(k + 2) : 0), z + px * s + pz * c];
    };
    const p = [point(-1, -1, 0, 1), point(1, -1, 0, 4), point(1, 1, 0, 7), point(-1, 1, 0, 10), point(-1, -1, 1, 13), point(1, -1, 1, 16), point(1, 1, 1, 19), point(-1, 1, 1, 22)] as const;
    this.quad(p[7], p[6], p[5], p[4], tint, 1.12);
    this.quad(p[3], p[2], p[6], p[7], tint); this.quad(p[1], p[0], p[4], p[5], tint, 0.92);
    this.quad(p[2], p[1], p[5], p[6], tint, 0.96); this.quad(p[0], p[3], p[7], p[4], tint, 0.96);
    return this;
  }

  /** 기둥이나 뿔. 옆면 수가 적어 도트 화면에서 각이 산다. */
  public tube(x: number, y: number, z: number, r0: number, r1: number, h: number, tint: string, sides = 7, lean: readonly [number, number] = [0, 0]): this {
    const ring = (r: number, up: number, k: number): V3 => { const a = (k / sides) * Math.PI * 2; return [x + Math.cos(a) * r + lean[0] * up, y + h * up, z + Math.sin(a) * r + lean[1] * up]; };
    const wide = 2 * Math.max(r0, r1) * Math.sin(Math.PI / sides);
    for (let k = 0; k < sides; k++) {
      this.quad(ring(r0, 0, k + 1), ring(r0, 0, k), ring(r1, 1, k), ring(r1, 1, k + 1), tint, k % 2 ? 1 : 0.92, { round: true, u: -k * wide, v: 0 });
      if (r1 > 0.01) this.quad([x + lean[0], y + h, z + lean[1]], ring(r1, 1, k + 1), ring(r1, 1, k + 0.5), ring(r1, 1, k), tint, 1.15, { open: true, u: k * 0.3 });
    }
    return this;
  }

  /** 둥근 몸통. `belly`를 주면 아래로 갈수록 그 색이 된다. */
  public ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, tint: string, belly?: string, round = 10, rows = 7): this {
    const top = new THREE.Color(tint), low = new THREE.Color(belly ?? tint), at = (i: number, k: number): { p: V3; n: V3; c: THREE.Color } => {
      const v = (i / rows) * Math.PI, a = (k / round) * Math.PI * 2, nx = Math.sin(v) * Math.cos(a), ny = -Math.cos(v), nz = Math.sin(v) * Math.sin(a), n = new THREE.Vector3(nx / rx, ny / ry, nz / rz).normalize();
      return { p: [x + nx * rx, y + ny * ry, z + nz * rz], n: [n.x, n.y, n.z], c: low.clone().lerp(top, belly ? clamp((ny + 0.45) * 1.6, 0, 1) : 1).multiplyScalar(0.92 + ny * 0.12) };
    };
    const wide = (rx + rz) * Math.PI / round, tall = ry * Math.PI / rows;
    for (let i = 0; i < rows; i++) for (let k = 0; k < round; k++) {
      const a = at(i, k + 1), b = at(i, k), c = at(i + 1, k), d = at(i + 1, k + 1);
      this.quad(a.p, b.p, c.p, d.p, tint, 1, { open: true, u: -k * wide, v: i * tall, normals: [a.n, b.n, c.n, d.n], tints: [a.c, b.c, c.c, d.c] });
    }
    return this;
  }

  /** 두 점을 잇는 굵은 막대나 뿔: 팔다리, 꼬리, 이빨. */
  public limbTo(from: V3, to: V3, r0: number, r1: number, tint: string, sides = 6): this {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), dir = b.clone().sub(a), long = dir.length(); dir.normalize();
    const right = new THREE.Vector3(Math.abs(dir.x) > 0.9 ? 0 : 1, 0, Math.abs(dir.x) > 0.9 ? 1 : 0).cross(dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right);
    const out = (k: number): THREE.Vector3 => { const t = (k / sides) * Math.PI * 2; return right.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t)); };
    const on = (o: THREE.Vector3, n: THREE.Vector3, r: number): V3 => [o.x + n.x * r, o.y + n.y * r, o.z + n.z * r], flat = (n: THREE.Vector3): V3 => [n.x, n.y, n.z], wide = 2 * r0 * Math.sin(Math.PI / sides);
    for (let k = 0; k < sides; k++) {
      const n = out(k), m = out(k + 1);
      this.quad(on(a, n, r0), on(a, m, r0), on(b, m, r1), on(b, n, r1), tint, 1, { open: true, u: k * wide, v: long, normals: [flat(n), flat(m), flat(m), flat(n)] });
      if (r1 > 0.012) this.quad([b.x, b.y, b.z], on(b, n, r1), on(b, out(k + 0.5), r1), on(b, m, r1), tint, 1.06, { open: true });
    }
    return this;
  }

  /** 잎 그림 한 장. 볕은 넘겨받은 방향으로 받는다. */
  public card(mid: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, cell: number, facing: THREE.Vector3, light: number): void {
    const u = (cell % 4) / 4, v = 1 - (Math.floor(cell / 4) + 1) / 4, corners = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, -1, 0, 0], [1, 1, 1, 1], [-1, 1, 0, 1]] as const;
    for (const [a, b, s, t] of corners) {
      this.at.push(mid.x + right.x * a + up.x * b, mid.y + right.y * a + up.y * b, mid.z + right.z * a + up.z * b);
      this.normals.push(facing.x, facing.y, facing.z); this.tints.push(light, light, light); this.uvs.push(u + s / 4, v + t / 4);
      this.faces.push(9, 9, 18, 18); this.skins.push(0); this.limbs.push(0);
    }
  }

  public done(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry(), set = (name: string, data: number[], size: number) => shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
    set('position', this.at, 3); set('normal', this.normals, 3); set('color', this.tints, 3); set('uv', this.uvs, 2); set('aFace', this.faces, 4); set('aSkin', this.skins, 1);
    return shape;
  }
}

/** 잎 그림판의 칸. */
const CELL = { leaf: 0, needle: 1, grass: 2, fern: 3, reed: 4, red: 5, yellow: 6, violet: 7, cap: 8, grain: 9 } as const;

/** 16도트 칸 16개짜리 그림판. 색은 거의 희게 두고 심는 자리에서 물들인다. */
export function leafSheet(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const dot = (cell: number, x: number, y: number, tone: string): void => { if (x >= 0 && x < 16 && y >= 0 && y < 16) { ctx.fillStyle = tone; ctx.fillRect((cell % 4) * 16 + x, Math.floor(cell / 4) * 16 + y, 1, 1); } };
  const grey = (v: number): string => { const k = Math.round(clamp(v, 0, 1) * 255); return `rgb(${k},${k},${k})`; };
  // 잎 뭉치: 둘레가 뾰족하게 갈라진다.
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const dx = x - 7.5, dy = y - 7.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), spike = 5.2 + Math.abs(Math.sin(a * 4.5 + 0.6)) * 2.8;
    if (r < spike && hash(x, y, 11) > (r > 4 ? 0.12 : 0.02)) dot(CELL.leaf, x, y, grey(0.74 + (hash(x >> 1, y >> 1, 12) - 0.5) * 0.34 - dy * 0.018));
    const wide = (y + 1) * 0.5;
    if (Math.abs(dx) < wide - (y % 4) * 0.9 && y > 1) dot(CELL.needle, x, y, grey(0.92 - (y % 4) * 0.12 + (hash(x, y, 13) - 0.5) * 0.2));
  }
  const blades = (cell: number, count: number, tall: number, tone: (t: number, k: number) => string, wide = 1): void => {
    for (let k = 0; k < count; k++) {
      const x0 = 2 + (k + 0.5) / count * 12, h = tall * (0.55 + hash(k, cell, 14) * 0.45), lean = (x0 - 8) * 0.3 + (hash(k, cell, 15) - 0.5) * 3;
      for (let t = 0; t < h; t++) for (let w = 0; w < (t < h * 0.6 ? wide : 1); w++) dot(cell, Math.round(x0 + lean * (t / h) ** 2) + w, 15 - t, tone(t / h, k));
    }
  };
  blades(CELL.grass, 7, 13, (t) => grey(0.5 + t * 0.5), 2);
  blades(CELL.reed, 5, 16, (t) => (t > 0.7 ? '#fff2c0' : grey(0.5 + t * 0.4)));
  blades(CELL.grain, 5, 14, (t) => (t > 0.55 ? '#ffd45a' : '#a8a040'), 2);
  // 고사리: 줄기 셋에 어긋난 잎.
  for (const [lean, high] of [[-5, 10], [0, 14], [5, 11]] as const) for (let t = 0; t < high; t++) {
    const x = Math.round(8 + lean * (t / high)), w = Math.round((1 - t / high) * 3 * (t % 2 ? 1 : 0.4)) + (t > 2 ? 1 : 0);
    for (let k = -w; k <= w; k++) dot(CELL.fern, x + k, 15 - t + (Math.abs(k) >> 1), grey(0.55 + t / high * 0.4 - Math.abs(k) * 0.05));
  }
  for (const [cell, petal, light] of [[CELL.red, '#e2386e', '#ff9fbe'], [CELL.yellow, '#f2b829', '#fff0a0'], [CELL.violet, '#9b55e0', '#dcb4ff']] as const) {
    blades(cell, 5, 9, (t) => (t < 0.5 ? '#3f7a34' : '#6da63e'));
    for (let k = 0; k < 6; k++) {
      const x = 2 + Math.floor(hash(k, cell, 16) * 11), y = 3 + Math.floor(hash(k, cell, 17) * 7);
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [0, -1], [1, 2]] as const) dot(cell, x + i, y + j, petal);
      dot(cell, x, y, light); dot(cell, x + 1, y, light);
    }
  }
  for (const [x, y, w] of [[5, 7, 4], [11, 10, 3], [2, 12, 2]] as const) {
    for (let j = y; j < 16; j++) { dot(CELL.cap, x, j, '#fff4e0'); dot(CELL.cap, x + 1, j, '#d8c8b8'); }
    for (let j = 0; j < 3; j++) for (let k = -w + (2 - j); k <= w + 1 - (2 - j); k++) dot(CELL.cap, x + k, y - 2 + j, j === 0 ? '#ffffff' : grey(0.8));
  }
  return pixelMap(canvas);
}

/** 잎 뭉치를 공 모양으로 둘러 붙인 나무갓. 색은 심을 때 입힌다. */
export function crown(salt: number, lobes: ReadonlyArray<readonly [x: number, y: number, z: number, r: number]>, count: number, size: number): THREE.BufferGeometry {
  const s = new Sculpt(), mid = new THREE.Vector3(), out = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), soft = new THREE.Vector3();
  const low = Math.min(...lobes.map((l) => l[1] - l[3])), high = Math.max(...lobes.map((l) => l[1] + l[3]));
  lobes.forEach(([x, y, z, r], n) => {
    for (let k = 0; k < count; k++) {
      const v = 1 - (k + 0.5) / count * 1.75, a = k * 2.39996 + salt + n, w = Math.sqrt(Math.max(0, 1 - v * v));
      out.set(Math.cos(a) * w, v, Math.sin(a) * w);
      mid.set(x, y, z).addScaledVector(out, r * (0.72 + hash(k, n, salt) * 0.3));
      right.set(-out.z, 0, out.x).normalize(); if (!right.lengthSq()) right.set(1, 0, 0);
      up.crossVectors(out, right).normalize();
      const spin = hash(k, n, salt + 1) * 6.28, rr = right.clone().multiplyScalar(Math.cos(spin)).addScaledVector(up, Math.sin(spin)), uu = right.clone().multiplyScalar(-Math.sin(spin)).addScaledVector(up, Math.cos(spin));
      soft.copy(out).setY(out.y + 0.45).normalize();
      s.card(mid, rr.multiplyScalar(size), uu.multiplyScalar(size), CELL.leaf, soft, 0.55 + clamp((mid.y - low) / (high - low), 0, 1) * 0.6 + (hash(k, n, salt + 2) - 0.5) * 0.22);
    }
  });
  return s.done();
}

/** 층층이 처진 침엽수. */
export function firCrown(salt: number): THREE.BufferGeometry {
  const s = new Sculpt(), mid = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), soft = new THREE.Vector3();
  for (let layer = 0; layer < 7; layer++) {
    const y = 0.75 + layer * 0.56, r = 1.05 * (1 - layer / 7.6), arms = Math.max(4, 9 - layer);
    for (let k = 0; k < arms; k++) {
      const a = (k + layer * 0.5 + hash(k, layer, salt) * 0.4) / arms * Math.PI * 2, c = Math.cos(a), z = Math.sin(a);
      mid.set(c * r * 0.52, y, z * r * 0.52);
      up.set(-c * r * 0.62, 0.42, -z * r * 0.62); right.set(-z, 0, c).multiplyScalar(r * 0.62);
      soft.set(c, 0.9, z).normalize();
      s.card(mid, right, up, CELL.needle, soft, 0.6 + layer * 0.075 + (hash(k, layer, salt + 1) - 0.5) * 0.2);
    }
  }
  return s.done();
}

/** 엇갈려 세운 풀 그림. */
export function tuft(kind: keyof typeof CELL, w: number, h: number, sheets = 3): THREE.BufferGeometry {
  const s = new Sculpt(), up = new THREE.Vector3(0, h / 2, 0), mid = new THREE.Vector3(0, h / 2 - 0.03, 0), soft = new THREE.Vector3(0, 1, 0.15).normalize();
  for (let k = 0; k < sheets; k++) { const a = (k / sheets) * Math.PI + 0.3; s.card(mid, new THREE.Vector3(Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2), up, CELL[kind], soft, 1); }
  return s.done();
}

/** 정으로 쫀 듯한 돌덩이 몇 개. */
export function rock(salt: number, parts: number, tall: number): THREE.BufferGeometry {
  const s = new Sculpt();
  for (let k = 0; k < parts; k++) {
    const r = (n: number): number => hash(k, n, salt), big = k === 0 ? 1 : 0.45 + r(1) * 0.4, a = r(2) * 6.28, off = k ? 0.34 : 0;
    s.box(Math.cos(a) * off, -0.1, Math.sin(a) * off, 0.62 * big, tall * big * (0.8 + r(3) * 0.4) + 0.1, 0.56 * big, k % 2 ? '#e8e0dc' : '#ffffff', 0.09 * big, r(4) * 1.4, (n) => (r(20 + n) - 0.5) * 0.09);
  }
  return s.done();
}

/** 바위산 한 칸. 이웃과 틈 없이 맞물리고 윗면이 고르지 않다. */
export function crag(salt: number): THREE.BufferGeometry {
  const s = new Sculpt(), r = (n: number): number => hash(n, salt, 51);
  s.box(0, -0.9, 0, 1.12, 1.75, 1.12, '#e6dedb', 0.05, 0, (n) => (r(n) - 0.5) * 0.08);
  for (let k = 0; k < 3; k++) s.box((r(30 + k) - 0.5) * 0.5, 0.7, (r(40 + k) - 0.5) * 0.5, 0.5 + r(50 + k) * 0.3, 0.2 + r(60 + k) * 0.42, 0.46 + r(70 + k) * 0.3, k % 2 ? '#f4ecea' : '#ffffff', 0.08, r(80 + k) * 1.2, (n) => (r(90 + k * 30 + n) - 0.5) * 0.08);
  return s.done();
}

export function trunk(h: number, r: number): THREE.BufferGeometry {
  const s = new Sculpt().tube(0, -0.2, 0, r * 1.7, r, 0.5, '#5a3527').tube(0, 0.28, 0, r, r * 0.72, h - 0.28, '#7a4a30', 7, [0.05, 0]);
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.5; s.box(Math.cos(a) * r * 1.6, -0.12, Math.sin(a) * r * 1.6, r * 1.5, 0.24, r * 0.7, '#5a3527', 0.03, a); }
  return s.done();
}

export function crystals(): THREE.BufferGeometry {
  const s = new Sculpt();
  for (const [x, z, r, h, lx, lz] of [[0, 0, 0.17, 0.95, 0.08, 0.02], [0.24, 0.12, 0.12, 0.6, 0.2, 0.1], [-0.22, 0.14, 0.13, 0.66, -0.2, 0.08], [0.04, 0.26, 0.09, 0.42, 0.04, 0.2]] as const) {
    s.tube(x, 0, z, r * 0.8, r, h * 0.65, '#ffffff', 5, [lx * 0.6, lz * 0.6]).tube(x + lx * 0.6, h * 0.65, z + lz * 0.6, r, 0, h * 0.35, '#ffffff', 5, [lx * 0.3, lz * 0.3]);
  }
  return s.done();
}
