import { ART, TILE_PX, clamp, hash, mix, rgb, smoothNoise, type Rgb } from './pixelRefine';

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

export const FLOWERS: ReadonlyArray<readonly [petal: string, light: string, heart: string]> = [
  ['#4f74e6', '#86a6ff', '#dfe8ff'], ['#d8402f', '#ff7a5c', '#4a1420'], ['#f0ead2', '#ffffff', '#e8b83c'],
];

/** 그 자리에 피는 꽃의 종류. 무리마다 파랑과 빨강이 섞이고 흰 꽃이 드물게 낀다. */
export const flowerKind = (red: number, pick: number, rare: number): number => (rare < 0.05 ? 2 : pick < red ? 1 : 0);

const STEPS = 28, SHADES = 16;
let shade: Uint8Array | null = null, ragged: Float32Array | null = null, table: Uint32Array | null = null;

function prepare(): void {
  const N = MEADOW_SHEET, level = new Float32Array(N * N);
  ragged = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    level[y * N + x] = 0.3 + smoothNoise(x / 16, y / 16, 991, N / 16) * 0.22;
    ragged[y * N + x] = (smoothNoise(x / 8, y / 8, 993, N / 8) * 0.6 + smoothNoise(x / 2, y / 4, 994, N / 2) * 0.4 - 0.5) * 0.26;
  }
  // 위에서 아래로 짧은 붓 자국을 겹쳐, 앞의 풀이 뒤의 풀을 가린다.
  const strokes = 64 * 62;
  for (let i = 0; i < strokes; i++) {
    const y0 = Math.floor((i / strokes) * N + hash(i, 1, 995) * 10), x0 = Math.floor(hash(i, 2, 995) * N);
    const h = 5 + hash(i, 3, 995) * 7, lean = (hash(i, 4, 995) - 0.4) * 6, tone = (hash(i, 5, 995) - 0.5) * 0.34, wide = hash(i, 6, 995) > 0.55 ? 2 : 1;
    for (let j = 0; j < h; j++) {
      const t = j / h, x = Math.round(x0 + lean * t * t), y = y0 - j;
      for (let k = 0; k < (t < 0.7 ? wide : 1); k++) level[(((y % N) + N) % N) * N + ((((x + k) % N) + N) % N)] = 0.24 + t * 0.42 + tone;
    }
  }
  shade = Uint8Array.from(level, (v) => clamp(Math.round(v * (SHADES - 1)), 0, SHADES - 1));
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
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const u = x / T, v = y / T, at = (oy + y) * N + ox + x;
    const tone = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v + ragged![at]!;
    out[y * T + x] = table![Math.round(clamp(tone, 0, 1) * (STEPS - 1)) * SHADES + shade![at]!]!;
  }
  tile.getContext('2d')!.putImageData(image!, 0, 0);
  return tile;
}
