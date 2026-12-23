import { ART, TILE_PX, clamp, hash, mix, rgb, smoothNoise, type Rgb } from './pixelRefine';
import { DOT, stroke } from './easel';

/**
 * 붓으로 칠한 듯한 풀밭의 색. 짧은 붓 자국의 명암은 한 장을 되풀이하고,
 * 색은 월드 자리마다 청록 → 초록 → 연두 → 노란 풀로 천천히 바뀌어 되풀이가 보이지 않는다.
 */
const T = TILE_PX * ART;
export const MEADOW_SHEET = T * 8;

/** 청록 그늘, 짙은 초록, 연두, 노란 풀. 저마다 어두운 밑동에서 밝은 끝까지. */
export const MEADOW_TONES: ReadonlyArray<readonly Rgb[]> = [
  ['#155a4c', '#1f7256', '#2f8a5c', '#4ba262', '#78bd6c'],
  ['#2f7340', '#438c44', '#5ba348', '#79b850', '#a5d066'],
  ['#54863a', '#71a03e', '#8cb545', '#a9c752', '#cfde74'],
  ['#7f8c38', '#9ea53e', '#b8b949', '#cfcb5c', '#ebe38c'],
].map((tones) => tones.map(rgb));

/** 그 자리 풀의 빛깔. 0은 청록 그늘, 1은 볕에 바랜 노란 풀이다. 좌표는 타일. */
export function meadowTone(x: number, y: number): number {
  const v = smoothNoise(x / 9, y / 6.5, 981) * 0.62 + smoothNoise(x / 3.4, y / 2.6, 982) * 0.38;
  return clamp((v - 0.2) * 1.9, 0, 1);
}

/** 꽃이 무리 지어 핀 정도(0이면 없음)와 빛깔(0 파랑 ~ 1 빨강). */
export function flowerDrift(x: number, y: number): readonly [number, number] {
  const v = smoothNoise(x / 7, y / 4.5, 984) * 0.75 + smoothNoise(x / 2.5, y / 2, 985) * 0.25;
  return [clamp((v - 0.57) * 7, 0, 1), clamp((smoothNoise(x / 4, y / 3, 986) - 0.5) * 2.6 + 0.5, 0.06, 0.94)];
}

export const FLOWERS: ReadonlyArray<readonly [petal: string, light: string]> = [
  ['#4f74e6', '#8fb0ff'], ['#d8402f', '#ff8060'], ['#e6dcc0', '#fffaf0'],
];

/** 그 자리에 피는 꽃의 종류. 무리마다 파랑과 빨강이 섞이고 흰 꽃이 드물게 낀다. */
export const flowerKind = (red: number, pick: number, rare: number): number => (rare < 0.05 ? 2 : pick < red ? 1 : 0);

/** 풀빛과 명암의 단계 수. 적을수록 도트 그림답게 색이 또렷이 나뉜다. */
const STEPS = 13, SHADES = 9;
let shade: Uint8Array | null = null, ragged: Float32Array | null = null, table: Uint32Array | null = null;

function prepare(): void {
  const N = MEADOW_SHEET, canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(110, 128, 0)';
  ctx.fillRect(0, 0, N, N);
  // 넓은 붓질로 덮고 가는 붓질을 얹는다. 빨강에는 명암을, 초록에는 자국마다 다른 풀빛을 적는다.
  for (const [n, len, width, salt] of [[300, 30, 13, 1], [420, 24, 8, 2], [260, 17, 4.5, 3]] as const) for (let i = 0; i < n; i++) {
    const r = (k: number) => hash(i, k, 995 + salt), x = r(1) * N, y = r(2) * N, l = len * (0.7 + r(3) * 0.6), w = width * (0.7 + r(4) * 0.6);
    // 붓은 들판의 결을 따라 비스듬히 흐른다.
    const flow = -0.55 + (smoothNoise(x / 64, y / 64, 996, N / 64) - 0.5) * 1.8 + (r(5) - 0.5) * 0.5, color: Rgb = [96 + (r(6) - 0.4) * (salt === 3 ? 110 : 64), 128 + (r(7) - 0.5) * 150, 0];
    for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) if (x + ox > -40 && x + ox < N + 40 && y + oy > -40 && y + oy < N + 40) stroke(ctx, x + ox, y + oy, l, w, flow, color, i * 11 + salt, (r(8) - 0.5) * 6, 0.09);
  }
  const data = ctx.getImageData(0, 0, N, N).data;
  shade = new Uint8Array(N * N);
  ragged = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    shade[i] = clamp(Math.round(data[i * 4]! / 200 * (SHADES - 1)), 0, SHADES - 1);
    ragged[i] = (data[i * 4 + 1]! / 255 - 0.5) * 0.55;
  }
  table = new Uint32Array(STEPS * SHADES);
  for (let s = 0; s < STEPS; s++) for (let v = 0; v < SHADES; v++) {
    const a = s / (STEPS - 1) * 3, i = Math.min(2, Math.floor(a)), b = v / (SHADES - 1) * 4, j = Math.min(3, Math.floor(b));
    const [r, g, bl] = mix(mix(MEADOW_TONES[i]![j]!, MEADOW_TONES[i]![j + 1]!, b - j), mix(MEADOW_TONES[i + 1]![j]!, MEADOW_TONES[i + 1]![j + 1]!, b - j), a - i);
    table[s * SHADES + v] = ((255 << 24) | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
  }
}

let tile: HTMLCanvasElement | null = null, image: ImageData | null = null, last = '';

/** 타일 한 칸의 풀밭 그림. 같은 칸을 이어 부르면 다시 칠하지 않는다. 다음 호출 전까지만 쓴다. */
export function meadowTile(wx: number, wy: number): HTMLCanvasElement {
  if (!shade) prepare();
  if (!tile) { tile = document.createElement('canvas'); tile.width = tile.height = T; image = tile.getContext('2d')!.createImageData(T, T); }
  const key = `${wx},${wy}`;
  if (key === last) return tile;
  last = key;
  const N = MEADOW_SHEET, ox = (((wx % 8) + 8) % 8) * T, oy = (((wy % 8) + 8) % 8) * T, out = new Uint32Array(image!.data.buffer);
  // 색은 천천히 바뀌므로 네 구석에서만 구해 잇는다. 이웃 칸과 구석을 나눠 가져 이음매가 없다.
  const a = meadowTone(wx, wy), b = meadowTone(wx + 1, wy), c = meadowTone(wx, wy + 1), d = meadowTone(wx + 1, wy + 1);
  for (let y = 0; y < T; y += DOT) for (let x = 0; x < T; x += DOT) {
    const u = x / T, v = y / T, at = (oy + y) * N + ox + x;
    const tone = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v + ragged![at]!;
    // 풀빛이 바뀌는 경계는 도트를 엇갈려 찍어 잇는다.
    const mixed = clamp(Math.round(clamp(tone, 0, 1) * (STEPS - 1) + ((x + y) / DOT & 1 ? 0.12 : -0.12)), 0, STEPS - 1);
    const color = table![mixed * SHADES + shade![at]!]!;
    for (let j = 0; j < DOT; j++) out.fill(color, (y + j) * T + x, (y + j) * T + x + DOT);
  }
  tile.getContext('2d')!.putImageData(image!, 0, 0);
  return tile;
}
