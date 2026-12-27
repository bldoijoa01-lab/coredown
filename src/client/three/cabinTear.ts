import * as THREE from 'three';
import { CABIN, carAt } from '../../core';
import { hash } from '../render/pixelRefine';
import type { Fire } from './fires';
import { CHUNK, type Ground, type GroundPiece } from './terrain';

/** 객실이 뜯겨 나가는 장면의 길이(초). 끝나는 순간 숲에 닿는다. */
export const BREAK_SEC = 6.6;
/** 터지는 순간은 제 빠르기, 그 뒤는 느린 화면, 마지막에 다시 빨라지는 시각. */
export function slowed(t: number): number {
  const burst = Math.min(t, 0.35) * 1.5, slow = Math.max(0, Math.min(t, 4.9) - 0.35) * 0.2, back = Math.max(0, t - 4.9);
  return burst + slow + back * 0.2 + back * back * 0.45;
}

const LATE = 99, clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
/** 내가 붙들고 버티는 바닥의 반지름(칸). */
const ISLAND = 1.7;

/** 타고 있는 객실이 뜯겨 나가고, 뚫린 바닥 아래로 숲이 다가온다. 모든 자리는 시각만으로 정해진다. */
export class CabinTear {
  public readonly group = new THREE.Group();
  private now = 0;
  private real = 0;
  private readonly from: number;
  private readonly to: number;
  private readonly slabs: { readonly node: THREE.Group; readonly x: number; readonly z: number; readonly base: THREE.Matrix4 }[] = [];
  private readonly rim = new THREE.MeshLambertMaterial({ color: '#4a505e', emissive: '#ff5a18' });
  private readonly bits: THREE.InstancedMesh;
  private readonly view = { uNow: { value: 0 }, uHigh: { value: 1 }, uWide: { value: 1.6 }, uRoll: { value: 0 } };
  private readonly made: { dispose(): void }[] = [];

  constructor(private readonly me: { readonly x: number; readonly y: number }, private readonly ground: Ground, pieces: Iterable<{ readonly x: number; readonly y: number; readonly ground: GroundPiece }>) {
    const car = carAt(me.x) ?? carAt(me.x + 1) ?? carAt(me.x - 1) ?? { from: -5, to: 5 };
    this.from = car.from - 1; this.to = car.to + 1;
    this.group.add(this.below());
    for (const piece of pieces) this.cut(piece);
    const box = new THREE.BoxGeometry(1, 1, 1), paint = new THREE.MeshLambertMaterial(), tone = new THREE.Color();
    this.bits = new THREE.InstancedMesh(box, paint, 150); this.bits.frustumCulled = false;
    for (let k = 0; k < 150; k++) this.bits.setColorAt(k, tone.set(['#a9b6c0', '#7d8c99', '#39414e', '#e08347', '#b0783f'][k % 5]!));
    this.group.add(this.bits); this.made.push(box, paint, this.bits, this.rim);
  }

  /** 바닥을 한두 칸짜리 판으로 자른다. 윗면은 원래 바닥 그림 그대로다. */
  private cut({ x: cx, y: cy, ground }: { readonly x: number; readonly y: number; readonly ground: GroundPiece }): void {
    const used = new Set<number>(), free = (i: number, j: number): boolean => {
      const x = cx * CHUNK + i, dy = cy * CHUNK + j - CABIN.y;
      return i < CHUNK && j < CHUNK && !used.has(j * CHUNK + i) && x >= CABIN.LEFT && x <= CABIN.RIGHT && Math.abs(dy) <= CABIN.HALF_H;
    };
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      if (!free(i, j)) continue;
      const x = cx * CHUNK + i, z = cy * CHUNK + j, seam = (at: number): boolean => at === this.from || at === this.to + 1;
      const w = !seam(x + 1) && free(i + 1, j) && hash(x, z, 401) > 0.35 ? 2 : 1, d = free(i, j + 1) && (w < 2 || free(i + 1, j + 1)) && hash(x, z, 402) > 0.55 ? 2 : 1;
      for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used.add((j + b) * CHUNK + i + a);
      const top = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), uv = top.getAttribute('uv'), at = top.getAttribute('position'), body = new THREE.BoxGeometry(w - 0.03, 0.24, d - 0.03).translate(0, -0.125, 0);
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + w / 2 + at.getX(k)) / CHUNK, 1 - (j + d / 2 + at.getZ(k)) / CHUNK);
      const node = new THREE.Group(), lid = new THREE.Mesh(top, ground.land.material), mid = { x: x + w / 2, z: z + d / 2 };
      lid.receiveShadow = true; node.add(lid, new THREE.Mesh(body, this.rim)); node.matrixAutoUpdate = false;
      this.group.add(node); this.made.push(top, body);
      this.slabs.push({ node, ...mid, base: new THREE.Matrix4().makeTranslation(mid.x, this.ground.height(mid.x, mid.z) + 0.004, mid.z) });
    }
  }

  /** 뚫린 바닥 아래. 노을에 잠긴 숲이 멀리서 바로 아래까지 다가온다. */
  private below(): THREE.Mesh {
    const sheet = new THREE.PlaneGeometry(2, 2), paint = new THREE.ShaderMaterial({
      uniforms: this.view, depthWrite: false,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, .9999, 1.); }',
      fragmentShader: `
        varying vec2 vAt; uniform float uNow, uHigh, uWide, uRoll;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
        void main() {
          vec2 at = vAt * vec2(uWide, 1.); at = mat2(cos(uRoll), sin(uRoll), -sin(uRoll), cos(uRoll)) * at;
          vec2 p = at * uHigh + vec2(uNow * 9., uNow * 3.); p = floor(p * 15.) / 15.;
          float wood = soft(p * .16) * .6 + soft(p * .47) * .4, bank = abs(p.y * .8 + sin(p.x * .11) * 7. + soft(p * .2) * 5. - 6.);
          vec3 tone = mix(vec3(.012, .04, .03), vec3(.04, .07, .025), wood);
          if (bank < 1.7) tone = bank < 1.3 ? vec3(.32, .12, .07) : vec3(.12, .09, .05);
          // 나무 꼭대기. 가까운 줄이 뒤의 줄을 덮는다.
          for (int row = 1; row >= -1; row--) for (int col = -1; col <= 1; col++) {
            vec2 cell = floor(p) + vec2(float(col), float(row)); float seed = rnd(cell);
            if (seed < .22) continue;
            vec2 mid = cell + .5 + (vec2(rnd(cell + 7.), rnd(cell + 13.)) - .5) * .6, off = p - mid; float size = .34 + seed * .3, far = length(off * vec2(1., .9)) / size;
            float edge = 1. + .13 * sin(atan(off.y, off.x) * 7. + seed * 40.) + .22 * (soft(p * 6.) - .5);
            if (far > edge || bank < 1.9) continue;
            float lit = dot(off / size, normalize(vec2(-.7, .7)));
            vec3 leaf = mix(vec3(.02, .07, .05), vec3(.08, .15, .04), wood * .7 + seed * .3);
            tone = leaf * (far > .82 ? .55 : lit > .45 ? 1.9 : lit > -.1 ? 1.25 : .8);
            tone *= .72 + .3 * rnd(p * 3.1) + .42 * soft(p * 5.5);
          }
          // 높을수록 노을빛 안개에 잠긴다.
          float haze = smoothstep(4., 30., uHigh);
          tone = mix(tone, mix(vec3(.1, .035, .06), vec3(.5, .17, .07), smoothstep(-1., 1., vAt.y)), haze * .7);
          // 스쳐 지나는 구름.
          for (int k = 0; k < 2; k++) {
            float near = 1. + float(k) * .8; vec2 q = at * (1.1 + uHigh * .06) / near + vec2(uNow * 1.4 * near, -uNow * .9 * near) + float(k) * 31.;
            float n = soft(q * 1.6) * .6 + soft(q * 4.) * .3 + soft(q * 9.) * .1;
            tone = mix(tone, n > .68 ? vec3(.42, .18, .1) : vec3(.2, .08, .08), smoothstep(.62, .67, n) * .7 * smoothstep(3., 12., uHigh));
          }
          gl_FragColor = vec4(tone, 1.);
        }`,
    });
    const mesh = new THREE.Mesh(sheet, paint); mesh.frustumCulled = false; mesh.renderOrder = -9; this.made.push(sheet, paint);
    return mesh;
  }

  /** 이 자리에 있던 것이 지금 어디로 어떻게 돌아가 있는지. */
  public pose(x: number, z: number, out: THREE.Matrix4, seed = 0): THREE.Matrix4 {
    const T = this.now, turn = new THREE.Euler(), pivot = new THREE.Vector3(x, 0, z), move = new THREE.Vector3(), row = Math.floor(z) - CABIN.y, y = this.ground.height(x, z);
    if (x < this.from || x > this.to + 1) {
      // 앞뒤 칸은 통째로 꺾여 떨어져 나간다.
      const side = x < this.from ? -1 : 1;
      pivot.set(side < 0 ? this.from : this.to + 1, 0, CABIN.y + 0.5);
      move.set(side * (T * 2.4 + T * T * 0.9), side * -T * 0.7, T * side * 0.8); turn.set(T * 0.1, side * T * -0.12, side * -T * 0.24);
    } else {
      const wall = row <= -CABIN.HALF_H ? -1 : row >= CABIN.HALF_H ? 1 : 0, panel = wall ? Math.floor(x / 2) : 0, n = (k: number): number => hash(wall ? panel : Math.floor(x * 2) + seed * 57, wall ? wall * 9 : Math.floor(z * 2), 410 + k), gap = Math.hypot(x - this.me.x, (z - this.me.y) * 1.15), away = (x - this.me.x) / 5;
      const wait = wall < 0 ? 0.04 + n(0) * 0.3 : wall > 0 ? 0.12 + n(0) * 0.4 : gap < ISLAND ? LATE : 0.2 + Math.max(0, 6.5 - gap) * 0.13 + n(0) * 0.3, a = Math.max(0, T - wait), run = a * 1.5 + a * a * 1.2;
      if (wall) pivot.set(panel * 2 + 1, 0.8, CABIN.y + 0.5 + wall * CABIN.HALF_H); else pivot.set(x, y, z);
      if (wall < 0) { move.set(away * run * 1.6, run * 2.6, -run * 1.5); turn.set(-a * (0.5 + n(1) * 0.7), (n(2) - 0.5) * a, (n(3) - 0.5) * a * 1.5); }
      else if (wall > 0) { move.set(away * run * 1.4, -run * 2.4, run * 1.7); turn.set(a * (0.5 + n(1) * 0.6), (n(2) - 0.5) * a, (n(3) - 0.5) * a * 1.4); }
      else { const lift = 0.7 + n(4) * 2.4; move.set(away * run * 2, run * lift, (z - this.me.y) * run * 0.35); turn.set((n(1) - 0.5) * a * 3, (n(2) - 0.5) * a * 2, (n(3) - 0.5) * a * 3); }
    }
    return out.makeRotationFromEuler(turn).setPosition(move.add(pivot)).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
  }

  /** `t`는 터진 뒤 흐른 실제 시간(초). `wide`는 화면의 가로세로 비. */
  public update(t: number, wide: number, roll: number, flames: Fire[]): void {
    this.real = Math.min(t, BREAK_SEC); const T = this.now = slowed(this.real), v = this.view, dive = clamp01((this.real - 4.7) / (BREAK_SEC - 4.7));
    v.uNow.value = T; v.uWide.value = wide; v.uRoll.value = roll; v.uHigh.value = 24 - T * 5 - dive * dive * (12.6 - 1.4);
    if (v.uHigh.value < 2) v.uHigh.value = 2;
    this.rim.emissiveIntensity = 0.04 + 1.5 * Math.exp(-T * 2.2);
    const at = new THREE.Matrix4(), place = new THREE.Vector3(), spin = new THREE.Quaternion(), size = new THREE.Vector3();
    for (const slab of this.slabs) slab.node.matrix.multiplyMatrices(this.pose(slab.x, slab.z, at, 1), slab.base);
    // 흩날리는 판자 조각. 가까이에서 멀리로 퍼진다.
    for (let k = 0; k < 150; k++) {
      const n = (i: number): number => hash(k, i, 420), out = T * (1 + n(1) * 3), a = n(2) * 6.283;
      place.set((this.from + this.to + 1) / 2 + (n(3) - 0.5) * (this.to - this.from) + Math.cos(a) * out * 1.6, 0.3 + n(4) * 1.6 + out * (n(5) - 0.15) * 1.3, CABIN.y + 0.5 + (n(6) - 0.5) * 8 + Math.sin(a) * out);
      spin.setFromEuler(new THREE.Euler(T * (1 + n(7) * 5) + k, T * n(8) * 5, k)); const s = T > 0.03 ? 0.05 + n(9) ** 3 * 0.26 : 0; size.set(s * (1 + n(10) * 2.5), s, s * (0.5 + n(11)));
      this.bits.setMatrixAt(k, at.compose(place, spin, size));
    }
    this.bits.instanceMatrix.needsUpdate = true;
    // 뜯긴 자리마다 불이 남는다.
    const hot = new THREE.Vector3();
    for (const [side, x] of [[0, this.from - 0.4], [1, this.to + 1.4]] as const) for (let k = 0; k < 7; k++) {
      hot.set(x, 0.1 + hash(k, side, 430) * 0.9, CABIN.y - 3 + k).applyMatrix4(this.pose(x, CABIN.y - 3 + k, at));
      flames.push({ x: hot.x, y: hot.y, z: hot.z, size: 0.8 + hash(k, side, 431) * 0.9, kind: k % 3 ? 'fire' : 'ember', color: '#ff8a2c' });
    }
  }

  public dispose(): void { for (const one of this.made) one.dispose(); }
}
