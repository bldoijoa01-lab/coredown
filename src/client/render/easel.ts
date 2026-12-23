import { ART, clamp, markPainted, type Rgb } from './pixelRefine';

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
