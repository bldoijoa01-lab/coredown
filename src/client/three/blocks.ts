import * as THREE from 'three';
import { clamp, hash } from '../render/pixelRefine';
import { carve, mixAt } from './dots';
import { SKIN } from './skins';

/**
 * 건물을 도트로 쌓는다. 몸(`dots.ts`의 `pile`)과 달리 나란한 면을 하나로 합치고 도트의 색은 그림판에 굽는다.
 * 벽을 수백 개 세워도 가볍고, 벽돌의 줄눈과 널의 이음매, 구석의 그늘을 도트마다 찍을 수 있다.
 */
export const BLOCK = 0.05;
const WIDE = 2048, TALL = 1024;
const pixels = new Uint8Array(WIDE * TALL * 4);
/** 높이가 비슷한 것끼리 앉는 줄. */
const STEPS = [1, 2, 3, 4, 6, 8, 11, 16, 22, 32, 48, 72, 110, 160] as const, shelves = new Map<number, { x: number; y: number }>();
let filled = 0;
/** 모든 건물이 함께 쓰는 그림판. 투명도 칸이 0이면 스스로 빛나는 도트다. */
export const blockSheet = new THREE.DataTexture(pixels, WIDE, TALL, THREE.RGBAFormat);
blockSheet.colorSpace = THREE.SRGBColorSpace; blockSheet.magFilter = blockSheet.minFilter = THREE.NearestFilter; blockSheet.generateMipmaps = false; blockSheet.needsUpdate = true;
/** 그림판을 얼마나 썼는지(0~1). */
export const sheetUsed = (): number => filled / TALL;

type Tone = readonly [number, number, number];
const grey = (k: number): Tone => [k, k, k], mod = (a: number, n: number): number => ((a % n) + n) % n;
/** 겉면의 결. (x, y)는 면을 따라 센 도트다. */
function grain(skin: number, x: number, y: number): Tone {
  const speck = hash(x, y, 201) - 0.5;
  switch (skin) {
    case SKIN.wood: {
      const row = Math.floor(y / 4), at = mod(x - Math.floor(hash(row, 1, 202) * 19), 19);
      if (mod(y, 4) === 0) return [0.7, 0.66, 0.64];
      if (at === 0) return [0.74, 0.7, 0.68];
      return grey(0.9 + hash(row, 2, 202) * 0.2 + (hash(x >> 2, y, 203) > 0.72 ? -0.1 : 0) + speck * 0.06);
    }
    case SKIN.brick: {
      const row = Math.floor(y / 5), sx = x + (row & 1) * 5, col = Math.floor(sx / 10);
      if (mod(y, 5) === 0 || mod(sx, 10) === 0) return [0.64, 0.62, 0.62];
      return grey(0.88 + hash(col, row, 204) * 0.24 + speck * 0.1);
    }
    case SKIN.shingle: {
      const row = Math.floor(y / 4), sx = x + (row & 1) * 2, at = mod(y, 4);
      if (at === 0 || (at === 1 && mod(sx, 5) === 0)) return grey(0.66);
      return grey(0.9 + hash(Math.floor(sx / 5), row, 205) * 0.24 + speck * 0.05);
    }
    case SKIN.metal: {
      const px = mod(x, 16), py = mod(y, 16);
      if (px === 0 || py === 0) return [0.76, 0.78, 0.82];
      if ((px === 2 || px === 14) && (py === 2 || py === 14)) return grey(1.24);
      if (hash(x, y >> 3, 206) > 0.965) return [1, 0.78, 0.62];
      return grey(0.96 + (hash(x >> 3, y >> 2, 207) - 0.5) * 0.1 + speck * 0.04);
    }
    case SKIN.rust: return hash(x >> 1, y >> 1, 208) > 0.965 ? [0.9, 0.78, 0.7] : grey(0.98 + speck * 0.1);
    case SKIN.stone: return grey(0.9 + hash(x >> 2, y >> 1, 209) * 0.2 + speck * 0.12);
    case SKIN.cloth: return grey(0.96 + ((x + y) % 3 === 0 ? -0.07 : 0) + speck * 0.06);
    case SKIN.earth: return grey(0.86 + hash(x >> 1, y >> 1, 210) * 0.3);
    default: return grey(1 + speck * 0.09);
  }
}

interface Patch { readonly axis: number; readonly side: number; readonly plane: number; readonly u: number; readonly v: number; readonly w: number; readonly h: number; readonly n: Tone; readonly tones: Uint8Array; readonly glow: boolean }
/** 볕의 세기를 화면의 밝기로 바꾸는 표. */
const SCREEN = Uint8Array.from({ length: 1025 }, (_, k) => { const v = k / 1024; return Math.round(255 * (v < 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); }), screen = (v: number): number => SCREEN[Math.round(clamp(v, 0, 1) * 1024)]!;
/** 도트 하나는 숫자 하나다: 향한 쪽(위 자리)과 빨강·초록·파랑·빛(8비트씩). */
const ABOVE = 2 ** 32;

/** 도트가 그림판에 앉을 자리. 높이가 비슷한 줄의 왼쪽부터 채운다. */
function seat(w: number, h: number): readonly [number, number] {
  const tall = STEPS.find((n) => n >= h) ?? h; let row = shelves.get(tall);
  if (!row || row.x + w > WIDE) {
    // 그림판이 차면 처음부터 다시 쓴다. 있는 건물을 모두 만들어도 차지 않는다(`tests/blocks.test.ts`).
    if (filled + tall > TALL) { filled = 0; shelves.clear(); }
    shelves.set(tall, row = { x: 0, y: filled }); filled += tall;
  }
  const at = [row.x, row.y] as const; row.x += w; return at;
}

function emit(patches: readonly Patch[]): THREE.BufferGeometry | undefined {
  if (!patches.length) return undefined;
  const at: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [], rows = new Set<number>();
  for (const p of patches) {
    const [x, y] = seat(p.w, p.h), base = at.length / 3, u = (p.axis + 1) % 3, v = (p.axis + 2) % 3;
    for (let j = 0; j < p.h; j++) { rows.add(y + j); pixels.set(p.tones.subarray(j * p.w * 4, (j + 1) * p.w * 4), ((y + j) * WIDE + x) * 4); }
    // 합친 면의 이음매로 뒤가 비치지 않게 아주 조금 넓힌다.
    for (const [i, j] of (p.side > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]]) as [number, number][]) {
      const spot = [0, 0, 0]; spot[p.axis] = p.plane * BLOCK; spot[u] = (p.u + i * p.w) * BLOCK + (i ? 0.001 : -0.001); spot[v] = (p.v + j * p.h) * BLOCK + (j ? 0.001 : -0.001);
      at.push(...spot); normal.push(...p.n); uv.push((x + (i ? p.w - 0.02 : 0.02)) / WIDE, (y + (j ? p.h - 0.02 : 0.02)) / TALL);
    }
    index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // 바뀐 줄만 그래픽 메모리로 보낸다. 한 번에 한 줄씩만 보낼 수 있다.
  for (const y of rows) blockSheet.addUpdateRange(y * WIDE * 4, WIDE * 4);
  blockSheet.needsUpdate = true;
  const made = new THREE.BufferGeometry();
  made.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)); made.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normal), 3)); made.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); made.setIndex(index);
  return made;
}

/** 몸통과 빛나는 부분을 함께 쌓는다. 둘이 겹치면 바깥에 있는 쪽의 도트가 된다. `footed`면 땅에 닿는 쪽이 어둡다. */
export function stackBlocks(shape: THREE.BufferGeometry, bodyCount: number, footed: boolean): { body?: THREE.BufferGeometry; lit?: THREE.BufferGeometry } {
  const nor = shape.getAttribute('normal'), tint = shape.getAttribute('color'), skins = shape.getAttribute('aSkin'), uv = shape.getAttribute('uv');
  const sheets = new Map<number, { axis: number; side: number; plane: number; glow: boolean; dots: Map<number, number> }>(), tris = Array.from({ length: shape.getAttribute('position').count / 3 }, (_, k) => k * 3);
  carve(shape, tris, [0, 0, 0], BLOCK, ({ cell, axis: a, side: s, seen, top, nook }) => {
    const glow = seen.t >= bodyCount, skin = skins.getX(seen.t), lit = glow || skin === SKIN.lit, name = (((cell[a]! + 512) * 3 + a) * 2 + +(s > 0)) * 2 + +glow, high = clamp((cell[1] * BLOCK + 0.02) / 0.36, 0, 1);
    const [r, g, b] = lit ? grey(1) : grain(skin, Math.floor(mixAt(uv, seen, 0) / BLOCK), Math.floor(mixAt(uv, seen, 1) / BLOCK));
    const k = lit ? (a === 1 ? 1 : mod(cell[1], 2) ? 0.62 : 0.82) * (top ? 1.12 : 1) * (1 - nook * 0.1) : (a === 1 ? (s > 0 ? 1.04 : 0.8) : mod(cell[1], 2) ? 0.94 : 1) * (top && a !== 1 ? 1.12 : 1) * (1 - nook * 0.11) * (footed ? 0.62 + 0.38 * high * high * (3 - 2 * high) : 1);
    // 밑면은 뼈대에 없어 옆면의 색을 빌린 것이므로 곧게 아래를 본다.
    const under = a === 1 && s < 0;
    let way = 0; for (let i = 0; i < 3; i++) way = way * 16 + 8 + Math.round(under ? (i === 1 ? -5 : 0) : (mixAt(nor, seen, i) * 0.5 + (i === a ? s * 0.5 : 0)) * 5);
    const tone = ((screen(mixAt(tint, seen, 0) * r * k) * 256 + screen(mixAt(tint, seen, 1) * g * k)) * 256 + screen(mixAt(tint, seen, 2) * b * k)) * 256 + (lit ? 0 : 255);
    let sheet = sheets.get(name); if (!sheet) sheets.set(name, sheet = { axis: a, side: s, plane: cell[a]! + (s > 0 ? 1 : 0), glow, dots: new Map() });
    sheet.dots.set((cell[(a + 2) % 3]! + 512) * 1024 + cell[(a + 1) % 3]! + 512, way * ABOVE + tone);
  });
  const patches: Patch[] = [];
  for (const { axis, side, plane, glow, dots } of sheets.values()) for (const start of [...dots.keys()].sort((a, b) => a - b)) {
    // 같은 쪽을 보는 도트끼리 가장 넓은 네모로 묶는다.
    const one = dots.get(start); if (one === undefined) continue;
    const way = Math.floor(one / ABOVE), same = (id: number): boolean => { const dot = dots.get(id); return dot !== undefined && Math.floor(dot / ABOVE) === way; };
    let w = 1, h = 1; while (same(start + w)) w++;
    for (; ; h++) { let whole = true; for (let i = 0; i < w && whole; i++) whole = same(start + h * 1024 + i); if (!whole) break; }
    const tones = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const id = start + j * 1024 + i, dot = dots.get(id)! % ABOVE, at = (j * w + i) * 4; tones[at] = dot >>> 24; tones[at + 1] = dot >>> 16; tones[at + 2] = dot >>> 8; tones[at + 3] = dot; dots.delete(id); }
    const n = [(way >> 8) - 8, (way >> 4 & 15) - 8, (way & 15) - 8] as const, long = Math.hypot(...n) || 1;
    patches.push({ axis, side, plane, u: start % 1024 - 512, v: Math.floor(start / 1024) - 512, w, h, n: [n[0] / long, n[1] / long, n[2] / long], tones, glow });
  }
  const body = emit(patches.filter((p) => !p.glow)), lit = emit(patches.filter((p) => p.glow));
  return { ...(body ? { body } : {}), ...(lit ? { lit } : {}) };
}
