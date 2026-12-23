import { ART, clamp, hash, markPainted, mix, type Rgb } from './pixelRefine';

const css = ([r, g, b]: Rgb, a = 1): string => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
const BLACK: Rgb = [10, 40, 50], WHITE: Rgb = [255, 252, 220];

/** 납작한 붓으로 한 번 긋는다. 털 자국마다 밝기와 길이가 조금씩 다르다. `angle`은 긋는 방향(라디안). */
export function stroke(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, width: number, angle: number, color: Rgb, seed: number, bend = 0, grain = 0.16): void {
  const dx = Math.cos(angle), dy = Math.sin(angle), nx = -dy, ny = dx, hairs = Math.max(2, Math.round(width / 1.3));
  const draw = (off: number, from: number, to: number, w: number, style: string): void => {
    ctx.strokeStyle = style; ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x + dx * from + nx * off, y + dy * from + ny * off);
    ctx.quadraticCurveTo(x + dx * (from + to) / 2 + nx * (off + bend), y + dy * (from + to) / 2 + ny * (off + bend), x + dx * to + nx * off * 0.8, y + dy * to + ny * off * 0.8);
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  draw(0, len * 0.08, len * 0.86, width * 0.8, css(color));
  for (let i = 0; i < hairs; i++) {
    const k = hash(i, seed, 401), v = (hash(i, seed, 402) - 0.5) * 2 * grain;
    draw(((i + 0.5) / hairs - 0.5) * width, k * len * 0.16, len * (0.84 + hash(i, seed, 403) * 0.2), width / hairs * 1.15, css(mix(color, v < 0 ? BLACK : WHITE, Math.abs(v)), 0.85));
  }
}

/** 붓질로 그리는 작은 화판. 좌표는 도트(타일 한 칸 = 32)이고, 매끈하게 보이도록 두 배로 촘촘히 칠한다. */
export class Easel {
  public readonly ctx: CanvasRenderingContext2D;
  private readonly canvas: HTMLCanvasElement;
  private count = 0;

  constructor(public readonly w: number, public readonly h: number, private readonly salt: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w * ART; this.canvas.height = h * ART;
    this.ctx = this.canvas.getContext('2d')!;
    this.ctx.scale(ART, ART);
  }

  public rand(k: number): number { return hash(this.count, k, this.salt); }

  /** (x, y)를 가운데로 하는 붓 자국 하나. */
  public dab(x: number, y: number, len: number, width: number, angle: number, color: Rgb, bend = 0, grain = 0.16): void {
    this.count++;
    stroke(this.ctx, x - Math.cos(angle) * len / 2, y - Math.sin(angle) * len / 2, len, width, angle, color, this.count * 7 + this.salt, bend, grain);
  }

  /** 발밑 그림자. 가장자리가 물에 번진 듯 부드럽다. */
  public shadow(x: number, y: number, rx: number, ry: number, alpha: number): void {
    for (const grow of [1.15, 1, 0.8]) {
      this.ctx.fillStyle = `rgba(8, 40, 56, ${alpha / 2.4})`;
      this.ctx.beginPath(); this.ctx.ellipse(x, y, rx * grow, ry * grow, 0, 0, Math.PI * 2); this.ctx.fill();
    }
  }

  /**
   * 잎 덩어리. 짙은 밑칠 위에 넓은 붓 자국을 그늘에서 볕 쪽으로 겹친다.
   * `blobs`는 [가운데 x, y, 반지름], `lean`은 붓을 긋는 방향이다.
   */
  public mass(blobs: ReadonlyArray<readonly [number, number, number]>, leaf: readonly Rgb[], size: number, flat = 1): void {
    const top = Math.min(...blobs.map(([, y, r]) => y - r * flat)), bottom = Math.max(...blobs.map(([, y, r]) => y + r * flat));
    for (const [cx, cy, r] of blobs) for (let i = 0; i < 14; i++) {
      const a = i / 5 * Math.PI * 2 + this.rand(1), d = i < 4 ? 0.2 : 0.72;
      this.dab(cx + Math.cos(a) * r * d, cy + Math.sin(a) * r * d * flat, size * 1.8, size * 1.4, a + 1.9, leaf[0]!, 1, 0.1);
    }
    for (let pass = 1; pass < leaf.length; pass++) for (const [cx, cy, r] of blobs) {
      const n = Math.round(r * r * flat / (size * size) * [0, 5, 4, 2.4, 0.9][pass]!);
      for (let i = 0; i < n; i++) {
        this.count++;
        const a = this.rand(2) * Math.PI * 2, d = Math.sqrt(this.rand(3)) * 0.92, nx = Math.cos(a) * d, ny = Math.sin(a) * d;
        const x = cx + nx * r, y = cy + ny * r * flat, high = 1 - (y - top) / (bottom - top);
        const lit = high * 0.62 - nx * 0.22 - ny * 0.34 + (this.rand(4) - 0.5) * 0.3;
        if (lit < (pass - 1) * 0.25 - 0.1) continue;
        this.dab(x, y, size * (0.9 + this.rand(5) * 0.7), size * (0.62 + this.rand(6) * 0.3), 2.5 + nx * 0.9 + (this.rand(7) - 0.5) * 1.1, leaf[clamp(pass, 0, leaf.length - 1)]!, 0.8);
      }
    }
  }

  public done(): HTMLCanvasElement { return dotted(this.canvas); }
}

/** 이미 그린 그림을 물감처럼 뭉갠다(구와하라 필터): 잔 무늬는 사라지고 덩어리의 경계는 남는다. */
export function brushed(source: HTMLCanvasElement, radius = 3, scale = ART): HTMLCanvasElement {
  const w = source.width * scale, h = source.height * scale, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(source, 0, 0, w, h);
  const image = ctx.getImageData(0, 0, w, h), from = image.data.slice(), out = image.data, R = radius;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    if (from[o + 3]! < 8) continue;
    let best = 1e12, br = from[o]!, bg = from[o + 1]!, bb = from[o + 2]!;
    for (let q = 0; q < 4; q++) {
      let r = 0, g = 0, b = 0, s = 0, n = 0;
      for (let j = 0; j <= R; j++) for (let i = 0; i <= R; i++) {
        const px = x + (q & 1 ? i : -i), py = y + (q & 2 ? j : -j);
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const p = (py * w + px) * 4;
        if (from[p + 3]! < 200) continue;
        const cr = from[p]!, cg = from[p + 1]!, cb = from[p + 2]!, l = cr * 0.3 + cg * 0.59 + cb * 0.11;
        r += cr; g += cg; b += cb; s += l * l; n++;
      }
      if (n < 3) continue;
      const l = (r * 0.3 + g * 0.59 + b * 0.11) / n, spread = s / n - l * l + (n < (R + 1) * (R + 1) ? 30 : 0);
      if (spread < best) { best = spread; br = r / n; bg = g / n; bb = b / n; }
    }
    out[o] = br; out[o + 1] = bg; out[o + 2] = bb;
  }
  ctx.putImageData(image, 0, 0);
  return scale === 1 ? canvas : dotted(canvas);
}

/** 자연물의 도트 하나가 촘촘한 도트(타일 한 칸 = 32) 몇 개인지. */
export const DOT = 2;
/** 밝기를 나누는 단계의 폭. 색 수가 줄어 물감이 도트로 찍힌 것처럼 보인다. */
const BAND = 13;

/** 색의 결은 두고 밝기만 단계로 나눈다. 경계에서만 도트를 살짝 엇갈려 찍는다. */
export function banded(r: number, g: number, b: number, x: number, y: number): Rgb {
  const l = r * 0.3 + g * 0.59 + b * 0.11, want = Math.max(4, Math.round(l / BAND + ((x + y) & 1 ? 0.03 : -0.03)) * BAND), k = want / Math.max(1, l);
  return [clamp(r * k, 0, 255), clamp(g * k, 0, 255), clamp(b * k, 0, 255)];
}

/** 붓질한 그림(타일 한 칸 = 64)을 도트 격자에 찍는다. 도트는 반투명 없이 있거나 없고, 그림자만 비친다. */
function dotted(source: HTMLCanvasElement): HTMLCanvasElement {
  const w = source.width, h = source.height, cell = DOT * ART, ctx = source.getContext('2d')!;
  const image = ctx.getImageData(0, 0, w, h), d = image.data;
  for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let j = 0; j < cell && y + j < h; j++) for (let i = 0; i < cell && x + i < w; i++) {
      const p = ((y + j) * w + x + i) * 4, k = d[p + 3]!;
      r += d[p]! * k; g += d[p + 1]! * k; b += d[p + 2]! * k; a += k; n++;
    }
    const alpha = a / n, solid = alpha > 120 ? 255 : alpha > 24 ? Math.round(alpha / 30) * 30 : 0;
    const [cr, cg, cb] = a ? banded(r / a, g / a, b / a, x / cell, y / cell) : [0, 0, 0];
    for (let j = 0; j < cell && y + j < h; j++) for (let i = 0; i < cell && x + i < w; i++) {
      const p = ((y + j) * w + x + i) * 4;
      d[p] = cr; d[p + 1] = cg; d[p + 2] = cb; d[p + 3] = solid;
    }
  }
  ctx.putImageData(image, 0, 0);
  return markPainted(source);
}
