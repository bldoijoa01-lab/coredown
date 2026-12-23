import { Texture } from 'pixi.js';

export const TILE_PX = 16;
/** 타일 한 칸(16)에 들어가는 도트를 몇 배로 촘촘히 그리는지. 게임 속 크기는 그대로다. */
export const ART = 2;

export type Rgb = readonly [number, number, number];
type Canvas2D = readonly [HTMLCanvasElement, CanvasRenderingContext2D];

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

export function rgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const SHADE: Rgb = [18, 20, 52], GLOW: Rgb = [255, 246, 208];

/** 한 색에서 만든 다섯 단계 명암. 그늘은 푸르게, 밝은 곳은 따뜻하게 기운다. */
export function ramp(hex: string, contrast = 1): readonly Rgb[] {
  const base = rgb(hex);
  return [mix(base, SHADE, 0.56 * contrast), mix(base, SHADE, 0.3 * contrast), base, mix(base, GLOW, 0.24 * contrast), mix(base, GLOW, 0.52 * contrast)];
}

export function hash(x: number, y: number, salt: number): number {
  let h = (Math.imul(x + salt * 17, 374761393) ^ Math.imul(y + salt * 31, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** 0~1 사이로 부드럽게 이어지는 잡음. 타일 경계에서도 끊기지 않는다. */
export function smoothNoise(x: number, y: number, salt: number, period = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const at = (a: number, b: number) => hash(period ? ((a % period) + period) % period : a, period ? ((b % period) + period) % period : b, salt);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
  const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
  return top + (bottom - top) * sy;
}

/** 이어진 바위의 방향 비트. 붙은 바위끼리는 사이의 테두리를 지워 한 덩어리로 보인다. */
export const ROCK_LINK = { N: 1, E: 2, S: 4, W: 8, NE: 16, SE: 32, SW: 64, NW: 128 } as const;

function blank(w: number, h: number): Canvas2D {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

/** 이미 촘촘하게 그린 그림. 화면에 올릴 때 다시 다듬지 않는다. */
const fine = new WeakSet<HTMLCanvasElement>();
export const isFine = (canvas: HTMLCanvasElement): boolean => fine.has(canvas);

const REACH = 14;

/** 계단진 빗금과 모서리를 둥글려 두 배로 키운다(EPX). */
function enlarge(src: Uint32Array, w: number, h: number): Uint32Array {
  const out = new Uint32Array(w * h * 4);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]!);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = at(x, y), a = at(x, y - 1), b = at(x + 1, y), c = at(x - 1, y), d = at(x, y + 1);
    const i = (y * 2) * w * 2 + x * 2;
    out[i] = c === a && c !== d && a !== b ? a : p;
    out[i + 1] = a === b && a !== c && b !== d ? b : p;
    out[i + w * 2] = d === c && d !== b && c !== a ? c : p;
    out[i + w * 2 + 1] = b === d && b !== a && d !== c ? d : p;
  }
  return out;
}

/**
 * 거친 그림을 촘촘한 도트로 다듬는다. 같은 색으로 이어진 면마다 윗변은 밝게, 아랫변은 어둡게 깎고
 * 넓은 면에는 옅은 결을 넣는다. `outline`을 주면 바깥에 한 도트짜리 테두리를 두른다.
 */
export function refine(source: HTMLCanvasElement, outline?: string, bevel = 1): HTMLCanvasElement {
  const w = source.width, h = source.height, W = w * ART, H = h * ART;
  const flat = enlarge(new Uint32Array(source.getContext('2d')!.getImageData(0, 0, w, h).data.buffer), w, h);
  const [canvas, ctx] = blank(W, H);
  const image = ctx.createImageData(W, H);
  const out = new Uint32Array(image.data.buffer);
  const same = (x: number, y: number, c: number): boolean => x >= 0 && y >= 0 && x < W && y < H && flat[y * W + x] === c;
  // 이어진 면이 그 방향으로 몇 도트 남았는지(REACH에서 멈춘다).
  const reach = (x: number, y: number, dx: number, dy: number, c: number): number => {
    let n = 0;
    while (n < REACH && same(x + dx * (n + 1), y + dy * (n + 1), c)) n++;
    return n;
  };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = flat[i]!, alpha = c >>> 24;
    if (alpha < 200) { out[i] = c; continue; }
    const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
    const up = reach(x, y, 0, -1, c), down = reach(x, y, 0, 1, c), left = reach(x, y, -1, 0, c), right = reach(x, y, 1, 0, c);
    const tall = up + down, wide = left + right;
    let light = 0;
    if (tall >= 3 && wide >= 2) light += up === 0 ? 0.2 : down === 0 ? -0.2 : up === 1 && tall >= 5 ? 0.07 : down === 1 && tall >= 5 ? -0.08 : 0;
    if (wide >= 3 && tall >= 2) light += left === 0 ? 0.09 : right === 0 ? -0.13 : 0;
    if (up > 1 && down > 1 && left > 1 && right > 1) {
      const n = hash(x >> 1, y, 71);
      light += n < 0.07 ? -0.09 : n > 0.95 ? 0.08 : 0;
      // 위 모서리에서 흘러내린 때와, 넓은 판을 나누는 이음매와 못.
      if (up < 3 + hash(x, 5, 72) * 11 && hash(x, 3, 73) < 0.3) light -= 0.08;
      if (tall >= 12 && wide >= 12) {
        const sx = x % 26, sy = y % 18;
        if (sx === 0 || sy === 0) light -= 0.2; else if (sx === 1 || sy === 1) light += 0.1;
        if ((sx === 3 || sx === 23) && (sy === 3 || sy === 15)) light += 0.3;
      }
    }
    light *= bevel;
    const to = light > 0 ? GLOW : SHADE, t = Math.abs(light);
    out[i] = ((alpha << 24) | (Math.round(b + (to[2] - b) * t) << 16) | (Math.round(g + (to[1] - g) * t) << 8) | Math.round(r + (to[0] - r) * t)) >>> 0;
  }
  if (outline) strokeEdge(out, W, H, rgb(outline));
  ctx.putImageData(image, 0, 0);
  fine.add(canvas);
  return canvas;
}

function strokeEdge(data: Uint32Array, w: number, h: number, [r, g, b]: Rgb): void {
  const solid = Uint8Array.from(data, (c) => (c >>> 24 > 180 ? 1 : 0));
  const ink = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (data[i]! >>> 24 > 20) continue;
    if ((x > 0 && solid[i - 1]) || (x + 1 < w && solid[i + 1]) || (y > 0 && solid[i - w]) || (y + 1 < h && solid[i + w])) data[i] = ink;
  }
}

/** 발밑 그림자. 가운데는 짙고 가장자리는 한 단계 옅다. 좌표는 16칸 기준이다. */
export function groundShadow(canvas: HTMLCanvasElement, cx: number, cy: number, rx: number, ry: number, alpha: number): HTMLCanvasElement {
  const [out, ctx] = blank(canvas.width, canvas.height);
  for (const [grow, share] of [[1, 0.55], [0.72, 0.6]] as const) {
    ctx.fillStyle = `rgba(8, 16, 18, ${alpha * share})`;
    for (let y = Math.floor((cy - ry) * ART); y < (cy + ry) * ART; y++) {
      const t = (y + 0.5 - cy * ART) / (ry * grow * ART);
      if (Math.abs(t) >= 1) continue;
      const half = Math.round(Math.sqrt(1 - t * t) * rx * grow * ART);
      ctx.fillRect(Math.round(cx * ART) - half, y, half * 2, 1);
    }
  }
  ctx.drawImage(canvas, 0, 0);
  fine.add(out);
  return out;
}

/**
 * 촘촘한 그림을 게임 크기에 맞춰 올린다. 확대 배율이 도트의 정수 배가 아니어도 도트 굵기가 들쭉날쭉하지 않게,
 * 미리 두 배로 키워 두고 경계만 부드럽게 읽는다.
 */
export function fineTexture(canvas: HTMLCanvasElement): Texture {
  const [big, ctx] = blank(canvas.width * 2, canvas.height * 2);
  ctx.drawImage(canvas, 0, 0, big.width, big.height);
  const texture = Texture.from({ resource: big, resolution: ART * 2, scaleMode: 'linear', autoGenerateMipmaps: true });
  return texture;
}

/** 촘촘한 도트를 찍는 붓. 좌표는 도트(타일 한 칸 = 32)다. */
export class Brush {
  private readonly data: Uint32Array;
  private readonly image: ImageData;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;

  constructor(public readonly w: number, public readonly h: number) {
    [this.canvas, this.ctx] = blank(w, h);
    this.image = this.ctx.createImageData(w, h);
    this.data = new Uint32Array(this.image.data.buffer);
  }

  public dot(x: number, y: number, [r, g, b]: Rgb, alpha = 1): void {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x;
    if (alpha < 1) {
      const old = this.data[i]!;
      if (old >>> 24 > 0) [r, g, b] = mix([old & 255, (old >> 8) & 255, (old >> 16) & 255], [r, g, b], alpha);
      this.data[i] = ((Math.max(old >>> 24, Math.round(alpha * 255)) << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
    } else this.data[i] = ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
  }

  public filled(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.data[y * this.w + x]! >>> 24 > 180; }

  public rect(x: number, y: number, w: number, h: number, color: string | Rgb, alpha = 1): void {
    const c = typeof color === 'string' ? rgb(color) : color;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, c, alpha);
  }

  /** 왼쪽 위에서 빛을 받는 둥근 덩어리. `rough`가 크면 결이 거칠다. */
  public ball(cx: number, cy: number, rx: number, ry: number, tones: readonly Rgb[], rough = 0.12, salt = 1, keep?: (x: number, y: number) => boolean): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d = nx * nx + ny * ny;
      if (d > 1 || (keep && !keep(x, y))) continue;
      const lit = 0.52 * Math.sqrt(1 - d) - 0.42 * nx - 0.62 * ny;
      this.dot(x, y, tones[clamp(Math.floor((lit * 0.62 + 0.36 + (hash(x, y, salt) - 0.5) * rough) * tones.length), 0, tones.length - 1)]!);
    }
  }

  /** 위는 밝고 오른쪽 아래는 어두운 판. 모서리는 한 도트씩 깎는다. */
  public plate(x: number, y: number, w: number, h: number, tones: readonly Rgb[], round = 1): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const cx = Math.min(i, w - 1 - i), cy = Math.min(j, h - 1 - j);
      if (cx + cy < round) continue;
      const tone = j === 0 ? 4 : i === w - 1 || j === h - 1 ? 1 : i === 0 || j === 1 ? 3 : 2;
      this.dot(x + i, y + j, tones[tone]!);
    }
  }

  public line(x0: number, y0: number, x1: number, y1: number, color: Rgb, width = 1): void {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n);
      for (let a = 0; a < width; a++) for (let b = 0; b < width; b++) this.dot(x + a, y + b, color);
    }
  }

  public done(outline?: string): HTMLCanvasElement {
    if (outline) strokeEdge(this.data, this.w, this.h, rgb(outline));
    this.ctx.putImageData(this.image, 0, 0);
    fine.add(this.canvas);
    return this.canvas;
  }
}
