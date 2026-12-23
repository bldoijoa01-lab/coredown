import { ART, TILE_PX, clamp, hash, rgb, smoothNoise, type Rgb } from './pixelRefine';
import { DOT } from './easel';
import { landscape } from './landscape';

/**
 * 숲 바닥. 나뭇가지 사이로 떨어진 햇살 웅덩이와 청록 그늘이 납작한 색면으로 나뉘고,
 * 경계는 잎 그림자처럼 들쭉날쭉하다. 군데군데 오솔길이 지나간다(꾸밈일 뿐 걷기와 짓기는 같다).
 */
const T = TILE_PX * ART;
/** 도트로 센 무늬 한 장의 크기(8칸). */
const N = 8 * T / DOT;

/** 깊은 그늘에서 볕까지. */
export const MEADOW_TONES: readonly Rgb[] = ['#1b373c', '#22464a', '#2c5749', '#44703f', '#66853c', '#87983f', '#a3a94a'].map(rgb);
/** 노랗게 물든 숲의 바닥. 단계는 MEADOW_TONES와 같다. */
const GOLD_TONES: readonly Rgb[] = ['#33352c', '#454229', '#635729', '#86702d', '#ad8a33', '#cba23c', '#e3bd52'].map(rgb);
/** 풍경을 새로 꾸민 둘레의 풀빛. 그늘도 푸르지 않고 짙은 풀색이다. */
const GREEN_TONES: readonly Rgb[] = ['#253f33', '#2f4f38', '#3f6238', '#567839', '#718f3d', '#8ea546', '#abba55'].map(rgb);
/** 발광 숲의 바닥. 푸른 그늘에 청록 빛이 고인다. */
const GLOW_TONES: readonly Rgb[] = ['#16243f', '#1b3350', '#204860', '#2a616c', '#3b7c77', '#5a9882', '#8dbb97'].map(rgb);
const TRAIL: readonly Rgb[] = ['#3a322f', '#4a3a31', '#634732', '#7d5938', '#93703f'].map(rgb);

/** 그 자리에 드는 볕. 0은 깊은 그늘, 1은 햇살 한가운데다. 좌표는 타일. */
export function meadowTone(x: number, y: number): number {
  const v = smoothNoise(x / 8.5, y / 5.5, 981) * 0.66 + smoothNoise(x / 3.6, y / 2.3, 982) * 0.34;
  return clamp((v - 0.27) * 2.1, 0, 1);
}

/** 오솔길까지의 거리 비슷한 값. 0에 가까우면 길 한가운데다. */
const trailField = (x: number, y: number): number => smoothNoise(x / 17, y / 12, 991) - 0.5;
const trailHere = (x: number, y: number): number => clamp((smoothNoise(x / 19, y / 15, 993) - 0.42) * 6, 0, 1);

/** 꽃이 무리 지어 핀 정도(0이면 없음)와 빛깔(0 파랑 ~ 1 빨강). */
export function flowerDrift(x: number, y: number): readonly [number, number] {
  const v = smoothNoise(x / 6, y / 4, 984) * 0.7 + smoothNoise(x / 2.5, y / 2, 985) * 0.3;
  return [clamp((v - 0.6) * 6, 0, 1), clamp((smoothNoise(x / 4, y / 3, 986) - 0.5) * 2.6 + 0.5, 0.06, 0.94)];
}

export const FLOWERS: ReadonlyArray<readonly [petal: string, light: string]> = [
  ['#3f68c8', '#7fa8f0'], ['#b8402f', '#e8744a'], ['#d9b45a', '#f6e29a'],
];

/** 그 자리에 피는 꽃의 종류. 무리마다 파랑과 빨강이 섞이고 노란 꽃이 드물게 낀다. */
export const flowerKind = (red: number, pick: number, rare: number): number => (rare < 0.12 ? 2 : pick < red ? 1 : 0);

const pack = ([r, g, b]: Rgb): number => ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
let ragged: Float32Array | null = null, dash: Int8Array | null = null, tones: Uint32Array, golds: Uint32Array, greens: Uint32Array, trails: Uint32Array, glows: Uint32Array;

function prepare(): void {
  ragged = new Float32Array(N * N);
  dash = new Int8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    // 잎 뭉치 크기의 들쭉날쭉함에 도트 하나씩의 흩어짐을 조금 얹는다.
    ragged[y * N + x] = (smoothNoise(x / 8, y / 4, 995, N / 8) - 0.5) * 0.3 + (smoothNoise(x / 4, y / 2, 996, N / 4) - 0.5) * 0.24 + (hash(x >> 1, y, 997) - 0.5) * 0.05;
  }
  // 납작한 색면 위에 가로로 짧게 그은 풀 자국.
  for (let i = 0; i < 520; i++) {
    const x = Math.floor(hash(i, 1, 998) * N), y = Math.floor(hash(i, 2, 998) * N), len = 2 + Math.floor(hash(i, 3, 998) * 7), side = hash(i, 4, 998) < 0.55 ? 1 : -1;
    for (let k = 0; k < len; k++) dash[y * N + (x + k) % N] = side;
  }
  tones = Uint32Array.from(MEADOW_TONES, pack);
  greens = Uint32Array.from(GREEN_TONES, pack);
  glows = Uint32Array.from(GLOW_TONES, pack);
  golds = Uint32Array.from(GOLD_TONES, pack);
  trails = Uint32Array.from(TRAIL, pack);
}

let tile: HTMLCanvasElement | null = null, image: ImageData | null = null, last = '';

/** 타일 한 칸의 풀밭 그림. 같은 칸을 이어 부르면 다시 칠하지 않는다. 다음 호출 전까지만 쓴다. */
export function meadowTile(wx: number, wy: number): HTMLCanvasElement {
  if (!ragged) prepare();
  if (!tile) { tile = document.createElement('canvas'); tile.width = tile.height = T; image = tile.getContext('2d')!.createImageData(T, T); }
  const key = `${wx},${wy}`;
  if (key === last) return tile;
  last = key;
  const cells = T / DOT, ox = (((wx % 8) + 8) % 8) * cells, oy = (((wy % 8) + 8) % 8) * cells, out = new Uint32Array(image!.data.buffer);
  // 넓은 변화는 네 구석에서만 구해 잇는다. 이웃 칸과 구석을 나눠 가져 이음매가 없다.
  const corners = (f: (x: number, y: number) => number) => {
    const a = f(wx, wy), b = f(wx + 1, wy), c = f(wx, wy + 1), d = f(wx + 1, wy + 1);
    return (u: number, v: number): number => (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
  const land = landscape(), gold = land ? corners((x, y) => land.gold(x, y)) : null, fresh = land ? corners((x, y) => land.here(x, y)) : null, glow = land ? corners((x, y) => land.glowing(x, y)) : null;
  const light = corners(meadowTone), trail = corners(trailField), here = corners(trailHere), top = MEADOW_TONES.length - 2;
  for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
    const u = x / cells, v = y / cells, at = (oy + y) * N + ox + x, rough = ragged![at]!, mark = dash![at]!;
    // 볕과 그늘은 가운데에서 갑자기 갈린다. 잎 그림자의 가장자리처럼 또렷해진다.
    const raw = clamp(light(u, v) + rough, 0, 1), lit = Math.min(0.999, raw < 0.5 ? raw * 0.8 : 0.5 + (raw - 0.5) * 1.05 + 0.08);
    // 색면은 다섯 단계로 뭉텅이지고, 풀 자국만 한 단계 밝거나 어둡다.
    const step = clamp(Math.floor(lit * top + 0.5) + mark, 0, top + 1);
    const width = 0.036 * here(u, v) + rough * 0.05, off = Math.abs(trail(u, v));
    const color = here(u, v) > 0.02 && off < width ? trails[clamp(Math.floor(lit * 3) + (off > width * 0.72 ? 0 : 1) + (mark > 0 ? 1 : 0), 0, 4)]! : (gold && gold(u, v) + rough * 1.6 > 0.5 ? golds : glow && glow(u, v) + rough * 1.6 > 0.5 ? glows : fresh && fresh(u, v) + rough * 1.6 > 0.5 ? greens : tones)[step]!;
    for (let j = 0; j < DOT; j++) { const p = (y * DOT + j) * T + x * DOT; out.fill(color, p, p + DOT); }
  }
  tile.getContext('2d')!.putImageData(image!, 0, 0);
  return tile;
}
