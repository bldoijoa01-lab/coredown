import { GroundType } from '../../core';
import { ART, Brush, ROCK_LINK, TILE_PX, clamp, groundShadow, hash, mix, ramp, rgb, smoothNoise, type Rgb } from './pixelRefine';

/** 땅·나무·바위. 좌표는 촘촘한 도트(타일 한 칸 = 32)이고, 그림자만 16칸 기준이다. */
const T = TILE_PX * ART;
/** 땅 무늬는 8×8칸이 한 장이고 가장자리가 이어진다. 타일마다 끊기지 않고 되풀이도 눈에 덜 띈다. */
const SHEET_TILES = 8;
const SHEET = T * SHEET_TILES;

/** 이어지는 돌판 무늬: [가장 가까운 돌의 번호, 틈까지의 거리]. */
function cells(x: number, y: number, size: number, salt: number, wrap: number): readonly [number, number] {
  const gx = Math.floor(x / size), gy = Math.floor(y / size);
  let d1 = 1e9, d2 = 1e9, id = 0;
  for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
    const wi = ((i % wrap) + wrap) % wrap, wj = ((j % wrap) + wrap) % wrap;
    const d = Math.hypot(x - (i + 0.15 + hash(wi, wj, salt) * 0.7) * size, y - (j + 0.15 + hash(wi, wj, salt + 1) * 0.7) * size);
    if (d < d1) { d2 = d1; d1 = d; id = wj * wrap + wi; } else if (d < d2) d2 = d;
  }
  return [id, d2 - d1];
}

/** 어두운 선, 그늘, 바탕, 밝은 면, 반짝임. */
const GROUND_TONES: Partial<Record<GroundType, readonly string[]>> = {
  [GroundType.Grass]: ['#6f8434', '#8a9c3f', '#9aa946', '#afb852', '#dcdb80'],
  [GroundType.Dirt]: ['#94694a', '#b98d62', '#c79c6e', '#d5ae7f', '#ebcfa2'],
  [GroundType.RockFloor]: ['#6d6a72', '#8a8789', '#9a9795', '#aba8a3', '#cbc7bc'],
  [GroundType.VolcanicFloor]: ['#3a2a2c', '#53403f', '#604a47', '#705752', '#94766a'],
  [GroundType.Lava]: ['#e8481c', '#ff6f1e', '#ff8a24', '#ffb43a', '#fff0a0'],
};

/** 수채화 같은 땅: 햇빛에 바랜 색이 옅게 번지고, 드문드문 손으로 그린 듯한 무늬를 얹는다. */
function paintGround(ground: GroundType): HTMLCanvasElement {
  const b = new Brush(SHEET, SHEET), c = GROUND_TONES[ground]!.map(rgb), salt = 300 + ground * 20;
  const at = (x: number, y: number, color: Rgb, alpha = 1) => b.dot(((x % SHEET) + SHEET) % SHEET, ((y % SHEET) + SHEET) % SHEET, color, alpha);
  const slab = ground === GroundType.RockFloor || ground === GroundType.VolcanicFloor;
  for (let y = 0; y < SHEET; y++) for (let x = 0; x < SHEET; x++) {
    const wide = smoothNoise(x / 32, y / 32, salt, SHEET / 32), small = smoothNoise(x / 8, y / 8, salt + 3, SHEET / 8);
    if (slab) {
      const [id, gap] = cells(x + small * 6, y + wide * 8, 64, salt + 7, SHEET / 64);
      if (gap < 2.4 && small > 0.34) { const hot = ground === GroundType.VolcanicFloor && wide > 0.56; b.dot(x, y, hot ? rgb(gap < 1.2 ? '#ffb43a' : '#f0561e') : mix(c[0]!, c[1]!, 0.35)); continue; }
      b.dot(x, y, gap < 5 && small > 0.4 ? c[3]! : hash(id, 3, salt) > 0.55 ? mix(c[2]!, c[3]!, 0.45) : c[2]!);
    } else if (ground === GroundType.Lava) {
      const [, gap] = cells(x + small * 10, y + wide * 12, 32, salt + 7, SHEET / 32);
      b.dot(x, y, c[gap < 2 ? 4 : gap < 4.5 ? 3 : gap < 11 ? 2 : 1]!);
    } else {
      const v = wide * 0.72 + small * 0.28;
      // 붓으로 겹쳐 칠한 듯 옅은 단계로 번진다.
      const wash = clamp(Math.round((v - 0.48) * 14 + (smoothNoise(x / 3, y / 8, salt + 9, 0) - 0.5) * 1.6), -3, 3) / 3;
      b.dot(x, y, wash < 0 ? mix(c[2]!, c[1]!, -wash * 0.7) : mix(c[2]!, c[3]!, wash));
    }
  }
  const spots = SHEET_TILES * SHEET_TILES;
  if (ground === GroundType.Grass) {
    // 세 갈래 풀 무늬: 진한 잎에 밝은 끝.
    for (let i = 0; i < spots * 1.6; i++) {
      const x = Math.floor(hash(i, 1, salt) * SHEET), y = Math.floor(hash(i, 2, salt) * SHEET), big = hash(i, 3, salt) > 0.5;
      for (const [d, h] of big ? [[-4, 4], [0, 6], [4, 4]] as const : [[-2, 3], [2, 4]] as const) for (let j = 0; j < h; j++) {
        const bend = Math.round(d * 0.35 * (j / h) * (j / h) * 2);
        at(x + d + bend, y - j, j === h - 1 ? c[4]! : c[1]!); at(x + d + bend + 1, y - j, c[0]!, 0.4);
      }
    }
    for (let i = 0; i < spots * 0.25; i++) {
      const x = Math.floor(hash(i, 11, salt) * SHEET), y = Math.floor(hash(i, 12, salt) * SHEET), petal = rgb(hash(i, 13, salt) > 0.4 ? '#ffffff' : '#ffe45e');
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]] as const) at(x + dx, y + dy, petal);
      at(x, y, rgb('#ffb52e')); at(x, y + 2, c[0]!); at(x + 1, y + 2, c[1]!);
    }
  } else if (ground !== GroundType.Lava) {
    // 둥근 조약돌: 밝은 윗면과 진한 아래 선.
    for (let i = 0; i < spots * (ground === GroundType.Dirt ? 0.9 : 0.4); i++) {
      const x = Math.floor(hash(i, 21, salt) * SHEET), y = Math.floor(hash(i, 22, salt) * SHEET), w = 3 + Math.floor(hash(i, 23, salt) * 4);
      for (let k = 0; k < w; k++) { if (k && k < w - 1) at(x + k, y - 1, c[4]!); at(x + k, y, k < w / 2 ? c[4]! : c[3]!); at(x + k, y + 1, c[3]!); at(x + k + 1, y + 2, c[1]!); if (k && k < w - 1) at(x + k, y + 2, c[0]!); }
    }
    if (ground === GroundType.Dirt) for (let i = 0; i < spots * 0.6; i++) {
      const x = Math.floor(hash(i, 31, salt) * SHEET), y = Math.floor(hash(i, 32, salt) * SHEET);
      for (let k = 0; k < 8; k++) at(x + k, y + (k > 1 && k < 6 ? 1 : 0), c[1]!);
    }
  }
  return b.done();
}

function paintVent(): HTMLCanvasElement {
  const b = new Brush(T, T), floor = GROUND_TONES[GroundType.VolcanicFloor]!.map(rgb), hot = ['#5a1e12', '#a83619', '#ff7a22', '#ffb53c', '#fff2a0'].map(rgb);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot(x - 15.5, (y - 15.5) * 1.15) + (smoothNoise(x / 4, y / 4, 611) - 0.5) * 5;
    b.dot(x, y, d < 3.5 ? hot[4]! : d < 5.5 ? hot[3]! : d < 7.5 ? hot[2]! : d < 9 ? hot[1]! : d < 10.4 ? hot[0]! : d < 12 ? floor[4]! : floor[2]!);
  }
  return b.done();
}

const sheets = new Map<GroundType, HTMLCanvasElement>();
function sheetOf(ground: GroundType): HTMLCanvasElement {
  const kind = ground === GroundType.GeothermalVent || GROUND_TONES[ground] ? ground : GroundType.Grass;
  let sheet = sheets.get(kind);
  if (!sheet) sheets.set(kind, sheet = kind === GroundType.GeothermalVent ? paintVent() : paintGround(kind));
  return sheet;
}

/** 타일 (wx, wy)의 땅 무늬에서 (x, y)부터 w×h 도트를 캔버스의 (dx, dy)에 옮긴다. */
export function drawGround(ctx: CanvasRenderingContext2D, ground: GroundType, wx: number, wy: number, x: number, y: number, w: number, h: number, dx: number, dy: number): void {
  const sheet = sheetOf(ground);
  const tiles = sheet.width / T;
  ctx.drawImage(sheet, (((wx % tiles) + tiles) % tiles) * T + x, (((wy % tiles) + tiles) % tiles) * T + y, w, h, dx, dy, w, h);
}

function trunk(b: Brush, x: number, top: number, w: number, bottom: number, color: string): void {
  const t = ramp(color);
  for (let y = top; y < bottom; y++) for (let i = 0; i < w; i++) b.dot(x + i, y, i < 2 ? t[3]! : i >= w - 3 ? t[1]! : t[2]!);
  for (const [d, len] of [[-3, 3], [w - 1, 4]] as const) for (let k = 0; k < len; k++) b.rect(x + d + (d < 0 ? len - 1 - k : k), bottom - 3 + k, 2, 2, d < 0 ? t[3]! : t[1]!);
  b.rect(x + 3, top + Math.floor((bottom - top) * 0.6), 2, 3, t[0]!);
}

export function finePine(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#2b4a3a', '#406a48', '#5a8450', '#85a55a', '#c6d384'].map(rgb);
  trunk(b, 20, 40, 8, 51, '#8a5630');
  // 아래층부터 쌓는다. 층마다 둥근 물결 치마가 늘어지고 그 밑에 그늘이 진다.
  for (const [top, h, half] of [[24, 20, 19], [14, 18, 15.5], [4, 17, 11]] as const) for (let x = -20; x <= 20; x++) {
    const a = Math.abs(x + 0.5) / half;
    if (a > 1) continue;
    const start = top + Math.floor(a * (h - 5)), scallop = Math.round(Math.abs(Math.sin((x + 0.5) * Math.PI / 8)) * 3);
    const end = top + h - 4 + scallop + Math.round(a * 1.5);
    for (let y = start; y <= end; y++) {
      const deep = (y - start) / Math.max(1, end - start) + (x > 0 ? x / half * 0.35 : 0);
      b.dot(24 + x, y, leaf[end - y < 1 ? 0 : deep > 0.72 ? 1 : y - start < 2 && x < 2 ? 4 : deep < 0.3 && x < half * 0.3 ? 3 : 2]!);
    }
  }
  b.dot(23, 3, leaf[4]!); b.dot(24, 3, leaf[3]!); b.dot(23, 2, leaf[4]!);
  return groundShadow(b.done('#3a4824'), 12, 25, 8, 2.4, 0.4);
}

/** 뭉게구름처럼 잎 뭉치를 겹쳐 쌓는다. 뭉치마다 물결 가장자리와 아래 그늘이 또렷하다. */
function crown(b: Brush, blobs: ReadonlyArray<readonly [number, number, number]>, leaf: readonly Rgb[], salt: number): void {
  blobs.forEach(([cx, cy, r], i) => {
    const lobes = Math.max(7, Math.round(r * 0.95)), turn = hash(i, salt, 3) * 6;
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
      const nx = (x + 0.5 - cx) / r, ny = (y + 0.5 - cy) / r, d = Math.hypot(nx, ny);
      const rim = 0.93 + Math.abs(Math.sin(Math.atan2(ny, nx) * lobes / 2 + turn)) * 0.12;
      if (d > rim) continue;
      const lit = -nx * 0.55 - ny * 0.85 + (Math.abs(Math.sin((nx * 1.7 + turn) * 3)) - 0.5) * 0.22;
      b.dot(x, y, leaf[d > rim - 1.2 / r && ny > -0.1 ? 0 : lit < -0.42 ? 1 : lit < 0.3 ? 2 : lit < 0.72 || d > 0.86 ? 3 : 4]!);
    }
  });
}

export function fineBroadleaf(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#435f2c', '#5f8036', '#829f40', '#adc050', '#e4e584'].map(rgb);
  trunk(b, 20, 34, 8, 51, '#9a6236');
  b.line(23, 38, 15, 30, rgb('#5c381f'), 2); b.line(25, 38, 33, 31, rgb('#4a2b17'), 2);
  crown(b, [[24, 27, 13], [13, 25, 9], [35, 25, 9], [31, 16, 9], [16, 16, 9.5], [23, 11, 9]], leaf, 40);
  for (const [x, y] of [[13, 21], [30, 14], [24, 25], [36, 27], [19, 31]] as const) { b.ball(x + 1, y + 1, 2.4, 2.4, ramp('#d8503a'), 0); b.dot(x, y, rgb('#fff0d0')); }
  return groundShadow(b.done('#3a4824'), 12, 25, 8.5, 2.5, 0.4);
}

export function fineGlowTree(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#0f5a74', '#178ba0', '#26bcc4', '#66ecdf', '#d8fff4'].map(rgb);
  trunk(b, 20, 34, 8, 51, '#365c68');
  crown(b, [[24, 26, 13], [14, 23, 9], [34, 23, 9], [29, 14, 9.5], [18, 14, 9.5]], leaf, 60);
  for (const [x, y, h] of [[10, 31, 5], [16, 36, 6], [31, 36, 7], [38, 30, 5]] as const) { b.rect(x, y, 1, h, leaf[2]!); b.rect(x - 1, y + h, 3, 3, leaf[4]!); b.dot(x + 1, y + h + 2, leaf[3]!); }
  for (const y of [38, 43, 47]) b.dot(22, y, leaf[3]!);
  return groundShadow(b.done('#0a1c28'), 12, 25, 8, 2.4, 0.36);
}

/** 위가 뾰족한 결정 기둥. 왼쪽 면은 밝고 오른쪽 면은 어둡다. */
function crystal(b: Brush, cx: number, base: number, w: number, h: number, tones: readonly Rgb[], lean = 0): void {
  const tip = Math.round(w * 0.9);
  for (let j = 0; j < h; j++) {
    const half = Math.max(0.5, Math.min(w / 2, (j + 1) / tip * w / 2)), mid = cx + lean * (1 - j / h);
    for (let x = Math.round(mid - half); x < Math.round(mid + half); x++) {
      const side = (x + 0.5 - mid) / (w / 2);
      const tone = side < -0.62 ? 4 : side < -0.1 ? 3 : side < 0.3 ? 2 : side < 0.72 ? 1 : 0;
      b.dot(x, base - h + j, tones[j > h - 3 ? Math.max(0, tone - 1) : tone]!);
    }
  }
  b.rect(cx + lean * 0.6 - w * 0.22, base - h * 0.72, 1, Math.max(2, h * 0.22), rgb('#ffffff'));
}

export function fineCrystalTree(): HTMLCanvasElement {
  const b = new Brush(44, 56), t = ramp('#8a4fe0');
  b.ball(22, 47, 14, 4.5, ramp('#4a3570'), 0.25);
  crystal(b, 33, 46, 8, 22, ramp('#6a3ab8'), 4); crystal(b, 11, 47, 8, 21, t, -4); crystal(b, 22, 49, 13, 45, t);
  crystal(b, 29, 50, 6, 13, t, 2); crystal(b, 15, 50, 5, 10, ramp('#b47cff'), -1);
  return groundShadow(b.done('#1c102e'), 11, 25, 8, 2.4, 0.36);
}

/** 이웃한 잎이 서로 겹치는 외계 풀. */
export function fineAlienGrass(variant: number): HTMLCanvasElement {
  const b = new Brush(32, 32), leaf = ['#4f7238', '#6c8f42', '#93b050', '#d2de80'].map(rgb), petal = ramp(variant ? '#ffd27a' : '#ff9ec8');
  for (let i = 0; i < 9; i++) {
    const n = hash(i, variant, 77), x0 = 11 + i * 1.3, lean = (i - 4) * 2.5 + (n - 0.5) * 3, h = 12 + n * 9 - Math.abs(i - 4) * 1.4;
    for (let j = 0; j < h; j++) { const t = j / h, x = x0 + lean * t * t; b.dot(x, 28 - j, leaf[clamp(Math.floor(t * 3 + (i % 2)), 0, 3)]!); if (t < 0.6) b.dot(x + 1, 28 - j, leaf[clamp(Math.floor(t * 3), 0, 3)]!); }
    if (i % 3 === 1) { const x = Math.round(x0 + lean), y = Math.round(28 - h); b.rect(x - 1, y, 3, 1, petal[2]!); b.rect(x, y - 1, 1, 3, petal[3]!); b.dot(x, y, petal[4]!); }
  }
  return groundShadow(b.done('#3a4824'), 8, 14, 4.5, 1.3, 0.26);
}

export function fineBerryBush(): HTMLCanvasElement {
  const b = new Brush(32, 36);
  crown(b, [[16, 25, 9], [9, 25, 7], [23, 25, 7], [20, 18, 7], [11, 18, 7]], ['#3f5c30', '#567a38', '#769742', '#a3b954', '#dadf88'].map(rgb), 80);
  for (const [x, y] of [[8, 18], [16, 14], [22, 19], [13, 24], [24, 27], [6, 26], [18, 29]] as const) { b.ball(x + 1, y + 1, 2.3, 2.3, ramp('#e0456f'), 0); b.dot(x, y, rgb('#ffe3ea')); b.dot(x + 1, y - 2, rgb('#17462f')); }
  return groundShadow(b.done('#3a4824'), 8, 16.4, 7, 1.5, 0.36);
}

/** 풀포기 그림의 수. 앞의 것은 풀, 뒤의 것은 꽃이 섞인 덤불이다. */
export const TUFTS = 6, SHRUBS = 5;
const BLOSSOMS = ['#9a86cc', '#7f9fd8', '#f6f1e2', '#e8c458', '#d98a92'];

/** 빈 풀밭에 흩어지는 풀포기와 꽃덤불. 캘 수 있는 풀보다 작다. */
export function fineTuft(variant: number): HTMLCanvasElement {
  const shrub = variant >= TUFTS;
  const b = new Brush(shrub ? 40 : 28, shrub ? 26 : 20), leaf = ['#768a36', '#8a9d3e', '#a4b24a', '#c8ca60', '#f0e99a'].map(rgb);
  const n = shrub ? 15 : 6 + variant % 4, mid = b.w / 2, floor = b.h - 2;
  // 덤불은 잎 뭉치 위로 풀잎과 꽃대가 솟는다.
  if (shrub) crown(b, [[mid - 8, floor - 5, 6], [mid + 8, floor - 5, 6], [mid, floor - 7, 7.5]], leaf, 100 + variant);
  for (let i = 0; i < n; i++) {
    const k = hash(i, variant, 91), at = i - (n - 1) / 2, x0 = mid + at * (shrub ? 1.9 : 1.7), lean = at * (shrub ? 0.7 : 1.5) + (k - 0.5) * 4, h = 7 + hash(i, variant, 92) * 9 + (shrub ? 4 - Math.abs(at) * 0.6 : 0);
    for (let j = 0; j < h; j++) {
      const t = j / h, x = x0 + lean * t * t;
      b.dot(x, floor - j, leaf[clamp(Math.floor(t * 4 + k * 1.2), 0, 4)]!); if (t < 0.45) b.dot(x + 1, floor - j, leaf[clamp(Math.floor(t * 3), 0, 2)]!);
    }
    const x = Math.round(x0 + lean), y = Math.round(floor - h);
    if (variant === 5 && i % 2) for (let j = 0; j < 4; j++) b.rect(x, y + j, 1 + (j & 1), 1, j ? '#c9b46a' : '#efe0a0');
    if (shrub && i % 2 === 0) { const p = ramp(BLOSSOMS[(variant - TUFTS) % BLOSSOMS.length]!); b.rect(x - 1, y, 3, 2, p[2]!); b.rect(x, y - 1, 2, 1, p[3]!); b.dot(x - 1, y + 1, p[1]!); b.dot(x, y, p[4]!); }
  }
  return b.done();
}

const STONE = ['#57535e', '#716d76', '#8b8788', '#a5a19c', '#c1bcb1', '#e8e2d2'].map(rgb);
const EDGE = '#3a3640';

/**
 * 바위 한 칸(32×40). 윗면은 옆 바위와 이어진 돌덩이들이고, 아래가 트인 칸만 앞면 절벽이 보인다.
 * 그림의 위 32줄이 타일 한 칸이고 나머지는 아래 칸으로 드리운다.
 */
export function fineRock(mask: number, variant: number, ore?: readonly [string, string], lump?: readonly [string, string, string]): HTMLCanvasElement {
  const L = ROCK_LINK, b = new Brush(32, 40);
  const n = !!(mask & L.N), e = !!(mask & L.E), s = !!(mask & L.S), w = !!(mask & L.W);
  const x0 = w ? 0 : 1, x1 = e ? 31 : 30, y0 = n ? 0 : 1, y1 = s ? 39 : 37, lip = s ? 99 : 23;
  const wave = (k: number, side: number) => Math.round(smoothNoise(k / 5, side, 520 + variant, 0) * 2.4);
  const inside = (x: number, y: number): boolean => {
    if (y < y0 || y > y1) return false;
    const l = w ? x : x - x0 - wave(y, 1), r = e ? 31 - x : x1 - x - wave(y, 2), t = n ? y : y - y0 - wave(x, 3), d = s ? 39 - y : y1 - y;
    if (l < 0 || r < 0 || t < 0) return false;
    const round = 6 + (variant & 1) * 2, corner = (a: number, c: number, q: number) => a < q && c < q && Math.hypot(q - a, q - c) > q + 0.4;
    if (!n && !w && corner(l, t, round)) return false;
    if (!n && !e && corner(r, t, round + 1)) return false;
    if (!s && !w && corner(l, d, 4)) return false;
    return s || e || !corner(r, d, 4);
  };
  // 트인 쪽에서 안으로 들어갈수록 어두워져, 큰 바위산은 속이 찬 덩어리로 보인다.
  const depth = (x: number, y: number): number => {
    let d = 99;
    if (!n) d = Math.min(d, y); if (!e) d = Math.min(d, 31 - x); if (!s) d = Math.min(d, 23 - y); if (!w) d = Math.min(d, x);
    if (!(mask & L.NE)) d = Math.min(d, Math.hypot(31 - x, y)); if (!(mask & L.SE)) d = Math.min(d, Math.hypot(31 - x, 31 - y));
    if (!(mask & L.SW)) d = Math.min(d, Math.hypot(x, 31 - y)); if (!(mask & L.NW)) d = Math.min(d, Math.hypot(x, y));
    return d;
  };
  // 돌덩이의 자리는 타일 가장자리에서 모두 같아야 이웃 칸과 이어진다. 안쪽 돌만 변형마다 다르다.
  const stone = (x: number, y: number): readonly [number, number, number, number] => {
    const S = 16, gx = Math.floor(x / S), gy = Math.floor(y / S);
    let d1 = 1e9, d2 = 1e9, id = 0, cx = 0, cy = 0;
    for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const wi = ((i % 2) + 2) % 2, wj = ((j % 2) + 2) % 2, k = 700;
      const px = (i + 0.2 + hash(wi, wj, k) * 0.6) * S, py = (j + 0.2 + hash(wi, wj, k + 9) * 0.6) * S, d = Math.hypot(x - px, (y - py) * 1.15);
      if (d < d1) { d2 = d1; d1 = d; id = wj * 2 + wi; cx = px; cy = py; } else if (d < d2) d2 = d;
    }
    return [id, d2 - d1, x - cx, y - cy];
  };
  for (let y = 0; y < 40; y++) for (let x = 0; x < 32; x++) {
    if (!inside(x, y)) continue;
    if (y >= lip) {
      // 앞면: 밝은 턱 아래로 둥근 돌기둥이 늘어선다.
      const col = (x + variant * 4 + 32) % 11;
      b.dot(x, y, STONE[y < lip + 2 ? 5 : col === 0 ? 0 : y > 34 ? 1 : col < 4 ? 3 : col > 8 ? 1 : 2]!);
      continue;
    }
    // 윗면: 큼직한 돌덩이마다 빛·바탕·그늘이 한 번씩만 바뀐다.
    const [id, gap, dx, dy] = stone(x, y), d = depth(x, y), shade = d < 12 ? 0 : d < 24 ? 1 : 2;
    const lit = -(dx * 0.6 + dy) + (hash(id, 1, 5) - 0.5) * 2;
    b.dot(x, y, STONE[clamp((gap < 1.6 ? 1 : lit > 3.2 ? 4 : lit < -4 ? 2 : 3) - shade, 0, 5)]!);
  }
  // 빛은 위에서 온다: 드러난 윗변은 밝다.
  if (!n) for (let x = 0; x < 32; x++) for (let y = 0; y < 14; y++) if (inside(x, y)) { b.dot(x, y, STONE[5]!); if (inside(x, y + 1)) b.dot(x, y + 1, STONE[4]!); break; }
  if (!w) for (let y = 4; y < Math.min(lip, 40); y++) for (let x = 0; x < 9; x++) if (inside(x, y)) { b.dot(x, y, STONE[4]!, 0.7); break; }
  // 이끼는 윗변이 드러난 곳에 군데군데 끼고 틈으로 흘러내린다.
  if (!n && variant !== 2) {
    const moss = ['#6f8636', '#94a746', '#c3cc66'].map(rgb), from = 5 + Math.floor(hash(variant, 7, 503) * 10);
    for (let x = from; x < from + 11; x++) {
      let top = 0; while (top < 14 && !inside(x, top)) top++;
      const drip = 2 + Math.floor(hash(x, variant, 504) * 4.5);
      for (let k = 0; k < drip; k++) if (inside(x, top + k)) b.dot(x, top + k, moss[k === 0 ? 2 : k === drip - 1 ? 0 : 1]!);
    }
  }
  if (ore) {
    const t = [mix(rgb(ore[0]), [18, 20, 52], 0.5), mix(rgb(ore[0]), [18, 20, 52], 0.2), rgb(ore[0]), mix(rgb(ore[0]), rgb(ore[1]), 0.5), rgb(ore[1])];
    const spots: ReadonlyArray<readonly [number, number, number]> = variant & 1 ? [[8, 9, 3.4], [21, 11, 4], [12, 18, 2.7], [24, 29, 3], [9, 31, 2.7]] : [[10, 14, 3.9], [21, 8, 3.3], [23, 18, 3.2], [13, 30, 3.4], [25, 32, 2.2]];
    for (const [ox, oy, r] of spots) {
      b.ball(ox, oy + 0.6, r + 1.5, r + 1.1, [STONE[0]!, STONE[0]!, rgb('#232935')], 0.2);
      // 각진 결정 알갱이: 면마다 밝기가 다르다.
      for (let y = Math.floor(oy - r); y <= oy + r; y++) for (let x = Math.floor(ox - r); x <= ox + r; x++) {
        const ax = x + 0.5 - ox, ay = y + 0.5 - oy;
        if (Math.abs(ax) + Math.abs(ay) * 0.9 > r * 1.15 || Math.abs(ax) > r * 0.85) continue;
        b.dot(x, y, t[ay < -r * 0.35 ? (ax < r * 0.2 ? 4 : 3) : ax < -r * 0.25 ? 3 : ax < r * 0.35 ? 2 : ay > r * 0.4 ? 0 : 1]!);
      }
      b.dot(ox - r * 0.4, oy - r * 0.45, rgb('#ffffff'));
    }
  }
  if (n && e && !(mask & L.NE)) b.rect(30, 0, 2, 2, EDGE);
  if (n && w && !(mask & L.NW)) b.rect(0, 0, 2, 2, EDGE);
  if (lump) {
    const t = [mix(rgb(lump[0]), [18, 20, 52], 0.45), rgb(lump[0]), mix(rgb(lump[0]), rgb(lump[1]), 0.6), rgb(lump[1]), rgb(lump[2])], k = (variant & 1) * 2;
    const spires: ReadonlyArray<readonly [number, number, number, number, number]> = [[8 + k, 26, 7, 14, -2], [24 - k, 28, 8, 17, 2], [15 + k, 31, 10, 25, 0], [21, 33, 6, 10, 2]];
    for (const [x, base, sw, h, lean] of spires) {
      b.ball(x + 0.5, base, sw * 0.75, 2.4, [rgb(EDGE)], 0);
      crystal(b, x - 1, base, sw, h, [rgb(EDGE), rgb(EDGE), rgb(EDGE), rgb(EDGE), rgb(EDGE)], lean); crystal(b, x + 1, base, sw, h, [rgb(EDGE), rgb(EDGE), rgb(EDGE), rgb(EDGE), rgb(EDGE)], lean);
      crystal(b, x, base, sw, h, t, lean);
    }
  }
  return b.done(EDGE);
}
