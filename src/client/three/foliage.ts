import { clamp, hash, smoothNoise } from '../render/pixelRefine';
import type { Dot, Model } from './stacks';

/**
 * 나무·덤불·풀·꽃을 가로로 저민 도트 그림. `stacks.ts`가 바위와 같은 그림판에 구워 층층이 쌓는다.
 * 잎의 색은 심는 자리에서 물들이므로 여기서는 밝기만 정하고, 꽃과 열매처럼 정해진 색만 `hue`로 적는다.
 */
export const PLANTS = ['trunk', 'oakA', 'oakB', 'fir', 'glowTree', 'bush', 'berry', 'grass', 'fern', 'reed', 'red', 'yellow', 'violet', 'cap', 'grain'] as const;
export type PlantKind = typeof PLANTS[number];

type V3 = readonly [number, number, number];
type Ball = readonly [x: number, y: number, z: number, r: number];
const DOT = 16;
const unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const step = (v: number): number => Math.floor(v * DOT);
/** 그림판에 적는 밝기로 바꾼 색. */
const hue = (hex: string): V3 => [1, 3, 5].map((k) => (parseInt(hex.slice(k, k + 2), 16) / 255) ** 2.2) as unknown as V3;
const UP: V3 = unit(0, 1, 0.12);

/** 층 사이. 도트 한 개보다 넓으면 틈으로 아래층이 비쳐 가로줄이 보인다. */
const GAP = 0.068;
/** 잎 뭉치: 큰 덩어리마다 작은 잎 덩이를 둘러 붙인다. 덩이 사이는 그늘지고, 둘레는 성기다. */
function leafy(salt: number, lobes: readonly Ball[], tufts: number, size: number): Model {
  const balls: Ball[] = [];
  lobes.forEach(([x, y, z, r], n) => {
    for (let k = 0; k < tufts; k++) {
      const v = 1 - (k + 0.5) / tufts * 1.7, a = k * 2.39996 + salt + n, w = Math.sqrt(Math.max(0, 1 - v * v)), out = r * (0.74 + hash(k, n, salt) * 0.16);
      balls.push([x + Math.cos(a) * w * out, y + v * out, z + Math.sin(a) * w * out, size * (0.8 + hash(k, n, salt + 1) * 0.45)]);
    }
  });
  const low = Math.min(...balls.map((b) => b[1] - b[3])), high = Math.max(...balls.map((b) => b[1] + b[3]));
  const wide = Math.max(...balls.map((b) => Math.hypot(b[0], b[2]) + b[3])), cell = Math.ceil(wide * DOT) * 2 + 2;
  // 층마다 같은 높이를 묻으므로 그 높이에 걸치는 잎 덩이만 추려 둔다.
  let level = NaN, here: readonly Ball[] = [];
  return { low: low + 0.05, high: high - 0.04, layers: Math.ceil((high - low) / GAP), cell, dot(x, y, z) {
    const i = step(x), j = step(y), k = step(z), t = (y - low) / (high - low);
    let deep = -9; for (const [bx, by, bz, r] of lobes) deep = Math.max(deep, r * 0.72 - Math.sqrt((x - bx) ** 2 + (y - by) ** 2 + (z - bz) ** 2));
    if (deep > 0.16) return { tone: 0.5 + t * 0.4, n: UP };
    if (deep < -size * 2) return null;
    if (y !== level) { level = y; here = balls.filter((b) => Math.abs(y - b[1]) < b[3] + 0.06); }
    let best = -9, next = -9, near = here[0]!;
    for (const b of here) { const d = b[3] - Math.sqrt((x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2); if (d > best) { next = best; best = d; near = b; } else if (d > next) next = d; }
    // 잎 하나하나가 들쭉날쭉 솟아 매끈한 공처럼 보이지 않게 한다.
    const leaf = hash(i >> 1, (k >> 1) * 17 + (j >> 1), salt + 3), speck = hash(i, k * 13 + j * 5, salt + 4);
    best += (leaf - 0.62) * 0.13;
    if (best <= 0 || !near) return deep > 0 ? { tone: 0.42 + t * 0.3, n: UP } : null;
    const lift = (y - near[1]) / near[3];
    let tone = (0.66 + t * 0.34) * (0.86 + lift * 0.24) * (0.78 + leaf * 0.4);
    if (best - next < 0.035 && next > 0) tone *= 0.68; else if (speck > 0.9) tone *= lift > 0 ? 1.3 : 1.12; else if (speck < 0.12) tone *= 0.76;
    return { tone, n: unit((x - near[0]) / near[3] + x * 0.35, lift + 0.55, (z - near[2]) / near[3] + z * 0.35) };
  } };
}

/** 층층이 처진 침엽수: 단마다 가지가 별처럼 뻗고, 단의 밑은 그늘지고 가지 끝은 밝다. */
const TIERS = 7;
const fir: Model = { low: 0.55, high: 4.45, layers: Math.ceil(3.9 / GAP), cell: 38, dot(x, y, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), i = step(x), j = step(y), k = step(z);
  let found: Dot = null, best = 0;
  for (let n = 0; n < TIERS; n++) {
    const foot = 0.55 + n * 0.5, tall = 0.98, t = (y - foot) / tall;
    if (t < 0 || t > 1) continue;
    const arms = Math.max(5, 11 - n), point = Math.abs(((a / Math.PI / 2 * arms + n * 0.37 + 9) % 1) - 0.5) * 2, reach = 1.1 * (1 - n / (TIERS + 0.5));
    const edge = reach * (0.76 + 0.26 * point) * (1 - t) ** 0.95 + 0.02, d = edge - r;
    if (d <= best) continue;
    best = d;
    const rim = d < 0.09, leaf = hash(i, k * 11 + j, 41);
    if (d < 0.05 && leaf > 0.7) { found = null; continue; }
    found = { tone: (0.62 + n * 0.055) * (rim ? 1.24 : 0.86) * (t < 0.08 ? 0.8 : t > 0.38 ? 0.5 : t > 0.27 ? 0.74 : 1) * (0.9 + leaf * 0.2) * (point > 0.75 ? 1.1 : point < 0.25 ? 0.86 : 1), n: unit(x / (r || 1), 0.85, z / (r || 1)) };
  }
  return found;
} };

/** 뿌리가 벌어지고 위에서 세 갈래로 갈라지는 줄기. */
const trunk: Model = { low: -0.18, high: 2.12, layers: 35, cell: 24, thin: true, dot(x, y, z) {
  const at = (cx: number, cz: number, r: number): Dot => {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d >= r) return null;
    const a = Math.atan2(dz, dx), bark = smoothNoise(a * 3.2 + 20, y * 1.6 + 9, 51);
    return { tone: (d < r - 0.09 ? 0.8 : bark > 0.6 ? 0.68 : bark < 0.36 ? 1.16 : 0.95) * (y < 0.25 ? 0.82 : 1), n: unit(dx, 0.25 * r, dz) };
  };
  const a = Math.atan2(z, x), root = clamp(1 - y / 0.34, 0, 1), r = 0.17 - y * 0.018 + root * root * (0.1 + 0.2 * Math.max(0, Math.cos(a * 4 + 0.6)) ** 2);
  const main = y < 1.75 ? at(0, 0, r) : null;
  if (main || y < 1.15) return main;
  const up = y - 1.15;
  for (const turn of [0.5, 2.7, 4.6]) { const limb = at(Math.cos(turn) * up * 0.32, Math.sin(turn) * up * 0.32, 0.085); if (limb) return limb; }
  return null;
} };

const BUSH: readonly Ball[] = [[0, 0.3, 0, 0.34], [0.27, 0.22, 0.12, 0.25], [-0.26, 0.23, -0.06, 0.27]];
const BERRIES: readonly Ball[] = Array.from({ length: 15 }, (_, k) => { const [x, y, z, r] = BUSH[k % 3]!, a = k * 2.4, v = 0.15 + hash(k, 1, 61) * 0.6, w = Math.sqrt(1 - v * v), out = r + 0.09; return [x + Math.cos(a) * w * out, y + v * out, z + Math.sin(a) * w * out, 0.07] as const; });
const RED = hue('#ff3d62'), PALE = hue('#ffc2d0');
const berry: Model = { low: 0.27, high: 0.68, layers: 7, cell: 24, dot(x, y, z) {
  for (const [bx, by, bz, r] of BERRIES) { const d = Math.hypot(x - bx, y - by, z - bz); if (d < r) return { tone: 1.05, hue: y - by > 0.02 && x < bx ? PALE : RED, n: unit(x - bx, y - by + 0.03, z - bz) }; }
  return null;
} };

/** 휘어 오르는 풀잎 하나: 밑동에서 끝까지의 자리. */
interface Blade { readonly x: number; readonly z: number; readonly h: number; readonly lx: number; readonly lz: number; readonly k: number }
const blades = (count: number, salt: number, spread: number, tall: number, lean: number): readonly Blade[] => Array.from({ length: count }, (_, k) => {
  const a = k * 2.4 + hash(k, 1, salt), r = spread * Math.sqrt((k + 0.4) / count), bend = lean * (0.35 + hash(k, 2, salt) * 0.65);
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: tall * (0.6 + hash(k, 3, salt) * 0.4), lx: Math.cos(a) * bend, lz: Math.sin(a) * bend, k };
});
/** 이 높이에서 풀잎이 지나는 도트인지 본다. `wide`는 도트 수의 반이다. */
const onBlade = (all: readonly Blade[], x: number, y: number, z: number, wide = 0.5): { readonly b: Blade; readonly t: number } | null => {
  for (const b of all) { const t = y / b.h; if (t > 1 || t < -0.4) continue; const s = Math.max(0, t) ** 1.7; if (Math.abs(x - b.x - b.lx * s) * DOT < wide + (t < 0.35 ? 0.35 : 0) && Math.abs(z - b.z - b.lz * s) * DOT < wide + (t < 0.35 ? 0.35 : 0)) return { b, t: Math.max(0, t) }; }
  return null;
};

const GRASS = blades(15, 71, 0.19, 0.48, 0.12), REEDS = blades(7, 72, 0.17, 0.96, 0.12), WHEAT = blades(9, 73, 0.2, 0.92, 0.12), STEMS = blades(6, 74, 0.24, 0.5, 0.08);
const CREAM = hue('#fff0c4'), TAIL = hue('#9a6238'), GOLD = hue('#ffcf4a'), STRAW = hue('#b3a544'), LEAF = hue('#5f9a3c');
const grass: Model = { low: -0.02, high: 0.44, layers: 7, cell: 12, dot(x, y, z) { const on = onBlade(GRASS, x, y, z, y < 0.2 ? 0.75 : 0.5); return on && { tone: (0.42 + on.t * 0.72) * [1, 0.72, 1.12, 0.86][on.b.k % 4]!, n: UP }; } };
const reed: Model = { low: -0.02, high: 0.96, layers: 14, cell: 14, thin: true, dot(x, y, z) {
  const on = onBlade(REEDS, x, y, z), head = REEDS.find((b) => b.k % 2 === 0 && y / b.h > 0.68 && y / b.h < 0.94 && Math.hypot(x - b.x - b.lx * 0.7, z - b.z - b.lz * 0.7) < 0.075);
  return head ? { tone: 1, hue: TAIL, n: UP } : on && { tone: 0.55 + on.t * 0.5, n: UP, ...(on.t > 0.95 ? { hue: CREAM } : {}) };
} };
const grain: Model = { low: -0.02, high: 0.92, layers: 14, cell: 16, thin: true, dot(x, y, z) {
  const ear = WHEAT.find((b) => { const t = y / b.h; return t > 0.62 && t <= 1 && Math.hypot(x - b.x - b.lx * t ** 1.7, z - b.z - b.lz * t ** 1.7) < 0.08 * (1.1 - Math.abs(t - 0.78) * 2); });
  if (ear) return { tone: step(y) % 2 ? 1.1 : 0.86, hue: GOLD, n: UP };
  const on = onBlade(WHEAT, x, y, z); return on && { tone: 0.6 + on.t * 0.4, hue: STRAW, n: UP };
} };
/** 바깥으로 활처럼 휘는 고사리 잎 일곱 장. */
const fern: Model = { low: 0, high: 0.42, layers: 7, cell: 18, dot(x, y, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  for (let k = 0; k < 7; k++) {
    const turn = k * 0.8976 + hash(k, 1, 81) * 0.3, long = 0.42 + hash(k, 2, 81) * 0.1, off = Math.atan2(Math.sin(a - turn), Math.cos(a - turn)), s = r * Math.cos(off) / long, side = Math.abs(r * Math.sin(off));
    if (s < 0 || s > 1 || Math.abs(off) > 1.4 || Math.abs(y - (0.03 + 0.36 * Math.sin(Math.min(1, s * 1.1) * 2.5))) > 0.055) continue;
    const wide = 0.11 * Math.sin(Math.min(1, s + 0.12) * 2.9) + 0.02;
    if (side < wide * (step(r) % 2 ? 1 : 0.55)) return { tone: (0.62 + s * 0.4) * (side < 0.03 ? 1.16 : 1), n: unit(Math.cos(turn) * 0.4, 1, Math.sin(turn) * 0.4) };
  }
  return null;
} };
/** 줄기 끝마다 꽃잎이 둘러난 꽃. */
const flower = (petal: string, light: string, petals: number): Model => {
  const main = hue(petal), core = hue(light);
  return { low: -0.02, high: 0.52, layers: 9, cell: 18, dot(x, y, z) {
    for (const b of STEMS) {
      const dx = x - b.x - b.lx, dz = z - b.z - b.lz, up = y - b.h, d = Math.hypot(dx, dz);
      if (Math.abs(up) > 0.075 || d > 0.15) continue;
      const size = (0.09 + 0.045 * Math.cos(Math.atan2(dz, dx) * petals + b.k)) * (up > 0 ? 1 : 0.8) * (b.k % 3 ? 1 : 1.15);
      if (d < 0.045 && up > -0.03) return { tone: 1.2, hue: core, n: UP };
      if (d < size) return { tone: up > 0 ? 1.08 : 0.8, hue: main, n: unit(dx * 4, 1, dz * 4) };
    }
    const on = onBlade(STEMS, x, y, z, 0.5); if (on) return { tone: 0.55 + on.t * 0.4, hue: LEAF, n: UP };
    return y < 0.12 && Math.hypot(x, z) < 0.24 && hash(step(x), step(z), 91) > 0.62 ? { tone: 0.62, hue: LEAF, n: UP } : null;
  } };
};
/** 갓이 둥근 버섯 셋. */
const CAPS: readonly Ball[] = [[-0.1, 0.4, 0.02, 0.2], [0.16, 0.24, 0.1, 0.14], [0.05, 0.15, -0.17, 0.1]];
const cap: Model = { low: 0, high: 0.52, layers: 10, cell: 16, dot(x, y, z) {
  for (const [cx, cy, cz, r] of CAPS) {
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), up = (y - cy) / (r * 0.62);
    if (up >= -0.25 && up < 1 && d < r * Math.sqrt(1 - Math.max(0, up) ** 2)) return { tone: up < 0 ? 0.62 : hash(step(x), step(z), 95) > 0.84 ? 1.27 : 0.86 + up * 0.25, n: unit(dx / r, 0.5 + up, dz / r) };
    if (y < cy && d < 0.05) return { tone: 1.1, n: unit(dx, 0.3, dz) };
  }
  return null;
} };

export const PLANT_MODELS: Readonly<Record<PlantKind, Model>> = {
  trunk,
  oakA: leafy(17, [[0, 2.45, 0, 0.9], [0.6, 2.05, 0.2, 0.64], [-0.58, 2.1, -0.1, 0.66], [0.05, 1.98, 0.6, 0.6], [-0.05, 2.12, -0.58, 0.6]], 17, 0.31),
  oakB: leafy(29, [[0, 2.78, 0, 0.7], [0.35, 2.2, 0.3, 0.76], [-0.42, 2.25, 0.1, 0.72], [0.1, 1.95, -0.45, 0.66]], 18, 0.3),
  fir,
  glowTree: leafy(41, [[0, 2.5, 0, 0.98], [0.62, 1.95, 0.42, 0.46], [-0.6, 1.9, -0.2, 0.5], [0.1, 1.85, -0.62, 0.44]], 18, 0.3),
  bush: leafy(53, BUSH, 11, 0.16), berry, grass, fern, reed, grain, cap,
  red: flower('#ee3f74', '#ffe08a', 5), yellow: flower('#ffc62e', '#b8641c', 6), violet: flower('#a563ea', '#ffe9a8', 4),
};
/** 가장 밝은 도트도 그림판에 담긴다. */
export const shine = (tone: number): number => clamp(tone, 0, 1.27);
