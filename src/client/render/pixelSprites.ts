import { Texture } from 'pixi.js';
import { GroundType, TileObjectType } from '../../core';

export const TILE_PX = 16;

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

export function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function hash2D(x: number, y: number, salt: number): number {
  let h = (Math.imul(x + salt * 17, 374761393) ^ Math.imul(y + salt * 31, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** 0~1 사이로 부드럽게 이어지는 잡음. 타일 경계에서도 끊기지 않는다. */
export function smoothNoise(x: number, y: number, salt: number, period = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const at = (a: number, b: number) => (hash2D(period ? ((a % period) + period) % period : a, period ? ((b % period) + period) % period : b, salt) & 1023) / 1023;
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
  const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

export function addOutline(canvas: HTMLCanvasElement, color: string, skipBottomY?: number): HTMLCanvasElement {
  const w = canvas.width;
  const h = canvas.height;
  const srcCtx = canvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [out, outCtx] = makeCanvas(w, h);

  outCtx.fillStyle = color;
  const maxY = skipBottomY !== undefined ? skipBottomY : h;
  for (let y = 0; y < maxY; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4 + 3;
      if (src[idx] > 20) continue;
      const up = y > 0 && src[((y - 1) * w + x) * 4 + 3] > 180;
      const dn = y < h - 1 && src[((y + 1) * w + x) * 4 + 3] > 180;
      const lf = x > 0 && src[(y * w + (x - 1)) * 4 + 3] > 180;
      const rt = x < w - 1 && src[(y * w + (x + 1)) * 4 + 3] > 180;
      if (up || dn || lf || rt) {
        outCtx.fillRect(x, y, 1, 1);
      }
    }
  }
  outCtx.drawImage(canvas, 0, 0);
  return out;
}

export function addGroundShadow(
  canvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha = 0.28,
): HTMLCanvasElement {
  const [out, outCtx] = makeCanvas(canvas.width, canvas.height);
  outCtx.fillStyle = `rgba(10, 22, 16, ${alpha})`;
  outCtx.beginPath();
  outCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  outCtx.fill();
  outCtx.drawImage(canvas, 0, 0);
  return out;
}

export function toNearestTexture(canvas: HTMLCanvasElement): Texture {
  const tex = Texture.from(canvas);
  tex.source.scaleMode = 'nearest';
  return tex;
}

function buildGroundVariant(
  base: string,
  light: string,
  midLight: string,
  dark: string,
  detail: string,
  salt: number,
  style: 'grass' | 'dirt' | 'rock' | 'volcanic' | 'lava',
): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(TILE_PX, TILE_PX);
  px(ctx, 0, 0, TILE_PX, TILE_PX, base);
  for (let y = 0; y < TILE_PX; y++) {
    for (let x = 0; x < TILE_PX; x++) {
      const v = hash2D(x, y, salt) & 31;
      if (v === 0) px(ctx, x, y, 1, 1, light);
      else if (v === 1 || v === 2) px(ctx, x, y, 1, 1, midLight);
      else if (v === 30 || v === 31) px(ctx, x, y, 1, 1, dark);
    }
  }

  if (style === 'grass') {
    // Organic tiny grass blade flecks
    const count = 2 + (salt & 1);
    for (let i = 0; i < count; i++) {
      const h = hash2D(i * 7, salt * 13, 19);
      const bx = 2 + (h % 11);
      const by = 3 + ((h >>> 4) % 11);
      px(ctx, bx, by, 1, 2, dark);
      px(ctx, bx, by - 1, 1, 1, light);
      if ((h & 256) !== 0 && bx + 1 < 15) {
        px(ctx, bx + 1, by, 1, 1, detail);
      }
    }
  } else if (style === 'dirt') {
    const h = hash2D(salt, 41, 7);
    const bx = 3 + (h % 10);
    const by = 3 + ((h >>> 4) % 10);
    px(ctx, bx, by, 2, 1, light);
    px(ctx, bx, by + 1, 2, 1, dark);
  } else if (style === 'rock') {
    const h = hash2D(salt, 53, 11);
    const bx = 2 + (h % 9);
    const by = 2 + ((h >>> 4) % 9);
    px(ctx, bx, by, 3, 1, detail);
    px(ctx, bx + 1, by + 1, 2, 1, dark);
  } else if (style === 'volcanic') {
    const h = hash2D(salt, 73, 13);
    const bx = 2 + (h % 10);
    const by = 2 + ((h >>> 4) % 10);
    px(ctx, bx, by, 3, 1, dark);
    if ((salt & 1) === 0) px(ctx, bx + 1, by, 1, 1, detail);
  } else if (style === 'lava') {
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const v = hash2D(x, y, salt + 9) & 15;
        if (v === 0 || v === 1) px(ctx, x, y, 2, 1, detail);
        else if (v === 2) px(ctx, x, y, 1, 2, light);
      }
    }
  }
  return c;
}

function buildVentCanvas(): HTMLCanvasElement {
  const c = buildGroundVariant('#3b2b29', '#573d37', '#483430', '#241a18', '#e86825', 99, 'volcanic');
  const ctx = c.getContext('2d')!;
  for (let y = 3; y <= 12; y++) {
    for (let x = 3; x <= 12; x++) {
      const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
      if (d <= 2.1) px(ctx, x, y, 1, 1, '#fff29c');
      else if (d <= 3.6) px(ctx, x, y, 1, 1, '#ff982b');
      else if (d <= 4.7) px(ctx, x, y, 1, 1, '#a83619');
    }
  }
  return c;
}

function buildPineTreeCanvas(): HTMLCanvasElement {
  // 24x28 crisp outlined layered evergreen pine tree (reference style)
  const [c, ctx] = makeCanvas(24, 28);
  const darkLeaf = '#1f5e42';
  const midLeaf = '#2f7f4f';
  const lightLeaf = '#65b357';
  const sunRim = '#a8d968';
  const trunk = '#6b4326';
  const trunkDark = '#4a2d18';

  // Trunk
  px(ctx, 10, 20, 4, 6, trunk);
  px(ctx, 12, 20, 2, 6, trunkDark);
  px(ctx, 10, 21, 1, 4, '#8a5832');

  // 3 layered jagged pine tiers (bottom -> top)
  const tiers: Array<{ topY: number; h: number; halfBase: number }> = [
    { topY: 11, h: 10, halfBase: 9.5 },
    { topY: 6, h: 9, halfBase: 7.5 },
    { topY: 2, h: 8, halfBase: 5.2 },
  ];

  for (const tier of tiers) {
    for (let dy = 0; dy < tier.h; dy++) {
      const y = tier.topY + dy;
      const t = dy / (tier.h - 1);
      const span = Math.round(1 + t * tier.halfBase);
      for (let x = 12 - span; x <= 11 + span; x++) {
        // Subtle ragged tip silhouette
        const edgeDist = Math.min(x - (12 - span), (11 + span) - x);
        let col = midLeaf;
        if (dy >= tier.h - 2) col = darkLeaf;
        else if (x <= 11 && dy <= 2) col = sunRim;
        else if (x <= 12 && edgeDist <= 2 && dy <= 4) col = lightLeaf;
        else if (x >= 13) col = dy >= tier.h - 3 ? '#184a34' : '#266d46';
        px(ctx, x, y, 1, 1, col);
      }
    }
  }
  return addGroundShadow(addOutline(c, '#12261e'), 12, 25, 7, 2.5, 0.32);
}

function buildBroadleafTreeCanvas(): HTMLCanvasElement {
  // 24x28 lush rounded alien broadleaf tree with sunlit crown clusters
  const [c, ctx] = makeCanvas(24, 28);
  px(ctx, 10, 18, 4, 8, '#6e4527');
  px(ctx, 12, 18, 2, 8, '#4d2e18');
  px(ctx, 10, 19, 1, 6, '#946138');
  px(ctx, 9, 24, 2, 2, '#5c381f');
  px(ctx, 13, 24, 2, 2, '#4a2b17');

  const blobs: Array<[number, number, number, string]> = [
    [12, 13, 7.2, '#1f593b'],
    [7.5, 11.5, 4.8, '#286f44'],
    [16.5, 12, 4.6, '#1c4f35'],
    [12, 8.8, 6.4, '#368d4b'],
    [8.8, 8.2, 4.6, '#4da851'],
    [15.2, 9.2, 4.3, '#2e7c44'],
    [11, 6.2, 4.0, '#78c259'],
    [9.2, 5.8, 2.5, '#b2de6f'],
  ];

  for (const [bx, by, r, col] of blobs) {
    const rSq = r * r;
    for (let y = Math.floor(by - r); y <= Math.ceil(by + r); y++) {
      for (let x = Math.floor(bx - r); x <= Math.ceil(bx + r); x++) {
        if ((x - bx) * (x - bx) + (y - by) * (y - by) <= rSq) {
          px(ctx, x, y, 1, 1, col);
        }
      }
    }
  }
  // Tiny warm berry/blossom dots
  px(ctx, 7, 10, 1, 1, '#ffcf61');
  px(ctx, 15, 8, 1, 1, '#ffcf61');
  px(ctx, 12, 12, 1, 1, '#ff8f73');
  return addGroundShadow(addOutline(c, '#12261e'), 12, 25, 7.5, 2.5, 0.32);
}

function buildGlowTreeCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 28);
  px(ctx, 10, 18, 4, 8, '#2d4e59');
  px(ctx, 12, 18, 2, 8, '#1e363f');

  const blobs: Array<[number, number, number, string]> = [
    [12, 13, 6.8, '#166a78'],
    [8, 11, 4.5, '#1d8a96'],
    [16, 11, 4.5, '#14616e'],
    [12, 8.5, 6.0, '#2bb3bd'],
    [9.5, 7.5, 4.0, '#5ce6e6'],
    [11, 6, 2.4, '#b8fffb'],
  ];
  for (const [bx, by, r, col] of blobs) {
    const rSq = r * r;
    for (let y = Math.floor(by - r); y <= Math.ceil(by + r); y++) {
      for (let x = Math.floor(bx - r); x <= Math.ceil(bx + r); x++) {
        if ((x - bx) * (x - bx) + (y - by) * (y - by) <= rSq) {
          px(ctx, x, y, 1, 1, col);
        }
      }
    }
  }
  // Bioluminescent hanging spores
  px(ctx, 6, 15, 1, 2, '#7efcf5');
  px(ctx, 17, 14, 1, 2, '#7efcf5');
  px(ctx, 14, 16, 1, 1, '#d9fffe');
  px(ctx, 9, 14, 1, 1, '#d9fffe');
  return addGroundShadow(addOutline(c, '#0e1f2b'), 12, 25, 7, 2.5, 0.30);
}

function buildCrystalTreeCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(22, 28);
  // Central & side crystal spires
  const spires: Array<[number, number, number, number, string, string]> = [
    [3, 13, 5, 13, '#6e3db8', '#a972f5'],
    [14, 12, 5, 14, '#5a3099', '#945ce3'],
    [8, 3, 6, 23, '#7b45cc', '#c99cff'],
  ];
  for (const [sx, sy, sw, sh, base, hi] of spires) {
    px(ctx, sx, sy + 3, sw, sh - 3, base);
    px(ctx, sx + 1, sy + 1, sw - 2, 2, hi);
    px(ctx, sx + 2, sy, Math.max(1, sw - 4), 1, '#f2e0ff');
    px(ctx, sx, sy + 4, 2, sh - 6, hi);
    px(ctx, sx + 1, sy + 5, 1, 5, '#ffffff');
  }
  px(ctx, 7, 23, 8, 3, '#432d63');
  return addGroundShadow(addOutline(c, '#1c102e'), 11, 25, 6.5, 2.5, 0.30);
}

/** 캐면 없어지는 덩어리: [어두운 면, 밝은 면, 반짝임]. 광맥의 납작한 점과 달리 굵은 결정이 솟아 있다. */
const ROCK_LUMPS: Partial<Record<TileObjectType, readonly [string, string, string]>> = {
  [TileObjectType.CrystalLump]: ['#c4204a', '#ff4d72', '#ffd0da'],
  [TileObjectType.IronLump]: ['#7f95b3', '#c3d6ee', '#ffffff'],
  [TileObjectType.TitaniumLump]: ['#7a3fd0', '#b678ff', '#f3d6ff'],
  [TileObjectType.GlitterRock]: ['#c98612', '#ffd23f', '#fffbe0'],
};

/** 바위 윗면에 솟은 결정 세 개. */
function drawLump(ctx: CanvasRenderingContext2D, variant: number, [dark, light, spark]: readonly [string, string, string]): void {
  const shift = variant & 1;
  for (const [x, base, w, h] of [[2 + shift, 13, 3, 6], [10 - shift, 14, 4, 7], [5 + shift, 15, 5, 11]] as const) {
    for (let row = 0; row < h; row++) {
      const half = row === 0 ? 1 : Math.min(w, 1 + row);
      const left = x + Math.floor((w - half) / 2);
      px(ctx, left - 1, base - h + row, half + 2, 1, '#1b202b');
      px(ctx, left, base - h + row, half, 1, light);
      px(ctx, left + Math.ceil(half / 2), base - h + row, Math.floor(half / 2), 1, dark);
    }
    px(ctx, x - 1, base, w + 2, 1, '#1b202b');
    px(ctx, x + Math.floor((w - 1) / 2), base - h + 2, 1, 2, spark);
  }
}

/** 이어진 바위의 방향 비트. 붙은 바위끼리는 사이의 테두리를 지워 한 덩어리로 보인다. */
export const ROCK_LINK = { N: 1, E: 2, S: 4, W: 8, NE: 16, SE: 32, SW: 64, NW: 128 } as const;

export function isRockWall(obj: TileObjectType): boolean {
  return obj === TileObjectType.StoneWall || obj === TileObjectType.CopperOreWall || obj === TileObjectType.IronOreWall ||
    obj === TileObjectType.RareOreWall || obj === TileObjectType.CoalWall || obj === TileObjectType.TinWall ||
    obj === TileObjectType.QuartzWall || obj === TileObjectType.Bedrock || ROCK_LUMPS[obj] !== undefined;
}

/** 모서리 대각선은 양옆이 모두 바위일 때만 뜻이 있다. 그림 가짓수를 줄이려고 나머지는 지운다. */
export function simplifyRockLinks(mask: number): number {
  const L = ROCK_LINK;
  let m = mask;
  if (!(m & L.N && m & L.E)) m &= ~L.NE;
  if (!(m & L.S && m & L.E)) m &= ~L.SE;
  if (!(m & L.S && m & L.W)) m &= ~L.SW;
  if (!(m & L.N && m & L.W)) m &= ~L.NW;
  return m;
}

const ROCK_EDGE = '#1b202b';
const ROCK_BOTTOM = 19;

/**
 * 바위 한 칸(16×20). 윗면은 옆 바위와 이어지고, 아래가 트인 칸만 앞면 절벽이 보인다.
 * 그림의 위 16줄이 타일 한 칸이고 나머지는 아래 칸으로 드리운다.
 */
function buildRockWallCanvas(mask: number, variant: number, oreCol?: string, oreHi?: string, lump?: readonly [string, string, string]): HTMLCanvasElement {
  const L = ROCK_LINK;
  const [c, ctx] = makeCanvas(16, 20);
  const n = !!(mask & L.N), e = !!(mask & L.E), s = !!(mask & L.S), w = !!(mask & L.W);
  const x0 = w ? 0 : 1, x1 = e ? 15 : 14, y0 = n ? 0 : 1, y1 = s ? 19 : ROCK_BOTTOM - 1;
  // 드러난 모서리를 둥글게 깎는다. 변마다 깎는 양을 달리해 반듯한 상자로 보이지 않게 한다.
  const cut = [3, 2, 1];
  const inset = (row: number, a: boolean) => (a && row < 3 ? cut[(row + variant) % 3 === 0 && row === 2 ? 1 : row]! : 0);
  const inside = (x: number, y: number): boolean => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    const top = y - y0, bottom = y1 - y;
    if (!n && !w && x - x0 < inset(top, true)) return false;
    if (!n && !e && x1 - x < inset(top, true)) return false;
    if (!s && !w && x - x0 < inset(bottom, true) - 1) return false;
    if (!s && !e && x1 - x < inset(bottom, true) - 1) return false;
    return true;
  };
  // 트인 쪽에서 안으로 들어갈수록 어두워져, 큰 바위산은 속이 찬 덩어리로 보인다.
  const depth = (x: number, y: number): number => {
    let d = 99;
    if (!n) d = Math.min(d, y); if (!e) d = Math.min(d, 15 - x); if (!s) d = Math.min(d, 11 - y); if (!w) d = Math.min(d, x);
    if (!(mask & L.NE)) d = Math.min(d, Math.hypot(15 - x, y)); if (!(mask & L.SE)) d = Math.min(d, Math.hypot(15 - x, 15 - y));
    if (!(mask & L.SW)) d = Math.min(d, Math.hypot(x, 15 - y)); if (!(mask & L.NW)) d = Math.min(d, Math.hypot(x, y));
    return d;
  };
  const lipY = s ? 99 : 11;
  for (let y = 0; y < 20; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    const grain = hash2D(x, y, 211 + variant) & 31;
    let color: string;
    if (y >= lipY) {
      const strata = (y + ((x + variant * 5) >> 2)) % 4 === 0;
      color = y === lipY ? '#9aa4b4' : grain < 3 ? '#3a404d' : strata ? '#434a58' : '#4e5564';
    } else {
      const d = depth(x, y) + (grain - 16) / 7;
      const shade = d < 6 ? 0 : d < 11 ? 1 : d < 15.5 ? 2 : 3;
      color = (grain === 0 ? ['#868f9e', '#737c8b', '#5d6473', '#4d5462'] : grain > 29 ? ['#5a6270', '#4d5463', '#3f4553', '#343a46'] : ['#6f7785', '#5e6674', '#4d5463', '#414754'])[shade]!;
    }
    px(ctx, x, y, 1, 1, color);
  }
  // 윗면에 금과 돌결을 얹는다.
  const h = hash2D(variant, 7, 503);
  const kx = 3 + (h % 6), ky = 4 + ((h >>> 4) % 4);
  px(ctx, kx, ky, 3, 1, '#14182255'); px(ctx, kx + 3, ky + 1, 2, 1, '#14182255'); px(ctx, kx, ky + 1, 2, 1, '#c4d2e02e');
  if (variant & 1) { px(ctx, 11 - (h % 3), 8, 2, 1, '#14182255'); px(ctx, 11 - (h % 3), 9, 2, 1, '#c4d2e02e'); }
  // 빛은 위에서 온다: 드러난 윗변은 밝고 옆변은 살짝 어둡다.
  for (let i = 0; i < 16; i++) {
    if (!n) for (let y = 0; y < 5; y++) if (inside(i, y)) { px(ctx, i, y, 1, 1, '#a9b3c2'); if (inside(i, y + 1)) px(ctx, i, y + 1, 1, 1, '#8b95a4'); break; }
    if (!w && i < lipY) for (let x = 0; x < 5; x++) if (inside(x, i)) { if (i > y0 + 1) px(ctx, x, i, 1, 1, '#8b95a4'); break; }
    if (!e && i < lipY) for (let x = 15; x > 10; x--) if (inside(x, i)) { if (i > y0 + 1) px(ctx, x, i, 1, 1, '#565e6d'); break; }
  }
  // 이끼는 윗변이 드러난 곳에만 군데군데 낀다.
  if (!n && variant !== 2) {
    const mx = 3 + ((h >>> 8) % 6);
    px(ctx, mx, y0, 4, 1, '#6fae58'); px(ctx, mx + 1, y0 + 1, 4, 1, '#5a944a'); px(ctx, mx + 1, y0 + 2, 2, 1, '#4b7f40');
  }
  if (oreCol && oreHi) {
    const spots: ReadonlyArray<readonly [number, number, number, number]> = variant & 1
      ? [[3, 3, 3, 2], [9, 5, 3, 3], [5, 8, 2, 2], [11, 13, 2, 2], [4, 14, 2, 2]]
      : [[4, 6, 3, 3], [9, 3, 3, 2], [10, 8, 3, 2], [6, 14, 3, 2], [11, 15, 2, 1]];
    for (const [ox, oy, ow, oh] of spots) {
      px(ctx, ox - 1, oy, ow + 2, oh, '#2f3541'); px(ctx, ox, oy - 1, ow, oh + 2, '#2f3541');
      px(ctx, ox, oy, ow, oh, oreCol);
      px(ctx, ox, oy, Math.max(1, ow - 1), 1, oreHi);
    }
  }
  // 안쪽으로 꺾인 구석은 옆 칸의 테두리와 이어지게 점을 찍는다.
  if (n && e && !(mask & L.NE)) px(ctx, 15, 0, 1, 1, ROCK_EDGE);
  if (n && w && !(mask & L.NW)) px(ctx, 0, 0, 1, 1, ROCK_EDGE);
  if (lump) drawLump(ctx, variant, lump);
  return addOutline(c, ROCK_EDGE);
}

const ROCK_ORES: Partial<Record<TileObjectType, readonly [string, string]>> = {
  [TileObjectType.CopperOreWall]: ['#ff3d63', '#ffb3c2'],
  [TileObjectType.IronOreWall]: ['#b8cde8', '#ffffff'],
  [TileObjectType.RareOreWall]: ['#b06cff', '#f0c4ff'],
  [TileObjectType.CoalWall]: ['#14161c', '#6b7482'],
  [TileObjectType.TinWall]: ['#8fd0ab', '#e6fff0'],
  [TileObjectType.QuartzWall]: ['#dcc8ff', '#ffffff'],
};

export function buildWoodWallCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // Outlined vertical timber palisade stakes
  const stakes = [1, 5, 9, 12];
  for (let i = 0; i < stakes.length; i++) {
    const sx = stakes[i];
    const sw = i === 3 ? 3 : 4;
    px(ctx, sx, 3, sw, 16, '#87572c');
    px(ctx, sx, 2, sw, 3, '#c48d4f');
    px(ctx, sx, 5, 1, 13, '#a8703b');
    px(ctx, sx + sw - 1, 5, 1, 13, '#5c391b');
  }
  // Horizontal reinforcement rail
  px(ctx, 1, 11, 14, 2, '#573619');
  px(ctx, 1, 11, 14, 1, '#9e6b38');
  return addOutline(c, '#24160b');
}

export function buildStoneWallBuiltCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  px(ctx, 1, 2, 14, 11, '#9ea8b8');
  px(ctx, 1, 2, 14, 2, '#d1dae6');
  px(ctx, 1, 13, 14, 6, '#5f697a');
  px(ctx, 1, 12, 14, 1, '#c2ccd9');
  // Dressed masonry courses
  px(ctx, 1, 7, 14, 1, '#717b8c');
  px(ctx, 7, 2, 1, 5, '#717b8c');
  px(ctx, 4, 8, 1, 4, '#717b8c');
  px(ctx, 11, 8, 1, 4, '#717b8c');
  px(ctx, 7, 13, 1, 6, '#434b59');
  return addOutline(c, '#1c212b');
}

/** 야생 작물: 잎 위에 열매·이삭·빛나는 갓을 얹는다. */
function buildWildPlant(type: TileObjectType): Texture {
  const [c, ctx] = makeCanvas(16, 18);
  if (type === TileObjectType.WildBerry) {
    px(ctx, 2, 9, 12, 8, '#2f7a44'); px(ctx, 4, 6, 8, 4, '#3f9c4e');
    for (const [x, y] of [[4, 9], [9, 8], [11, 12], [6, 13]] as const) { px(ctx, x, y, 2, 2, '#e0557a'); px(ctx, x, y, 1, 1, '#ffc1d0'); }
  } else if (type === TileObjectType.WildGrain) {
    for (const [x, h] of [[3, 9], [7, 13], [11, 10]] as const) { px(ctx, x + 1, 17 - h, 1, h, '#8fae4c'); px(ctx, x, 17 - h - 3, 3, 5, '#e8c95a'); px(ctx, x, 17 - h - 3, 1, 2, '#fff0b0'); }
  } else {
    for (const [x, y, w] of [[2, 10, 6], [8, 6, 7]] as const) { px(ctx, x + 2, y + 3, 2, 17 - y - 3, '#cfe9df'); px(ctx, x, y, w, 4, '#2fbfae'); px(ctx, x + 1, y - 1, w - 2, 2, '#5ee6d0'); px(ctx, x + 1, y, 2, 1, '#d8fff6'); }
  }
  return toNearestTexture(addOutline(c, '#152e1e'));
}

/** frame: 0 빈 텃밭, 1~3 곡물, 4~6 버섯 (뒤로 갈수록 다 자람). */
function buildPlanter(frame: number): Texture {
  const [c, ctx] = makeCanvas(16, 20);
  px(ctx, 1, 11, 14, 8, '#8a5a34'); px(ctx, 1, 11, 14, 2, '#b98150'); px(ctx, 1, 17, 14, 2, '#5d3b22');
  px(ctx, 3, 13, 10, 3, '#3a281c');
  const stage = frame === 0 ? 0 : ((frame - 1) % 3) + 1;
  const mushroom = frame >= 4;
  for (const x of [4, 8, 11]) {
    if (stage === 0) continue;
    const h = stage * 3;
    px(ctx, x, 14 - h, 1, h, mushroom ? '#cfe9df' : '#8fae4c');
    if (stage === 3) px(ctx, x - 1, 14 - h - 2, 3, 3, mushroom ? '#5ee6d0' : '#e8c95a');
    else px(ctx, x - 1, 14 - h, 3, 1, mushroom ? '#2fbfae' : '#5ec252');
  }
  return toNearestTexture(addOutline(c, '#171d29'));
}

/** 격납고 자리(점선 발판)와 완성된 격납고. 드론은 두 장을 번갈아 그려 떠 있게 한다. */
function buildHangar(built: boolean, frame: number): Texture {
  const [c, ctx] = makeCanvas(32, 40);
  if (!built) {
    for (let x = 3; x < 29; x += 6) { px(ctx, x, 24, 3, 2, '#7ff0d8'); px(ctx, x, 36, 3, 2, '#7ff0d8'); }
    for (let y = 24; y < 37; y += 5) { px(ctx, 2, y, 2, 3, '#7ff0d8'); px(ctx, 28, y, 2, 3, '#7ff0d8'); }
    px(ctx, 14, 27, 4, 8, '#7ff0d8'); px(ctx, 12, 29, 8, 4, '#7ff0d8');
    return toNearestTexture(c);
  }
  px(ctx, 3, 20, 26, 17, '#56747a'); px(ctx, 3, 20, 26, 2, '#769699'); px(ctx, 1, 14, 30, 7, '#a9bcae'); px(ctx, 1, 14, 30, 2, '#dbe6d3');
  px(ctx, 8, 24, 16, 13, '#152b35'); px(ctx, 10, 26, 12, 11, '#20353b'); px(ctx, 3, 31, 5, 3, '#e08347'); px(ctx, 24, 31, 5, 3, '#e08347');
  // 문 안팎을 드나드는 드론
  const y = frame === 0 ? 4 : 7;
  px(ctx, 12, y + 2, 8, 4, '#d9e4ea'); px(ctx, 14, y + 3, 4, 2, '#5ef2ff'); px(ctx, 9, y, 6, 1, '#9fb4bd'); px(ctx, 17, y, 6, 1, '#9fb4bd'); px(ctx, 11, y + 1, 2, 2, '#596877'); px(ctx, 19, y + 1, 2, 2, '#596877');
  return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 16, 37, 15, 3, 0.34));
}

/** 안테나 자리(점선)와 완성된 안테나. 접시는 두 장을 번갈아 그려 돈다. */
function buildAntenna(built: boolean, frame: number): Texture {
  const [c, ctx] = makeCanvas(32, 48);
  if (!built) {
    for (let x = 3; x < 29; x += 6) { px(ctx, x, 32, 3, 2, '#8fc8ff'); px(ctx, x, 44, 3, 2, '#8fc8ff'); }
    for (let y = 32; y < 45; y += 5) { px(ctx, 2, y, 2, 3, '#8fc8ff'); px(ctx, 28, y, 2, 3, '#8fc8ff'); }
    px(ctx, 15, 35, 2, 8, '#8fc8ff'); px(ctx, 12, 35, 8, 2, '#8fc8ff');
    return toNearestTexture(c);
  }
  px(ctx, 9, 38, 14, 7, '#56747a'); px(ctx, 9, 38, 14, 2, '#a9bcae'); px(ctx, 14, 16, 4, 23, '#769699'); px(ctx, 14, 16, 1, 23, '#b5c5ad');
  for (let y = 21; y < 38; y += 6) px(ctx, 11, y, 10, 1, '#56747a');
  const wide = frame === 0;
  px(ctx, wide ? 4 : 9, 8, wide ? 24 : 14, 9, '#d9e4ea'); px(ctx, wide ? 6 : 10, 15, wide ? 20 : 12, 4, '#9fb4bd'); px(ctx, wide ? 8 : 12, 11, wide ? 16 : 8, 3, '#8a9d96');
  px(ctx, 15, 3, 2, 6, '#596877'); px(ctx, 13, 1, 6, 3, '#5ef2ff');
  return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 16, 45, 11, 3, 0.34));
}

/** 야생 온실의 유리벽과 폭주한 덩굴. */
function buildGreenhouseWall(variant: number): Texture {
  const [c, ctx] = makeCanvas(16, 34);
  px(ctx, 0, 0, 16, 7, '#cfe9df'); px(ctx, 0, 0, 16, 2, '#f2fff9'); px(ctx, 0, 7, 16, 26, '#3f7f7a'); px(ctx, 2, 9, 12, 19, '#7fd8cf');
  px(ctx, 3, 10, 3, 14, '#c6f5ee'); px(ctx, 7, 7, 2, 23, '#2f5f5c'); px(ctx, 0, 28, 16, 5, '#2b4a53');
  if (variant === 1) { px(ctx, 9, 9, 5, 9, '#3f9c4e'); px(ctx, 11, 17, 2, 9, '#3f9c4e'); }
  if (variant === 2) { ctx.clearRect(10, 9, 4, 7); px(ctx, 10, 16, 4, 2, '#e8f3ef'); }
  return toNearestTexture(c);
}

function buildVine(): Texture {
  const [c, ctx] = makeCanvas(16, 22);
  px(ctx, 1, 9, 14, 12, '#2f7a44'); px(ctx, 3, 5, 6, 6, '#3f9c4e'); px(ctx, 9, 7, 5, 5, '#3f9c4e');
  for (const [x, y] of [[3, 10], [8, 13], [11, 9], [5, 16], [12, 17]] as const) { px(ctx, x, y, 2, 2, '#99e06c'); }
  px(ctx, 6, 3, 1, 6, '#58c25c'); px(ctx, 12, 4, 1, 6, '#58c25c'); px(ctx, 9, 11, 2, 2, '#d470ff');
  return toNearestTexture(addOutline(c, '#152e1e'));
}

/** 온실 자리와 불 켜진 유리 돔, 재배판, 조리대, 냄비. */
function buildFarmProp(kind: 'frame' | 'dome' | 'tray' | 'cook' | 'pot'): Texture {
  const tall = kind === 'dome';
  const [c, ctx] = makeCanvas(32, tall ? 48 : 32);
  if (kind === 'frame') {
    for (let x = 3; x < 29; x += 6) { px(ctx, x, 16, 3, 2, '#8fe0a0'); px(ctx, x, 28, 3, 2, '#8fe0a0'); }
    for (let y = 16; y < 29; y += 5) { px(ctx, 2, y, 2, 3, '#8fe0a0'); px(ctx, 28, y, 2, 3, '#8fe0a0'); }
    px(ctx, 15, 19, 2, 8, '#8fe0a0'); px(ctx, 12, 22, 8, 2, '#8fe0a0');
    return toNearestTexture(c);
  }
  if (tall) {
    px(ctx, 4, 40, 24, 6, '#56747a'); px(ctx, 5, 24, 22, 16, '#8fded2'); px(ctx, 7, 18, 18, 6, '#8fded2'); px(ctx, 11, 14, 10, 4, '#8fded2');
    px(ctx, 8, 21, 3, 17, '#d8fff5'); px(ctx, 15, 14, 2, 26, '#e8f3ef'); px(ctx, 5, 30, 22, 2, '#e8f3ef');
    for (const x of [8, 14, 20]) { px(ctx, x + 1, 33, 2, 7, '#3f9c4e'); px(ctx, x, 33, 4, 3, '#99e06c'); }
    px(ctx, 14, 11, 4, 3, '#ffe58a');
    return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 16, 46, 13, 3, 0.34));
  }
  if (kind === 'tray') {
    px(ctx, 4, 20, 24, 9, '#56747a'); px(ctx, 4, 20, 24, 2, '#a9bcae'); px(ctx, 6, 22, 20, 4, '#5a3d26'); px(ctx, 24, 26, 3, 2, '#5ef2ff');
    return toNearestTexture(addOutline(c, '#171d29'));
  }
  if (kind === 'cook') {
    px(ctx, 4, 16, 24, 5, '#c9c2b4'); px(ctx, 6, 21, 20, 9, '#8a5a34'); px(ctx, 9, 23, 6, 7, '#3b2618'); px(ctx, 11, 26, 2, 4, '#ff9a3c');
    px(ctx, 18, 10, 8, 6, '#6c7784'); px(ctx, 19, 8, 6, 2, '#98a4b0');
    return toNearestTexture(addOutline(c, '#171d29'));
  }
  px(ctx, 8, 15, 16, 13, '#6c7784'); px(ctx, 6, 13, 20, 3, '#98a4b0'); px(ctx, 9, 13, 14, 2, '#d98a3c'); px(ctx, 4, 18, 4, 3, '#4b5560'); px(ctx, 24, 18, 4, 3, '#4b5560');
  px(ctx, 12, 7, 2, 4, '#e8f3ef'); px(ctx, 18, 5, 2, 5, '#e8f3ef');
  return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 16, 29, 10, 3, 0.34));
}

/** 합금로·채굴기·파이프·유리창 벽. 채굴기는 두 장을 번갈아 그려 움직인다. */
function buildIndustryProp(kind: 'alloy' | 'miner' | 'gather' | 'pipe' | 'glass', frame: number): Texture {
  const [c, ctx] = makeCanvas(16, kind === 'alloy' ? 28 : kind === 'glass' ? 24 : 18);
  if (kind === 'pipe') {
    px(ctx, 1, 9, 14, 5, '#7f97a5'); px(ctx, 1, 9, 14, 1, '#cbd8de'); px(ctx, 3, 8, 2, 7, '#56747a'); px(ctx, 11, 8, 2, 7, '#56747a');
  } else if (kind === 'glass') {
    px(ctx, 0, 0, 16, 5, '#a9bcae'); px(ctx, 0, 5, 16, 19, '#56747a'); px(ctx, 2, 7, 12, 14, '#bfeee6'); px(ctx, 4, 8, 2, 11, '#f2fff9'); px(ctx, 7, 5, 2, 19, '#56747a');
  } else if (kind === 'alloy') {
    px(ctx, 1, 10, 14, 17, '#8a5a46'); px(ctx, 1, 10, 14, 3, '#b98150'); px(ctx, 10, 2, 4, 9, '#6c7784'); px(ctx, 4, 17, 8, 7, '#2b1a14'); px(ctx, 6, 20, 4, 4, '#ff9a3c'); px(ctx, 7, 18, 2, 2, '#ffe58a');
  } else if (kind === 'gather') {
    px(ctx, 2, 9, 12, 8, '#6f9a55'); px(ctx, 2, 9, 12, 2, '#a8d57e'); px(ctx, 4, 12, 8, 4, '#8a6a46');
    px(ctx, 7, 4, 2, 6, '#98a4b0'); px(ctx, frame ? 1 : 3, 3, 12, 2, '#cbd8de');
  } else {
    px(ctx, 1, 8, 14, 9, '#e0b23c'); px(ctx, 1, 8, 14, 2, '#ffe58a'); px(ctx, 3, 12, 10, 4, '#6c7784');
    px(ctx, 6, frame ? 1 : 3, 4, 8, '#98a4b0'); px(ctx, 7, frame ? 9 : 11, 2, 3, '#cbd8de'); px(ctx, 12, 10, 2, 2, '#5ef2ff');
  }
  return toNearestTexture(addOutline(c, '#171d29'));
}

/** 승강기(고장/작동)와 암반. */
function buildCaveProp(kind: 'broken' | 'lift' | 'bedrock'): Texture {
  const [c, ctx] = makeCanvas(16, kind === 'bedrock' ? 24 : 32);
  if (kind === 'bedrock') {
    px(ctx, 0, 0, 16, 24, '#14161d'); px(ctx, 0, 0, 16, 6, '#262a36'); px(ctx, 3, 10, 5, 3, '#1f2330'); px(ctx, 9, 17, 4, 3, '#1f2330');
    return toNearestTexture(c);
  }
  px(ctx, 1, 4, 3, 26, '#56747a'); px(ctx, 12, 4, 3, 26, '#56747a'); px(ctx, 1, 3, 14, 3, '#a9bcae');
  px(ctx, 4, 27, 8, 3, '#6c7784'); px(ctx, 7, 6, 2, kind === 'lift' ? 8 : 3, '#cbd8de');
  if (kind === 'lift') { px(ctx, 4, 14, 8, 13, '#8fa8b4'); px(ctx, 6, 16, 4, 6, '#2b4a53'); px(ctx, 7, 1, 2, 2, '#5ef2ff'); }
  else { px(ctx, 3, 19, 9, 8, '#6a5446'); px(ctx, 5, 21, 2, 2, '#ff6e66'); px(ctx, 10, 9, 1, 8, '#cbd8de'); }
  return toNearestTexture(addOutline(c, '#171d29'));
}

function buildAlienGrassCanvas(variant = 0): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 18);
  // 밑동에서 부채처럼 퍼지는 풀잎: [밑동 x, 끝 x, 높이, 색]
  const blades: ReadonlyArray<readonly [number, number, number, string]> = variant === 0
    ? [[6, 2, 7, '#3b8f49'], [9, 13, 7, '#37874a'], [7, 5, 11, '#4aad52'], [8, 11, 10, '#45a34f'], [8, 8, 12, '#5cc060']]
    : [[6, 3, 9, '#3f9850'], [9, 14, 6, '#37874a'], [7, 7, 9, '#58ba5c'], [9, 11, 11, '#4aad52'], [5, 1, 5, '#37874a']];
  for (const [from, to, height, color] of blades) {
    for (let i = 0; i < height; i++) {
      const t = i / (height - 1);
      const x = Math.round(from + (to - from) * t * t);
      px(ctx, x, 16 - i, i < height * 0.55 ? 2 : 1, 1, i > height - 3 ? '#a5e574' : color);
    }
  }
  px(ctx, 5, 16, 6, 1, '#2d7040');
  for (const [x, y, color] of variant === 0 ? [[4, 5, '#ffe066'], [11, 6, '#ff8f78']] as const : [[11, 5, '#fff5d6'], [3, 7, '#ffb1d0']] as const) {
    px(ctx, x, y, 2, 2, color); px(ctx, x, y, 1, 1, '#ffffff');
  }
  return addGroundShadow(addOutline(c, '#183524'), 8, 16.5, 5, 1.3, 0.24);
}

function buildWorkbenchCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // Legs
  px(ctx, 2, 12, 2, 6, '#573619');
  px(ctx, 12, 12, 2, 6, '#573619');
  px(ctx, 2, 11, 12, 4, '#7a4d26');
  // Tabletop
  px(ctx, 1, 5, 14, 7, '#c48138');
  px(ctx, 1, 5, 14, 2, '#e6ab5c');
  // Blueprint + iron anvil/hammer + tiny warm lantern!
  px(ctx, 2, 7, 4, 3, '#cde8ff');
  px(ctx, 3, 8, 2, 1, '#3b73b5');
  px(ctx, 7, 7, 3, 2, '#8fa0b3');
  px(ctx, 11, 6, 3, 4, '#47301e');
  px(ctx, 12, 7, 1, 2, '#ffd866');
  return addGroundShadow(addOutline(c, '#21150c'), 8, 17, 6.5, 2.0, 0.30);
}

function buildChestCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 18);
  px(ctx, 2, 9, 12, 7, '#8f5822');
  px(ctx, 2, 4, 12, 5, '#c78932');
  px(ctx, 2, 4, 12, 1, '#f0be67');
  // Iron bands
  px(ctx, 4, 4, 1, 12, '#475161');
  px(ctx, 11, 4, 1, 12, '#475161');
  px(ctx, 2, 8, 12, 1, '#3b2411');
  // Brass lock
  px(ctx, 7, 7, 2, 4, '#ffd954');
  px(ctx, 7, 7, 1, 1, '#fff6bd');
  return addGroundShadow(addOutline(c, '#21160d'), 8, 16, 6.0, 2.0, 0.30);
}

function buildCoreCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 24);
  // Metallic sci-fi octagonal pedestal
  px(ctx, 2, 14, 16, 8, '#283447');
  px(ctx, 3, 12, 14, 6, '#435570');
  px(ctx, 4, 12, 12, 2, '#738dad');
  px(ctx, 3, 19, 14, 2, '#1a2330');
  // Glowing corner vents
  px(ctx, 4, 16, 2, 2, '#4be6ff');
  px(ctx, 14, 16, 2, 2, '#4be6ff');
  // Floating animated cyan crystal core
  const bob = frame === 0 ? 0 : -1;
  px(ctx, 6, 3 + bob, 8, 9, '#1997d6');
  px(ctx, 7, 2 + bob, 6, 11, '#4ce3ff');
  px(ctx, 8, 4 + bob, 4, 6, '#d9fcff');
  px(ctx, 9, 5 + bob, 2, 2, '#ffffff');
  return addGroundShadow(addOutline(c, '#121926'), 10, 21, 8.0, 2.5, 0.34);
}

function buildTorchCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // Iron base & wooden stake
  px(ctx, 6, 16, 4, 2, '#4a5361');
  px(ctx, 7, 9, 2, 8, '#7a4d24');
  px(ctx, 6, 8, 4, 2, '#4f5866');
  // Animated pixel flame
  if (frame === 0) {
    px(ctx, 6, 4, 4, 4, '#ff731a');
    px(ctx, 7, 2, 2, 2, '#ff9924');
    px(ctx, 7, 4, 2, 3, '#ffe052');
    px(ctx, 7, 5, 2, 1, '#fffde0');
  } else {
    px(ctx, 6, 5, 4, 3, '#ff6e14');
    px(ctx, 6, 3, 3, 2, '#ff9c2a');
    px(ctx, 8, 2, 1, 2, '#ffbf3b');
    px(ctx, 7, 5, 2, 2, '#ffe863');
    px(ctx, 8, 6, 1, 1, '#fffef0');
  }
  return addGroundShadow(addOutline(c, '#24150e'), 8, 17, 4.0, 1.6, 0.28);
}

export type PlayerFacing = 'down' | 'side' | 'up';

/** 조준 각도로 몸의 방향을 정한다. 왼쪽은 옆모습을 뒤집는다. */
export function facingOf(aim: number): PlayerFacing {
  const dy = Math.sin(aim);
  return Math.abs(dy) < 0.72 ? 'side' : dy < 0 ? 'up' : 'down';
}

/** step: 0은 선 자세, 1과 2는 번갈아 내딛는 발. */
export function buildPlayerCanvas(suit?: string, visor?: string, facing: PlayerFacing = 'down', step = 0): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  const shell = suit ?? '#f0f4f8';
  const vest = suit ?? '#ffab47';
  const glass = visor ?? '#24c4f0';
  const boot = (x: number, lifted: boolean) => {
    px(ctx, x, 15, 2, lifted ? 2 : 3, '#2c3648');
    px(ctx, x, lifted ? 16 : 17, 2, 1, '#465672');
  };
  if (facing === 'side') {
    // 오른쪽을 보는 옆모습: 배낭은 등 뒤, 바이저는 앞.
    px(ctx, 2, 8, 3, 6, '#b85c24');
    px(ctx, 2, 8, 3, 1, '#d97a3a');
    px(ctx, 3, 14, 1, 1, '#7a3c17');
    if (step === 0) { boot(6, false); boot(8, false); }
    else { boot(step === 1 ? 4 : 5, step === 2); boot(step === 1 ? 9 : 8, step === 1); }
    px(ctx, 5, 9, 6, 6, '#e37024');
    px(ctx, 6, 10, 5, 3, vest);
    px(ctx, 5, 13, 6, 2, '#c95c1a');
    px(ctx, 7, 10, 2, 3, '#c95c1a');
    px(ctx, 4, 2, 8, 7, shell);
    px(ctx, 5, 1, 6, 2, '#ffffff');
    px(ctx, 4, 7, 4, 2, '#00000022');
    px(ctx, 8, 4, 4, 4, glass);
    px(ctx, 9, 4, 2, 2, '#b8f7ff');
    px(ctx, 5, 0, 1, 2, '#ffd859');
  } else if (facing === 'up') {
    boot(5, step === 1);
    boot(9, step === 2);
    px(ctx, 4, 9, 8, 6, '#e37024');
    px(ctx, 6, 13, 4, 2, '#c95c1a');
    px(ctx, 4, 2, 8, 7, shell);
    px(ctx, 5, 1, 6, 2, '#ffffff');
    px(ctx, 4, 7, 8, 2, '#00000022');
    // 등에 멘 산소통
    px(ctx, 5, 8, 6, 6, '#b85c24');
    px(ctx, 5, 8, 6, 1, '#d97a3a');
    px(ctx, 6, 10, 1, 3, '#ffd859');
    px(ctx, 9, 10, 1, 3, glass);
    px(ctx, 4, 1, 1, 2, '#ffd859');
  } else {
    px(ctx, 3, 9, 2, 5, '#b85c24');
    px(ctx, 11, 9, 2, 5, '#b85c24');
    boot(5, step === 1);
    boot(9, step === 2);
    px(ctx, 4, 9, 8, 6, '#e37024');
    px(ctx, 5, 10, 6, 3, vest);
    px(ctx, 6, 13, 4, 2, '#c95c1a');
    px(ctx, 4, 2, 8, 7, shell);
    px(ctx, 5, 1, 6, 2, '#ffffff');
    px(ctx, 5, 4, 6, 4, glass);
    px(ctx, 6, 4, 2, 2, '#b8f7ff');
    px(ctx, 11, 1, 1, 2, '#ffd859');
  }
  return addGroundShadow(addOutline(c, '#171d29'), 8, 18, 4.8, 1.9, 0.34);
}

function buildCrashedShip(type: TileObjectType): Texture {
  const [c, ctx] = makeCanvas(112, 64);
  const restored = type === TileObjectType.RestoredWreck;
  const glow = restored ? '#92f9e7' : '#ffad78';
  // 부러져 솟은 꼬리날개와 엔진
  px(ctx, 8, 6, 8, 8, '#789896'); px(ctx, 12, 12, 12, 10, '#789896'); px(ctx, 8, 6, 8, 2, '#b5c5ad'); px(ctx, 10, 10, 4, 3, '#e08347');
  px(ctx, 3, 30, 14, 22, '#2b4a53'); px(ctx, 1, 33, 4, 16, '#152b35'); px(ctx, 5, 36, 8, 10, restored ? '#3f7f86' : '#8a4a2c');
  // 동체
  px(ctx, 14, 24, 76, 34, '#789896'); px(ctx, 20, 18, 58, 8, '#789896'); px(ctx, 20, 18, 58, 3, '#b5c5ad'); px(ctx, 14, 24, 8, 3, '#b5c5ad');
  px(ctx, 14, 48, 76, 10, '#4a6a70'); px(ctx, 16, 54, 72, 4, '#2b4a53');
  // 꺾인 조종실
  px(ctx, 88, 30, 14, 28, '#789896'); px(ctx, 100, 36, 8, 22, '#4a6a70'); px(ctx, 106, 46, 4, 12, '#2b4a53');
  px(ctx, 84, 26, 14, 10, '#152b35'); px(ctx, 86, 28, 10, 6, restored ? '#92f9e7' : '#3d6b78'); px(ctx, 88, 28, 2, 2, '#e8f3ef');
  // 도색 띠, 창, 리벳
  for (const x of [26, 27, 72]) px(ctx, x, 21, 4, 33, '#e08347');
  for (const x of [36, 46, 62]) { px(ctx, x, 30, 7, 7, '#152b35'); px(ctx, x + 1, 31, 5, 5, restored ? '#ffdb95' : '#3d6b78'); }
  for (let x = 20; x < 86; x += 8) px(ctx, x, 44, 2, 2, '#b5c5ad');
  // 찢어진 외판과 그을음
  px(ctx, 54, 18, 6, 6, '#152b35'); px(ctx, 56, 24, 3, 8, '#152b35'); px(ctx, 52, 16, 2, 4, '#b5c5ad'); px(ctx, 80, 40, 8, 10, '#2b3338'); px(ctx, 30, 50, 10, 6, '#2b3338');
  if (!restored) { px(ctx, 55, 20, 3, 3, '#ff8a38'); px(ctx, 82, 43, 3, 3, '#ffb660'); }
  // 안테나
  px(ctx, 68, 6, 2, 12, '#596877'); px(ctx, 66, 4, 6, 3, glow);
  // 해치: 우클릭 지점
  px(ctx, 49, 42, 14, 20, '#152b35'); px(ctx, 51, 45, 10, 17, restored ? '#2f7a68' : '#231c1a'); px(ctx, 53, 43, 6, 2, glow); px(ctx, 57, 52, 2, 3, glow);
  return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 56, 60, 54, 5, 0.34));
}

function buildShipBase(stage: number): Texture {
  const [c, ctx] = makeCanvas(64, 64);
  const done = stage >= 3;
  // 접혀 들어오는 날개: 단계가 오를수록 좁아진다.
  const wing = [0, 14, 7, 2][stage] ?? 2;
  px(ctx, 16 - wing, 40, wing + 2, 16, '#4a6a70'); px(ctx, 46, 40, wing + 2, 16, '#4a6a70');
  px(ctx, 16 - wing, 40, wing, 3, '#e08347'); px(ctx, 48, 40, wing, 3, '#e08347');
  // 일어서는 본체
  const top = [0, 34, 24, 16][stage] ?? 16;
  px(ctx, 16, top, 32, 58 - top, '#789896'); px(ctx, 16, top, 32, 3, '#b5c5ad'); px(ctx, 16, 50, 32, 8, '#4a6a70');
  px(ctx, 19, top + 3, 4, 55 - top, '#e08347'); px(ctx, 41, top + 3, 4, 55 - top, '#e08347');
  // 코어 창
  px(ctx, 25, top + 6, 14, 10, '#152b35'); px(ctx, 27, top + 8, 10, 6, done ? '#92f9e7' : '#3d6b78');
  if (done) { px(ctx, 28, top + 9, 3, 2, '#ffffff'); px(ctx, 31, 6, 2, 10, '#596877'); px(ctx, 28, 3, 8, 4, '#5ef2ff'); }
  px(ctx, 26, 46, 12, 12, '#152b35'); px(ctx, 28, 48, 8, 10, done ? '#2f7a68' : '#231c1a');
  for (const x of [12, 50]) px(ctx, x, 56, 4, 4, '#2b4a53');
  return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 32, 60, 28, 5, 0.34));
}

/** 화물칸 벽 한 칸: 윗면과 앞면, 오른쪽 아래로 떨어지는 그림자로 높이를 보여 준다. */
function buildBulkhead(variant: number): Texture {
  const [c, ctx] = makeCanvas(30, 60);
  const height = [50, 44, 56, 36][variant]!;
  const top = 58 - height;
  px(ctx, 16, 36, 12, 23, 'rgba(4,14,14,0.38)'); px(ctx, 6, 58, 24, 2, 'rgba(4,14,14,0.38)');
  // 윗면
  px(ctx, 0, top, 16, 11, '#a9bcae'); px(ctx, 0, top, 16, 2, '#dbe6d3'); px(ctx, 0, top + 10, 16, 1, '#e8f3ef');
  px(ctx, 3, top + 3, 4, 5, '#8a9d96'); px(ctx, 10, top + 5, 3, 3, '#8a9d96');
  // 앞면: 골이 진 외판과 도색 띠
  px(ctx, 0, top + 11, 16, height - 11, '#56747a'); px(ctx, 0, top + 11, 2, height - 11, '#769699');
  px(ctx, 14, top + 11, 2, height - 11, '#34505a');
  for (let y = top + 15; y < 46; y += 7) { px(ctx, 3, y, 10, 3, '#43616a'); px(ctx, 3, y, 10, 1, '#2b444d'); }
  px(ctx, 0, 47, 16, 4, '#e08347'); px(ctx, 0, 51, 16, 7, '#27404a');
  if (variant === 1) { px(ctx, 5, top + 17, 6, 5, '#152b35'); px(ctx, 6, top + 18, 4, 3, '#92f9e7'); }
  if (variant === 2) { px(ctx, 5, top + 16, 2, 16, '#1a2c33'); px(ctx, 7, top + 25, 4, 2, '#1a2c33'); px(ctx, 1, top - 2, 2, 4, '#596877'); }
  // 뜯겨 나간 윗모서리
  if (variant === 3) { ctx.clearRect(9, top, 7, 8); px(ctx, 9, top + 8, 3, 3, '#dbe6d3'); px(ctx, 12, top + 10, 4, 2, '#8a9d96'); }
  return toNearestTexture(c);
}

function buildCargoCrate(): Texture {
  const [c, ctx] = makeCanvas(16, 20);
  px(ctx, 2, 8, 12, 10, '#a66a3c'); px(ctx, 2, 8, 12, 3, '#d29a5c'); px(ctx, 2, 13, 12, 2, '#5d6f78');
  px(ctx, 4, 8, 2, 10, '#6e4429'); px(ctx, 10, 8, 2, 10, '#6e4429'); px(ctx, 7, 12, 2, 3, '#a1fbce');
  return toNearestTexture(addGroundShadow(addOutline(c, '#171d29'), 8, 18, 6, 2, 0.34));
}

function buildSurveyObject(type: TileObjectType, active: boolean): Texture {
  const [c, ctx] = makeCanvas(16, 20);
  const light = active ? '#92f9e7' : '#54757b';
  if (type === TileObjectType.ShipWreck || type === TileObjectType.SurveyedWreck || type === TileObjectType.RestoredWreck) {
    px(ctx, 1, 12, 14, 5, '#404957'); px(ctx, 3, 9, 11, 5, '#718a91'); px(ctx, 7, 6, 7, 5, '#a5ac9d');
    px(ctx, 10, 8, 4, 3, type === TileObjectType.ShipWreck ? '#ffad78' : type === TileObjectType.RestoredWreck ? '#92f9e7' : '#766b61'); px(ctx, 2, 14, 4, 2, '#a66148');
    if (type === TileObjectType.RestoredWreck) { px(ctx, 4, 11, 2, 2, '#ffe08a'); px(ctx, 7, 11, 2, 2, '#ffe08a'); px(ctx, 8, 3, 1, 3, '#92f9e7'); }
  } else if (type === TileObjectType.GeothermalVent) {
    px(ctx, 2, 14, 12, 4, '#492a29'); px(ctx, 4, 13, 8, 3, '#c75b3c'); px(ctx, 6, 10, 3, 5, '#ffa16e'); px(ctx, 8, 6, 2, 4, '#edc6a4');
  } else if (type === TileObjectType.ElectricFence) {
    px(ctx, 2, 6, 3, 12, '#596877'); px(ctx, 11, 6, 3, 12, '#596877'); px(ctx, 4, 9, 8, 1, light); px(ctx, 4, 12, 8, 1, light);
  } else if (type === TileObjectType.DischargeCoil) {
    px(ctx, 3, 15, 10, 3, '#4e5069'); px(ctx, 6, 5, 4, 11, '#8584ac'); px(ctx, 4, 6, 8, 2, light); px(ctx, 4, 10, 8, 2, light); px(ctx, 4, 13, 8, 1, light);
  } else {
    px(ctx, 4, 7, 8, 11, '#414f62'); px(ctx, 5, 4, 6, 10, '#829593');
    px(ctx, 6, 6, 4, 4, type === TileObjectType.PowerSwitch ? light : type === TileObjectType.AncientTerminal ? '#ce9bff' : '#72709f');
  }
  return toNearestTexture(addOutline(c, '#19212a'));
}

function buildFurnaceCanvas(lit: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // Chimney + stone body
  px(ctx, 5, 1, 6, 5, '#585f6e');
  px(ctx, 6, 1, 2, 4, '#798294');
  px(ctx, 2, 5, 12, 13, '#677080');
  px(ctx, 2, 5, 12, 3, '#9aa4b5');
  px(ctx, 2, 15, 12, 3, '#464d59');
  // Firebox opening
  px(ctx, 5, 11, 6, 5, lit ? '#ff6a1a' : '#241b1b');
  if (lit) {
    px(ctx, 6, 12, 4, 4, '#ffbe3d');
    px(ctx, 7, 13, 2, 2, '#fff7bd');
  }
  return addGroundShadow(addOutline(c, '#191d26'), 8, 18, 6.5, 2.0, 0.32);
}

export function buildTurretBaseCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  // Metallic tripod legs
  px(ctx, 2, 13, 3, 5, '#3b4859');
  px(ctx, 11, 13, 3, 5, '#3b4859');
  px(ctx, 6, 14, 4, 4, '#4c5c70');
  // Central turret housing ring
  px(ctx, 4, 8, 8, 7, '#5c728a');
  px(ctx, 5, 8, 6, 2, '#8faac4');
  px(ctx, 6, 10, 4, 3, '#2d9cb5');
  px(ctx, 7, 11, 2, 1, '#9ef7ff');
  return addGroundShadow(addOutline(c, '#141b26'), 8, 17, 6.2, 2.1, 0.32);
}

function buildRelayCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  px(ctx, 6, 12, 4, 5, '#4c5c70');
  px(ctx, 4, 16, 8, 2, '#3b4859');
  px(ctx, 7, 4, 2, 9, '#8faac4');
  px(ctx, 5, 7, 6, 1, '#7fd1ff');
  px(ctx, 6, 9, 4, 1, '#7fd1ff');
  px(ctx, 6, 2, 4, 3, frame === 0 ? '#e8fbff' : '#2d9cb5');
  return addGroundShadow(addOutline(c, '#141b26'), 8, 17, 6, 2, 0.3);
}

function buildGeneratorCanvas(lit: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  px(ctx, 1, 5, 14, 9, '#8a5a24');
  px(ctx, 2, 5, 12, 2, '#d9944a');
  px(ctx, 3, 8, 6, 4, lit ? '#ffb347' : '#3a2a18');
  px(ctx, 4, 9, 4, 2, lit ? '#fff0a0' : '#241a10');
  px(ctx, 10, 8, 3, 4, '#5c728a');
  px(ctx, 11, 1, 2, 5, '#4c5c70');
  return addGroundShadow(addOutline(c, '#1f1408'), 8, 14, 7, 2, 0.3);
}

function buildBatteryCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  px(ctx, 3, 3, 10, 11, '#4a6f2e');
  px(ctx, 4, 3, 8, 2, '#9be564');
  px(ctx, 6, 1, 4, 2, '#c9d4de');
  px(ctx, 5, 7, 6, 1, '#d8ffb0');
  px(ctx, 5, 9, 6, 1, '#d8ffb0');
  px(ctx, 5, 11, 6, 1, '#d8ffb0');
  return addGroundShadow(addOutline(c, '#12200a'), 8, 14, 6, 2, 0.3);
}

export function buildTurretBarrelCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(18, 10);
  px(ctx, 3, 2, 6, 6, '#50647a');
  px(ctx, 4, 3, 4, 2, '#82a0bf');
  px(ctx, 8, 3, 8, 4, '#92a5b8');
  px(ctx, 9, 3, 6, 1, '#dce8f5');
  px(ctx, 15, 4, 2, 2, '#ffd659');
  return addOutline(c, '#131a24');
}

export function buildChargerCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 18);
  const legOff = frame === 0 ? 0 : 1;
  // Skittering chitin legs
  px(ctx, 2, 11 + legOff, 2, 4, '#3a1b2b');
  px(ctx, 12, 12 - legOff, 2, 4, '#3a1b2b');
  px(ctx, 4, 13 - legOff, 2, 3, '#4f2238');
  px(ctx, 10, 13 + legOff, 2, 3, '#4f2238');
  // Chitinous armored shell
  px(ctx, 3, 5, 10, 8, '#7d2945');
  px(ctx, 4, 4, 8, 4, '#a63858');
  px(ctx, 5, 5, 4, 2, '#cf5976');
  // Mandibles & glowing crimson eyes
  px(ctx, 5, 11, 2, 2, '#e6b89c');
  px(ctx, 9, 11, 2, 2, '#e6b89c');
  px(ctx, 5, 8, 2, 2, '#ff4d4d');
  px(ctx, 9, 8, 2, 2, '#ff4d4d');
  px(ctx, 6, 8, 1, 1, '#fff0b3');
  px(ctx, 10, 8, 1, 1, '#fff0b3');
  return addGroundShadow(addOutline(c, '#1f0d16'), 8, 15, 5.2, 1.9, 0.34);
}

function buildDeathDropBagCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(14, 14);
  px(ctx, 3, 4, 8, 7, '#a86b32');
  px(ctx, 4, 3, 6, 3, '#cf8a42');
  px(ctx, 6, 5, 2, 4, '#ffe066');
  px(ctx, 3, 8, 8, 1, '#5c3718');
  return addGroundShadow(addOutline(c, '#21140b'), 7, 11, 4.5, 1.6, 0.32);
}

function buildSolarPanelCanvas(daylit: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 18);
  px(ctx, 5, 12, 6, 4, '#475566');
  px(ctx, 3, 14, 10, 2, '#2d3742');
  px(ctx, 1, 3, 14, 10, '#364454');
  px(ctx, 2, 4, 12, 8, daylit ? '#2466bf' : '#142a47');
  if (daylit) {
    px(ctx, 2, 4, 12, 2, '#69b0ff');
    px(ctx, 4, 5, 2, 6, '#5096eb');
    px(ctx, 8, 4, 2, 3, '#9bd0ff');
  }
  px(ctx, 5, 4, 1, 8, daylit ? '#85beff' : '#2a4160');
  px(ctx, 9, 4, 1, 8, daylit ? '#85beff' : '#2a4160');
  px(ctx, 2, 8, 12, 1, daylit ? '#85beff' : '#2a4160');
  return addGroundShadow(addOutline(c, '#0c121b'), 8, 16, 6, 2, 0.34);
}

function buildOxygenGeneratorCanvas(powered: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  px(ctx, 2, 12, 12, 6, '#394c5e');
  px(ctx, 2, 11, 12, 2, '#5c7891');
  px(ctx, 4, 14, 8, 2, powered ? '#5ef2ff' : '#1d3640');
  px(ctx, 4, 4, 8, 8, powered ? '#26bdd4' : '#213a42');
  px(ctx, 5, 3, 6, 2, powered ? '#7ef7ff' : '#3a5963');
  if (powered) {
    px(ctx, 5, 5, 2, 3, '#d9fcff');
    px(ctx, 8, 8, 2, 2, '#9efbff');
  }
  px(ctx, 3, 12, 2, 4, '#24323f');
  px(ctx, 11, 12, 2, 4, '#24323f');
  return addGroundShadow(addOutline(c, '#0b131a'), 8, 18, 6, 2, 0.36);
}

function buildBurrowerMoundCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 12);
  px(ctx, 2 + (frame & 1), 6, 11, 4, '#5e4128');
  px(ctx, 4, 4 + (frame & 1), 8, 3, '#825c39');
  px(ctx, 6, 5, 4, 2, '#3d2817');
  px(ctx, 3, 8, 2, 2, '#a3774c');
  px(ctx, 11, 7, 2, 2, '#a3774c');
  if (frame & 1) px(ctx, 7, 2, 2, 2, '#c29361');
  return addOutline(c, '#21150b');
}

function buildBurrowerCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  const bob = frame & 1;
  px(ctx, 3, 8 + bob, 10, 5, '#6e4326');
  px(ctx, 4, 4 + bob, 8, 5, '#995c33');
  px(ctx, 5, 3 + bob, 6, 2, '#bf7d4b');
  // Mandibles
  px(ctx, 11, 5 + bob, 3, 2, '#e6d8c3');
  px(ctx, 12, 8 + bob, 2, 2, '#e6d8c3');
  // Glowing amber eye
  px(ctx, 9, 5 + bob, 2, 2, '#ffae38');
  // Claws
  px(ctx, 3, 12, 2, 2 - bob, '#452815');
  px(ctx, 7, 12, 2, 2 + bob, '#452815');
  px(ctx, 10, 12, 2, 2 - bob, '#452815');
  return addGroundShadow(addOutline(c, '#1c0f08'), 8, 14, 5.5, 2, 0.36);
}

function buildAttractedCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  const bob = frame & 1;
  px(ctx, 4, 4 + bob, 8, 8, '#5b2d8c');
  px(ctx, 5, 3 + bob, 6, 2, '#8e4fd1');
  px(ctx, 5, 6 + bob, 6, 4, '#b866ff');
  px(ctx, 6, 7 + bob, 4, 2, '#f0d9ff');
  // Tentacles / arcs
  px(ctx, 2, 6 + (1 - bob), 2, 4, '#7cf2ff');
  px(ctx, 12, 6 + bob, 2, 4, '#7cf2ff');
  px(ctx, 5, 12, 2, 2, '#42e8ff');
  px(ctx, 9, 12, 2, 2, '#42e8ff');
  return addGroundShadow(addOutline(c, '#150821'), 8, 14, 5, 2, 0.32);
}

function buildFlyerCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(22, 14);
  const up = frame === 0;
  // 얇은 막 날개
  px(ctx, 1, up ? 1 : 7, 6, 3, '#2f6f8f'); px(ctx, 3, up ? 3 : 6, 5, 3, '#58a9cc');
  px(ctx, 15, up ? 1 : 7, 6, 3, '#2f6f8f'); px(ctx, 14, up ? 3 : 6, 5, 3, '#58a9cc');
  px(ctx, 8, 4, 6, 6, '#28455c'); px(ctx, 9, 3, 4, 3, '#4a7f9e');
  px(ctx, 9, 5, 2, 2, '#ffe27a'); px(ctx, 12, 5, 2, 2, '#ffe27a');
  px(ctx, 13, 8, 4, 2, '#e6c28a'); px(ctx, 9, 10, 1, 2, '#1b2e3d'); px(ctx, 12, 10, 1, 2, '#1b2e3d');
  return addOutline(c, '#0c1a24');
}

export function buildTankCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 22);
  const leg = frame & 1;
  px(ctx, 3, 15 + leg, 4, 5, '#2c3138'); px(ctx, 10, 16 - leg, 4, 4, '#2c3138'); px(ctx, 16, 15 + leg, 4, 5, '#2c3138');
  // 물렁한 등(뒤쪽)과 두꺼운 앞판
  px(ctx, 2, 7, 8, 9, '#8a3f4e'); px(ctx, 3, 8, 4, 4, '#c26273'); px(ctx, 3, 13, 5, 2, '#6b2d3a');
  px(ctx, 8, 4, 12, 13, '#59626d'); px(ctx, 10, 3, 9, 4, '#8b96a3'); px(ctx, 18, 5, 4, 12, '#aab5c1');
  px(ctx, 20, 7, 2, 8, '#dbe3ea'); px(ctx, 12, 8, 2, 7, '#3f4750'); px(ctx, 16, 8, 1, 7, '#3f4750');
  px(ctx, 18, 9, 2, 2, '#ff5b3d'); px(ctx, 21, 15, 2, 3, '#e6d8c3');
  return addGroundShadow(addOutline(c, '#12161b'), 12, 20, 9, 2.6, 0.4);
}

function buildSporeCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(18, 20);
  const puff = frame & 1;
  px(ctx, 5, 14, 3, 4, '#5a5030'); px(ctx, 10, 14, 3, 4, '#5a5030');
  px(ctx, 5, 9, 8, 7, '#8f8450'); px(ctx, 6, 10, 3, 4, '#b8ab6c');
  // 포자 갓
  px(ctx, 2, 5 - puff, 14, 5 + puff, '#6d8a2a'); px(ctx, 4, 2 - puff + 1, 10, 4, '#93b53a'); px(ctx, 5, 3, 3, 2, '#d8f07a');
  px(ctx, 10, 5, 3, 2, '#d8f07a'); px(ctx, 3, 8, 2, 1, '#d8f07a'); px(ctx, 13, 8, 2, 1, '#d8f07a');
  px(ctx, 7, 11, 2, 2, '#2a1e10'); px(ctx, 11, 11, 2, 2, '#2a1e10');
  return addGroundShadow(addOutline(c, '#1a1e0c'), 9, 18, 6, 2, 0.34);
}

function buildGeothermalGeneratorCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  const pulse = frame & 1;
  px(ctx, 2, 13, 12, 5, '#3b3330');
  px(ctx, 3, 12, 10, 2, '#5c4e48');
  // Turbine casing
  px(ctx, 3, 6, 10, 7, '#6b5c54');
  px(ctx, 4, 7, 8, 5, '#473c36');
  // Glowing lava core chamber
  px(ctx, 5, 8, 6, 3, pulse ? '#ff8f2e' : '#ff5e1f');
  px(ctx, 6, 9, 4, 1, pulse ? '#fff099' : '#ffbe4f');
  // Twin steam exhaust pipes
  px(ctx, 4, 2, 3, 5, '#7e8999');
  px(ctx, 9, 2, 3, 5, '#7e8999');
  px(ctx, 4, 1, 3, 1, pulse ? '#ffc970' : '#ff9447');
  px(ctx, 9, 1, 3, 1, pulse ? '#ff9447' : '#ffc970');
  // Copper coils
  px(ctx, 2, 9, 1, 3, '#d9823c');
  px(ctx, 13, 9, 1, 3, '#d9823c');
  return addGroundShadow(addOutline(c, '#170d0a'), 8, 18, 6, 2, 0.4);
}

function buildNestCanvas(sizeTier: 'small' | 'medium' | 'large', frame: number): HTMLCanvasElement {
  const dim = sizeTier === 'large' ? 32 : sizeTier === 'medium' ? 24 : 18;
  const [c, ctx] = makeCanvas(dim, dim);
  const cx = dim / 2;
  const cy = dim / 2 + 1;
  const pulse = frame & 1;

  // Base organic mound
  const baseR = Math.floor(dim * 0.36);
  for (let y = 0; y < dim; y++) {
    for (let x = 0; x < dim; x++) {
      const dx = x - cx + 0.5;
      const dy = (y - cy + 0.5) * 1.18;
      const d = Math.hypot(dx, dy);
      if (d <= baseR) {
        ctx.fillStyle = d < baseR * 0.55 ? '#592038' : d < baseR * 0.8 ? '#7a2c44' : '#401828';
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  // Pulsing spore sacs / core
  const sac = pulse ? '#ff5ed6' : '#c9349f';
  px(ctx, cx - 2, cy - 3, 4, 3, sac);
  px(ctx, cx - 1, cy - 2, 2, 1, '#ffd4f6');
  if (sizeTier !== 'small') {
    px(ctx, cx - baseR + 2, cy - 1, 2, 2, '#ff7a90');
    px(ctx, cx + baseR - 4, cy, 2, 2, '#ff7a90');
  }
  if (sizeTier === 'large') {
    px(ctx, cx - 4, cy + 2, 3, 2, pulse ? '#ffb3f0' : '#ff5cd6');
    px(ctx, cx + 2, cy - 5, 3, 2, pulse ? '#ff5cd6' : '#ffb3f0');
    px(ctx, cx - 6, cy - 4, 2, 2, '#ff7a90');
  }
  return addGroundShadow(addOutline(c, '#170712'), cx, dim - 2, baseR, 3, 0.42);
}

export function buildRepairDroneCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 12);
  px(ctx, 3, 4, 6, 4, '#5ec48a');
  px(ctx, 4, 3, 4, 2, '#9bf5be');
  px(ctx, 5, 5, 2, 2, '#ffffff');
  px(ctx, 1, 5, 2, 1, '#4be8ff');
  px(ctx, 9, 5, 2, 1, '#4be8ff');
  px(ctx, 5, 8, 2, 2, '#2d5c46');
  return addOutline(c, '#07140d');
}

function buildRocketPadCanvas(frame: number): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(24, 40);
  // Launch pad deck & hazard stripes (always present)
  px(ctx, 2, 31, 20, 7, '#414a57');
  px(ctx, 3, 30, 18, 2, '#6c7785');
  px(ctx, 3, 36, 18, 2, '#292f38');
  for (let x = 3; x < 21; x += 4) {
    px(ctx, x, 34, 2, 2, '#f5c542');
    px(ctx, x + 2, 34, 2, 2, '#1c2129');
  }
  px(ctx, 2, 22, 2, 9, '#5e6b7c');
  px(ctx, 20, 22, 2, 9, '#5e6b7c');

  const stage = Math.min(5, frame);
  if (stage >= 1) {
    px(ctx, 7, 29, 3, 3, '#3b424d');
    px(ctx, 14, 29, 3, 3, '#3b424d');
    px(ctx, 10, 28, 4, 4, '#505a69');
    px(ctx, 7, 25, 10, 4, '#7d8a99');
    px(ctx, 8, 26, 8, 2, '#a7b5c4');
  }
  if (stage >= 2) {
    px(ctx, 7, 17, 10, 9, '#d6dee6');
    px(ctx, 8, 17, 3, 9, '#f2f6fa');
    px(ctx, 14, 17, 3, 9, '#9aa8b8');
    px(ctx, 7, 20, 10, 2, '#e87838');
  }
  if (stage >= 3) {
    px(ctx, 4, 24, 3, 5, '#c74838');
    px(ctx, 17, 24, 3, 5, '#c74838');
    px(ctx, 3, 27, 2, 3, '#ff6d4d');
    px(ctx, 19, 27, 2, 3, '#ff6d4d');
    px(ctx, 7, 11, 10, 7, '#cfd8e3');
    px(ctx, 8, 11, 3, 7, '#edf3f8');
    px(ctx, 14, 11, 3, 7, '#8e9dad');
  }
  if (stage >= 4) {
    px(ctx, 8, 7, 8, 5, '#dbe4ed');
    px(ctx, 10, 8, 4, 3, '#32a8cc');
    px(ctx, 11, 8, 2, 2, '#b8f4ff');
  }
  if (stage >= 5) {
    px(ctx, 9, 4, 6, 3, '#d9483b');
    px(ctx, 10, 2, 4, 2, '#ff6b52');
    px(ctx, 11, 0, 2, 2, '#ffe066');
  }
  if (frame === 6) {
    px(ctx, 6, 12, 1, 16, '#4be8ff');
    px(ctx, 17, 12, 1, 16, '#4be8ff');
    px(ctx, 9, 18, 6, 2, '#7cf2ff');
    px(ctx, 10, 14, 4, 2, '#b8fbff');
    px(ctx, 8, 30, 8, 2, '#4be8ff');
  }
  if (frame === 7) {
    px(ctx, 7, 30, 10, 4, '#ff7d26');
    px(ctx, 9, 32, 6, 5, '#ffd447');
    px(ctx, 10, 33, 4, 5, '#fff6bd');
    px(ctx, 5, 33, 3, 4, '#ff591f');
    px(ctx, 16, 33, 3, 4, '#ff591f');
  }
  return addGroundShadow(addOutline(c, '#0b0e14'), 12, 37, 10, 3, 0.45);
}

function buildAssemblerCanvas(active: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 24);
  // Base steel chassis
  px(ctx, 2, 10, 16, 12, '#3c4857');
  px(ctx, 3, 11, 14, 10, '#556578');
  px(ctx, 3, 11, 14, 2, '#7d91a8');
  // Top press hood
  px(ctx, 4, 4, 12, 7, '#2d3745');
  px(ctx, 5, 5, 10, 5, '#465466');
  px(ctx, 5, 5, 10, 1, '#92a7bf');
  // Exhaust pipe
  px(ctx, 13, 1, 3, 4, '#6e7e91');
  px(ctx, 13, 1, 3, 1, '#b8c9dc');
  // Orange industrial gear / piston band
  px(ctx, 5, 7, 10, 3, active ? '#ffb038' : '#a86b24');
  if (active) {
    px(ctx, 6, 8, 3, 1, '#fff0a6');
    px(ctx, 11, 8, 3, 1, '#fff0a6');
  }
  // Conveyor output slot
  px(ctx, 5, 15, 10, 5, '#1b222c');
  px(ctx, 6, 16, 8, 3, active ? '#4be8ff' : '#2c4252');
  if (active) {
    px(ctx, 7, 17, 6, 1, '#dcfbff');
  }
  // Bolts
  px(ctx, 3, 19, 1, 1, '#b8c9dc');
  px(ctx, 16, 19, 1, 1, '#b8c9dc');
  return addGroundShadow(addOutline(c, '#0b0e14'), 10, 22, 8, 2.5, 0.36);
}

function buildResearchStationCanvas(powered: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(20, 24);
  // Desk legs & base
  px(ctx, 2, 13, 16, 9, '#243a4f');
  px(ctx, 3, 12, 14, 4, '#365878');
  px(ctx, 3, 12, 14, 1, '#6895bd');
  // Front terminal screen & LEDs
  px(ctx, 4, 16, 7, 4, '#0f1c29');
  px(ctx, 5, 17, 5, 2, powered ? '#4be8ff' : '#244559');
  px(ctx, 13, 17, 2, 2, powered ? '#62f58a' : '#3a4a59');
  px(ctx, 15, 17, 1, 1, powered ? '#ffe066' : '#3a4a59');
  // Holographic projector cradle
  px(ctx, 6, 10, 8, 3, '#4c6d8a');
  px(ctx, 7, 10, 6, 1, '#8fb8db');
  // Floating crystal orb
  if (powered) {
    px(ctx, 7, 3, 6, 6, '#28b8db');
    px(ctx, 8, 2, 4, 8, '#4be8ff');
    px(ctx, 8, 4, 3, 3, '#e0fcff');
    px(ctx, 5, 5, 1, 1, '#9cf5ff');
    px(ctx, 14, 6, 1, 1, '#9cf5ff');
  } else {
    px(ctx, 8, 5, 4, 4, '#2a4c61');
    px(ctx, 9, 6, 2, 2, '#477694');
  }
  return addGroundShadow(addOutline(c, '#0b0e14'), 10, 22, 8, 2.5, 0.35);
}

function buildReinforcedWallCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 22);
  // Top face (beveled steel slab)
  px(ctx, 0, 2, 16, 7, '#58697d');
  px(ctx, 1, 3, 14, 5, '#6e8299');
  px(ctx, 1, 2, 14, 1, '#9fb6cf');
  // Front face (heavy bastion plate)
  px(ctx, 0, 9, 16, 12, '#344152');
  px(ctx, 1, 10, 14, 10, '#455569');
  // Recessed cross-brace
  px(ctx, 3, 12, 10, 6, '#2b3645');
  px(ctx, 4, 13, 8, 4, '#3a495c');
  px(ctx, 7, 12, 2, 6, '#5c7087');
  // Corner rivets
  px(ctx, 1, 10, 2, 2, '#99aec4');
  px(ctx, 13, 10, 2, 2, '#99aec4');
  px(ctx, 1, 18, 2, 2, '#8297ad');
  px(ctx, 13, 18, 2, 2, '#8297ad');
  // Bottom trim shadow
  px(ctx, 0, 20, 16, 2, '#1f2833');
  return addOutline(c, '#0b0e14');
}

function buildElectricLampCanvas(lit: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 22);
  // Base plate
  px(ctx, 3, 18, 6, 3, '#3c4a59');
  px(ctx, 4, 18, 4, 1, '#788fa6');
  // Steel pole
  px(ctx, 5, 8, 2, 11, '#586a7d');
  px(ctx, 5, 8, 1, 10, '#8ba2ba');
  // Lamp housing & glowing head
  px(ctx, 2, 2, 8, 6, '#394859');
  px(ctx, 3, 3, 6, 4, lit ? '#b8f0ff' : '#2c3d4f');
  if (lit) {
    px(ctx, 4, 4, 4, 2, '#ffffff');
    px(ctx, 3, 1, 6, 1, '#7cf2ff');
  }
  return addGroundShadow(addOutline(c, '#0b0e14'), 6, 20, 4, 1.8, 0.3);
}

function buildVibrationSensorCanvas(active: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 18);
  // Tripod legs
  px(ctx, 2, 12, 3, 5, '#465261');
  px(ctx, 11, 12, 3, 5, '#465261');
  px(ctx, 7, 13, 2, 4, '#36404d');
  // Seismic dish body
  px(ctx, 3, 8, 10, 5, '#596778');
  px(ctx, 4, 7, 8, 2, '#8b9cb0');
  // Dome beacon
  px(ctx, 5, 4, 6, 4, active ? '#ffd54a' : '#4a5666');
  if (active) {
    px(ctx, 6, 5, 4, 2, '#fff5ad');
    px(ctx, 7, 1, 2, 3, '#ffe066');
  } else {
    px(ctx, 7, 2, 2, 2, '#5c6b7a');
  }
  return addGroundShadow(addOutline(c, '#0b0e14'), 8, 16, 6, 2.2, 0.34);
}

function buildDecoyBeaconCanvas(active: boolean): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 24);
  // Base pad
  px(ctx, 2, 17, 12, 5, '#3b304a');
  px(ctx, 3, 17, 10, 2, '#624f7a');
  // Pylon tower & coils
  px(ctx, 5, 8, 6, 10, '#4f3a66');
  px(ctx, 4, 10, 8, 2, active ? '#c852ff' : '#433852');
  px(ctx, 4, 14, 8, 2, active ? '#c852ff' : '#433852');
  // Top lure crystal
  px(ctx, 5, 2, 6, 6, active ? '#e066ff' : '#493c57');
  if (active) {
    px(ctx, 6, 3, 4, 4, '#f7b8ff');
    px(ctx, 7, 4, 2, 2, '#ffffff');
    px(ctx, 7, 0, 2, 2, '#f08cff');
  } else {
    px(ctx, 7, 4, 2, 2, '#69577d');
  }
  return addGroundShadow(addOutline(c, '#0b0e14'), 8, 21, 6, 2.4, 0.38);
}

export class PixelSpriteAtlas {
  public readonly groundVariants = new Map<GroundType, HTMLCanvasElement[]>();
  public readonly ventCanvas: HTMLCanvasElement;
  public readonly treeTextures: readonly Texture[];
  public readonly glowTreeTexture: Texture;
  public readonly crystalTreeTexture: Texture;
  public readonly woodWallTexture: Texture;
  public readonly stoneWallBuiltTexture: Texture;
  public readonly alienGrassTextures: readonly Texture[];
  public readonly workbenchTexture: Texture;
  public readonly chestTexture: Texture;
  public readonly coreTextures: readonly Texture[];
  public readonly torchTextures: readonly Texture[];
  public readonly furnaceTextures: readonly Texture[];
  public readonly turretBaseTexture: Texture;
  public readonly relayTextures: readonly Texture[];
  public readonly generatorTextures: readonly Texture[];
  public readonly batteryTexture: Texture;
  public readonly solarPanelTextures: readonly Texture[];
  public readonly oxygenGeneratorTextures: readonly Texture[];
  public readonly geothermalGeneratorTextures: readonly Texture[];
  public readonly rocketPadTextures: readonly Texture[];
  public readonly assemblerTextures: readonly Texture[];
  public readonly researchStationTextures: readonly Texture[];
  public readonly reinforcedWallTexture: Texture;
  public readonly electricLampTextures: readonly Texture[];
  public readonly vibrationSensorTextures: readonly Texture[];
  public readonly decoyBeaconTextures: readonly Texture[];
  public readonly turretBarrelTexture: Texture;
  public readonly chargerTextures: readonly Texture[];
  public readonly burrowerTextures: readonly Texture[];
  public readonly burrowerMoundTextures: readonly Texture[];
  public readonly attractedTextures: readonly Texture[];
  public readonly flyerTextures: readonly Texture[];
  public readonly tankTextures: readonly Texture[];
  public readonly sporeTextures: readonly Texture[];
  public readonly nestTextures: Record<'small' | 'medium' | 'large', readonly Texture[]>;
  public readonly repairDroneTexture: Texture;
  public readonly dropBagTexture: Texture;
  public readonly playerTexture: Texture;
  private readonly surveyTextures = new Map<string, Texture>();
  private readonly playerPalettes = new Map<string, Texture>();

  /** 색을 고르지 않은 사람은 기본 색으로 그린다. 방향과 걸음마다 한 장씩 만들어 둔다. */
  public getPlayerTexture(suit: string, visor?: string, facing: PlayerFacing = 'down', step = 0): Texture {
    const key = `${visor ? `${suit}/${visor}` : 'base'}/${facing}/${step}`;
    const old = this.playerPalettes.get(key);
    if (old) return old;
    if (this.playerPalettes.size >= 720) return this.playerTexture;
    const next = toNearestTexture(visor ? buildPlayerCanvas(suit, visor, facing, step) : buildPlayerCanvas(undefined, undefined, facing, step));
    this.playerPalettes.set(key, next);
    return next;
  }

  constructor() {
    this.groundVariants.set(GroundType.Grass, [
      buildGroundVariant('#2f6e3a', '#4d994d', '#3a7d42', '#24582e', '#63b359', 1, 'grass'),
      buildGroundVariant('#31723c', '#52a150', '#3d8244', '#265c30', '#6dbf5f', 2, 'grass'),
      buildGroundVariant('#2d6938', '#4a944a', '#387840', '#23522c', '#5ca854', 3, 'grass'),
      buildGroundVariant('#30703b', '#4e9c4e', '#3b8042', '#24572d', '#68b85c', 4, 'grass'),
    ]);
    this.groundVariants.set(GroundType.Dirt, [
      buildGroundVariant('#6b4d31', '#8a6642', '#785738', '#523923', '#a37b50', 11, 'dirt'),
      buildGroundVariant('#6e5033', '#8c6945', '#7b5a3a', '#553b25', '#a67f54', 12, 'dirt'),
      buildGroundVariant('#66492e', '#85623f', '#735335', '#4e3521', '#9c754b', 13, 'dirt'),
      buildGroundVariant('#6c4e32', '#876441', '#775637', '#533923', '#a1794e', 14, 'dirt'),
    ]);
    this.groundVariants.set(GroundType.RockFloor, [
      buildGroundVariant('#474f5e', '#636d80', '#525b6c', '#363c48', '#788499', 21, 'rock'),
      buildGroundVariant('#4a5261', '#677185', '#555e70', '#383f4c', '#7c889e', 22, 'rock'),
      buildGroundVariant('#444c59', '#5e687a', '#4e5766', '#333945', '#727e91', 23, 'rock'),
      buildGroundVariant('#48505f', '#646e82', '#535c6e', '#373d4a', '#7a869b', 24, 'rock'),
    ]);
    this.groundVariants.set(GroundType.VolcanicFloor, [
      buildGroundVariant('#332424', '#4d3531', '#3f2b29', '#221717', '#b34724', 31, 'volcanic'),
      buildGroundVariant('#362625', '#523834', '#422d2b', '#241818', '#c45227', 32, 'volcanic'),
      buildGroundVariant('#302122', '#4a322f', '#3c2927', '#1f1515', '#a13f20', 33, 'volcanic'),
      buildGroundVariant('#342524', '#4f3632', '#402c2a', '#231717', '#bd4c26', 34, 'volcanic'),
    ]);
    this.groundVariants.set(GroundType.Lava, [
      buildGroundVariant('#eb4a15', '#ff9f24', '#f5691c', '#b3240b', '#ffe673', 41, 'lava'),
      buildGroundVariant('#e64714', '#ffa82e', '#f2651b', '#ad220a', '#fff08a', 42, 'lava'),
      buildGroundVariant('#ed4e18', '#ff981e', '#f76e1f', '#b5270c', '#ffe266', 43, 'lava'),
      buildGroundVariant('#e84915', '#ffa329', '#f4671c', '#b0240b', '#ffea7a', 44, 'lava'),
    ]);
    this.ventCanvas = buildVentCanvas();
    this.groundVariants.set(GroundType.GeothermalVent, [this.ventCanvas]);

    this.treeTextures = [
      toNearestTexture(buildPineTreeCanvas()),
      toNearestTexture(buildBroadleafTreeCanvas()),
    ];
    this.glowTreeTexture = toNearestTexture(buildGlowTreeCanvas());
    this.crystalTreeTexture = toNearestTexture(buildCrystalTreeCanvas());
    this.woodWallTexture = toNearestTexture(buildWoodWallCanvas());
    this.stoneWallBuiltTexture = toNearestTexture(buildStoneWallBuiltCanvas());
    this.alienGrassTextures = [0, 1].map((v) => toNearestTexture(buildAlienGrassCanvas(v)));
    this.workbenchTexture = toNearestTexture(buildWorkbenchCanvas());
    this.chestTexture = toNearestTexture(buildChestCanvas());
    this.coreTextures = [
      toNearestTexture(buildCoreCanvas(0)),
      toNearestTexture(buildCoreCanvas(1)),
    ];
    this.torchTextures = [
      toNearestTexture(buildTorchCanvas(0)),
      toNearestTexture(buildTorchCanvas(1)),
    ];
    this.furnaceTextures = [
      toNearestTexture(buildFurnaceCanvas(false)),
      toNearestTexture(buildFurnaceCanvas(true)),
    ];
    this.turretBaseTexture = toNearestTexture(buildTurretBaseCanvas());
    this.relayTextures = [
      toNearestTexture(buildRelayCanvas(0)),
      toNearestTexture(buildRelayCanvas(1)),
    ];
    this.generatorTextures = [
      toNearestTexture(buildGeneratorCanvas(false)),
      toNearestTexture(buildGeneratorCanvas(true)),
    ];
    this.batteryTexture = toNearestTexture(buildBatteryCanvas());
    this.solarPanelTextures = [
      toNearestTexture(buildSolarPanelCanvas(false)),
      toNearestTexture(buildSolarPanelCanvas(true)),
    ];
    this.oxygenGeneratorTextures = [
      toNearestTexture(buildOxygenGeneratorCanvas(false)),
      toNearestTexture(buildOxygenGeneratorCanvas(true)),
    ];
    this.geothermalGeneratorTextures = [
      toNearestTexture(buildGeothermalGeneratorCanvas(0)),
      toNearestTexture(buildGeothermalGeneratorCanvas(1)),
    ];
    this.rocketPadTextures = Array.from({ length: 8 }, (_, i) =>
      toNearestTexture(buildRocketPadCanvas(i)),
    );
    this.assemblerTextures = [
      toNearestTexture(buildAssemblerCanvas(false)),
      toNearestTexture(buildAssemblerCanvas(true)),
    ];
    this.researchStationTextures = [
      toNearestTexture(buildResearchStationCanvas(false)),
      toNearestTexture(buildResearchStationCanvas(true)),
    ];
    this.reinforcedWallTexture = toNearestTexture(buildReinforcedWallCanvas());
    this.electricLampTextures = [
      toNearestTexture(buildElectricLampCanvas(false)),
      toNearestTexture(buildElectricLampCanvas(true)),
    ];
    this.vibrationSensorTextures = [
      toNearestTexture(buildVibrationSensorCanvas(false)),
      toNearestTexture(buildVibrationSensorCanvas(true)),
    ];
    this.decoyBeaconTextures = [
      toNearestTexture(buildDecoyBeaconCanvas(false)),
      toNearestTexture(buildDecoyBeaconCanvas(true)),
    ];
    this.turretBarrelTexture = toNearestTexture(buildTurretBarrelCanvas());
    this.chargerTextures = [
      toNearestTexture(buildChargerCanvas(0)),
      toNearestTexture(buildChargerCanvas(1)),
    ];
    this.burrowerTextures = [
      toNearestTexture(buildBurrowerCanvas(0)),
      toNearestTexture(buildBurrowerCanvas(1)),
    ];
    this.burrowerMoundTextures = [
      toNearestTexture(buildBurrowerMoundCanvas(0)),
      toNearestTexture(buildBurrowerMoundCanvas(1)),
    ];
    this.flyerTextures = [0, 1].map((f) => toNearestTexture(buildFlyerCanvas(f)));
    this.tankTextures = [0, 1].map((f) => toNearestTexture(buildTankCanvas(f)));
    this.sporeTextures = [0, 1].map((f) => toNearestTexture(buildSporeCanvas(f)));
    this.attractedTextures = [
      toNearestTexture(buildAttractedCanvas(0)),
      toNearestTexture(buildAttractedCanvas(1)),
    ];
    this.nestTextures = {
      small: [
        toNearestTexture(buildNestCanvas('small', 0)),
        toNearestTexture(buildNestCanvas('small', 1)),
      ],
      medium: [
        toNearestTexture(buildNestCanvas('medium', 0)),
        toNearestTexture(buildNestCanvas('medium', 1)),
      ],
      large: [
        toNearestTexture(buildNestCanvas('large', 0)),
        toNearestTexture(buildNestCanvas('large', 1)),
      ],
    };
    this.repairDroneTexture = toNearestTexture(buildRepairDroneCanvas());
    this.dropBagTexture = toNearestTexture(buildDeathDropBagCanvas());
    this.playerTexture = toNearestTexture(buildPlayerCanvas());
  }

  public getGroundCanvas(ground: GroundType, wx: number, wy: number): HTMLCanvasElement {
    const arr = this.groundVariants.get(ground) ?? this.groundVariants.get(GroundType.Grass)!;
    if (arr.length === 1) return arr[0];
    return arr[hash2D(wx, wy, 97) % arr.length];
  }

  /** 착륙지에 박힌 대형 함선(7×4타일). 해치 타일의 아래 가운데에 맞춰 놓는다. */
  public getCrashedShipTexture(type: TileObjectType): Texture {
    const key = `crash/${type}`;
    let texture = this.surveyTextures.get(key);
    if (!texture) { texture = buildCrashedShip(type); this.surveyTextures.set(key, texture); }
    return texture;
  }

  /** 함선이 접혀 기지가 되는 단계. 0은 접히기 직전, 3이 완성된 기지다. */
  public getShipBaseTexture(stage: number): Texture {
    if (stage <= 0) return this.getCrashedShipTexture(TileObjectType.SurveyedWreck);
    const key = `base/${stage}`;
    let texture = this.surveyTextures.get(key);
    if (!texture) { texture = buildShipBase(stage); this.surveyTextures.set(key, texture); }
    return texture;
  }

  /** 이웃과 이어진 모양의 바위. links는 ROCK_LINK를 더한 값이다. */
  public getRockTexture(obj: TileObjectType, wx: number, wy: number, links: number): Texture {
    const mask = simplifyRockLinks(links);
    const variant = hash2D(wx, wy, 173) & 3;
    const key = `rock/${obj}/${mask}/${variant}`;
    let texture = this.surveyTextures.get(key);
    if (!texture) { texture = toNearestTexture(buildRockWallCanvas(mask, variant, ROCK_ORES[obj]?.[0], ROCK_ORES[obj]?.[1], ROCK_LUMPS[obj])); this.surveyTextures.set(key, texture); }
    return texture;
  }

  public getObjectTexture(
    obj: TileObjectType,
    wx: number,
    wy: number,
    animFrame: number,
  ): Texture | null {
    switch (obj) {
      case TileObjectType.AlienTree:
        return this.treeTextures[hash2D(wx, wy, 131) & 1];
      case TileObjectType.GlowTree:
        return this.glowTreeTexture;
      case TileObjectType.CrystalTree:
        return this.crystalTreeTexture;
      case TileObjectType.StoneWall: case TileObjectType.CopperOreWall: case TileObjectType.IronOreWall: case TileObjectType.RareOreWall:
      case TileObjectType.CoalWall: case TileObjectType.TinWall: case TileObjectType.QuartzWall:
      case TileObjectType.CrystalLump: case TileObjectType.IronLump: case TileObjectType.TitaniumLump: case TileObjectType.GlitterRock:
        return this.getRockTexture(obj, wx, wy, 0);
      case TileObjectType.ElevatorBroken: case TileObjectType.Elevator: case TileObjectType.Bedrock: {
        const kind = obj === TileObjectType.ElevatorBroken ? 'broken' : obj === TileObjectType.Elevator ? 'lift' : 'bedrock';
        let texture = this.surveyTextures.get(`cave/${kind}`);
        if (!texture) { texture = buildCaveProp(kind); this.surveyTextures.set(`cave/${kind}`, texture); }
        return texture;
      }
      case TileObjectType.AlloyFurnace: case TileObjectType.AutoMiner: case TileObjectType.Gatherer: case TileObjectType.Pipe: case TileObjectType.GlassWall: {
        const kind = obj === TileObjectType.AlloyFurnace ? 'alloy' : obj === TileObjectType.AutoMiner ? 'miner' : obj === TileObjectType.Gatherer ? 'gather' : obj === TileObjectType.Pipe ? 'pipe' : 'glass';
        const frame = kind === 'miner' || kind === 'gather' ? animFrame & 1 : 0;
        let texture = this.surveyTextures.get(`industry/${kind}/${frame}`);
        if (!texture) { texture = buildIndustryProp(kind, frame); this.surveyTextures.set(`industry/${kind}/${frame}`, texture); }
        return texture;
      }
      case TileObjectType.WoodWall:
        return this.woodWallTexture;
      case TileObjectType.StoneWallBuilt:
        return this.stoneWallBuiltTexture;
      case TileObjectType.AlienGrass:
        return this.alienGrassTextures[hash2D(wx, wy, 151) & 1];
      case TileObjectType.Workbench:
        return this.workbenchTexture;
      case TileObjectType.Chest:
        return this.chestTexture;
      case TileObjectType.Core:
        return this.coreTextures[animFrame & 1];
      case TileObjectType.Torch:
        return this.torchTextures[animFrame & 1];
      case TileObjectType.Furnace:
        return this.furnaceTextures[animFrame & 1];
      case TileObjectType.Turret:
        return this.turretBaseTexture;
      case TileObjectType.Relay:
        return this.relayTextures[animFrame & 1];
      case TileObjectType.Generator:
        return this.generatorTextures[animFrame & 1];
      case TileObjectType.Battery:
        return this.batteryTexture;
      case TileObjectType.SolarPanel:
        return this.solarPanelTextures[animFrame & 1];
      case TileObjectType.OxygenGenerator:
        return this.oxygenGeneratorTextures[animFrame & 1];
      case TileObjectType.GeothermalGenerator:
        return this.geothermalGeneratorTextures[animFrame & 1];
      case TileObjectType.RocketPad: {
        const idx = Math.max(0, Math.min(this.rocketPadTextures.length - 1, Math.floor(animFrame)));
        return this.rocketPadTextures[idx];
      }
      case TileObjectType.WildBerry: case TileObjectType.WildGrain: case TileObjectType.WildMushroom: {
        const key = `wild/${obj}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildWildPlant(obj); this.surveyTextures.set(key, texture); }
        return texture;
      }
      case TileObjectType.HangarFrame: case TileObjectType.DroneHangar: {
        const built = obj === TileObjectType.DroneHangar;
        const key = `hangar/${built ? 1 : 0}/${built ? animFrame & 1 : 0}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildHangar(built, animFrame & 1); this.surveyTextures.set(key, texture); }
        return texture;
      }
      case TileObjectType.OutpostCore: case TileObjectType.AntennaFrame: case TileObjectType.Antenna: {
        const built = obj !== TileObjectType.AntennaFrame;
        const key = `antenna/${built ? 1 : 0}/${built ? animFrame & 1 : 0}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildAntenna(built, animFrame & 1); this.surveyTextures.set(key, texture); }
        return texture;
      }
      case TileObjectType.GreenhouseWall: {
        const variant = Math.abs(wx * 5 + wy * 3) % 3;
        const key = `greenhouse/${variant}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildGreenhouseWall(variant); this.surveyTextures.set(key, texture); }
        return texture;
      }
      case TileObjectType.Vine: {
        let texture = this.surveyTextures.get('vine');
        if (!texture) { texture = buildVine(); this.surveyTextures.set('vine', texture); }
        return texture;
      }
      case TileObjectType.GreenhouseFrame: case TileObjectType.Greenhouse: case TileObjectType.GrowTray:
      case TileObjectType.CookTable: case TileObjectType.HeartyPot: {
        const kind = obj === TileObjectType.GreenhouseFrame ? 'frame' : obj === TileObjectType.Greenhouse ? 'dome'
          : obj === TileObjectType.GrowTray ? 'tray' : obj === TileObjectType.CookTable ? 'cook' : 'pot';
        let texture = this.surveyTextures.get(`farm/${kind}`);
        if (!texture) { texture = buildFarmProp(kind); this.surveyTextures.set(`farm/${kind}`, texture); }
        return texture;
      }
      case TileObjectType.Planter: {
        const key = `planter/${animFrame}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildPlanter(animFrame); this.surveyTextures.set(key, texture); }
        return texture;
      }
      case TileObjectType.CargoBulkhead: {
        const variant = Math.abs(wx * 7 + wy * 13) % 4;
        const key = `bulkhead/${variant}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildBulkhead(variant); this.surveyTextures.set(key, texture); }
        return texture;
      }
      case TileObjectType.CargoCrate: {
        let texture = this.surveyTextures.get('crate');
        if (!texture) { texture = buildCargoCrate(); this.surveyTextures.set('crate', texture); }
        return texture;
      }
      case TileObjectType.Assembler:
        return this.assemblerTextures[animFrame & 1];
      case TileObjectType.ResearchStation:
        return this.researchStationTextures[animFrame & 1];
      case TileObjectType.ReinforcedWall:
        return this.reinforcedWallTexture;
      case TileObjectType.ElectricLamp:
        return this.electricLampTextures[animFrame & 1];
      case TileObjectType.VibrationSensor:
        return this.vibrationSensorTextures[animFrame & 1];
      case TileObjectType.DecoyBeacon:
        return this.decoyBeaconTextures[animFrame & 1];
      case TileObjectType.PowerSwitch: case TileObjectType.ElectricFence: case TileObjectType.DischargeCoil:
      case TileObjectType.ShipWreck: case TileObjectType.SurveyedWreck: case TileObjectType.RestoredWreck:
      case TileObjectType.AncientTerminal: case TileObjectType.SurveyedTerminal: case TileObjectType.GeothermalVent: {
        const key = `${obj}/${animFrame & 1}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildSurveyObject(obj, (animFrame & 1) === 1); this.surveyTextures.set(key, texture); }
        return texture;
      }
      default:
        return null;
    }
  }

  public static isWildflowerTile(wx: number, wy: number): number {
    // Returns 0 (none) or 1..3 (golden/coral/white blossom cluster)
    const h = hash2D(wx, wy, 251) % 37;
    if (h === 0) return 1;
    if (h === 1) return 2;
    if (h === 2) return 3;
    return 0;
  }

  public dispose(): void {
    for (const t of this.playerPalettes.values()) t.destroy(true);
    for (const t of this.surveyTextures.values()) t.destroy(true);
    for (const t of this.treeTextures) t.destroy(true);
    this.glowTreeTexture.destroy(true);
    this.crystalTreeTexture.destroy(true);
    this.woodWallTexture.destroy(true);
    this.stoneWallBuiltTexture.destroy(true);
    for (const t of this.alienGrassTextures) t.destroy(true);
    this.workbenchTexture.destroy(true);
    this.chestTexture.destroy(true);
    for (const t of this.coreTextures) t.destroy(true);
    for (const t of this.torchTextures) t.destroy(true);
    for (const t of this.furnaceTextures) t.destroy(true);
    this.turretBaseTexture.destroy(true);
    for (const t of this.relayTextures) t.destroy(true);
    for (const t of this.generatorTextures) t.destroy(true);
    this.batteryTexture.destroy(true);
    for (const t of this.solarPanelTextures) t.destroy(true);
    for (const t of this.oxygenGeneratorTextures) t.destroy(true);
    for (const t of this.geothermalGeneratorTextures) t.destroy(true);
    for (const t of this.rocketPadTextures) t.destroy(true);
    for (const t of this.assemblerTextures) t.destroy(true);
    for (const t of this.researchStationTextures) t.destroy(true);
    this.reinforcedWallTexture.destroy(true);
    for (const t of this.electricLampTextures) t.destroy(true);
    for (const t of this.vibrationSensorTextures) t.destroy(true);
    for (const t of this.decoyBeaconTextures) t.destroy(true);
    this.turretBarrelTexture.destroy(true);
    for (const t of this.chargerTextures) t.destroy(true);
    for (const t of this.burrowerTextures) t.destroy(true);
    for (const t of this.burrowerMoundTextures) t.destroy(true);
    for (const t of [...this.attractedTextures, ...this.flyerTextures, ...this.tankTextures, ...this.sporeTextures]) t.destroy(true);
    for (const arr of Object.values(this.nestTextures)) {
      for (const t of arr) t.destroy(true);
    }
    this.repairDroneTexture.destroy(true);
    this.dropBagTexture.destroy(true);
    this.playerTexture.destroy(true);
  }
}
