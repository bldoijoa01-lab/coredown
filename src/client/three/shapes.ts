import * as THREE from 'three';
import { clamp, hash } from '../render/pixelRefine';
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
  /** 가장 얇은 두께(칸). 도트보다 얇으면 쌓을 때 사라진다. */
  public fine = 0;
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
    if (this.fine) { w = Math.max(w, this.fine); h = Math.max(h, this.fine); d = Math.max(d, this.fine); }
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
    if (this.fine) { r0 = Math.max(r0, this.fine * 1.05); if (r1 > 0.015) r1 = Math.max(r1, this.fine * 1.05); h = Math.max(h, this.fine); }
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
    if (this.fine) { r0 = Math.max(r0, this.fine * 0.75); r1 = Math.max(r1, this.fine * 0.75); }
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

  public done(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry(), set = (name: string, data: number[], size: number) => shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
    set('position', this.at, 3); set('normal', this.normals, 3); set('color', this.tints, 3); set('uv', this.uvs, 2); set('aFace', this.faces, 4); set('aSkin', this.skins, 1);
    return shape;
  }
}
