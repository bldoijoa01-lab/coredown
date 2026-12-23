import { GroundType } from '../../core';
import { ART, Brush, ROCK_LINK, TILE_PX, clamp, groundShadow, hash, mix, ramp, rgb, smoothNoise, type Rgb } from './pixelRefine';
import { FLOWERS, MEADOW_TONES, meadowTile } from './meadow';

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
  [GroundType.Dirt]: ['#8f6a48', '#b48a5c', '#c29a69', '#d0ac7b', '#e6cb9c'],
  [GroundType.RockFloor]: ['#6d6a72', '#8a8789', '#9a9795', '#aba8a3', '#cbc7bc'],
  [GroundType.VolcanicFloor]: ['#3a2a2c', '#53403f', '#604a47', '#705752', '#94766a'],
  [GroundType.Lava]: ['#e8481c', '#ff6f1e', '#ff8a24', '#ffb43a', '#fff0a0'],
};

/** 풀밭이 아닌 땅(풀밭은 `meadow.ts`): 햇빛에 바랜 색이 옅게 번지고, 드문드문 손으로 그린 듯한 무늬를 얹는다. */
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
      // 물감을 겹쳐 칠한 듯 몇 단계로 나뉜다.
      const wash = clamp(Math.round((v - 0.48) * 9), -2, 2) / 2;
      b.dot(x, y, wash < 0 ? mix(c[2]!, c[1]!, -wash * 0.7) : mix(c[2]!, c[3]!, wash));
    }
  }
  const spots = SHEET_TILES * SHEET_TILES;
  if (ground !== GroundType.Lava) {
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
  const kind = ground === GroundType.GeothermalVent || GROUND_TONES[ground] ? ground : GroundType.Dirt;
  let sheet = sheets.get(kind);
  if (!sheet) sheets.set(kind, sheet = kind === GroundType.GeothermalVent ? paintVent() : paintGround(kind));
  return sheet;
}

/** 타일 (wx, wy)의 땅 무늬에서 (x, y)부터 w×h 도트를 캔버스의 (dx, dy)에 옮긴다. */
export function drawGround(ctx: CanvasRenderingContext2D, ground: GroundType, wx: number, wy: number, x: number, y: number, w: number, h: number, dx: number, dy: number): void {
  if (ground === GroundType.Grass) { ctx.drawImage(meadowTile(wx, wy), x, y, w, h, dx, dy, w, h); return; }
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

/** 짧은 붓질로 잎을 겹쳐 쌓는다. 테두리 선 없이 짙은 밑칠과 밝은 붓 자국만으로 덩어리를 나눈다. */
function foliage(b: Brush, blobs: ReadonlyArray<readonly [number, number, number]>, leaf: readonly Rgb[], salt: number, flat = 1): void {
  const top = Math.min(...blobs.map(([, cy, r]) => cy - r * flat)), bottom = Math.max(...blobs.map(([, cy, r]) => cy + r * flat));
  // 짙은 밑칠. 가장자리는 잎처럼 들쭉날쭉하다.
  for (const [cx, cy, r] of blobs) for (let y = Math.floor(cy - r * flat); y <= cy + r * flat; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    if (Math.hypot((x + 0.5 - cx) / r, (y + 0.5 - cy) / (r * flat)) < 0.8 + hash(x >> 1, y >> 1, salt) * 0.24) b.dot(x, y, leaf[0]!);
  }
  blobs.forEach(([cx, cy, r], k) => {
    const n = Math.round(r * r * flat * 0.85);
    for (let i = 0; i < n; i++) {
      const a = hash(i, k, salt + 1) * Math.PI * 2, d = Math.sqrt(hash(i, k, salt + 2)) * 0.98, nx = Math.cos(a) * d, ny = Math.sin(a) * d;
      const x = cx + nx * r, y = cy + ny * r * flat, tall = 1 - (y - top) / (bottom - top);
      const lit = -nx * 0.34 - ny * 0.6 + tall * 0.75 - 0.12 + (hash(i, k, salt + 3) - 0.5) * 0.7;
      const tone = leaf[clamp(Math.floor(lit * 3 + 1.4), 0, 4)]!, w = 2 + Math.floor(hash(i, k, salt + 4) * 2);
      b.rect(x, y, w, 1, tone); b.dot(x + (nx < 0 ? 0 : w - 1), y + 1, tone); if (w > 2) b.dot(x + 1, y - 1, tone);
    }
  });
}

export function finePine(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#0f4640', '#195c4a', '#2a7751', '#4c9759', '#8fc06a'].map(rgb);
  trunk(b, 21, 41, 6, 51, '#6f4c34');
  // 아래층부터 늘어진 가지를 붓질로 겹친다.
  for (const [top, h, half] of [[25, 20, 18], [15, 18, 14.5], [4, 18, 10]] as const) {
    for (let y = top; y < top + h; y++) {
      const wide = half * Math.pow((y - top + 1) / h, 0.8);
      for (let x = -Math.ceil(wide); x <= wide; x++) if (Math.abs(x) < wide - hash(x >> 1, y >> 1, 21) * 3) b.dot(24 + x, y, leaf[0]!);
    }
    for (let i = 0; i < half * h * 0.9; i++) {
      const v = Math.sqrt(hash(i, top, 22)), u = hash(i, top, 23) * 2 - 1, x = 24 + u * half * Math.pow(v, 0.8), y = top + v * h;
      const lit = 0.62 - v * 0.62 - u * 0.32 + (hash(i, top, 24) - 0.5) * 0.55 + (top < 10 ? 0.12 : 0), tone = leaf[clamp(Math.floor(lit * 3.4 + 1.2), 0, 4)]!;
      for (let k = 0; k < 3; k++) b.dot(x + Math.sign(u) * k * 0.7, y + k * 0.8, tone);
    }
  }
  return groundShadow(b.done(), 12, 25, 8, 2.4, 0.34);
}

export function fineBroadleaf(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#1d5a40', '#2f7644', '#519148', '#84b14e', '#c6d870'].map(rgb);
  trunk(b, 21, 34, 6, 51, '#7a5638');
  b.line(23, 38, 15, 30, rgb('#4f3823'), 2); b.line(25, 38, 33, 31, rgb('#43301f'), 2);
  foliage(b, [[24, 27, 13], [13, 25, 10], [35, 25, 10], [31, 16, 10], [16, 16, 10], [23, 11, 9.5]], leaf, 40);
  for (const [x, y] of [[13, 21], [30, 14], [24, 25], [36, 27], [19, 31]] as const) { b.ball(x + 1, y + 1, 2.2, 2.2, ramp('#d8503a'), 0); b.dot(x, y, rgb('#ffd8b8')); }
  return groundShadow(b.done(), 12, 25, 8.5, 2.5, 0.34);
}

export function fineGlowTree(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#0c4a68', '#146a8a', '#2290ab', '#4fc4cc', '#b8f4ea'].map(rgb);
  trunk(b, 21, 34, 6, 51, '#365c68');
  foliage(b, [[24, 26, 13], [14, 23, 10], [34, 23, 10], [29, 14, 10], [18, 14, 10]], leaf, 60);
  for (const [x, y, h] of [[10, 31, 5], [16, 36, 6], [31, 36, 7], [38, 30, 5]] as const) { b.rect(x, y, 1, h, leaf[2]!); b.rect(x - 1, y + h, 3, 3, leaf[4]!); b.dot(x + 1, y + h + 2, leaf[3]!); }
  for (const y of [38, 43, 47]) b.dot(23, y, leaf[3]!);
  return groundShadow(b.done(), 12, 25, 8, 2.4, 0.34);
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

/** 이웃한 잎이 서로 겹치는 외계 풀. 캘 수 있으므로 꾸밈 풀보다 넓은 잎과 분홍 꽃으로 눈에 띈다. */
export function fineAlienGrass(variant: number): HTMLCanvasElement {
  const b = new Brush(32, 32), leaf = ['#1f6a4c', '#3d8a4c', '#77b050', '#d0e27c'].map(rgb), petal = ramp(variant ? '#ffc46a' : '#ff8fc0');
  for (let i = 0; i < 11; i++) {
    const n = hash(i, variant, 77), x0 = 10 + i * 1.2, lean = (i - 5) * 2.1 + (n - 0.5) * 3, h = 13 + n * 9 - Math.abs(i - 5) * 1.2;
    for (let j = 0; j < h; j++) { const t = j / h, x = x0 + lean * t * t; b.dot(x, 28 - j, leaf[clamp(Math.floor(t * 3 + (i % 2)), 0, 3)]!); if (t < 0.7) b.dot(x + 1, 28 - j, leaf[clamp(Math.floor(t * 3), 0, 3)]!); }
    if (i % 3 === 1) { const x = Math.round(x0 + lean), y = Math.round(28 - h); b.rect(x - 1, y - 1, 4, 3, petal[2]!); b.rect(x, y - 2, 2, 5, petal[2]!); b.rect(x - 1, y - 1, 2, 1, petal[3]!); b.rect(x, y, 2, 1, petal[4]!); }
  }
  return groundShadow(b.done(), 8, 14, 4.5, 1.3, 0.26);
}

export function fineBerryBush(): HTMLCanvasElement {
  const b = new Brush(32, 36);
  foliage(b, [[16, 25, 9], [9, 25, 7.5], [23, 25, 7.5], [20, 18, 7.5], [11, 18, 7.5]], ['#1a5a44', '#2c7648', '#4d954c', '#86b856', '#c8dc78'].map(rgb), 80);
  for (const [x, y] of [[8, 18], [16, 14], [22, 19], [13, 24], [24, 27], [6, 26], [18, 29]] as const) { b.ball(x + 1, y + 1, 2.3, 2.3, ramp('#e0456f'), 0); b.dot(x, y, rgb('#ffe3ea')); }
  return groundShadow(b.done(), 8, 16.4, 7, 1.5, 0.32);
}

/** 꾸밈 풀의 그림 번호: 풀포기(빛깔 넷 × 모양 셋), 옅은 키 큰 풀, 낮은 청록 덤불, 꽃 무리(종류마다 둘). */
export const TUFT = { grass: 0, reed: 12, shrub: 15, flower: 17, count: 17 + FLOWERS.length * 2 } as const;

/** 빈 풀밭을 덮는 풀과 꽃. 테두리 없이 붓 자국만으로 그려 땅에 스며든다. */
export function fineTuft(kind: number): HTMLCanvasElement {
  if (kind >= TUFT.flower) return flowerPatch(Math.floor((kind - TUFT.flower) / 2), kind);
  if (kind >= TUFT.shrub) {
    const b = new Brush(44, 24);
    foliage(b, [[13, 15, 8], [30, 15, 8.5], [22, 12, 9]], ['#0f4f48', '#176454', '#22785a', '#3b9164', '#6fb272'].map(rgb), 120 + kind, 0.75);
    return b.done();
  }
  const reed = kind >= TUFT.reed, b = new Brush(reed ? 36 : 32, reed ? 34 : 18), floor = b.h - 2;
  const leaf = reed ? ['#5f8a4c', '#8fa864', '#bcc489', '#dfdcb0', '#f6f0d2'].map(rgb) : MEADOW_TONES[Math.floor(kind / 3)]!, n = reed ? 11 : 15;
  for (let i = 0; i < n; i++) {
    const k = hash(i, kind, 91), at = (i / (n - 1) - 0.5) * 2, x0 = b.w / 2 + at * (reed ? 9 : 10) + (k - 0.5) * 3, lean = at * 2.4 + (k - 0.4) * 5;
    const h = (reed ? 16 + k * 14 : 6 + hash(i, kind, 92) * 8) * (1 - Math.abs(at) * 0.3), y0 = floor - Math.floor(hash(i, kind, 93) * 3);
    for (let j = 0; j < h; j++) {
      const t = j / h, x = x0 + lean * t * t;
      b.dot(x, y0 - j, leaf[clamp(Math.floor(t * 4 + k * 1.3), 0, 4)]!, t < 0.15 ? 0.6 : 1);
      // 키 큰 풀은 끝이 이삭처럼 도톰하다.
      if (reed ? t > 0.6 && t < 0.95 : t < 0.5) b.dot(x + 1, y0 - j, leaf[clamp(Math.floor(t * 4), 0, 4)]!);
    }
  }
  return b.done();
}

function flowerPatch(kind: number, salt: number): HTMLCanvasElement {
  const b = new Brush(44, 34), [petal, light, heart] = FLOWERS[kind]!.map(rgb) as [Rgb, Rgb, Rgb], leaf = MEADOW_TONES[1]!;
  const heads = Array.from({ length: 15 }, (_, i) => [4 + hash(i, salt, 94) * 35, 5 + hash(i, salt, 95) * 20] as const).sort((p, q) => p[1] - q[1]);
  heads.forEach(([hx, hy], i) => {
    const x = Math.floor(hx), y = Math.floor(hy), h = 5 + Math.floor(hash(i, salt, 96) * 4);
    for (let j = 1; j < h; j++) { b.dot(x, y + j, leaf[1]!); if (j === 3) { b.dot(x - 1, y + j, leaf[2]!); b.dot(x + 1, y + j - 1, leaf[3]!); } }
    // 네댓 장의 꽃잎. 위쪽 꽃잎이 볕을 받는다.
    const big = hash(i, salt, 97) > 0.25;
    b.rect(x - 1, y - 1, 3, 3, petal); b.rect(x - 1, y - 1, 2, 1, light);
    if (big) { b.rect(x - 2, y - 1, 2, 2, light); b.rect(x + 2, y - 1, 1, 3, petal); b.rect(x - 1, y - 2, 3, 1, light); b.rect(x - 1, y + 2, 3, 1, mix(petal, [20, 30, 80], 0.25)); }
    b.dot(x, y, heart); if (big) b.dot(x + 1, y, heart);
  });
  return b.done();
}

const STONE = ['#4d5a64', '#66747a', '#7f8d8d', '#99a59f', '#b6beb0', '#dadcc6'].map(rgb);
const EDGE = '#3d4c56';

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
    const moss = ['#2f7748', '#5c9c4a', '#a4c65c'].map(rgb), from = 5 + Math.floor(hash(variant, 7, 503) * 10);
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
