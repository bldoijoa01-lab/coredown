import { ItemId } from '../../core';
import { storageThemeVars } from './storageArt';

export type HudIconKind =
  | 'hp'
  | 'dash'
  | 'slam'
  | 'rush'
  | 'parry'
  | 'whirl'
  | 'star'
  | 'master'
  | 'ride'
  | 'o2'
  | 'power'
  | 'sun'
  | 'moon'
  | 'core'
  | 'warn'
  | 'work'
  | 'combat'
  | 'bag'
  | 'lobby'
  | 'overlayPower'
  | 'overlayBuild'
  | 'overlayO2'
  | 'shield'
  | 'nest'
  | 'rocket'
  | 'audio'
  | 'assembler'
  | 'research';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function p(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function outlineCanvas(src: HTMLCanvasElement, color = '#090e17'): HTMLCanvasElement {
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d')!;
  const data = sctx.getImageData(0, 0, w, h).data;
  const [out, octx] = makeCanvas(w, h);
  octx.fillStyle = color;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 20) continue;
      const up = y > 0 && data[((y - 1) * w + x) * 4 + 3] > 180;
      const dn = y < h - 1 && data[((y + 1) * w + x) * 4 + 3] > 180;
      const lf = x > 0 && data[(y * w + (x - 1)) * 4 + 3] > 180;
      const rt = x < w - 1 && data[(y * w + (x + 1)) * 4 + 3] > 180;
      if (up || dn || lf || rt) octx.fillRect(x, y, 1, 1);
    }
  }
  octx.drawImage(src, 0, 0);
  return out;
}

/**
 * Draws a single logical pixel as a crisp `scale x scale` CSS pixel block.
 */
function sp(
  ctx: CanvasRenderingContext2D,
  scale: number,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x) * scale, Math.floor(y) * scale, Math.floor(w) * scale, Math.floor(h) * scale);
}

/**
 * Chunky 18x18 logical (36x36 px @2x) panel frame.
 * Corner slice = 6 logical = 12 CSS px. Center (6..11) stays transparent (no `fill`).
 */
function makePanelSlice(opts: {
  bg: string;
  outer: string;
  frameMid: string;
  bevelLight: string;
  bevelDark: string;
  innerBorder: string;
  rivet?: string;
  rivetHi?: string;
  brackets?: string;
}): string {
  const S = 2;
  const N = 18;
  const [c, ctx] = makeCanvas(N * S, N * S);
  const { bg, outer, frameMid, bevelLight, bevelDark, innerBorder, rivet, rivetHi, brackets } = opts;

  // Fill chamfered outer silhouette (2-step pixel corners cut transparent)
  sp(ctx, S, 2, 0, N - 4, N, outer);
  sp(ctx, S, 0, 2, N, N - 4, outer);
  sp(ctx, S, 1, 1, N - 2, N - 2, outer);

  // Mid metallic frame fill inside outline (chamfered corners remain `outer`)
  sp(ctx, S, 2, 1, N - 4, N - 2, frameMid);
  sp(ctx, S, 1, 2, N - 2, N - 4, frameMid);

  // Crisp 1-logical-px (2px) outer bevel highlight (top/left) & shadow (bottom/right)
  sp(ctx, S, 2, 1, N - 4, 1, bevelLight);
  sp(ctx, S, 1, 2, 1, N - 4, bevelLight);
  sp(ctx, S, 2, N - 2, N - 4, 1, bevelDark);
  sp(ctx, S, N - 2, 2, 1, N - 4, bevelDark);
  // Subtle diagonal transition at bottom-left & top-right corners
  sp(ctx, S, 1, N - 3, 1, 1, frameMid);
  sp(ctx, S, N - 3, 1, 1, 1, frameMid);

  // Subtle metallic edge seam dots along mid band
  sp(ctx, S, 6, 3, 6, 1, bevelLight);
  sp(ctx, S, 3, 6, 1, 6, bevelLight);
  sp(ctx, S, 6, N - 4, 6, 1, bevelDark);
  sp(ctx, S, N - 4, 6, 1, 6, bevelDark);

  // Inner dark recessed groove at logical 4 & matching outer edge backing at logical 5
  sp(ctx, S, 4, 4, N - 8, N - 8, innerBorder);
  sp(ctx, S, 5, 5, N - 10, N - 10, bg);

  // Transparent center (6..11 logical = 12..23 px) so CSS background-color + dither shows cleanly
  ctx.clearRect(6 * S, 6 * S, 6 * S, 6 * S);

  // Chunky 2x2 logical steel corner rivets with bright specular dot
  if (rivet) {
    const hi = rivetHi ?? '#eef7ff';
    const corners: Array<[number, number]> = [
      [2, 2],
      [N - 4, 2],
      [2, N - 4],
      [N - 4, N - 4],
    ];
    for (const [rx, ry] of corners) {
      sp(ctx, S, rx, ry, 2, 2, rivet);
      sp(ctx, S, rx, ry, 1, 1, hi);
      sp(ctx, S, rx + 1, ry + 1, 1, 1, outer);
    }
  }

  // Optional glowing L-shaped corner brackets hugging the chamfered corners
  if (brackets) {
    sp(ctx, S, 2, 0, 3, 1, brackets);
    sp(ctx, S, 1, 1, 1, 1, brackets);
    sp(ctx, S, 0, 2, 1, 3, brackets);

    sp(ctx, S, N - 5, 0, 3, 1, brackets);
    sp(ctx, S, N - 2, 1, 1, 1, brackets);
    sp(ctx, S, N - 1, 2, 1, 3, brackets);

    sp(ctx, S, 2, N - 1, 3, 1, brackets);
    sp(ctx, S, 1, N - 2, 1, 1, brackets);
    sp(ctx, S, 0, N - 5, 1, 3, brackets);

    sp(ctx, S, N - 5, N - 1, 3, 1, brackets);
    sp(ctx, S, N - 2, N - 2, 1, 1, brackets);
    sp(ctx, S, N - 1, N - 5, 1, 3, brackets);
  }

  return c.toDataURL('image/png');
}

/**
 * Chunky 14x14 logical (28x28 px @2x) arcade button frame.
 * Corner slice = 4 logical = 8 CSS px. Center (4..9) stays transparent.
 */
function makeButtonSlice(opts: {
  bg: string;
  outer: string;
  bevelLight: string;
  bevelDark: string;
  specular?: string;
  pressed?: boolean;
}): string {
  const S = 2;
  const N = 14;
  const [c, ctx] = makeCanvas(N * S, N * S);
  const { bg, outer, bevelLight, bevelDark, specular, pressed } = opts;

  // 1-logical-px stepped corner notch silhouette
  sp(ctx, S, 1, 0, N - 2, N, outer);
  sp(ctx, S, 0, 1, N, N - 2, outer);

  // Body border fill
  sp(ctx, S, 2, 1, N - 4, N - 2, bg);
  sp(ctx, S, 1, 2, N - 2, N - 4, bg);
  // Keep inner corners stepped nicely against outer outline
  sp(ctx, S, 1, 1, 1, 1, outer);
  sp(ctx, S, N - 2, 1, 1, 1, outer);
  sp(ctx, S, 1, N - 2, 1, 1, outer);
  sp(ctx, S, N - 2, N - 2, 1, 1, outer);

  if (pressed) {
    // Sunken pressed state: dark top/left shadow lip, subtle bottom rim
    sp(ctx, S, 2, 1, N - 4, 2, bevelDark);
    sp(ctx, S, 1, 2, 1, N - 4, bevelDark);
    sp(ctx, S, 2, N - 2, N - 4, 1, bevelLight);
    sp(ctx, S, N - 2, 2, 1, N - 4, bevelLight);
  } else {
    // Raised arcade button: crisp top/left highlight, chunky 2-logical-px bottom lip
    sp(ctx, S, 2, 1, N - 4, 1, bevelLight);
    sp(ctx, S, 1, 2, 1, N - 4, bevelLight);
    sp(ctx, S, 2, N - 3, N - 4, 2, bevelDark);
    sp(ctx, S, N - 2, 2, 1, N - 3, bevelDark);
    if (specular) {
      sp(ctx, S, 2, 2, 1, 1, specular);
      sp(ctx, S, N - 3, 2, 1, 1, bevelLight);
    }
  }

  // Clear padding-box center (4..9)
  ctx.clearRect(4 * S, 4 * S, 6 * S, 6 * S);
  return c.toDataURL('image/png');
}

/**
 * Chunky 14x14 logical (28x28 px @2x) recessed inventory slot socket.
 * Corner slice = 4 logical = 8 CSS px. Center (4..9) stays transparent.
 */
function makeSlotSlice(opts: {
  bg: string;
  outer: string;
  bevelLight: string;
  bevelDark: string;
  innerBorder?: string;
  brackets?: string;
  bracketTip?: string;
}): string {
  const S = 2;
  const N = 14;
  const [c, ctx] = makeCanvas(N * S, N * S);
  const { bg, outer, bevelLight, bevelDark, innerBorder, brackets, bracketTip } = opts;

  sp(ctx, S, 1, 0, N - 2, N, outer);
  sp(ctx, S, 0, 1, N, N - 2, outer);

  sp(ctx, S, 2, 1, N - 4, N - 2, bg);
  sp(ctx, S, 1, 2, N - 2, N - 4, bg);
  sp(ctx, S, 1, 1, 1, 1, outer);
  sp(ctx, S, N - 2, 1, 1, 1, outer);
  sp(ctx, S, 1, N - 2, 1, 1, outer);
  sp(ctx, S, N - 2, N - 2, 1, 1, outer);

  // Recessed socket bevel: dark top/left, faint light bottom/right
  sp(ctx, S, 2, 1, N - 4, 1, bevelDark);
  sp(ctx, S, 1, 2, 1, N - 4, bevelDark);
  sp(ctx, S, 2, N - 2, N - 4, 1, bevelLight);
  sp(ctx, S, N - 2, 2, 1, N - 4, bevelLight);

  if (innerBorder) {
    sp(ctx, S, 2, 2, N - 4, 1, innerBorder);
    sp(ctx, S, 2, N - 3, N - 4, 1, innerBorder);
    sp(ctx, S, 2, 2, 1, N - 4, innerBorder);
    sp(ctx, S, N - 3, 2, 1, N - 4, innerBorder);
  }

  ctx.clearRect(4 * S, 4 * S, 6 * S, 6 * S);

  if (brackets) {
    const tip = bracketTip ?? '#fff9cc';
    // Top-left
    sp(ctx, S, 1, 0, 3, 1, brackets);
    sp(ctx, S, 0, 1, 1, 3, brackets);
    sp(ctx, S, 1, 1, 1, 1, tip);
    // Top-right
    sp(ctx, S, N - 4, 0, 3, 1, brackets);
    sp(ctx, S, N - 1, 1, 1, 3, brackets);
    sp(ctx, S, N - 2, 1, 1, 1, tip);
    // Bottom-left
    sp(ctx, S, 1, N - 1, 3, 1, brackets);
    sp(ctx, S, 0, N - 4, 1, 3, brackets);
    sp(ctx, S, 1, N - 2, 1, 1, tip);
    // Bottom-right
    sp(ctx, S, N - 4, N - 1, 3, 1, brackets);
    sp(ctx, S, N - 1, N - 4, 1, 3, brackets);
    sp(ctx, S, N - 2, N - 2, 1, 1, tip);
  }

  return c.toDataURL('image/png');
}

/**
 * Chunky 12x12 logical (24x24 px @2x) row/input/pill frame.
 * Corner slice = 3 logical = 6 CSS px. Center (3..8) stays transparent.
 */
function makeRowSlice(opts: {
  bg: string;
  outer: string;
  bevelLight: string;
  bevelDark: string;
  recessed?: boolean;
}): string {
  const S = 2;
  const N = 12;
  const [c, ctx] = makeCanvas(N * S, N * S);
  const { bg, outer, bevelLight, bevelDark, recessed } = opts;

  sp(ctx, S, 1, 0, N - 2, N, outer);
  sp(ctx, S, 0, 1, N, N - 2, outer);
  sp(ctx, S, 1, 1, N - 2, N - 2, bg);

  const top = recessed ? bevelDark : bevelLight;
  const bot = recessed ? bevelLight : bevelDark;
  sp(ctx, S, 1, 1, N - 2, 1, top);
  sp(ctx, S, 1, 1, 1, N - 2, top);
  sp(ctx, S, 1, N - 2, N - 2, 1, bot);
  sp(ctx, S, N - 2, 1, 1, N - 2, bot);

  sp(ctx, S, 1, 1, 1, 1, outer);
  sp(ctx, S, N - 2, 1, 1, 1, outer);
  sp(ctx, S, 1, N - 2, 1, 1, outer);
  sp(ctx, S, N - 2, N - 2, 1, 1, outer);

  ctx.clearRect(3 * S, 3 * S, 6 * S, 6 * S);
  return c.toDataURL('image/png');
}

/**
 * Chunky 10x10 logical (20x20 px @2x) recessed bar track.
 * Corner slice = 2 logical = 4 CSS px. Center (2..7) stays transparent.
 */
function makeBarTrackSlice(): string {
  const S = 2;
  const N = 10;
  const [c, ctx] = makeCanvas(N * S, N * S);
  sp(ctx, S, 0, 0, N, N, '#05080f');
  sp(ctx, S, 1, 1, N - 2, 1, '#0b111c');
  sp(ctx, S, 1, 1, 1, N - 2, '#0b111c');
  sp(ctx, S, 1, N - 2, N - 2, 1, '#465f7f');
  sp(ctx, S, N - 2, 1, 1, N - 2, '#3a506e');
  ctx.clearRect(2 * S, 2 * S, 6 * S, 6 * S);
  return c.toDataURL('image/png');
}

/**
 * Subtle 8x8 px crisp micro-dither texture for retro pixel panel interiors.
 */
function makeDitherTile(): string {
  const [c, ctx] = makeCanvas(8, 8);
  ctx.clearRect(0, 0, 8, 8);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.fillRect(0, 0, 2, 2);
  ctx.fillRect(4, 4, 2, 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(4, 0, 2, 2);
  ctx.fillRect(0, 4, 2, 2);
  return c.toDataURL('image/png');
}

let themeInstalled = false;

export function installPixelUiTheme(): void {
  if (themeInstalled || typeof document === 'undefined') return;
  themeInstalled = true;

  const vars: Record<string, string> = {
    '--px-panel': makePanelSlice({
      bg: '#101926',
      outer: '#05080f',
      frameMid: '#2a3f57',
      bevelLight: '#6b94bf',
      bevelDark: '#162436',
      innerBorder: '#0a111a',
      rivet: '#476585',
      rivetHi: '#cfe7ff',
    }),
    '--px-panel-warn': makePanelSlice({
      bg: '#2b1014',
      outer: '#080203',
      frameMid: '#7d282c',
      bevelLight: '#ff7d75',
      bevelDark: '#3f1215',
      innerBorder: '#1a0708',
      rivet: '#b8423f',
      rivetHi: '#ffd1cc',
      brackets: '#ff9e94',
    }),
    '--px-panel-gold': makePanelSlice({
      bg: '#1f1b10',
      outer: '#080602',
      frameMid: '#8a6820',
      bevelLight: '#ffe678',
      bevelDark: '#47340d',
      innerBorder: '#1c1406',
      rivet: '#bd922c',
      rivetHi: '#fff7cc',
      brackets: '#ffd966',
    }),
    '--px-core-pill': makeRowSlice({
      bg: '#0c1d2b',
      outer: '#040a12',
      bevelLight: '#59e0ff',
      bevelDark: '#174863',
    }),
    '--px-row': makeRowSlice({
      bg: '#142030',
      outer: '#070b12',
      bevelLight: '#3c5775',
      bevelDark: '#0b121c',
    }),
    '--px-slot': makeSlotSlice({
      bg: '#151e2b',
      outer: '#060910',
      bevelLight: '#3e5573',
      bevelDark: '#0b111a',
      innerBorder: '#1f2e42',
    }),
    '--px-slot-sel': makeSlotSlice({
      bg: '#272919',
      outer: '#1a1103',
      bevelLight: '#ffea80',
      bevelDark: '#9e6f16',
      innerBorder: '#d9a42e',
      brackets: '#ffe266',
      bracketTip: '#fffbe0',
    }),
    '--px-btn': makeButtonSlice({
      bg: '#2a415c',
      outer: '#060a12',
      bevelLight: '#79a4d1',
      bevelDark: '#132133',
      specular: '#c4def7',
    }),
    '--px-btn-hover': makeButtonSlice({
      bg: '#38577a',
      outer: '#060a12',
      bevelLight: '#a6cbf0',
      bevelDark: '#1b2f45',
      specular: '#e3f1ff',
    }),
    '--px-btn-pressed': makeButtonSlice({
      bg: '#21344a',
      outer: '#060a12',
      bevelLight: '#587da3',
      bevelDark: '#0f1a29',
      pressed: true,
    }),
    '--px-btn-primary': makeButtonSlice({
      bg: '#227a45',
      outer: '#04120a',
      bevelLight: '#7af0a6',
      bevelDark: '#0e3d21',
      specular: '#d6ffe6',
    }),
    '--px-btn-danger': makeButtonSlice({
      bg: '#9e2e29',
      outer: '#140504',
      bevelLight: '#ff8a80',
      bevelDark: '#4f1210',
      specular: '#ffd6d1',
    }),
    '--px-btn-active': makeButtonSlice({
      bg: '#8a6219',
      outer: '#140d02',
      bevelLight: '#ffe378',
      bevelDark: '#422d08',
      specular: '#fff7cc',
    }),
    '--px-btn-disabled': makeButtonSlice({
      bg: '#28303b',
      outer: '#090c12',
      bevelLight: '#525f70',
      bevelDark: '#141921',
    }),
    '--px-input': makeRowSlice({
      bg: '#0c131d',
      outer: '#05080f',
      bevelLight: '#425e80',
      bevelDark: '#060910',
      recessed: true,
    }),
    '--px-input-focus': makeRowSlice({
      bg: '#101b29',
      outer: '#1a1103',
      bevelLight: '#ffe266',
      bevelDark: '#8c6514',
      recessed: true,
    }),
    '--px-bar-track': makeBarTrackSlice(),
    '--px-bg-dither': makeDitherTile(),
  };

  const root = document.documentElement;
  for (const [k, url] of Object.entries(vars)) {
    root.style.setProperty(k, `url("${url}")`);
  }
  for (const [k, value] of Object.entries(storageThemeVars())) root.style.setProperty(k, value);
}

function drawKnife(ctx: CanvasRenderingContext2D, main: string, light: string, dark: string): void {
  p(ctx, 2, 12, 2, 2, '#5c3718'); p(ctx, 3, 11, 2, 2, '#87562e'); p(ctx, 4, 10, 2, 2, '#a36b3c');
  p(ctx, 5, 8, 2, 3, '#d8bd7a');
  for (let i = 0; i < 5; i++) { p(ctx, 7 + i, 8 - i, 3, 2, main); p(ctx, 7 + i, 7 - i, 1, 1, light); p(ctx, 8 + i, 9 - i, 2, 1, dark); }
  p(ctx, 12, 2, 2, 2, light);
}

function drawHammer(ctx: CanvasRenderingContext2D, main: string, light: string, dark: string): void {
  p(ctx, 2, 12, 2, 2, '#5c3718'); p(ctx, 3, 11, 2, 2, '#87562e'); p(ctx, 4, 10, 2, 2, '#a36b3c'); p(ctx, 5, 9, 2, 2, '#87562e'); p(ctx, 6, 8, 2, 2, '#a36b3c');
  for (let i = 0; i < 7; i++) p(ctx, 5 + i, 2 + i, 3, 3, main);
  for (let i = 0; i < 6; i++) p(ctx, 6 + i, 2 + i, 2, 1, light);
  for (let i = 0; i < 7; i++) p(ctx, 5 + i, 4 + i, 1, 1, dark);
  p(ctx, 11, 11, 3, 1, dark); p(ctx, 8, 5, 2, 2, '#d8bd7a');
}

function drawPickaxe(ctx: CanvasRenderingContext2D, head: string, hi: string, dark: string): void {
  p(ctx, 4, 11, 2, 2, '#694222');
  p(ctx, 6, 9, 2, 2, '#80532c');
  p(ctx, 8, 7, 2, 2, '#996436');
  p(ctx, 3, 4, 8, 2, head);
  p(ctx, 5, 3, 5, 1, hi);
  p(ctx, 9, 5, 3, 2, head);
  p(ctx, 11, 7, 2, 4, dark);
  p(ctx, 10, 6, 1, 2, hi);
  p(ctx, 2, 5, 2, 2, dark);
}

function drawAxe(ctx: CanvasRenderingContext2D, head: string, hi: string, dark: string): void {
  p(ctx, 5, 11, 2, 3, '#694222');
  p(ctx, 6, 8, 2, 3, '#80532c');
  p(ctx, 7, 4, 2, 4, '#996436');
  p(ctx, 8, 3, 5, 5, head);
  p(ctx, 9, 3, 4, 1, hi);
  p(ctx, 12, 4, 2, 4, hi);
  p(ctx, 8, 7, 4, 2, dark);
  p(ctx, 6, 4, 2, 2, dark);
}

function drawShovel(ctx: CanvasRenderingContext2D, head: string, hi: string, dark: string): void {
  p(ctx, 4, 11, 2, 2, '#694222');
  p(ctx, 6, 9, 2, 2, '#80532c');
  p(ctx, 8, 7, 2, 2, '#996436');
  p(ctx, 9, 3, 4, 5, head);
  p(ctx, 10, 2, 2, 1, hi);
  p(ctx, 9, 3, 1, 4, hi);
  p(ctx, 12, 4, 1, 4, dark);
  p(ctx, 3, 12, 2, 2, '#523218');
}

function drawWrench(ctx: CanvasRenderingContext2D, head: string, hi: string, dark: string): void {
  p(ctx, 4, 11, 2, 2, dark);
  p(ctx, 5, 9, 2, 2, head);
  p(ctx, 7, 7, 2, 2, head);
  p(ctx, 8, 5, 2, 2, hi);
  p(ctx, 9, 2, 4, 2, head);
  p(ctx, 11, 4, 2, 3, head);
  p(ctx, 9, 5, 2, 1, dark);
  p(ctx, 10, 2, 2, 1, hi);
  p(ctx, 3, 10, 2, 3, dark);
  p(ctx, 2, 12, 2, 2, head);
}

function drawIngot(ctx: CanvasRenderingContext2D, main: string, hi: string, dark: string): void {
  p(ctx, 3, 7, 10, 5, main);
  p(ctx, 4, 5, 8, 2, hi);
  p(ctx, 5, 6, 6, 1, main);
  p(ctx, 3, 10, 10, 2, dark);
  p(ctx, 4, 7, 2, 2, '#ffffff');
}

function drawOre(ctx: CanvasRenderingContext2D, speck: string, hi: string): void {
  p(ctx, 3, 5, 10, 7, '#586270');
  p(ctx, 4, 4, 8, 2, '#738092');
  p(ctx, 3, 10, 10, 2, '#3a424d');
  p(ctx, 5, 6, 2, 2, speck);
  p(ctx, 9, 7, 2, 2, speck);
  p(ctx, 6, 9, 2, 1, speck);
  p(ctx, 5, 6, 1, 1, hi);
  p(ctx, 9, 7, 1, 1, hi);
}

function drawLog(ctx: CanvasRenderingContext2D, bark: string, hi: string, ring: string): void {
  p(ctx, 3, 6, 10, 6, bark);
  p(ctx, 3, 6, 10, 2, hi);
  p(ctx, 11, 6, 3, 6, ring);
  p(ctx, 12, 8, 1, 2, bark);
  p(ctx, 2, 7, 1, 4, bark);
  p(ctx, 5, 9, 3, 1, '#00000044');
}

function drawItemSprite(id: ItemId): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(16, 16);
  switch (id) {
    case ItemId.Wood:
      drawLog(ctx, '#7d4e27', '#ab723f', '#d9b17b');
      break;
    case ItemId.GlowWood:
      drawLog(ctx, '#1e6e6b', '#47d9cc', '#a6fff4');
      p(ctx, 5, 7, 2, 1, '#b8fff7');
      p(ctx, 8, 9, 2, 1, '#7cf7ec');
      break;
    case ItemId.CrystalWood:
      drawLog(ctx, '#6d3091', '#b669eb', '#f0c4ff');
      p(ctx, 6, 7, 2, 2, '#ffebff');
      break;
    case ItemId.Fiber:
      p(ctx, 4, 8, 2, 5, '#3b8c3b');
      p(ctx, 7, 4, 2, 9, '#5ec252');
      p(ctx, 10, 6, 2, 7, '#4aa848');
      p(ctx, 6, 5, 1, 2, '#9cf587');
      p(ctx, 9, 7, 1, 2, '#9cf587');
      break;
    case ItemId.PlanterItem:
      p(ctx, 2, 9, 12, 5, '#8a5a34'); p(ctx, 2, 9, 12, 2, '#b98150'); p(ctx, 4, 4, 2, 5, '#5ec252'); p(ctx, 9, 5, 2, 4, '#5ec252'); p(ctx, 8, 3, 4, 2, '#e8c95a');
      break;
    case ItemId.GrainSeed:
      for (const [x, y] of [[4, 5], [9, 4], [6, 9], [11, 10]] as const) { p(ctx, x, y, 3, 3, '#d8c46a'); p(ctx, x, y, 1, 1, '#fff0b0'); }
      break;
    case ItemId.Spore:
      for (const [x, y] of [[3, 7], [8, 3], [10, 10], [6, 11]] as const) { p(ctx, x, y, 3, 3, '#2fbfae'); p(ctx, x + 1, y, 1, 1, '#d8fff6'); }
      break;
    case ItemId.Grain:
      p(ctx, 7, 7, 2, 7, '#8fae4c'); p(ctx, 6, 2, 4, 7, '#e8c95a'); p(ctx, 4, 5, 2, 4, '#e8c95a'); p(ctx, 10, 4, 2, 4, '#e8c95a'); p(ctx, 7, 3, 1, 4, '#fff0b0');
      break;
    case ItemId.Mushroom:
      p(ctx, 7, 8, 3, 6, '#cfe9df'); p(ctx, 3, 5, 11, 4, '#2fbfae'); p(ctx, 5, 3, 7, 3, '#5ee6d0'); p(ctx, 6, 4, 2, 2, '#d8fff6');
      break;
    case ItemId.Berry:
      p(ctx, 8, 2, 2, 4, '#3f9c4e'); p(ctx, 3, 7, 6, 6, '#e0557a'); p(ctx, 9, 5, 5, 5, '#c8406a'); p(ctx, 4, 8, 2, 2, '#ffc1d0'); p(ctx, 10, 6, 1, 1, '#ffc1d0');
      break;
    case ItemId.Bread:
      p(ctx, 2, 7, 12, 6, '#c98742'); p(ctx, 3, 5, 10, 3, '#e8ad66'); p(ctx, 5, 6, 1, 3, '#f7d29a'); p(ctx, 8, 6, 1, 3, '#f7d29a'); p(ctx, 11, 6, 1, 3, '#f7d29a');
      break;
    case ItemId.GrowTrayItem:
      p(ctx, 2, 10, 12, 4, '#56747a'); p(ctx, 3, 10, 10, 2, '#5a3d26'); p(ctx, 5, 6, 2, 4, '#99e06c'); p(ctx, 9, 5, 2, 5, '#99e06c');
      break;
    case ItemId.CookTableItem:
      p(ctx, 2, 6, 12, 3, '#c9c2b4'); p(ctx, 3, 9, 10, 5, '#8a5a34'); p(ctx, 5, 10, 3, 3, '#ff9a3c'); p(ctx, 9, 3, 4, 3, '#6c7784');
      break;
    case ItemId.MinerPie:
      p(ctx, 3, 8, 10, 5, '#c9914a'); p(ctx, 4, 6, 8, 3, '#e8b56a'); p(ctx, 6, 7, 1, 2, '#8a5a34'); p(ctx, 9, 7, 1, 2, '#8a5a34');
      break;
    case ItemId.Herb:
      p(ctx, 7, 7, 2, 7, '#3f8a5a'); p(ctx, 3, 6, 4, 3, '#5fc98a'); p(ctx, 9, 5, 4, 3, '#5fc98a'); p(ctx, 6, 2, 4, 3, '#fff2b8');
      break;
    case ItemId.FieldMeal:
      p(ctx, 2, 7, 12, 7, '#d8a24a'); p(ctx, 2, 7, 12, 2, '#f0c878'); p(ctx, 7, 4, 2, 10, '#7a4a2a'); p(ctx, 4, 3, 8, 2, '#8a5a34');
      break;
    case ItemId.TeamPot:
      p(ctx, 2, 7, 12, 7, '#8a4a34'); p(ctx, 1, 6, 14, 2, '#c07a50'); p(ctx, 3, 5, 10, 2, '#e8b05a'); p(ctx, 5, 1, 1, 3, '#cfd8d5'); p(ctx, 8, 0, 1, 4, '#cfd8d5'); p(ctx, 11, 1, 1, 3, '#cfd8d5');
      break;
    case ItemId.Feast:
      p(ctx, 1, 11, 14, 3, '#d9e4ea'); p(ctx, 3, 7, 10, 4, '#b0603a'); p(ctx, 5, 5, 6, 2, '#e8c050'); p(ctx, 4, 9, 2, 2, '#6fbf73'); p(ctx, 10, 8, 2, 2, '#c65a5a'); p(ctx, 7, 2, 2, 3, '#ffe58a');
      break;
    case ItemId.Lunchbox:
      p(ctx, 2, 6, 12, 8, '#c65a5a'); p(ctx, 2, 9, 12, 1, '#8a3a3a'); p(ctx, 6, 4, 4, 2, '#d9e4ea'); p(ctx, 7, 8, 2, 3, '#ffe58a');
      break;
    case ItemId.HealSoup:
      p(ctx, 3, 8, 10, 5, '#d9e4ea'); p(ctx, 4, 7, 8, 2, '#6fbf73'); p(ctx, 7, 2, 2, 4, '#cfd8d5');
      break;
    case ItemId.PotItem:
      p(ctx, 3, 7, 10, 7, '#6c7784'); p(ctx, 2, 6, 12, 2, '#98a4b0'); p(ctx, 4, 6, 8, 1, '#d98a3c'); p(ctx, 6, 2, 1, 3, '#cfd8d5'); p(ctx, 9, 1, 1, 4, '#cfd8d5');
      break;
    case ItemId.Coal: drawOre(ctx, '#1c1f26', '#545c68'); break;
    case ItemId.TinOre: drawOre(ctx, '#9fd8b8', '#e6fff0'); break;
    case ItemId.Quartz: drawOre(ctx, '#e8d8ff', '#ffffff'); break;
    case ItemId.Bronze: drawIngot(ctx, '#c98a3c', '#eab868', '#7a4f20'); break;
    case ItemId.SteelPlate:
      p(ctx, 2, 5, 12, 7, '#9fb4c8'); p(ctx, 2, 5, 12, 2, '#dbe8f2'); p(ctx, 4, 8, 1, 1, '#4b5a68'); p(ctx, 11, 8, 1, 1, '#4b5a68');
      break;
    case ItemId.Glass:
    case ItemId.GlassWallItem:
      p(ctx, 3, 3, 10, 10, '#bfeee6'); p(ctx, 5, 4, 2, 7, '#f2fff9'); p(ctx, 3, 12, 10, 1, '#56747a');
      break;
    case ItemId.AlloyFurnaceItem:
      p(ctx, 3, 5, 10, 9, '#8a5a46'); p(ctx, 9, 1, 3, 5, '#6c7784'); p(ctx, 6, 9, 4, 4, '#ff9a3c');
      break;
    case ItemId.GathererItem:
    case ItemId.MinerItem:
      p(ctx, 2, 8, 12, 6, '#e0b23c'); p(ctx, 6, 2, 4, 7, '#98a4b0'); p(ctx, 7, 9, 2, 3, '#cbd8de');
      break;
    case ItemId.PipeItem:
      p(ctx, 1, 6, 14, 5, '#7f97a5'); p(ctx, 1, 6, 14, 1, '#cbd8de'); p(ctx, 3, 5, 2, 7, '#56747a'); p(ctx, 11, 5, 2, 7, '#56747a');
      break;
    case ItemId.BronzePickaxe:
      p(ctx, 3, 3, 10, 3, '#d79a48'); p(ctx, 2, 5, 2, 3, '#d79a48'); p(ctx, 12, 5, 2, 3, '#d79a48'); p(ctx, 7, 5, 2, 10, '#8a5a34');
      break;
    case ItemId.StormSpear:
      p(ctx, 2, 12, 2, 2, '#5b4a86'); p(ctx, 4, 10, 2, 2, '#7a66b0'); p(ctx, 6, 8, 2, 2, '#7a66b0'); p(ctx, 8, 6, 2, 2, '#c9b8ff');
      p(ctx, 10, 3, 3, 4, '#9ad8ff'); p(ctx, 12, 1, 3, 3, '#f2fbff'); p(ctx, 5, 4, 2, 2, '#ffe066'); p(ctx, 12, 9, 2, 3, '#ffe066'); p(ctx, 11, 11, 2, 2, '#ffe066');
      break;
    case ItemId.FrostBlade:
      p(ctx, 2, 11, 3, 3, '#3d5a78'); p(ctx, 4, 9, 4, 2, '#7fb4d6'); p(ctx, 6, 6, 4, 4, '#9fe8ff'); p(ctx, 9, 3, 4, 4, '#d8f9ff'); p(ctx, 12, 2, 2, 2, '#ffffff');
      p(ctx, 5, 4, 1, 1, '#e8fdff'); p(ctx, 12, 9, 1, 1, '#e8fdff'); p(ctx, 9, 11, 1, 1, '#bff4ff');
      break;
    case ItemId.BurstRifle:
      p(ctx, 5, 1, 3, 2, '#c0603f'); p(ctx, 8, 2, 2, 2, '#c0603f'); p(ctx, 10, 4, 2, 3, '#c0603f'); p(ctx, 11, 7, 2, 2, '#ffe066'); p(ctx, 10, 9, 2, 3, '#c0603f'); p(ctx, 8, 12, 2, 2, '#c0603f'); p(ctx, 5, 13, 3, 2, '#c0603f');
      p(ctx, 5, 3, 1, 10, '#e8f4f0'); p(ctx, 2, 7, 11, 1, '#c9a063'); p(ctx, 12, 6, 2, 3, '#d8e4f0'); p(ctx, 1, 6, 2, 1, '#ff7a6a'); p(ctx, 1, 8, 2, 1, '#ff7a6a');
      break;
    case ItemId.Bow:
      p(ctx, 5, 1, 3, 2, '#a86d3f'); p(ctx, 8, 2, 2, 2, '#a86d3f'); p(ctx, 10, 4, 2, 3, '#a86d3f'); p(ctx, 11, 7, 2, 2, '#5d3b22'); p(ctx, 10, 9, 2, 3, '#a86d3f'); p(ctx, 8, 12, 2, 2, '#a86d3f'); p(ctx, 5, 13, 3, 2, '#a86d3f');
      p(ctx, 5, 3, 1, 10, '#e8f4f0'); p(ctx, 2, 7, 11, 1, '#c9a063'); p(ctx, 12, 6, 2, 3, '#d8e4f0'); p(ctx, 1, 6, 2, 1, '#ff7a6a'); p(ctx, 1, 8, 2, 1, '#ff7a6a');
      break;
    case ItemId.BattleAxe:
      p(ctx, 7, 3, 2, 12, '#7a4c28'); p(ctx, 3, 2, 10, 2, '#8fa3b8'); p(ctx, 2, 3, 5, 6, '#a3b3c4'); p(ctx, 9, 3, 5, 6, '#a3b3c4'); p(ctx, 2, 4, 1, 4, '#eef8ff'); p(ctx, 13, 4, 1, 4, '#eef8ff'); p(ctx, 6, 9, 4, 1, '#5d3b22');
      break;
    case ItemId.Club:
      p(ctx, 3, 11, 3, 3, '#5d3b22'); p(ctx, 5, 9, 3, 3, '#7a4c28'); p(ctx, 7, 5, 6, 6, '#b07c48'); p(ctx, 8, 3, 6, 6, '#c9955c'); p(ctx, 9, 4, 2, 2, '#f0d2a8'); p(ctx, 12, 7, 2, 2, '#d8e4f0'); p(ctx, 7, 4, 2, 2, '#d8e4f0');
      break;
    case ItemId.Arrow:
      p(ctx, 3, 11, 2, 2, '#c9a063'); p(ctx, 5, 9, 2, 2, '#c9a063'); p(ctx, 7, 7, 2, 2, '#c9a063'); p(ctx, 9, 5, 2, 2, '#c9a063'); p(ctx, 10, 2, 4, 4, '#d8e4f0'); p(ctx, 12, 2, 2, 2, '#ffffff'); p(ctx, 1, 11, 2, 2, '#ff7a6a'); p(ctx, 3, 13, 2, 2, '#ff7a6a');
      break;
    case ItemId.ResonantPickaxe:
      p(ctx, 3, 3, 10, 3, '#b06cff'); p(ctx, 2, 5, 2, 3, '#d59bff'); p(ctx, 12, 5, 2, 3, '#d59bff'); p(ctx, 7, 2, 2, 3, '#f3e2ff'); p(ctx, 7, 6, 2, 9, '#4a3a63'); p(ctx, 1, 10, 2, 1, '#d59bff'); p(ctx, 13, 10, 2, 1, '#d59bff');
      break;
    case ItemId.JetBoots:
      p(ctx, 2, 3, 4, 7, '#c9583c'); p(ctx, 2, 9, 6, 3, '#e8835a'); p(ctx, 9, 3, 4, 7, '#c9583c'); p(ctx, 9, 9, 6, 3, '#e8835a'); p(ctx, 2, 3, 4, 1, '#ffd9a0'); p(ctx, 9, 3, 4, 1, '#ffd9a0');
      p(ctx, 3, 12, 3, 2, '#ffe066'); p(ctx, 10, 12, 3, 2, '#ffe066'); p(ctx, 4, 14, 1, 1, '#ff9a3c'); p(ctx, 11, 14, 1, 1, '#ff9a3c');
      break;
    case ItemId.SporeMask:
      p(ctx, 3, 3, 10, 9, '#5f7d2e'); p(ctx, 4, 2, 8, 2, '#8cb040'); p(ctx, 4, 6, 3, 3, '#e4f7a8'); p(ctx, 9, 6, 3, 3, '#e4f7a8'); p(ctx, 6, 10, 4, 4, '#3d4c2a'); p(ctx, 7, 11, 2, 2, '#b8e35a');
      break;
    case ItemId.GuardianHeart:
      p(ctx, 2, 4, 5, 5, '#d43f64'); p(ctx, 9, 4, 5, 5, '#d43f64'); p(ctx, 3, 6, 10, 4, '#ff6f91'); p(ctx, 5, 10, 6, 2, '#d43f64'); p(ctx, 7, 12, 2, 2, '#a32c4b'); p(ctx, 6, 6, 4, 3, '#ffe9ef'); p(ctx, 7, 1, 2, 4, '#a8b4c0');
      break;
    case ItemId.SwiftGloves:
      p(ctx, 4, 6, 8, 7, '#d9a532'); p(ctx, 4, 2, 2, 5, '#ffd96a'); p(ctx, 7, 1, 2, 6, '#ffd96a'); p(ctx, 10, 2, 2, 5, '#ffd96a'); p(ctx, 2, 7, 2, 3, '#ffd96a'); p(ctx, 4, 12, 8, 2, '#7a5a1c'); p(ctx, 7, 8, 2, 2, '#fff6cf');
      break;
    case ItemId.Meat:
      p(ctx, 4, 3, 8, 8, '#d8656a'); p(ctx, 3, 5, 10, 5, '#d8656a'); p(ctx, 5, 3, 6, 2, '#f09a96'); p(ctx, 4, 10, 8, 2, '#a83e4a'); p(ctx, 6, 6, 4, 3, '#f7d9c8'); p(ctx, 7, 7, 2, 1, '#e6b8a4'); p(ctx, 11, 10, 3, 3, '#f3ead8'); p(ctx, 13, 12, 2, 2, '#ffffff'); p(ctx, 3, 5, 1, 4, '#f3c0b0');
      break;
    case ItemId.Crossbow:
      p(ctx, 7, 4, 2, 11, '#6b4526'); p(ctx, 7, 4, 1, 11, '#a8703a'); p(ctx, 2, 4, 12, 2, '#8fa3b8'); p(ctx, 2, 4, 12, 1, '#eef8ff'); p(ctx, 1, 5, 2, 2, '#7f93c8'); p(ctx, 13, 5, 2, 2, '#7f93c8');
      p(ctx, 2, 7, 3, 1, '#e8f4f0'); p(ctx, 5, 8, 6, 1, '#e8f4f0'); p(ctx, 11, 7, 3, 1, '#e8f4f0'); p(ctx, 7, 1, 2, 3, '#ffd06a'); p(ctx, 9, 11, 2, 2, '#4a2f1a');
      break;
    case ItemId.BeastBlade:
      for (let i = 0; i < 9; i++) p(ctx, 5 + i, 9 - i, 3, 3, i % 3 === 0 ? '#ffd9a0' : '#ff8f6a');
      for (let i = 0; i < 8; i++) p(ctx, 6 + i, 10 - i, 2, 2, i % 2 ? '#c9483c' : '#e86a50');
      p(ctx, 13, 0, 2, 2, '#ffffff'); p(ctx, 9, 3, 1, 2, '#fff2c2'); p(ctx, 3, 8, 3, 2, '#f3ead8'); p(ctx, 7, 11, 2, 3, '#f3ead8'); p(ctx, 2, 12, 3, 2, '#4a2a33'); p(ctx, 4, 10, 2, 2, '#7a3a3f'); p(ctx, 1, 13, 2, 2, '#ffd06a');
      break;
    case ItemId.HeartStone:
      p(ctx, 5, 3, 6, 9, '#c93a2c'); p(ctx, 3, 5, 10, 6, '#c93a2c'); p(ctx, 6, 13, 4, 1, '#7a1f22'); p(ctx, 4, 11, 8, 2, '#8f2626'); p(ctx, 4, 5, 5, 4, '#ff6a3d'); p(ctx, 5, 4, 4, 3, '#ff9a4a'); p(ctx, 6, 5, 2, 2, '#fff2c2'); p(ctx, 10, 8, 2, 2, '#ffb03c'); p(ctx, 7, 9, 2, 1, '#ffd06a'); p(ctx, 7, 1, 2, 2, '#ff8a3c');
      break;
    case ItemId.GreatWallItem:
      p(ctx, 1, 4, 14, 10, '#55637d'); p(ctx, 1, 4, 14, 2, '#a9bad6'); p(ctx, 1, 2, 3, 2, '#8fa3c4'); p(ctx, 6, 2, 4, 2, '#8fa3c4'); p(ctx, 12, 2, 3, 2, '#8fa3c4'); p(ctx, 1, 9, 14, 1, '#38435a'); p(ctx, 5, 6, 1, 3, '#38435a'); p(ctx, 10, 6, 1, 3, '#38435a'); p(ctx, 7, 10, 1, 4, '#38435a'); p(ctx, 2, 7, 1, 1, '#ffd06a'); p(ctx, 13, 7, 1, 1, '#ffd06a'); p(ctx, 2, 12, 1, 1, '#ffd06a'); p(ctx, 13, 12, 1, 1, '#ffd06a');
      break;
    case ItemId.Halberd:
      for (let i = 0; i < 11; i++) p(ctx, 2 + i, 13 - i, 2, 2, i % 2 ? '#8a5a30' : '#6b4526');
      p(ctx, 12, 1, 3, 3, '#f2f8ff'); p(ctx, 14, 0, 2, 2, '#ffffff'); p(ctx, 6, 2, 5, 3, '#a9b9e6'); p(ctx, 5, 3, 3, 5, '#7f93c8'); p(ctx, 5, 3, 1, 5, '#eef4ff'); p(ctx, 12, 7, 3, 2, '#7f93c8'); p(ctx, 8, 5, 3, 2, '#ffd06a');
      break;
    case ItemId.Coat:
      p(ctx, 4, 2, 8, 12, '#a8703a'); p(ctx, 2, 4, 3, 7, '#8a5a30'); p(ctx, 11, 4, 3, 7, '#8a5a30'); p(ctx, 4, 2, 8, 3, '#f0e4cf'); p(ctx, 7, 5, 2, 9, '#7a4c26'); p(ctx, 4, 13, 8, 1, '#f0e4cf'); p(ctx, 2, 10, 3, 1, '#f0e4cf'); p(ctx, 11, 10, 3, 1, '#f0e4cf'); p(ctx, 4, 9, 8, 1, '#4a2f1a'); p(ctx, 7, 9, 2, 1, '#ffd06a'); p(ctx, 5, 5, 1, 4, '#c98d4c');
      break;
    case ItemId.TwinBlades:
      for (let i = 0; i < 7; i++) { p(ctx, 4 + i, 10 - i, 2, 2, i % 2 ? '#c4ccff' : '#eef1ff'); p(ctx, 10 - i, 10 - i, 2, 2, i % 2 ? '#7f8fd6' : '#c4ccff'); }
      p(ctx, 2, 10, 4, 1, '#ffd06a'); p(ctx, 10, 10, 4, 1, '#ffd06a'); p(ctx, 2, 12, 2, 2, '#4a4258'); p(ctx, 12, 12, 2, 2, '#4a4258');
      break;
    case ItemId.Hat:
      p(ctx, 5, 4, 6, 5, '#c9a063'); p(ctx, 5, 4, 6, 1, '#efcf96'); p(ctx, 2, 9, 12, 2, '#a97f48'); p(ctx, 2, 9, 12, 1, '#dcb679'); p(ctx, 5, 8, 6, 1, '#5a4632'); p(ctx, 6, 5, 1, 2, '#efcf96');
      break;
    case ItemId.Gloves:
      p(ctx, 4, 6, 8, 6, '#a8693a'); p(ctx, 4, 2, 2, 5, '#cf9258'); p(ctx, 7, 1, 2, 6, '#cf9258'); p(ctx, 10, 2, 2, 5, '#cf9258'); p(ctx, 2, 7, 2, 3, '#cf9258'); p(ctx, 4, 12, 8, 2, '#5a3a22'); p(ctx, 4, 12, 8, 1, '#e6d8c3');
      break;
    case ItemId.Shoes:
      for (const x of [2, 9]) { p(ctx, x, 3, 4, 7, '#7a5a44'); p(ctx, x, 3, 4, 1, '#e6d8c3'); p(ctx, x, 9, 6, 3, '#94705a'); p(ctx, x, 12, 6, 1, '#33241b'); p(ctx, x + 1, 5, 2, 1, '#c9a063'); p(ctx, x + 1, 7, 2, 1, '#c9a063'); }
      break;
    case ItemId.StoneThrowerItem:
      p(ctx, 2, 12, 12, 2, '#8a5a30'); p(ctx, 2, 12, 12, 1, '#c48d4f'); p(ctx, 4, 8, 2, 5, '#7a4d26'); p(ctx, 11, 8, 2, 5, '#7a4d26');
      for (let i = 0; i < 6; i++) p(ctx, 9 - i, 9 - i, 2, 2, '#d39a5c');
      p(ctx, 2, 2, 4, 3, '#9ea8b8'); p(ctx, 2, 2, 4, 1, '#d1dae6');
      break;
    case ItemId.MinerHelmet:
      p(ctx, 3, 7, 10, 5, '#ffd34a'); p(ctx, 5, 4, 6, 3, '#ffd34a'); p(ctx, 2, 11, 12, 2, '#c99a20'); p(ctx, 7, 6, 2, 2, '#f2fff9');
      break;
    case ItemId.Plank:
      for (const y of [4, 8]) { p(ctx, 2, y, 12, 3, '#d9a566'); p(ctx, 2, y, 12, 1, '#f0cd94'); p(ctx, 2, y + 2, 12, 1, '#9a6433'); p(ctx, 5, y + 1, 3, 1, '#b98150'); }
      break;
    case ItemId.Twig:
      for (let i = 0; i < 9; i++) p(ctx, 3 + i, 12 - i, 2, 2, i % 3 ? '#9a6b3f' : '#7a5230');
      p(ctx, 8, 5, 1, 3, '#7a5230'); p(ctx, 7, 3, 1, 2, '#9a6b3f'); p(ctx, 9, 9, 3, 1, '#7a5230'); p(ctx, 12, 8, 1, 1, '#9a6b3f'); p(ctx, 11, 3, 2, 1, '#c79762');
      p(ctx, 5, 2, 2, 2, '#6fb36a'); p(ctx, 13, 6, 2, 2, '#6fb36a');
      break;
    case ItemId.Pebble:
      for (const [x, y, w, h] of [[2, 8, 6, 4], [8, 5, 5, 4], [9, 10, 5, 3]] as const) {
        p(ctx, x, y, w, h, '#8b96a2'); p(ctx, x + 1, y - 1, w - 2, 1, '#b4bec8'); p(ctx, x + 1, y, 2, 1, '#d5dde4'); p(ctx, x, y + h - 1, w, 1, '#5a646f');
      }
      break;
    case ItemId.StoneKnife:
      drawKnife(ctx, '#8c96a3', '#c8d1db', '#525b66');
      break;
    case ItemId.IronKnife:
      drawKnife(ctx, '#b0c0d1', '#edf5fc', '#667585');
      break;
    case ItemId.StoneHammer:
      drawHammer(ctx, '#8c96a3', '#c8d1db', '#525b66');
      break;
    case ItemId.IronHammer:
      drawHammer(ctx, '#b0c0d1', '#edf5fc', '#667585');
      break;
    case ItemId.SharpStone:
      p(ctx, 7, 2, 3, 2, '#e8f0f8'); p(ctx, 6, 4, 4, 3, '#c8d2de'); p(ctx, 5, 7, 5, 3, '#9ea9b5'); p(ctx, 4, 10, 6, 3, '#7b8591'); p(ctx, 9, 4, 1, 8, '#4f5761'); p(ctx, 6, 5, 1, 6, '#e8f0f8');
      break;
    case ItemId.Rope:
      p(ctx, 4, 4, 8, 2, '#d8bd7a'); p(ctx, 3, 6, 2, 5, '#c4a45c'); p(ctx, 11, 6, 2, 5, '#a8863f'); p(ctx, 4, 11, 8, 2, '#a8863f'); p(ctx, 6, 7, 4, 1, '#d8bd7a'); p(ctx, 6, 9, 4, 1, '#c4a45c');
      for (const x of [5, 8, 11]) p(ctx, x, 4, 1, 2, '#8a6a2c');
      p(ctx, 12, 12, 2, 2, '#d8bd7a');
      break;
    case ItemId.Leather:
      p(ctx, 3, 3, 10, 10, '#a8693a'); p(ctx, 2, 4, 1, 3, '#a8693a'); p(ctx, 13, 4, 1, 3, '#a8693a'); p(ctx, 3, 3, 10, 2, '#cf9258'); p(ctx, 4, 12, 8, 1, '#6f4120');
      for (const [x, y] of [[5, 6], [9, 7], [6, 10], [10, 10]] as const) p(ctx, x, y, 2, 1, '#8a5229');
      break;
    case ItemId.RoastMeat:
      p(ctx, 5, 3, 8, 7, '#a4562a'); p(ctx, 6, 3, 6, 2, '#d98a4a'); p(ctx, 5, 9, 7, 1, '#6b3216'); p(ctx, 4, 9, 2, 2, '#f4efdc'); p(ctx, 2, 11, 3, 2, '#f4efdc'); p(ctx, 8, 5, 1, 3, '#6b3216'); p(ctx, 10, 6, 1, 2, '#6b3216');
      break;
    case ItemId.DriedMeat:
      for (const x of [3, 7, 11]) { p(ctx, x, 4, 3, 9, '#8a3b2a'); p(ctx, x, 4, 1, 9, '#b85a40'); p(ctx, x + 1, 6, 1, 2, '#5c2318'); p(ctx, x + 1, 10, 1, 2, '#5c2318'); }
      p(ctx, 2, 3, 13, 1, '#d8bd7a');
      break;
    case ItemId.Stew:
      p(ctx, 3, 8, 10, 5, '#8a5a34'); p(ctx, 2, 7, 12, 2, '#b98150'); p(ctx, 4, 6, 8, 2, '#59c9b0'); p(ctx, 6, 6, 2, 1, '#d8fff6'); p(ctx, 6, 2, 1, 3, '#cfd8d5'); p(ctx, 9, 1, 1, 4, '#cfd8d5');
      break;
    case ItemId.Stone:
      p(ctx, 3, 6, 10, 6, '#7b8591');
      p(ctx, 4, 4, 8, 2, '#9ea9b5');
      p(ctx, 5, 5, 3, 1, '#c8d2de');
      p(ctx, 3, 10, 10, 2, '#4f5761');
      break;
    case ItemId.CopperOre:
      drawOre(ctx, '#e67e3e', '#ffc085');
      break;
    case ItemId.IronOre:
      drawOre(ctx, '#b7c7d9', '#f2f7fc');
      break;
    case ItemId.CopperIngot:
      drawIngot(ctx, '#d97236', '#ffb470', '#8f441b');
      break;
    case ItemId.IronIngot:
      drawIngot(ctx, '#a6b6c7', '#e6f0fa', '#647282');
      break;
    case ItemId.BasicAmmo:
      p(ctx, 5, 6, 2, 7, '#d9a441');
      p(ctx, 5, 4, 2, 2, '#ffcf66');
      p(ctx, 9, 6, 2, 7, '#d9a441');
      p(ctx, 9, 4, 2, 2, '#ffcf66');
      p(ctx, 7, 8, 2, 5, '#996d1f');
      break;
    case ItemId.StonePickaxe:
      drawPickaxe(ctx, '#8c96a3', '#c8d1db', '#525b66');
      break;
    case ItemId.CopperPickaxe:
      drawPickaxe(ctx, '#d97236', '#ffb470', '#8a4018');
      break;
    case ItemId.IronPickaxe:
      drawPickaxe(ctx, '#b0c0d1', '#edf5fc', '#667585');
      break;
    case ItemId.StoneAxe:
      drawAxe(ctx, '#8c96a3', '#c8d1db', '#525b66');
      break;
    case ItemId.CopperAxe:
      drawAxe(ctx, '#d97236', '#ffb470', '#8a4018');
      break;
    case ItemId.IronAxe:
      drawAxe(ctx, '#b0c0d1', '#edf5fc', '#667585');
      break;
    case ItemId.StoneShovel:
      drawShovel(ctx, '#8c96a3', '#c8d1db', '#525b66');
      break;
    case ItemId.CopperShovel:
      drawShovel(ctx, '#d97236', '#ffb470', '#8a4018');
      break;
    case ItemId.StoneWrench:
      drawWrench(ctx, '#8c96a3', '#c8d1db', '#525b66');
      break;
    case ItemId.CopperWrench:
      drawWrench(ctx, '#d97236', '#ffb470', '#8a4018');
      break;
    case ItemId.WoodSpear:
      p(ctx, 3, 12, 2, 2, '#694222');
      p(ctx, 5, 10, 2, 2, '#87562e');
      p(ctx, 7, 8, 2, 2, '#a36b3c');
      p(ctx, 9, 5, 2, 3, '#b8c4d0');
      p(ctx, 11, 2, 2, 4, '#edf5fc');
      p(ctx, 10, 3, 1, 2, '#99a8b8');
      break;
    case ItemId.CopperSword:
      p(ctx, 3, 12, 2, 2, '#5c3718');
      p(ctx, 4, 10, 3, 2, '#996436');
      p(ctx, 5, 8, 5, 2, '#d9a441');
      p(ctx, 7, 6, 3, 3, '#d97236');
      p(ctx, 9, 4, 3, 3, '#ff9f5a');
      p(ctx, 11, 2, 2, 3, '#ffe2b8');
      break;
    case ItemId.BoltRifle:
      p(ctx, 2, 9, 4, 3, '#7d4f28');
      p(ctx, 5, 7, 8, 3, '#4e5f73');
      p(ctx, 6, 7, 6, 1, '#9ab2cc');
      p(ctx, 11, 7, 3, 2, '#d8e4f0');
      p(ctx, 7, 10, 2, 2, '#2d3742');
      p(ctx, 8, 8, 2, 1, '#4be8ff');
      break;
    case ItemId.FragGrenade:
      p(ctx, 5, 5, 6, 7, '#4f6e3f');
      p(ctx, 6, 6, 4, 2, '#78a35d');
      p(ctx, 5, 8, 6, 1, '#2b3d22');
      p(ctx, 6, 3, 4, 2, '#9aa8b5');
      p(ctx, 10, 3, 2, 2, '#ff6859');
      break;
    case ItemId.Molotov:
      p(ctx, 5, 7, 6, 7, '#2f6b4a');
      p(ctx, 6, 8, 2, 5, '#6fc08a');
      p(ctx, 7, 4, 2, 3, '#2f6b4a');
      p(ctx, 5, 10, 6, 1, '#d98a3a');
      p(ctx, 7, 2, 2, 2, '#f1ead8');
      p(ctx, 8, 0, 2, 3, '#ff9c54');
      p(ctx, 9, 1, 1, 1, '#ffe9a8');
      break;
    case ItemId.WoodWallItem:
      p(ctx, 2, 3, 12, 10, '#85532b');
      p(ctx, 2, 3, 12, 3, '#b57b45');
      p(ctx, 5, 3, 1, 10, '#4f2f16');
      p(ctx, 9, 3, 1, 10, '#4f2f16');
      p(ctx, 2, 6, 12, 1, '#5e381a');
      break;
    case ItemId.StoneWallItem:
      p(ctx, 2, 3, 12, 10, '#6a7482');
      p(ctx, 2, 3, 12, 3, '#9aa6b5');
      p(ctx, 2, 6, 12, 1, '#404854');
      p(ctx, 7, 3, 1, 3, '#404854');
      p(ctx, 5, 7, 1, 6, '#404854');
      p(ctx, 10, 7, 1, 6, '#404854');
      break;
    case ItemId.WorkbenchItem:
      p(ctx, 2, 5, 12, 3, '#b87d44');
      p(ctx, 2, 4, 12, 1, '#e0a767');
      p(ctx, 3, 8, 2, 5, '#6e4520');
      p(ctx, 11, 8, 2, 5, '#6e4520');
      p(ctx, 5, 5, 3, 2, '#9eb0c4');
      p(ctx, 9, 6, 3, 1, '#ffcf59');
      break;
    case ItemId.ChestItem:
      p(ctx, 3, 5, 10, 8, '#8c582b');
      p(ctx, 3, 5, 10, 3, '#b87c42');
      p(ctx, 3, 8, 10, 1, '#3b2410');
      p(ctx, 7, 7, 2, 3, '#ffd54a');
      p(ctx, 3, 5, 1, 8, '#543316');
      p(ctx, 12, 5, 1, 8, '#543316');
      break;
    case ItemId.CoreKit:
      p(ctx, 3, 4, 10, 9, '#314459');
      p(ctx, 4, 3, 8, 1, '#6f92b5');
      p(ctx, 5, 5, 6, 6, '#143f54');
      p(ctx, 6, 6, 4, 4, '#4be8ff');
      p(ctx, 7, 7, 2, 2, '#e3fbff');
      p(ctx, 3, 11, 10, 2, '#1f2c3b');
      break;
    case ItemId.TorchItem:
      p(ctx, 7, 7, 2, 6, '#87562e');
      p(ctx, 6, 4, 4, 4, '#ff8b2e');
      p(ctx, 7, 2, 2, 4, '#ffd94a');
      p(ctx, 7, 4, 2, 2, '#fff7b8');
      break;
    case ItemId.FurnaceItem:
      p(ctx, 3, 4, 10, 9, '#5e6670');
      p(ctx, 4, 3, 8, 1, '#8c96a3');
      p(ctx, 5, 8, 6, 4, '#1a0c0a');
      p(ctx, 6, 9, 4, 3, '#ff6d29');
      p(ctx, 7, 10, 2, 2, '#ffe26a');
      break;
    case ItemId.TurretItem:
      p(ctx, 4, 9, 8, 4, '#4b5a69');
      p(ctx, 5, 5, 6, 5, '#47b0a0');
      p(ctx, 10, 6, 4, 2, '#c8d8e6');
      p(ctx, 6, 6, 2, 2, '#a6fff0');
      break;
    case ItemId.RelayItem:
      p(ctx, 6, 7, 4, 6, '#43586e');
      p(ctx, 7, 3, 2, 5, '#89b8d9');
      p(ctx, 5, 2, 6, 2, '#4be8ff');
      p(ctx, 7, 1, 2, 1, '#d6f8ff');
      p(ctx, 4, 12, 8, 1, '#263442');
      break;
    case ItemId.GeneratorItem:
      p(ctx, 2, 5, 12, 8, '#735329');
      p(ctx, 3, 4, 10, 1, '#a87d40');
      p(ctx, 4, 7, 4, 4, '#ffae38');
      p(ctx, 5, 8, 2, 2, '#fff099');
      p(ctx, 9, 7, 3, 4, '#36414f');
      break;
    case ItemId.BatteryItem:
      p(ctx, 4, 4, 8, 9, '#2f4533');
      p(ctx, 6, 2, 4, 2, '#a6b6c7');
      p(ctx, 5, 6, 6, 6, '#4fd165');
      p(ctx, 6, 7, 4, 1, '#b8ffbd');
      p(ctx, 5, 9, 6, 1, '#2c7a3a');
      break;
    case ItemId.SolarPanelItem:
      p(ctx, 6, 10, 4, 3, '#4f5d6e');
      p(ctx, 2, 4, 12, 6, '#1f4f9c');
      p(ctx, 2, 4, 12, 1, '#78b4ff');
      p(ctx, 6, 4, 1, 6, '#64a2f5');
      p(ctx, 10, 4, 1, 6, '#64a2f5');
      p(ctx, 2, 7, 12, 1, '#64a2f5');
      break;
    case ItemId.OxygenTank:
      p(ctx, 5, 4, 6, 9, '#1ea8c7');
      p(ctx, 6, 5, 2, 6, '#96f6ff');
      p(ctx, 6, 2, 4, 2, '#c8d6e3');
      p(ctx, 5, 9, 6, 1, '#105c70');
      p(ctx, 9, 6, 2, 1, '#e6fcff');
      break;
    case ItemId.OxygenGeneratorItem:
      p(ctx, 3, 8, 10, 5, '#3b5063');
      p(ctx, 4, 3, 8, 6, '#2cd4eb');
      p(ctx, 5, 4, 3, 2, '#d4fbff');
      p(ctx, 5, 10, 6, 2, '#59efff');
      break;
    case ItemId.FuseItem:
      p(ctx, 3, 6, 3, 4, '#d9a441');
      p(ctx, 10, 6, 3, 4, '#d9a441');
      p(ctx, 6, 6, 4, 4, '#47596b');
      p(ctx, 6, 7, 4, 2, '#ffe066');
      p(ctx, 7, 6, 2, 1, '#fff8c4');
      break;
    case ItemId.NestCrystal:
      p(ctx, 6, 2, 4, 3, '#ff8fe8');
      p(ctx, 4, 5, 8, 6, '#e63bb8');
      p(ctx, 5, 11, 6, 3, '#9c1f7e');
      p(ctx, 6, 5, 2, 3, '#ffd9f7');
      p(ctx, 9, 8, 2, 2, '#ff7be0');
      break;
    case ItemId.RareOre:
      p(ctx, 4, 5, 8, 7, '#5a3a7a');
      p(ctx, 5, 4, 6, 2, '#7d4fad');
      p(ctx, 5, 6, 3, 3, '#c87eff');
      p(ctx, 9, 8, 2, 2, '#f0c4ff');
      p(ctx, 7, 10, 2, 1, '#b06cff');
      break;
    case ItemId.RareIngot:
      p(ctx, 3, 7, 10, 5, '#8a4ad1');
      p(ctx, 4, 5, 8, 3, '#c480ff');
      p(ctx, 5, 6, 5, 1, '#f5d9ff');
      p(ctx, 4, 10, 8, 2, '#5a2891');
      break;
    case ItemId.GeothermalGeneratorItem:
      p(ctx, 3, 8, 10, 5, '#594842');
      p(ctx, 4, 3, 3, 5, '#8c99ab');
      p(ctx, 9, 3, 3, 5, '#8c99ab');
      p(ctx, 5, 9, 6, 3, '#ff6a1f');
      p(ctx, 6, 10, 4, 1, '#ffe46b');
      break;
    case ItemId.ScannerModuleItem:
      p(ctx, 3, 4, 10, 8, '#1f4c66');
      p(ctx, 4, 5, 8, 6, '#142a3d');
      p(ctx, 5, 6, 6, 4, '#2dcce8');
      p(ctx, 7, 7, 2, 2, '#e6fcff');
      p(ctx, 7, 2, 2, 2, '#7cf2ff');
      break;
    case ItemId.BarrierModuleItem:
      p(ctx, 3, 4, 10, 8, '#284a75');
      p(ctx, 5, 3, 6, 2, '#68b8ff');
      p(ctx, 5, 5, 6, 6, '#4c9cff');
      p(ctx, 6, 6, 4, 3, '#c4e6ff');
      break;
    case ItemId.RepairDroneModuleItem:
      p(ctx, 3, 4, 10, 8, '#24523d');
      p(ctx, 5, 5, 6, 5, '#4ee08e');
      p(ctx, 7, 6, 2, 3, '#e6fff0');
      p(ctx, 6, 7, 4, 1, '#e6fff0');
      p(ctx, 2, 7, 2, 2, '#4be8ff');
      p(ctx, 12, 7, 2, 2, '#4be8ff');
      break;
    case ItemId.MechanicalPart:
      p(ctx, 6, 2, 4, 12, '#d4b46c');
      p(ctx, 2, 6, 12, 4, '#d4b46c');
      p(ctx, 4, 4, 8, 8, '#f0d58c');
      p(ctx, 6, 6, 4, 4, '#2d3748');
      break;
    case ItemId.RocketPadItem:
      p(ctx, 2, 11, 12, 3, '#525f70');
      p(ctx, 3, 12, 2, 1, '#f5c542');
      p(ctx, 7, 12, 2, 1, '#f5c542');
      p(ctx, 11, 12, 2, 1, '#f5c542');
      p(ctx, 6, 4, 4, 7, '#dce5ee');
      p(ctx, 7, 2, 2, 2, '#ff6b52');
      p(ctx, 4, 9, 2, 2, '#c74838');
      p(ctx, 10, 9, 2, 2, '#c74838');
      break;
    case ItemId.AssemblerItem:
      p(ctx, 2, 7, 12, 7, '#58677a');
      p(ctx, 3, 4, 10, 4, '#3c4857');
      p(ctx, 5, 5, 6, 3, '#f0a63a');
      p(ctx, 6, 9, 4, 3, '#1e2630');
      p(ctx, 7, 10, 2, 2, '#5ef2ff');
      p(ctx, 11, 3, 2, 3, '#c8d6e5');
      break;
    case ItemId.ResearchStationItem:
      p(ctx, 2, 9, 12, 5, '#2b4760');
      p(ctx, 3, 7, 10, 3, '#41698c');
      p(ctx, 6, 2, 4, 5, '#4be8ff');
      p(ctx, 7, 3, 2, 3, '#e0fcff');
      p(ctx, 3, 10, 3, 2, '#5ef282');
      break;
    case ItemId.ReinforcedWallItem:
      p(ctx, 2, 3, 12, 11, '#3b4859');
      p(ctx, 2, 3, 12, 3, '#5d7087');
      p(ctx, 3, 4, 10, 1, '#8ea4bf');
      p(ctx, 3, 7, 2, 2, '#a3b8cc');
      p(ctx, 11, 7, 2, 2, '#a3b8cc');
      p(ctx, 3, 11, 2, 2, '#a3b8cc');
      p(ctx, 11, 11, 2, 2, '#a3b8cc');
      p(ctx, 6, 7, 4, 6, '#2b3644');
      break;
    case ItemId.ElectricLampItem:
      p(ctx, 6, 11, 4, 3, '#4a5a6e');
      p(ctx, 7, 6, 2, 5, '#7e93ab');
      p(ctx, 5, 2, 6, 4, '#ccf4ff');
      p(ctx, 6, 3, 4, 2, '#ffffff');
      break;
    case ItemId.VibrationSensorItem:
      p(ctx, 3, 11, 3, 3, '#485463');
      p(ctx, 10, 11, 3, 3, '#485463');
      p(ctx, 4, 7, 8, 4, '#6a788a');
      p(ctx, 5, 4, 6, 3, '#ffd54a');
      p(ctx, 7, 2, 2, 2, '#fff5a6');
      break;
    case ItemId.DecoyBeaconItem:
      p(ctx, 4, 11, 8, 3, '#483b59');
      p(ctx, 6, 5, 4, 6, '#7a4b9e');
      p(ctx, 5, 2, 6, 3, '#e066ff');
      p(ctx, 7, 3, 2, 1, '#fce6ff');
      p(ctx, 3, 7, 2, 2, '#c850f2');
      p(ctx, 11, 7, 2, 2, '#c850f2');
      break;
    case ItemId.Shotgun:
      p(ctx, 2, 9, 5, 3, '#7a4c28');
      p(ctx, 6, 7, 7, 3, '#586675');
      p(ctx, 8, 6, 6, 2, '#a3b3c4');
      p(ctx, 11, 7, 3, 1, '#ff9d3b');
      break;
    case ItemId.GreatSword:
      p(ctx, 2, 11, 3, 3, '#4a2a33');
      p(ctx, 3, 8, 6, 3, '#8a2a3a');
      p(ctx, 6, 5, 5, 5, '#e0465c');
      p(ctx, 9, 2, 5, 5, '#ff8a99');
      p(ctx, 12, 2, 2, 2, '#ffffff');
      break;
    case ItemId.PierceRifle:
      p(ctx, 2, 9, 4, 3, '#3b2f55');
      p(ctx, 5, 7, 6, 3, '#8f6fd0');
      p(ctx, 10, 7, 5, 1, '#e6d8ff');
      p(ctx, 7, 5, 4, 2, '#5a4a80');
      break;
    case ItemId.IronArmor:
      p(ctx, 3, 3, 10, 4, '#b9c6d0');
      p(ctx, 4, 7, 8, 6, '#8fa3b8');
      p(ctx, 6, 3, 4, 2, '#090e17');
      p(ctx, 7, 8, 2, 4, '#eef8ff');
      break;
    case ItemId.Backpack:
      p(ctx, 4, 1, 8, 3, '#ead9b0');
      p(ctx, 5, 1, 1, 3, '#6b4526');
      p(ctx, 10, 1, 1, 3, '#6b4526');
      p(ctx, 3, 4, 10, 10, '#a9713f');
      p(ctx, 3, 4, 10, 1, '#c98f56');
      p(ctx, 3, 8, 10, 1, '#6b4526');
      p(ctx, 7, 7, 2, 3, '#d8e0e8');
      p(ctx, 5, 10, 6, 3, '#c08550');
      p(ctx, 2, 6, 1, 6, '#6b4526');
      p(ctx, 13, 6, 1, 6, '#6b4526');
      break;
    case ItemId.CoreArmor:
      p(ctx, 3, 3, 10, 4, '#e0465c');
      p(ctx, 4, 7, 8, 6, '#8a2a3a');
      p(ctx, 6, 3, 4, 2, '#090e17');
      p(ctx, 7, 8, 2, 3, '#ffe066');
      break;
    case ItemId.ShotgunAmmo:
      p(ctx, 3, 5, 4, 8, '#d94532');
      p(ctx, 3, 10, 4, 3, '#e6b83e');
      p(ctx, 8, 4, 4, 8, '#e8523d');
      p(ctx, 8, 9, 4, 3, '#f2c94c');
      break;
    case ItemId.ShockMine:
      p(ctx, 2, 7, 12, 6, '#434d59');
      p(ctx, 4, 5, 8, 3, '#637182');
      p(ctx, 6, 6, 4, 2, '#ff6a3d');
      p(ctx, 7, 6, 2, 1, '#ffe066');
      p(ctx, 3, 11, 2, 1, '#ff944d');
      p(ctx, 11, 11, 2, 1, '#ff944d');
      break;
    case ItemId.IronSword:
      p(ctx, 2, 11, 3, 3, '#5e442c');
      p(ctx, 4, 9, 4, 2, '#8fa3b8');
      p(ctx, 6, 6, 4, 4, '#c7e5ff');
      p(ctx, 9, 3, 4, 4, '#eef8ff');
      p(ctx, 12, 2, 2, 2, '#ffffff');
      break;
    case ItemId.IronShovel:
      p(ctx, 3, 10, 3, 3, '#6e492a');
      p(ctx, 5, 7, 3, 3, '#8f6239');
      p(ctx, 7, 3, 6, 5, '#c7ddf2');
      p(ctx, 9, 4, 3, 2, '#eef7ff');
      break;
    case ItemId.IronWrench:
      p(ctx, 3, 10, 3, 3, '#7d92a8');
      p(ctx, 5, 7, 4, 4, '#a6bcd1');
      p(ctx, 8, 3, 5, 5, '#c9e0f5');
      p(ctx, 10, 3, 2, 2, '#090e17');
      break;
    default:
      p(ctx, 5, 5, 6, 6, '#485666');
      break;
  }
  return outlineCanvas(c, '#090e17');
}

function drawHudIconSprite(kind: HudIconKind): HTMLCanvasElement {
  const [c, ctx] = makeCanvas(12, 12);
  switch (kind) {
    case 'hp':
      p(ctx, 2, 3, 3, 3, '#ff4f4f');
      p(ctx, 7, 3, 3, 3, '#ff4f4f');
      p(ctx, 3, 5, 6, 3, '#e63535');
      p(ctx, 4, 8, 4, 1, '#c72626');
      p(ctx, 5, 9, 2, 1, '#a61c1c');
      p(ctx, 3, 3, 1, 1, '#ffc2c2');
      break;
    case 'dash':
      p(ctx, 2, 4, 5, 1, '#7cf2ff');
      p(ctx, 3, 6, 7, 2, '#45cfff');
      p(ctx, 7, 3, 2, 2, '#c4fbff');
      p(ctx, 7, 8, 2, 1, '#45cfff');
      p(ctx, 9, 5, 2, 3, '#e6fdff');
      break;
    case 'slam':
      p(ctx, 5, 1, 2, 5, '#ffe2a0');
      p(ctx, 3, 5, 6, 1, '#ffd06a');
      p(ctx, 4, 6, 4, 1, '#ffb347');
      p(ctx, 5, 7, 2, 1, '#ff8a3c');
      p(ctx, 1, 9, 3, 1, '#ffe2a0');
      p(ctx, 8, 9, 3, 1, '#ffe2a0');
      p(ctx, 3, 10, 6, 1, '#d98a4a');
      p(ctx, 0, 7, 1, 2, '#d98a4a');
      p(ctx, 11, 7, 1, 2, '#d98a4a');
      break;
    case 'rush':
      p(ctx, 9, 1, 2, 2, '#ffffff');
      p(ctx, 7, 3, 2, 2, '#d8f6ff');
      p(ctx, 5, 5, 2, 2, '#a8e6ff');
      p(ctx, 2, 6, 2, 1, '#c58a4a');
      p(ctx, 4, 7, 1, 2, '#c58a4a');
      p(ctx, 2, 8, 2, 2, '#8a5a30');
      p(ctx, 1, 2, 5, 1, '#7cf2ff');
      p(ctx, 6, 9, 5, 1, '#7cf2ff');
      p(ctx, 0, 4, 3, 1, '#45cfff');
      break;
    case 'star':
      p(ctx, 5, 2, 2, 2, '#ffffff'); p(ctx, 4, 4, 4, 2, '#fff2c2'); p(ctx, 1, 4, 10, 1, '#ffd06a'); p(ctx, 2, 5, 8, 1, '#ffb03c'); p(ctx, 3, 6, 6, 2, '#ff8a3c'); p(ctx, 2, 8, 2, 1, '#ff8a3c'); p(ctx, 8, 8, 2, 1, '#ff8a3c');
      p(ctx, 5, 0, 1, 2, '#ffd06a'); p(ctx, 0, 10, 12, 1, '#c58a4a'); p(ctx, 2, 11, 8, 1, '#8a5a30'); p(ctx, 0, 8, 1, 1, '#ffe9a8'); p(ctx, 11, 8, 1, 1, '#ffe9a8');
      break;
    case 'master':
      p(ctx, 2, 6, 8, 3, '#8fa6c4'); p(ctx, 1, 6, 10, 1, '#dfe9f5'); p(ctx, 4, 9, 4, 1, '#6f86a8'); p(ctx, 3, 10, 6, 1, '#4d617f'); p(ctx, 5, 1, 2, 4, '#ffd06a'); p(ctx, 4, 2, 4, 2, '#ffd06a'); p(ctx, 5, 2, 2, 2, '#ffffff'); p(ctx, 1, 2, 1, 1, '#fff2c2'); p(ctx, 10, 3, 1, 1, '#fff2c2');
      break;
    case 'ride':
      p(ctx, 2, 5, 7, 4, '#a8693a'); p(ctx, 2, 5, 7, 1, '#d79a58'); p(ctx, 8, 3, 3, 3, '#c98a4a'); p(ctx, 10, 4, 1, 1, '#1d120c'); p(ctx, 1, 6, 1, 2, '#7a4c26'); p(ctx, 2, 9, 1, 2, '#7a4c26'); p(ctx, 4, 9, 1, 2, '#7a4c26'); p(ctx, 6, 9, 1, 2, '#7a4c26'); p(ctx, 8, 9, 1, 2, '#7a4c26');
      p(ctx, 4, 2, 2, 3, '#58c8ff'); p(ctx, 4, 0, 2, 2, '#ffe2c0'); p(ctx, 4, 5, 3, 1, '#ff6a4a');
      break;
    case 'whirl':
      p(ctx, 3, 1, 6, 1, '#fff2c2'); p(ctx, 1, 3, 1, 5, '#ffd06a'); p(ctx, 2, 2, 1, 2, '#ffe9a8'); p(ctx, 9, 2, 1, 2, '#ffd06a'); p(ctx, 10, 4, 1, 4, '#c58a4a');
      p(ctx, 3, 10, 6, 1, '#c58a4a'); p(ctx, 2, 8, 1, 2, '#ffd06a'); p(ctx, 9, 8, 1, 2, '#c58a4a'); p(ctx, 8, 0, 3, 1, '#ffffff'); p(ctx, 1, 11, 3, 1, '#ffffff');
      p(ctx, 5, 3, 2, 6, '#e8f2ff'); p(ctx, 5, 8, 2, 1, '#8a5a30'); p(ctx, 4, 7, 4, 1, '#ffd06a');
      break;
    case 'parry':
      p(ctx, 2, 1, 8, 6, '#8fa6c4');
      p(ctx, 3, 7, 6, 2, '#6f86a8');
      p(ctx, 5, 9, 2, 2, '#4d617f');
      p(ctx, 2, 1, 8, 1, '#e8f2ff');
      p(ctx, 2, 2, 1, 4, '#c6d8ee');
      p(ctx, 5, 2, 2, 6, '#ffd06a');
      p(ctx, 3, 4, 6, 1, '#ffd06a');
      p(ctx, 10, 0, 1, 2, '#ffffff');
      p(ctx, 11, 2, 1, 1, '#ffffff');
      break;
    case 'o2':
      p(ctx, 3, 2, 6, 8, '#38e1ff');
      p(ctx, 2, 4, 8, 4, '#38e1ff');
      p(ctx, 4, 3, 2, 2, '#d9fcff');
      p(ctx, 6, 7, 2, 1, '#1089a3');
      break;
    case 'power':
    case 'overlayPower':
      p(ctx, 6, 1, 3, 3, '#ffe266');
      p(ctx, 4, 4, 6, 2, '#ffd038');
      p(ctx, 5, 6, 3, 2, '#ffe266');
      p(ctx, 3, 8, 3, 3, '#ffa826');
      break;
    case 'sun':
      p(ctx, 4, 4, 4, 4, '#ffd94a');
      p(ctx, 5, 1, 2, 2, '#ffe985');
      p(ctx, 5, 9, 2, 2, '#ffe985');
      p(ctx, 1, 5, 2, 2, '#ffe985');
      p(ctx, 9, 5, 2, 2, '#ffe985');
      p(ctx, 2, 2, 1, 1, '#ffbb38');
      p(ctx, 9, 2, 1, 1, '#ffbb38');
      p(ctx, 2, 9, 1, 1, '#ffbb38');
      p(ctx, 9, 9, 1, 1, '#ffbb38');
      break;
    case 'moon':
      p(ctx, 3, 2, 6, 8, '#a6bfff');
      p(ctx, 2, 4, 7, 4, '#a6bfff');
      p(ctx, 6, 3, 4, 6, '#00000000');
      ctx.clearRect(6, 3, 4, 6);
      ctx.clearRect(5, 4, 2, 4);
      p(ctx, 8, 2, 1, 1, '#fff4b8');
      p(ctx, 9, 5, 1, 1, '#fff4b8');
      break;
    case 'core':
      p(ctx, 4, 2, 4, 8, '#4be8ff');
      p(ctx, 2, 4, 8, 4, '#4be8ff');
      p(ctx, 5, 4, 2, 4, '#dcfbff');
      break;
    case 'warn':
      p(ctx, 5, 2, 2, 2, '#ff6859');
      p(ctx, 4, 4, 4, 2, '#ff6859');
      p(ctx, 2, 6, 8, 3, '#ff4d3d');
      p(ctx, 5, 4, 2, 3, '#fff0a6');
      p(ctx, 5, 8, 2, 1, '#fff0a6');
      break;
    case 'work':
      p(ctx, 2, 8, 3, 2, '#87562e');
      p(ctx, 4, 6, 3, 2, '#87562e');
      p(ctx, 5, 2, 5, 2, '#b0c0d1');
      p(ctx, 8, 4, 2, 4, '#7d8c9c');
      break;
    case 'combat':
      p(ctx, 2, 9, 2, 1, '#694222');
      p(ctx, 3, 7, 3, 2, '#d9a441');
      p(ctx, 5, 5, 3, 3, '#e6edf5');
      p(ctx, 7, 3, 3, 3, '#ff8578');
      break;
    case 'bag':
      p(ctx, 2, 4, 8, 6, '#9c6838');
      p(ctx, 4, 2, 4, 2, '#694222');
      p(ctx, 5, 6, 2, 2, '#ffd54a');
      break;
    case 'lobby':
      p(ctx, 3, 2, 6, 4, '#59e0ff');
      p(ctx, 2, 7, 8, 3, '#3b99b8');
      p(ctx, 4, 3, 1, 1, '#091624');
      p(ctx, 7, 3, 1, 1, '#091624');
      break;
    case 'overlayBuild':
      p(ctx, 2, 2, 8, 1, '#58e6ff');
      p(ctx, 2, 9, 8, 1, '#58e6ff');
      p(ctx, 2, 2, 1, 8, '#58e6ff');
      p(ctx, 9, 2, 1, 8, '#58e6ff');
      p(ctx, 5, 5, 2, 2, '#ffe066');
      break;
    case 'overlayO2':
      p(ctx, 3, 2, 6, 2, '#5ef2ff');
      p(ctx, 2, 4, 8, 4, '#2cd4eb');
      p(ctx, 3, 8, 6, 2, '#1ea8c7');
      p(ctx, 4, 4, 2, 1, '#e6fdff');
      break;
    case 'shield':
      p(ctx, 3, 2, 6, 2, '#66d6ff');
      p(ctx, 2, 4, 8, 3, '#389ee6');
      p(ctx, 3, 7, 6, 2, '#2875b8');
      p(ctx, 5, 9, 2, 1, '#1d5285');
      p(ctx, 4, 4, 2, 2, '#d4f6ff');
      break;
    case 'nest':
      p(ctx, 4, 2, 4, 2, '#ff6be0');
      p(ctx, 2, 4, 8, 4, '#b82e8a');
      p(ctx, 3, 8, 6, 2, '#69194e');
      p(ctx, 5, 4, 2, 2, '#ffd6f6');
      break;
    case 'rocket':
      p(ctx, 5, 1, 2, 2, '#ff6b52');
      p(ctx, 4, 3, 4, 5, '#e8f1fa');
      p(ctx, 2, 6, 2, 2, '#d9483b');
      p(ctx, 8, 6, 2, 2, '#d9483b');
      p(ctx, 5, 4, 2, 2, '#4be8ff');
      p(ctx, 5, 8, 2, 2, '#ffd447');
      break;
    case 'audio':
      p(ctx, 2, 4, 2, 4, '#d9e6f2');
      p(ctx, 4, 3, 2, 6, '#9cb4cc');
      p(ctx, 7, 4, 1, 4, '#5ee0ff');
      p(ctx, 9, 3, 1, 6, '#5ee0ff');
      break;
    case 'assembler':
      p(ctx, 2, 4, 8, 6, '#f0a63a');
      p(ctx, 4, 2, 4, 2, '#8fa3b8');
      p(ctx, 4, 6, 4, 2, '#1f2937');
      p(ctx, 5, 6, 2, 2, '#5ef2ff');
      break;
    case 'research':
      p(ctx, 4, 2, 4, 4, '#4be8ff');
      p(ctx, 5, 3, 2, 2, '#e0fcff');
      p(ctx, 2, 6, 8, 4, '#365a7a');
      p(ctx, 3, 7, 2, 2, '#62f58a');
      break;
  }
  return outlineCanvas(c, '#070b12');
}

const itemSpriteCache = new Map<ItemId, HTMLCanvasElement>();
const itemIconCache = new Map<ItemId, string>();

/** 아이콘 그림 원본(16×16). 게임 화면과 카드 그림이 같이 쓴다. */
/** 같은 그림을 쓰는 건물은 색을 입혀 구별한다. */
const ITEM_VARIANTS: Partial<Record<ItemId, readonly [ItemId, string]>> = {
  [ItemId.ArmoredConnectorItem]: [ItemId.RelayItem, '#b8b8c8'],
  [ItemId.CannonItem]: [ItemId.TurretItem, '#ff9a5c'],
  [ItemId.FrostTurretItem]: [ItemId.TurretItem, '#7fd8ff'],
  [ItemId.FlameTurretItem]: [ItemId.TurretItem, '#ff5f4a'],
  [ItemId.SniperTurretItem]: [ItemId.TurretItem, '#c9a2ff'],
  [ItemId.AmmoFactoryItem]: [ItemId.AssemblerItem, '#ffe066'],
  [ItemId.AmmoDepot]: [ItemId.AssemblerItem, '#9fa76a'],
  [ItemId.TurretRounds]: [ItemId.BasicAmmo, '#ffe066'],
  [ItemId.PierceRounds]: [ItemId.BasicAmmo, '#ffcc81'],
  [ItemId.FlameRounds]: [ItemId.BasicAmmo, '#ff805a'],
  [ItemId.FrostRounds]: [ItemId.BasicAmmo, '#8ee9ff'],
  [ItemId.OutpostItem]: [ItemId.RelayItem, '#ffc46b'],
  [ItemId.AdvancedBenchItem]: [ItemId.WorkbenchItem, '#7fd8ff'],
  [ItemId.EliteBenchItem]: [ItemId.WorkbenchItem, '#c9a2ff'],
  [ItemId.AlloyPlate]: [ItemId.IronIngot, '#9fc4ff'],
  [ItemId.MortarItem]: [ItemId.TurretItem, '#d8a35c'],
  [ItemId.LaserItem]: [ItemId.TurretItem, '#ff4ad0'],
  [ItemId.ShieldTowerItem]: [ItemId.RelayItem, '#58c8ff'],
  [ItemId.MushroomBedItem]: [ItemId.PlanterItem, '#7ff0d8'],
  [ItemId.BigGardenItem]: [ItemId.PlanterItem, '#e8c050'],
  [ItemId.Detector]: [ItemId.RelayItem, '#6fe0a0'],
  [ItemId.SignalBeacon]: [ItemId.RelayItem, '#ff6b6b'],
  [ItemId.RocketBoots]: [ItemId.JetBoots, '#ff8a4a'],
  [ItemId.HideArmor]: [ItemId.IronArmor, '#c98a4a'],
  [ItemId.Carapace]: [ItemId.IronArmor, '#6b8f4a'],
  [ItemId.Hide]: [ItemId.IronArmor, '#b07a48'],
  [ItemId.FireHide]: [ItemId.IronArmor, '#d9532c'],
  [ItemId.BlackIron]: [ItemId.IronOre, '#2f4aa8'],
  [ItemId.DarkHide]: [ItemId.Leather, '#3b3550'],
  [ItemId.BlackPlate]: [ItemId.SteelPlate, '#465a94'],
  [ItemId.FrostIron]: [ItemId.IronOre, '#6fd6f7'],
  [ItemId.Tusk]: [ItemId.Wood, '#f4ead2'],
  [ItemId.FrostHide]: [ItemId.Leather, '#cfe6f2'],
  [ItemId.MagmaHide]: [ItemId.Leather, '#c4452a'],
  [ItemId.SteamTurretItem]: [ItemId.TurretItem, '#d79a58'],
  [ItemId.SteelWallItem]: [ItemId.ReinforcedWallItem, '#8fb4ea'],
  [ItemId.Claw]: [ItemId.Wood, '#dcd6c4'],
  [ItemId.Fang]: [ItemId.Stone, '#f7f3e6'],
  [ItemId.ChargeHorn]: [ItemId.Wood, '#ff9d5c'],
  [ItemId.QueenSac]: [ItemId.Spore, '#c58aff'],
  [ItemId.StormFeather]: [ItemId.Wood, '#8fd8ff'],
  [ItemId.ColossusPlate]: [ItemId.Stone, '#b8c4d0'],
  [ItemId.MotherCore]: [ItemId.Spore, '#ff6ad5'],
  [ItemId.VenomSac]: [ItemId.Spore, '#9be04a'],
  [ItemId.BigBone]: [ItemId.Wood, '#f4efdc'],
  [ItemId.FineWood]: [ItemId.Wood, '#ffd659'],
  [ItemId.FineStone]: [ItemId.Stone, '#ffd659'],
  [ItemId.FineCrystal]: [ItemId.CopperOre, '#ffd659'],
  [ItemId.FineIron]: [ItemId.IronOre, '#ffd659'],
  [ItemId.FineTitanium]: [ItemId.RareOre, '#ffd659'],
  [ItemId.GateItem]: [ItemId.WoodWallItem, '#ffd659'],
  [ItemId.SpikeTrapItem]: [ItemId.StoneWallItem, '#e6eefc'],
  [ItemId.StickyBogItem]: [ItemId.StoneWallItem, '#8bdf3a'],
  [ItemId.RepairTowerItem]: [ItemId.TurretItem, '#5cff9a'],
  [ItemId.WatchTowerItem]: [ItemId.TurretItem, '#ffd659'],
};

function drawVariantSprite(id: ItemId): HTMLCanvasElement | null {
  const variant = ITEM_VARIANTS[id];
  if (!variant) return null;
  const base = getItemSprite(variant[0]);
  const canvas = document.createElement('canvas');
  canvas.width = base.width;
  canvas.height = base.height;
  const g = canvas.getContext('2d')!;
  g.drawImage(base, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.globalAlpha = 0.5;
  g.fillStyle = variant[1];
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export function getItemSprite(id: ItemId): HTMLCanvasElement {
  let sprite = itemSpriteCache.get(id);
  if (!sprite) { sprite = drawVariantSprite(id) ?? drawItemSprite(id); itemSpriteCache.set(id, sprite); }
  return sprite;
}
const hudIconCache = new Map<HudIconKind, string>();

export function getItemIconUrl(id: ItemId): string {
  if (typeof document === 'undefined') return '';
  let cached = itemIconCache.get(id);
  if (!cached) {
    cached = getItemSprite(id).toDataURL('image/png');
    itemIconCache.set(id, cached);
  }
  return cached;
}

export function getHudIconUrl(kind: HudIconKind): string {
  if (typeof document === 'undefined') return '';
  let cached = hudIconCache.get(kind);
  if (!cached) {
    cached = drawHudIconSprite(kind).toDataURL('image/png');
    hudIconCache.set(kind, cached);
  }
  return cached;
}
