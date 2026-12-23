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

const GROUND_TONES: Partial<Record<GroundType, readonly string[]>> = {
  [GroundType.Grass]: ['#2a6636', '#33783f', '#3a8446', '#45954c', '#74bb5c'],
  [GroundType.Dirt]: ['#5a4229', '#6e4f33', '#7a5938', '#876543', '#a27d55'],
  [GroundType.RockFloor]: ['#383f4c', '#495161', '#525b6b', '#5b6576', '#758196'],
  [GroundType.VolcanicFloor]: ['#1e1517', '#2b1f20', '#342627', '#3e2d2c', '#543a35'],
  [GroundType.Lava]: ['#8f2410', '#d43c10', '#f0601a', '#ff9428', '#ffe07a'],
};

function paintGround(ground: GroundType): HTMLCanvasElement {
  const b = new Brush(SHEET, SHEET), c = GROUND_TONES[ground]!.map(rgb), salt = 300 + ground * 20;
  const at = (x: number, y: number, color: Rgb, alpha = 1) => b.dot(((x % SHEET) + SHEET) % SHEET, ((y % SHEET) + SHEET) % SHEET, color, alpha);
  for (let y = 0; y < SHEET; y++) for (let x = 0; x < SHEET; x++) {
    const wide = smoothNoise(x / 16, y / 16, salt, SHEET / 16), small = smoothNoise(x / 4, y / 4, salt + 3, SHEET / 4), grain = hash(x, y, salt + 5);
    if (ground === GroundType.RockFloor || ground === GroundType.VolcanicFloor) {
      const [id, gap] = cells(x + small * 5, y + wide * 7, 32, salt + 7, SHEET / 32), tone = hash(id, 3, salt);
      const crack = gap < 1.1 && small > 0.3;
      if (crack) { const hot = ground === GroundType.VolcanicFloor && wide > 0.64; b.dot(x, y, hot ? mix(rgb('#7a2a14'), rgb('#ff7a2a'), clamp((wide - 0.64) * 5, 0, 1)) : c[0]!); continue; }
      const v = (tone - 0.5) * 0.5 + (small - 0.5) * 0.9 + (gap < 2.4 ? 0.32 : 0) + (grain < 0.04 ? -0.7 : grain > 0.975 ? 0.8 : 0);
      b.dot(x, y, v < -0.4 ? c[1]! : v < 0.3 ? c[2]! : v < 0.75 ? c[3]! : mix(c[3]!, c[4]!, 0.6));
    } else if (ground === GroundType.Lava) {
      const [, gap] = cells(x + small * 8, y + wide * 10, 16, salt + 7, SHEET / 16);
      b.dot(x, y, c[gap < 1.4 ? 4 : gap < 3 ? 3 : gap < 6.5 + small * 3 ? 2 : wide > 0.66 ? 0 : 1]!);
    } else {
      const v = wide * 0.55 + small * 0.45 + (grain - 0.5) * 0.16;
      b.dot(x, y, v < 0.32 ? c[1]! : v < 0.6 ? c[2]! : c[3]!);
    }
  }
  const spots = SHEET_TILES * SHEET_TILES;
  if (ground === GroundType.Grass) {
    // 서너 가닥씩 모여 난 풀잎. 잎 끝은 밝고 밑동은 어둡다.
    for (let i = 0; i < spots * 7; i++) {
      const x = Math.floor(hash(i, 1, salt) * SHEET), y = Math.floor(hash(i, 2, salt) * SHEET), n = 1 + Math.floor(hash(i, 3, salt) * 3);
      for (let k = 0; k < n; k++) {
        const lean = k - (n >> 1), h = 3 + Math.floor(hash(i, k + 4, salt) * 3);
        for (let j = 0; j < h; j++) at(x + k * 2 + (j > h - 3 ? lean : 0), y - j, j === 0 ? c[0]! : j === h - 1 ? c[4]! : c[3]!, j === h - 1 ? 0.8 : 1);
      }
    }
    for (let i = 0; i < spots; i++) { const x = Math.floor(hash(i, 11, salt) * SHEET), y = Math.floor(hash(i, 12, salt) * SHEET); at(x, y, c[4]!); at(x + 1, y, c[3]!); at(x, y + 1, c[0]!); at(x + 2, y + 1, c[4]!); }
  } else if (ground !== GroundType.Lava) {
    // 자갈: 밝은 윗면과 아래 그림자.
    const each = ground === GroundType.Dirt ? 3 : 1;
    for (let i = 0; i < spots * each; i++) {
      const x = Math.floor(hash(i, 21, salt) * SHEET), y = Math.floor(hash(i, 22, salt) * SHEET), w = 2 + Math.floor(hash(i, 23, salt) * 3);
      for (let k = 0; k < w; k++) { at(x + k, y, c[4]!); if (w > 2) at(x + k, y + 1, c[3]!); at(x + k + 1, y + (w > 2 ? 2 : 1), c[0]!, 0.8); }
    }
    if (ground === GroundType.Dirt) for (let i = 0; i < spots; i++) {
      let x = Math.floor(hash(i, 31, salt) * SHEET); const y = Math.floor(hash(i, 32, salt) * SHEET);
      for (let k = 0; k < 7; k++) { at(x++, y + (hash(i, 33 + k, salt) > 0.6 ? 1 : 0), c[0]!, 0.6); }
    }
  }
  return b.done();
}

function paintVent(): HTMLCanvasElement {
  const b = new Brush(T, T), floor = GROUND_TONES[GroundType.VolcanicFloor]!.map(rgb), hot = ['#5a1e12', '#a83619', '#ff7a22', '#ffb53c', '#fff2a0'].map(rgb);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot(x - 15.5, (y - 15.5) * 1.15) + (smoothNoise(x / 4, y / 4, 611) - 0.5) * 5;
    b.dot(x, y, d < 3.5 ? hot[4]! : d < 5.5 ? hot[3]! : d < 7.5 ? hot[2]! : d < 9 ? hot[1]! : d < 10.4 ? hot[0]! : d < 12 ? floor[4]! : floor[1 + Math.floor(hash(x, y, 612) * 2.4)]!);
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
  for (let y = top; y < bottom; y++) for (let i = 0; i < w; i++) {
    const n = hash(i + x, y >> 2, 9);
    b.dot(x + i, y, i === 0 ? t[3]! : i >= w - 2 ? t[0]! : n < 0.25 ? t[1]! : n > 0.85 ? t[3]! : t[2]!);
  }
  for (const [d, len] of [[-3, 3], [w - 1, 4]] as const) for (let k = 0; k < len; k++) b.rect(x + d + (d < 0 ? len - 1 - k : k), bottom - 3 + k, 2, 2, d < 0 ? t[2]! : t[0]!);
}

export function finePine(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#123c30', '#1c5540', '#29704a', '#46924f', '#8cc85f'].map(rgb);
  trunk(b, 20, 40, 8, 51, '#74492a');
  // 아래층부터 쌓는다. 가지 끝마다 바늘잎이 톱니처럼 늘어진다.
  for (const [top, h, half] of [[24, 20, 19], [14, 18, 15.5], [4, 17, 11]] as const) for (let x = -20; x <= 20; x++) {
    const a = Math.abs(x + 0.5) / half;
    if (a > 1) continue;
    const start = top + Math.floor(a * (h - 5)), saw = Math.abs(((x + 40) % 6) - 3);
    const end = top + h - 1 - saw + Math.round(a * 1.5);
    for (let y = start; y <= end; y++) {
      const deep = (y - start) / Math.max(1, end - start), needle = hash(x >> 1, y >> 1, 17);
      let v = 3.2 - deep * 2.6 - (x > 2 ? 1 : 0) + (needle - 0.5) * 1.3;
      if (y - start < 2 && x < 3) v = 4;
      if (end - y < 2) v = Math.min(v, 1);
      b.dot(24 + x, y, leaf[clamp(Math.round(v), 0, 4)]!);
    }
  }
  b.dot(23, 3, leaf[4]!); b.dot(24, 3, leaf[3]!); b.dot(23, 2, leaf[4]!);
  return groundShadow(b.done('#0e231c'), 12, 25, 8, 2.4, 0.4);
}

/** 잎 뭉치를 겹쳐 쌓은 둥근 나무. 뭉치 안에도 잎이 한 장씩 보인다. */
function crown(b: Brush, blobs: ReadonlyArray<readonly [number, number, number]>, leaf: readonly Rgb[], salt: number): void {
  blobs.forEach(([cx, cy, r], i) => {
    for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
      const nx = (x + 0.5 - cx) / r, ny = (y + 0.5 - cy) / r, d = nx * nx + ny * ny;
      const tuft = hash((x + (y >> 1)) >> 1, y >> 1, salt + i);
      if (d > 0.8 + tuft * 0.34) continue;
      const lit = 2.1 - nx * 1.1 - ny * 1.55 + (tuft - 0.5) * 1.7 - (d > 0.78 && ny > 0 ? 0.8 : 0);
      b.dot(x, y, leaf[clamp(Math.round(lit), 0, leaf.length - 1)]!);
    }
  });
}

export function fineBroadleaf(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#143f2f', '#1f5c3b', '#2f7f46', '#54a84f', '#a9d868'].map(rgb);
  trunk(b, 20, 34, 8, 51, '#7a4d2c');
  b.line(23, 38, 15, 30, rgb('#5c381f'), 2); b.line(25, 38, 33, 31, rgb('#4a2b17'), 2);
  crown(b, [[24, 27, 13], [13, 25, 9], [35, 25, 9], [31, 16, 9], [16, 16, 9.5], [23, 11, 9]], leaf, 40);
  for (const [x, y] of [[13, 21], [30, 14], [24, 25], [36, 27], [19, 31]] as const) { b.rect(x, y, 2, 2, '#ff8f5c'); b.dot(x, y, rgb('#ffe08a')); b.dot(x + 1, y + 2, leaf[0]!); }
  return groundShadow(b.done('#0e231c'), 12, 25, 8.5, 2.5, 0.4);
}

export function fineGlowTree(): HTMLCanvasElement {
  const b = new Brush(48, 56), leaf = ['#0f4654', '#17707e', '#22a0ac', '#54dcdc', '#c4fffa'].map(rgb);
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
  const b = new Brush(32, 32), leaf = ['#1c5a38', '#2c8048', '#43a854', '#7fd46a'].map(rgb), petal = ramp(variant ? '#ffd27a' : '#ff9ec8');
  for (let i = 0; i < 9; i++) {
    const n = hash(i, variant, 77), x0 = 11 + i * 1.3, lean = (i - 4) * 2.5 + (n - 0.5) * 3, h = 12 + n * 9 - Math.abs(i - 4) * 1.4;
    for (let j = 0; j < h; j++) { const t = j / h, x = x0 + lean * t * t; b.dot(x, 28 - j, leaf[clamp(Math.floor(t * 3 + (i % 2)), 0, 3)]!); if (t < 0.6) b.dot(x + 1, 28 - j, leaf[clamp(Math.floor(t * 3), 0, 3)]!); }
    if (i % 3 === 1) { const x = Math.round(x0 + lean), y = Math.round(28 - h); b.rect(x - 1, y, 3, 1, petal[2]!); b.rect(x, y - 1, 1, 3, petal[3]!); b.dot(x, y, petal[4]!); }
  }
  return groundShadow(b.done('#12301f'), 8, 14, 4.5, 1.3, 0.26);
}

export function fineBerryBush(): HTMLCanvasElement {
  const b = new Brush(32, 36);
  crown(b, [[16, 25, 9], [9, 25, 7], [23, 25, 7], [20, 18, 7], [11, 18, 7]], ['#17462f', '#22633a', '#338546', '#57a84f', '#9fd468'].map(rgb), 80);
  for (const [x, y] of [[8, 18], [16, 14], [22, 19], [13, 24], [24, 27], [6, 26], [18, 29]] as const) { b.ball(x + 1, y + 1, 2.3, 2.3, ramp('#e0456f'), 0); b.dot(x, y, rgb('#ffe3ea')); b.dot(x + 1, y - 2, rgb('#17462f')); }
  return groundShadow(b.done('#10281c'), 8, 16.4, 7, 1.5, 0.36);
}

/** 풀포기 그림의 수. 앞의 것은 풀, 뒤의 것은 꽃이 섞인 덤불이다. */
export const TUFTS = 6, SHRUBS = 5;
const BLOSSOMS = ['#8f7ae0', '#5f8fe8', '#f2efe2', '#ffcf5a', '#e8788f'];

/** 빈 풀밭에 흩어지는 풀포기와 꽃덤불. 캘 수 있는 풀보다 작다. */
export function fineTuft(variant: number): HTMLCanvasElement {
  const shrub = variant >= TUFTS;
  const b = new Brush(shrub ? 40 : 28, shrub ? 26 : 20), leaf = ['#24502c', '#3a6f34', '#5a8a3c', '#86a946', '#bccb62'].map(rgb);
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

const STONE = ['#343b48', '#454d5c', '#596273', '#717c8d', '#94a0b1', '#b9c4d2'].map(rgb);
const EDGE = '#161b25';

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
    const S = 32 / 3, gx = Math.floor(x / S), gy = Math.floor(y / S);
    let d1 = 1e9, d2 = 1e9, id = 0, cx = 0, cy = 0;
    for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const wi = ((i % 3) + 3) % 3, wj = ((j % 3) + 3) % 3, k = wi === 1 && wj === 1 ? 700 + variant : 700;
      const px = (i + 0.2 + hash(wi, wj, k) * 0.6) * S, py = (j + 0.2 + hash(wi, wj, k + 9) * 0.6) * S, d = Math.hypot(x - px, (y - py) * 1.15);
      if (d < d1) { d2 = d1; d1 = d; id = wj * 3 + wi; cx = px; cy = py; } else if (d < d2) d2 = d;
    }
    return [id, d2 - d1, x - cx, y - cy];
  };
  for (let y = 0; y < 40; y++) for (let x = 0; x < 32; x++) {
    if (!inside(x, y)) continue;
    const grain = hash(x, y, 211 + variant);
    if (y >= lip) {
      // 앞면: 비스듬히 갈라진 돌기둥과 가로 지층
      const col = x + Math.floor((y - lip) / 5) * 3 + variant * 3, seam = col % 9 === 0, layer = (y + (x >> 3)) % 6 === 0;
      let v = y === lip ? 5 : y === lip + 1 ? 4 : seam ? 0 : col % 9 === 1 ? 3 : layer ? 1 : 2;
      if (y > lip + 1 && !seam) v -= y > 33 ? 1 : 0;
      if (grain < 0.05) v -= 1;
      b.dot(x, y, STONE[clamp(v, 0, 5)]!);
      continue;
    }
    const [id, gap, dx, dy] = stone(x, y), d = depth(x, y) + (grain - 0.5) * 2;
    let v = d < 11 ? 3 : d < 21 ? 2.4 : d < 30 ? 1.7 : 1;
    if (gap < 1.3) v -= 1.7; else { v += clamp(-(dx * 0.6 + dy) / 7, -0.8, 0.9) + (hash(id, variant & (id === 4 ? 3 : 0), 5) - 0.5) * 0.5; }
    if (grain < 0.03) v -= 0.8; else if (grain > 0.97) v += 0.8;
    b.dot(x, y, STONE[clamp(Math.round(v), 0, 5)]!);
  }
  // 빛은 위에서 온다: 드러난 윗변은 밝다.
  if (!n) for (let x = 0; x < 32; x++) for (let y = 0; y < 14; y++) if (inside(x, y)) { b.dot(x, y, STONE[5]!); if (inside(x, y + 1)) b.dot(x, y + 1, STONE[4]!); break; }
  if (!w) for (let y = 4; y < Math.min(lip, 40); y++) for (let x = 0; x < 9; x++) if (inside(x, y)) { b.dot(x, y, STONE[4]!, 0.7); break; }
  // 이끼는 윗변이 드러난 곳에 군데군데 끼고 틈으로 흘러내린다.
  if (!n && variant !== 2) {
    const moss = ['#3c6f38', '#5a994b', '#86c25d'].map(rgb), from = 5 + Math.floor(hash(variant, 7, 503) * 10);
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
