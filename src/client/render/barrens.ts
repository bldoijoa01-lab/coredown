import { GroundType } from '../../core';
import { ART, TILE_PX, clamp, hash, rgb, smoothNoise, type Rgb } from './pixelRefine';
import { DOT } from './easel';
import { landscape } from './landscape';
import { meadowTone } from './meadow';

/**
 * 풀밭이 아닌 땅(흙·바위·화산·용암). 풀밭(`meadow.ts`)과 같은 굵은 도트로, 볕과 그늘이 납작한 색면으로 나뉜다.
 * 바위 바닥에는 이끼가, 흙에는 마른 풀이, 화산에는 재와 달아오른 틈이 넓게 번진다.
 */
const T = TILE_PX * ART;
/** 도트로 센 무늬 한 장의 크기(8칸)와 타일 한 칸. */
const C = T / DOT, N = 8 * C;

const pack = ([r, g, b]: Rgb): number => ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
const tones = (...hex: string[]): Uint32Array => Uint32Array.from(hex.map(rgb), pack);
/** 깊은 그늘에서 볕까지. */
const DIRT = tones('#352a2c', '#4a3831', '#614837', '#7b5c3f', '#967449', '#b18d57', '#c9a86c');
const STRAW = tones('#38382c', '#4c4b30', '#676237', '#857b3f', '#a3964a', '#bfae58', '#d8c874');
const STONE = tones('#2e2f3a', '#3f404a', '#545357', '#6d6961', '#887f6d', '#a4977c', '#beaf8e');
const DEEP = tones('#2b3048', '#373e58', '#465069', '#5a647a', '#717a8a', '#8c939b', '#adb0ae');
const MOSS = tones('#223530', '#2d4734', '#3f5c37', '#58743b', '#758c44', '#93a352', '#b1ba68');
/** 깊은 암석의 푸른 이끼. */
const ICE = tones('#3f7396', '#4f8aac', '#639fbd', '#7bb4cc', '#98c9da', '#bbdfe8', '#e6f7fa');
const LICHEN = tones('#26394a', '#30495a', '#3d5d68', '#507576', '#6b8f84', '#8ba996', '#adc4aa');
const BASALT = tones('#231c23', '#30262c', '#3e3034', '#483637', '#5c4541', '#73584d', '#8b6e5c');
const ASH = tones('#2c2a31', '#3d3a40', '#514c50', '#686163', '#817877', '#9b918c', '#b4aaa1');
const EMBER = tones('#6b2017', '#a8341a', '#e2571f', '#ff8b32', '#ffc462');
const LAVA = tones('#3d1614', '#7a2415', '#c93e18', '#f2641f', '#ff8e2e', '#ffbb4a', '#ffe58e');

interface Sheet { readonly rough: Float32Array; readonly gap: Float32Array; readonly block: Int8Array; readonly dash: Int8Array }
let sheet: Sheet | null = null;

/** 이어지는 돌판과 붓 자국을 한 번만 만들어 둔다. */
function prepare(): Sheet {
  const rough = new Float32Array(N * N), gap = new Float32Array(N * N), block = new Int8Array(N * N), dash = new Int8Array(N * N);
  const wrap = 6, size = N / wrap;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    rough[i] = (smoothNoise(x / 8, y / 4, 1201, N / 8) - 0.5) * 0.3 + (smoothNoise(x / 4, y / 2, 1202, N / 4) - 0.5) * 0.24 + (hash(x >> 1, y, 1203) - 0.5) * 0.05;
    // 돌판의 가장자리는 잡음으로 조금 휘어 있다.
    const px = x + (smoothNoise(x / 8, y / 8, 1204, N / 8) - 0.5) * 9, py = (y + (smoothNoise(x / 8, y / 8, 1205, N / 8) - 0.5) * 7), gx = Math.floor(px / size), gy = Math.floor(py / size);
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let b = gy - 1; b <= gy + 1; b++) for (let a = gx - 1; a <= gx + 1; a++) {
      const wa = ((a % wrap) + wrap) % wrap, wb = ((b % wrap) + wrap) % wrap, d = Math.hypot(px - (a + 0.12 + hash(wa, wb, 1206) * 0.76) * size, (py - (b + 0.12 + hash(wa, wb, 1207) * 0.76) * size) * 1.25);
      if (d < d1) { d2 = d1; d1 = d; id = wb * wrap + wa; } else if (d < d2) d2 = d;
    }
    gap[i] = d2 - d1;
    block[i] = hash(id, 1, 1208) > 0.66 ? 1 : hash(id, 1, 1208) < 0.26 ? -1 : 0;
  }
  for (let i = 0; i < 300; i++) {
    const x = Math.floor(hash(i, 1, 1209) * N), y = Math.floor(hash(i, 2, 1209) * N), len = 2 + Math.floor(hash(i, 3, 1209) * 6), side = hash(i, 4, 1209) < 0.5 ? 1 : -1;
    for (let k = 0; k < len; k++) dash[y * N + (x + k) % N] = side;
  }
  // 조약돌: 윗변은 밝고 아래는 그늘이다.
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(hash(i, 5, 1209) * N), y = Math.floor(hash(i, 6, 1209) * N), w = 2 + Math.floor(hash(i, 7, 1209) * 3);
    for (let k = 0; k < w; k++) { dash[y * N + (x + k) % N] = 2; dash[((y + 1) % N) * N + (x + k) % N] = 1; dash[((y + 2) % N) * N + (x + k) % N] = -2; }
  }
  return { rough, gap, block, dash };
}

/** 이끼·마른 풀·재처럼 땅을 덮는 것이 넓게 번진 정도(0~1). */
const spread = (x: number, y: number, salt: number, much: number): number => clamp((smoothNoise(x / 7 + 60, y / 5 + 60, salt) * 0.7 + smoothNoise(x / 2.6 + 60, y / 2 + 60, salt + 1) * 0.3 - 1 + much) * 5 + 0.5, 0, 1);
/** 화산 바닥 밑이 달아오른 정도. */
export const heat = (x: number, y: number): number => spread(x, y, 1224, 0.4);
export const mossy = (x: number, y: number): number => spread(x, y, 1220, 0.41);
export const strawy = (x: number, y: number): number => spread(x, y, 1222, 0.5);

const done = new Map<GroundType, { readonly canvas: HTMLCanvasElement; readonly image: ImageData; at: string }>();

/** 타일 한 칸의 땅 그림. 같은 칸을 이어 부르면 다시 칠하지 않는다. 다음 호출 전까지만 쓴다. */
export function barrenTile(ground: GroundType, wx: number, wy: number): HTMLCanvasElement {
  sheet ??= prepare();
  let slot = done.get(ground);
  if (!slot) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = T;
    done.set(ground, slot = { canvas, image: canvas.getContext('2d')!.createImageData(T, T), at: '' });
  }
  const at = `${wx},${wy}`;
  if (slot.at === at) return slot.canvas;
  slot.at = at;
  const { rough, gap, block, dash } = sheet, out = new Uint32Array(slot.image.data.buffer), ox = (((wx % 8) + 8) % 8) * C, oy = (((wy % 8) + 8) % 8) * C;
  const corners = (f: (x: number, y: number) => number) => {
    const a = f(wx, wy), b = f(wx + 1, wy), c = f(wx, wy + 1), d = f(wx + 1, wy + 1);
    return (u: number, v: number): number => (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  const land = landscape(), light = corners(meadowTone), lava = ground === GroundType.Lava, volcanic = ground === GroundType.VolcanicFloor, slab = volcanic || ground === GroundType.RockFloor;
  const cover = lava ? null : corners(volcanic ? (x, y) => spread(x, y, 1226, 0.42) : slab ? mossy : strawy), deep = slab && !volcanic && land ? corners((x, y) => land.deep(x, y)) : null, hot = volcanic ? corners(heat) : null;
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
    const u = x / C, v = y / C, i = (oy + y) * N + ox + x, r = rough[i]!, g = gap[i]!, mark = dash[i]!;
    const raw = clamp(light(u, v) + r, 0, 1), lit = raw < 0.5 ? raw * 0.86 : 0.5 + (raw - 0.5) * 0.9 + 0.06;
    let color: number;
    if (ground === GroundType.Ice) {
      // 언 호수: 넓은 색면에 가는 금과 비스듬한 빛줄기. 깊은 곳은 짙다.
      const deepIce = clamp(land ? 0.5 + (land.deep(wx + u, wy + v) - 0.5) * 0.6 : 0.5, 0, 1), glint = (((wx * C + x) - (wy * C + y)) % 37 + 37) % 37 < 2 && r > 0.02;
      const step = g < 0.8 && r < 0.06 ? 5 : glint ? 6 : clamp(Math.floor(2.4 + (raw - 0.5) * 2 - deepIce * 1.4 + r * 5) + (block[i]! > 0 ? 1 : 0), 0, 4);
      color = ICE[step]!;
    } else
    if (lava) {
      // 굳은 껍질 조각이 떠다니고 그 틈이 가장 밝다.
      const crust = g + r * 14, step = crust < 1.6 ? 6 : crust < 3.4 ? 5 : crust < 6 ? 4 : crust < 9.5 ? 3 : block[i]! > 0 && crust > 12 ? 1 : 2;
      color = LAVA[clamp(step + (mark > 1 ? 1 : 0), 0, 6)]!;
    } else {
      const worn = r > 0.1, far = !!deep && deep(u, v) + r * 1.6 > 0.5, crack = slab && g < 1.5 && !worn, edge = slab && g < 3 && !crack && !worn;
      let step = Math.floor(lit * 5 + 0.5) + (slab ? block[i]! : 0) + (mark > 1 ? 2 : mark < -1 ? -1 : mark) + (edge ? 1 : 0);
      if (crack) step = Math.max(0, Math.floor(lit * 3) - 1);
      step = clamp(step, 0, 6);
      const covered = cover!(u, v) + r * 1.7 + (slab && !volcanic && g < 4 ? 0.2 : 0) > (slab ? 0.62 : 0.55);
      if (volcanic) {
        const glow = hot!(u, v) + r;
        if (g < 1.8 && glow > 0.55 && !worn) color = EMBER[clamp(Math.floor((glow - 0.55) * 7) + (g < 0.8 ? 1 : 0), 0, 4)]!;
        else color = (covered && !crack ? ASH : BASALT)[clamp(step - (glow > 0.6 ? 1 : 0), 0, 6)]!;
      } else color = (covered ? (far ? LICHEN : slab ? MOSS : STRAW) : !slab ? DIRT : far ? DEEP : STONE)[covered ? clamp(Math.floor(lit * 5 + 0.5) + clamp(mark, -1, 1), 0, 6) : step]!;
    }
    for (let j = 0; j < DOT; j++) { const p = (y * DOT + j) * T + x * DOT; out.fill(color, p, p + DOT); }
  }
  slot.canvas.getContext('2d')!.putImageData(slot.image, 0, 0);
  return slot.canvas;
}
