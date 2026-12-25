import { Texture } from 'pixi.js';
import { TileObjectType } from '../../core';
import { NO_OUTFIT, type Outfit } from '../../core/combat/outfit';
import { lookOf } from './outfitLook';
import type { WildKind } from '../../core';
import { fineAttracted, fineBeast, fineBurrower, fineCavebear, fineFrosthorn, fineMagmaw, fineFiremane, fineRockback, fineSpitter, fineGrazer, fineCharger, fineFlyer, fineMound, fineNest, finePlayer, fineSpore, fineTank } from './fineCreatures';
import { fineBerryBush, fineCrystalTree, fineRock } from './fineNature';
import { WAVE_FRAMES, birch, crag, fir, frond, glowCap, glowOak, glowWillow, oak, spruce, type Colour, type Glow } from './forest';
import { landscape, type Grove } from './landscape';
import { ROCK_LINK, fineTexture, groundShadow, isFine, refine } from './pixelRefine';

export { ROCK_LINK, TILE_PX, smoothNoise } from './pixelRefine';


/** 카드 그림은 예전처럼 거친 도트로 그린다. 게임 화면의 그림은 모두 촘촘하게 다듬는다. */
let coarse = false;
export function coarseArt<R>(draw: () => R): R {
  const before = coarse;
  coarse = true;
  try { return draw(); } finally { coarse = before; }
}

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

export function addOutline(canvas: HTMLCanvasElement, color: string): HTMLCanvasElement {
  if (!coarse) return refine(canvas, color);
  const w = canvas.width;
  const h = canvas.height;
  const srcCtx = canvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [out, outCtx] = makeCanvas(w, h);

  outCtx.fillStyle = color;
  for (let y = 0; y < h; y++) {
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
  if (isFine(canvas)) return groundShadow(canvas, cx, cy, rx, ry, alpha);
  const [out, outCtx] = makeCanvas(canvas.width, canvas.height);
  outCtx.fillStyle = `rgba(10, 22, 16, ${alpha})`;
  outCtx.beginPath();
  outCtx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  outCtx.fill();
  outCtx.drawImage(canvas, 0, 0);
  return out;
}

/** 색 있는 숲의 나무. 처음 보일 때 한 장씩 그리고, 같은 나무는 숲끼리 나눠 쓴다. */
const GROVES: Record<Grove, readonly string[]> = {
  teal: ['fir/0', 'fir/1', 'fir/2', 'fir/0', 'oak/1/teal'],
  green: ['oak/1/moss', 'fir/1', 'oak/0/moss'],
  lemon: ['oak/0/lemon', 'oak/1/moss', 'fir/1'],
  amber: ['oak/0/amber', 'oak/1/amber', 'oak/0/lemon', 'fir/0'],
  plum: ['oak/1/plum', 'oak/0/plum', 'fir/2'],
};
/** 발광수의 모양. 발광 숲에는 여러 모양과 빛깔이 섞이고, 암석 지대에는 붉은 나무와 굽은 소나무가 선다. */
const GLOW_GROVES = {
  forest: ['willow/0/glow', 'glow/1/glow', 'cap/0/violet', 'glow/0/azure', 'willow/0/violet', 'cap/1/azure', 'glow/1/violet'],
  rocks: ['crag/0/ember', 'glow/0/ember', 'crag/1/ember', 'glow/1/ember', 'glow/1/glow'],
} as const;
function paintGrove(name: string, wave: number | null): HTMLCanvasElement {
  const [shape, kind, colour] = name.split('/');
  const glow = colour as Glow;
  if (shape === 'willow') return glowWillow(wave, glow);
  if (shape === 'cap') return glowCap(wave, glow, Number(kind));
  if (shape === 'crag') return crag(wave, Number(kind));
  if (shape === 'glow') return glowOak(wave, glow, Number(kind));
  return shape === 'fir' ? fir(Number(kind), wave) : oak(kind === '1' ? 1 : 0, wave, colour as Colour);
}
/** 첫 그림은 고요하고, 나머지는 물결이 왼쪽에서 오른쪽으로 지나간다. */
const waved = (paint: (wave: number | null) => HTMLCanvasElement): Texture[] =>
  Array.from({ length: WAVE_FRAMES }, (_, i) => toNearestTexture(paint(i ? (i - 0.5) / (WAVE_FRAMES - 1) : null)));

export function toNearestTexture(canvas: HTMLCanvasElement): Texture {
  return fineTexture(isFine(canvas) ? canvas : refine(canvas));
}

/** 캐면 없어지는 덩어리: [어두운 면, 밝은 면, 반짝임]. 광맥의 납작한 점과 달리 굵은 결정이 솟아 있다. */
const ROCK_LUMPS: Partial<Record<TileObjectType, readonly [string, string, string]>> = {
  [TileObjectType.CrystalLump]: ['#c4204a', '#ff4d72', '#ffd0da'],
  [TileObjectType.IronLump]: ['#7f95b3', '#c3d6ee', '#ffffff'],
  [TileObjectType.TitaniumLump]: ['#7a3fd0', '#b678ff', '#f3d6ff'],
  [TileObjectType.GlitterRock]: ['#c98612', '#ffd23f', '#fffbe0'],
};


export function isRockWall(obj: TileObjectType): boolean {
  return obj === TileObjectType.StoneWall || obj === TileObjectType.CopperOreWall || obj === TileObjectType.IronOreWall ||
    obj === TileObjectType.RareOreWall || obj === TileObjectType.BlackIronWall || obj === TileObjectType.FrostIronWall || obj === TileObjectType.HeartStoneWall || obj === TileObjectType.CoalWall || obj === TileObjectType.TinWall ||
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

const ROCK_ORES: Partial<Record<TileObjectType, readonly [string, string]>> = {
  [TileObjectType.CopperOreWall]: ['#ff3d63', '#ffb3c2'],
  [TileObjectType.IronOreWall]: ['#b8cde8', '#ffffff'],
  [TileObjectType.RareOreWall]: ['#b06cff', '#f0c4ff'],
  [TileObjectType.BlackIronWall]: ['#26335f', '#8fb4ff'],
  [TileObjectType.FrostIronWall]: ['#43b9e6', '#f0fdff'],
  [TileObjectType.HeartStoneWall]: ['#ff4f2a', '#ffe0a0'],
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
  if (type === TileObjectType.WildBerry) return toNearestTexture(fineBerryBush());
  const [c, ctx] = makeCanvas(16, 18);
  if (type === TileObjectType.WildGrain) {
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

/** 전초기지의 안테나. 접시는 두 장을 번갈아 그려 돈다. */
function buildAntenna(frame: number): Texture {
  const [c, ctx] = makeCanvas(32, 48);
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

/** 재배판, 조리대, 냄비. */
function buildFarmProp(kind: 'tray' | 'cook' | 'pot'): Texture {
  const [c, ctx] = makeCanvas(32, 32);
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
function buildCaveProp(kind: 'broken' | 'lift' | 'bedrock' | 'shaft'): Texture {
  const [c, ctx] = makeCanvas(16, kind === 'bedrock' ? 24 : 32);
  if (kind === 'bedrock') {
    px(ctx, 0, 0, 16, 24, '#14161d'); px(ctx, 0, 0, 16, 6, '#262a36'); px(ctx, 3, 10, 5, 3, '#1f2330'); px(ctx, 9, 17, 4, 3, '#1f2330');
    return toNearestTexture(c);
  }
  if (kind === 'shaft') {
    // 나무 버팀대 사이로 뚫린 검은 구멍과 사다리
    px(ctx, 1, 18, 14, 12, '#3a3f4e'); px(ctx, 2, 19, 12, 10, '#0a0b12'); px(ctx, 3, 27, 10, 1, '#1b2030');
    px(ctx, 1, 6, 2, 22, '#7a5230'); px(ctx, 13, 6, 2, 22, '#7a5230'); px(ctx, 0, 5, 16, 3, '#a9743f'); px(ctx, 0, 5, 16, 1, '#d39a5c');
    px(ctx, 5, 9, 1, 18, '#c9a063'); px(ctx, 10, 9, 1, 18, '#c9a063'); for (let y = 11; y < 27; y += 3) px(ctx, 6, y, 4, 1, y > 20 ? '#7a5e3a' : '#e3bf7c');
    px(ctx, 13, 9, 2, 3, '#7cf2ff');
    return toNearestTexture(addOutline(c, '#171d29'));
  }
  px(ctx, 1, 4, 3, 26, '#56747a'); px(ctx, 12, 4, 3, 26, '#56747a'); px(ctx, 1, 3, 14, 3, '#a9bcae');
  px(ctx, 4, 27, 8, 3, '#6c7784'); px(ctx, 7, 6, 2, kind === 'lift' ? 8 : 3, '#cbd8de');
  if (kind === 'lift') { px(ctx, 4, 14, 8, 13, '#8fa8b4'); px(ctx, 6, 16, 4, 6, '#2b4a53'); px(ctx, 7, 1, 2, 2, '#5ef2ff'); }
  else { px(ctx, 3, 19, 9, 8, '#6a5446'); px(ctx, 5, 21, 2, 2, '#ff6e66'); px(ctx, 10, 9, 1, 8, '#cbd8de'); }
  return toNearestTexture(addOutline(c, '#171d29'));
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

/** 카드에 그리는 거친 캐릭터. 게임 화면의 캐릭터는 fineCreatures가 그린다. */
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
  } else if (type === TileObjectType.Gate) {
    px(ctx, 1, 4, 3, 15, '#5f6977'); px(ctx, 12, 4, 3, 15, '#5f6977'); px(ctx, 1, 3, 14, 3, '#8f99a8');
    px(ctx, 4, 7, 4, 12, '#a66a3c'); px(ctx, 9, 7, 3, 12, '#a66a3c'); px(ctx, 4, 7, 8, 2, '#d29a5c'); px(ctx, 4, 14, 8, 2, '#6e4429'); px(ctx, 8, 7, 1, 12, '#3a2414');
  } else if (type === TileObjectType.StoneThrower) {
    // 나무 틀 위의 던지개와 쌓아 둔 돌
    px(ctx, 2, 12, 12, 2, '#8a5a30'); px(ctx, 2, 12, 12, 1, '#c48d4f'); px(ctx, 3, 7, 2, 6, '#7a4d26'); px(ctx, 11, 7, 2, 6, '#7a4d26'); px(ctx, 3, 8, 10, 1, '#573619');
    for (let i = 0; i < 6; i++) px(ctx, 7 - i * (active ? 0 : 1), 9 - i, 2, 2, '#d39a5c');
    px(ctx, active ? 6 : 1, 2, 4, 3, '#9ea8b8'); px(ctx, active ? 6 : 1, 2, 4, 1, '#d1dae6');
    px(ctx, 9, 10, 3, 2, '#8b96a2'); px(ctx, 12, 11, 2, 2, '#b4bec8');
  } else if (type === TileObjectType.SpikeTrap) {
    px(ctx, 1, 16, 14, 3, '#4a525f');
    for (const x of [2, 6, 10]) { px(ctx, x, 13, 3, 3, '#8f99a8'); px(ctx, x + 1, 10, 1, 3, '#dbe4ed'); }
  } else if (type === TileObjectType.StickyBog) {
    px(ctx, 2, 11, 12, 8, '#4d6b2a'); px(ctx, 1, 13, 14, 4, '#4d6b2a'); px(ctx, 4, 13, 8, 4, '#77a83a');
    px(ctx, 5, 14, 2, 2, '#b8e06a'); px(ctx, 10, 15, 2, 1, '#b8e06a'); px(ctx, 3, 12, 2, 1, '#b8e06a');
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

/** 강철 벽: 강화 벽에 푸른 강판을 덧대고 못을 박았다. */
function buildSteelWallCanvas(): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 20);
  px(ctx, 1, 2, 14, 11, '#8fa6c4'); px(ctx, 1, 2, 14, 2, '#dbe8f8'); px(ctx, 1, 13, 14, 6, '#48586f'); px(ctx, 1, 12, 14, 1, '#b9cbe2');
  px(ctx, 7, 3, 2, 16, '#5d7190'); px(ctx, 7, 3, 1, 9, '#c6d6ea'); px(ctx, 3, 6, 3, 1, '#a9bdd6'); px(ctx, 10, 9, 3, 1, '#a9bdd6');
  for (const x of [2, 5, 10, 13]) for (const y of [4, 10, 15]) px(ctx, x, y, 1, 1, y > 12 ? '#8fa6c4' : '#f4faff');
  return addOutline(c, '#141b28');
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
  /** 나무 종류마다 고요한 그림과, 바람 물결이 지나가는 그림들. */
  public readonly treeTextures: ReadonlyArray<readonly Texture[]>;
  public readonly glowTreeTextures: readonly Texture[];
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
  public readonly steelWallTexture: Texture;
  public readonly electricLampTextures: readonly Texture[];
  public readonly vibrationSensorTextures: readonly Texture[];
  public readonly decoyBeaconTextures: readonly Texture[];
  public readonly turretBarrelTexture: Texture;
  public readonly chargerTextures: readonly Texture[];
  public readonly animalTextures: Record<WildKind, readonly Texture[]>;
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
  public getPlayerTexture(suit: string, visor?: string, facing: PlayerFacing = 'down', step = 0, outfit: Outfit = NO_OUTFIT): Texture {
    const key = `${visor ? `${suit}/${visor}` : 'base'}/${facing}/${step}/${outfit.join('.')}`;
    const old = this.playerPalettes.get(key);
    if (old) return old;
    // 옷까지 섞이면 가짓수가 많다. 오래된 것부터 잊는다(그리는 중일 수 있어 지우지는 않는다).
    if (this.playerPalettes.size >= 720) this.playerPalettes.delete(this.playerPalettes.keys().next().value!);
    const look = lookOf(outfit);
    const next = toNearestTexture(visor ? finePlayer(suit, visor, facing, step, look) : finePlayer(undefined, undefined, facing, step, look));
    this.playerPalettes.set(key, next);
    return next;
  }

  constructor() {
    this.treeTextures = [
      (wave: number | null) => oak(0, wave), (wave: number | null) => oak(1, wave), (wave: number | null) => oak(1, wave, 'gold'), birch,
      (wave: number | null) => spruce(0, wave), (wave: number | null) => spruce(1, wave),
    ].map(waved);
    this.glowTreeTextures = waved(glowOak);
    this.crystalTreeTexture = toNearestTexture(fineCrystalTree());
    this.woodWallTexture = toNearestTexture(buildWoodWallCanvas());
    this.stoneWallBuiltTexture = toNearestTexture(buildStoneWallBuiltCanvas());
    this.alienGrassTextures = [0, 1].map((v) => toNearestTexture(frond(v)));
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
    this.steelWallTexture = toNearestTexture(buildSteelWallCanvas());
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
    const pair = (draw: (frame: number) => HTMLCanvasElement): readonly Texture[] => [toNearestTexture(draw(0)), toNearestTexture(draw(1))];
    this.animalTextures = { grazer: pair(fineGrazer), beast: pair(fineBeast), rockback: pair(fineRockback), spitter: pair(fineSpitter), firemane: pair(fineFiremane), cavebear: pair(fineCavebear), frosthorn: pair(fineFrosthorn), magmaw: pair(fineMagmaw) };
    this.chargerTextures = [
      toNearestTexture(fineCharger(0)),
      toNearestTexture(fineCharger(1)),
    ];
    this.burrowerTextures = [
      toNearestTexture(fineBurrower(0)),
      toNearestTexture(fineBurrower(1)),
    ];
    this.burrowerMoundTextures = [
      toNearestTexture(fineMound(0)),
      toNearestTexture(fineMound(1)),
    ];
    this.flyerTextures = [0, 1].map((f) => toNearestTexture(fineFlyer(f)));
    this.tankTextures = [0, 1].map((f) => toNearestTexture(fineTank(f)));
    this.sporeTextures = [0, 1].map((f) => toNearestTexture(fineSpore(f)));
    this.attractedTextures = [
      toNearestTexture(fineAttracted(0)),
      toNearestTexture(fineAttracted(1)),
    ];
    this.nestTextures = {
      small: [
        toNearestTexture(fineNest('small', 0)),
        toNearestTexture(fineNest('small', 1)),
      ],
      medium: [
        toNearestTexture(fineNest('medium', 0)),
        toNearestTexture(fineNest('medium', 1)),
      ],
      large: [
        toNearestTexture(fineNest('large', 0)),
        toNearestTexture(fineNest('large', 1)),
      ],
    };
    this.repairDroneTexture = toNearestTexture(buildRepairDroneCanvas());
    this.dropBagTexture = toNearestTexture(buildDeathDropBagCanvas());
    this.playerTexture = toNearestTexture(finePlayer());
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
    const variant = (wx & 1) | ((wy & 1) << 1), kind = landscape()?.rock(wx, wy) ?? 'stone';
    const key = `rock/${kind}/${obj}/${mask}/${variant}`;
    let texture = this.surveyTextures.get(key);
    if (!texture) { texture = toNearestTexture(fineRock(mask, variant, kind, ROCK_ORES[obj], ROCK_LUMPS[obj])); this.surveyTextures.set(key, texture); }
    return texture;
  }

  private readonly groveTextures = new Map<string, Texture>();
  private groveMade = 0;
  private groveTexture(names: readonly string[], pick: number, frame: number): Texture {
    const name = names[pick % names.length]!;
    // 발광수는 종류가 많아 물결 그림을 세 장만 둔다(폰의 메모리).
    if (frame && !/^(oak|fir)/.test(name)) frame |= 1;
    const key = `${name}/${frame}`;
    let texture = this.groveTextures.get(key);
    // 흔들리는 그림은 한 장씩 틈을 두고 만든다. 그동안은 가만히 선 그림을 쓴다.
    if (!texture && frame) {
      const still = this.groveTextures.get(`${name}/0`), now = performance.now();
      if (still && now - this.groveMade < 80) return still;
      this.groveMade = now;
    }
    if (!texture) { texture = toNearestTexture(paintGrove(name, frame ? (frame - 0.5) / (WAVE_FRAMES - 1) : null)); this.groveTextures.set(key, texture); }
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
        { const grove = landscape()?.grove(wx, wy); if (grove) return this.groveTexture(GROVES[grove], hash2D(wx, wy, 131), animFrame % WAVE_FRAMES); }
        return this.treeTextures[hash2D(wx, wy, 131) % this.treeTextures.length]![animFrame % WAVE_FRAMES]!;
      case TileObjectType.GlowTree:
        { const land = landscape(); if (land) return this.groveTexture(GLOW_GROVES[land.glowing(wx, wy) > 0.5 ? 'forest' : 'rocks'], hash2D(wx, wy, 137) >>> 3, animFrame % WAVE_FRAMES); }
        return this.glowTreeTextures[animFrame % WAVE_FRAMES]!;
      case TileObjectType.CrystalTree:
        return this.crystalTreeTexture;
      case TileObjectType.StoneWall: case TileObjectType.CopperOreWall: case TileObjectType.IronOreWall: case TileObjectType.RareOreWall: case TileObjectType.BlackIronWall: case TileObjectType.FrostIronWall: case TileObjectType.HeartStoneWall:
      case TileObjectType.CoalWall: case TileObjectType.TinWall: case TileObjectType.QuartzWall:
      case TileObjectType.CrystalLump: case TileObjectType.IronLump: case TileObjectType.TitaniumLump: case TileObjectType.GlitterRock:
        return this.getRockTexture(obj, wx, wy, 0);
      case TileObjectType.ElevatorBroken: case TileObjectType.Elevator: case TileObjectType.Bedrock: case TileObjectType.DeepShaft: {
        const kind = obj === TileObjectType.ElevatorBroken ? 'broken' : obj === TileObjectType.Elevator ? 'lift' : obj === TileObjectType.DeepShaft ? 'shaft' : 'bedrock';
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
      case TileObjectType.OutpostCore: {
        const key = `antenna/${animFrame & 1}`;
        let texture = this.surveyTextures.get(key);
        if (!texture) { texture = buildAntenna(animFrame & 1); this.surveyTextures.set(key, texture); }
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
      case TileObjectType.GrowTray:
      case TileObjectType.CookTable: case TileObjectType.HeartyPot: {
        const kind = obj === TileObjectType.GrowTray ? 'tray' : obj === TileObjectType.CookTable ? 'cook' : 'pot';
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
      case TileObjectType.SteelWall:
        return this.steelWallTexture;
      case TileObjectType.ReinforcedWall:
        return this.reinforcedWallTexture;
      case TileObjectType.ElectricLamp:
        return this.electricLampTextures[animFrame & 1];
      case TileObjectType.VibrationSensor:
        return this.vibrationSensorTextures[animFrame & 1];
      case TileObjectType.DecoyBeacon:
        return this.decoyBeaconTextures[animFrame & 1];
      case TileObjectType.PowerSwitch: case TileObjectType.ElectricFence: case TileObjectType.DischargeCoil:
      case TileObjectType.Gate: case TileObjectType.SpikeTrap: case TileObjectType.StickyBog: case TileObjectType.StoneThrower:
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

  public dispose(): void {
    for (const t of this.playerPalettes.values()) t.destroy(true);
    for (const t of this.surveyTextures.values()) t.destroy(true);
    for (const t of [...this.treeTextures.flat(), ...this.glowTreeTextures, ...this.groveTextures.values()]) t.destroy(true);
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
    this.steelWallTexture.destroy(true);
    for (const t of this.electricLampTextures) t.destroy(true);
    for (const t of this.vibrationSensorTextures) t.destroy(true);
    for (const t of this.decoyBeaconTextures) t.destroy(true);
    this.turretBarrelTexture.destroy(true);
    for (const t of [...this.chargerTextures, ...Object.values(this.animalTextures).flat()]) t.destroy(true);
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
