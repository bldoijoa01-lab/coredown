import * as THREE from 'three';
import { clamp, hash } from '../render/pixelRefine';
import { pixelMap } from './shade';

/** 겉면의 결. 도트 그림 한 장(두 칸 × 두 칸)을 이어 붙이고, 물건의 색은 곱해서 입힌다. */
export const SKIN = { plain: 0, wood: 1, metal: 2, brick: 3, shingle: 4, cloth: 5, stone: 6, fur: 7, scale: 8, hide: 9, rust: 10, earth: 11, lit: 15 } as const;
export type Skin = keyof typeof SKIN;

const CELL = 64, DOTS = 32;
/** 그림의 이 밝기가 '색 그대로'다. 그보다 밝으면 볕에 닳은 자리. */
const EVEN = 196;

type Tone = readonly [number, number, number];
const grey = (k: number): Tone => [k, k, k];
/** 이어 붙여도 티가 나지 않는 잡음. */
function noise(x: number, y: number, size: number, salt: number, sy = size): number {
  const nx = CELL / size, ny = CELL / sy, fx = x / size, fy = y / sy, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const at = (i: number, j: number): number => hash(((i % nx) + nx) % nx, ((j % ny) + ny) % ny, salt);
  return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
}
const step = (v: number, n: number): number => Math.round(v * n) / n;

const PAINT: Record<Exclude<Skin, 'lit'>, (x: number, y: number) => Tone> = {
  plain: (x, y) => { const worn = noise(x, y, 16, 1); return grey(0.94 + step(worn, 4) * 0.12 - (hash(x, y, 2) > 0.94 ? 0.12 : 0) + (noise(x, y, 8, 3, 2) > 0.86 ? 0.14 : 0)); },
  // 결이 가로로 흐르는 널. 이음매와 못, 옹이.
  wood: (x, y) => {
    const row = y >> 3, inside = y & 7, butt = Math.floor(hash(row, 1, 5) * CELL), off = ((x - butt) % CELL + CELL) % CELL;
    if (inside === 0) return [0.5, 0.45, 0.42];
    if (off === 0) return [0.55, 0.5, 0.46];
    if ((off === 3 || off === CELL - 3) && (inside === 2 || inside === 6)) return [0.42, 0.42, 0.46];
    const kx = Math.floor(hash(row, 3, 5) * 56) + 4, knot = Math.hypot((x - kx) / 2.2, inside - 4);
    if (hash(row, 4, 5) > 0.45 && knot < 2.1) return knot < 1 ? [0.55, 0.47, 0.42] : [0.76, 0.7, 0.64];
    const grain = noise(x, y, 16, 6 + (row & 3), 1);
    return grey(0.86 + hash(row, 2, 5) * 0.18 + (step(grain, 3) - 0.5) * 0.24 + (inside === 7 ? 0.12 : 0) - (inside === 1 ? 0.08 : 0));
  },
  // 한 칸짜리 철판: 이음매, 긁힌 자국, 흘러내린 녹.
  metal: (x, y) => {
    const px = x & 31, py = y & 31;
    if (px === 0 || py === 0) return [0.58, 0.6, 0.66];
    if (px === 1 || py === 31) return [1.2, 1.2, 1.18];
    const drip = noise(x, y, 4, 9, 32) + noise(x, y, 8, 10) * 0.5;
    if (drip > 1.16) return [1.0, 0.7, 0.5];
    const scratch = (x * 2 + y * 3 + Math.floor(noise(x, y, 32, 11) * 40)) % 41 === 0 && noise(x, y, 8, 12) > 0.55;
    return grey(0.93 + (step(noise(x, y, 32, 13, 2), 3) - 0.5) * 0.12 + (hash(px >> 4, py >> 4, 14 + (x >> 5) + (y >> 5) * 2) - 0.5) * 0.1 + (scratch ? 0.28 : 0));
  },
  // 어긋나게 쌓은 돌. 이끼가 조금 낀다.
  brick: (x, y) => {
    const row = y >> 3, sx = (x + (row & 1) * 8) & 63, col = sx >> 4, ix = sx & 15, iy = y & 7;
    if (iy === 0 || ix === 0) return noise(x, y, 8, 20) > 0.66 ? [0.46, 0.56, 0.38] : [0.52, 0.5, 0.5];
    const tone = 0.84 + hash(col, row, 21) * 0.28, moss = noise(x, y, 8, 22) > 0.8;
    if ((ix === 1 || ix === 15) && (iy === 1 || iy === 7) && hash(col, row, 23) > 0.4) return grey(0.62);
    const k = tone + (iy === 7 ? 0.16 : iy === 1 ? -0.14 : 0) + (hash(x >> 1, y >> 1, 24) - 0.5) * 0.12;
    return moss ? [k * 0.78, k * 0.96, k * 0.6] : grey(k);
  },
  shingle: (x, y) => {
    const row = y >> 3, sx = (x + (row & 1) * 4) & 63, col = sx >> 3, ix = sx & 7, iy = y & 7;
    const curve = ix === 0 || ix === 7 ? 2 : ix === 1 || ix === 6 ? 1 : 0;
    if (iy < curve || (iy === curve && curve > 0)) return grey(0.5);
    if (ix === 0) return grey(0.64);
    return grey(0.82 + hash(col, row, 30) * 0.3 + (iy === curve + 1 || iy === 0 ? 0.16 : 0) - iy * 0.018 + (hash(x, y, 31) - 0.5) * 0.06);
  },
  cloth: (x, y) => { const fold = noise(x, y, 16, 40, 32); return grey(0.9 + step(fold, 4) * 0.18 - ((x + y) % 4 === 0 ? 0.05 : 0) + (hash(x, y, 41) - 0.5) * 0.06); },
  stone: (x, y) => { const a = noise(x, y, 16, 50) + noise(x, y, 8, 51) * 0.5, crack = Math.abs(noise(x, y, 16, 52) - 0.5) < 0.022; return grey(crack ? 0.62 : 0.76 + step(a / 1.5, 5) * 0.4 + (hash(x, y, 53) - 0.5) * 0.08); },
  // 아래로 누운 털 다발.
  fur: (x, y) => { const tuft = (x + Math.floor(hash(Math.floor(y / 6), 0, 60) * 7)) & 63, col = tuft >> 2, iy = (y + Math.floor(hash(col, 1, 60) * 6)) % 6, k = 0.86 + hash(col, Math.floor(y / 6), 61) * 0.26; return grey(k + (iy >= 4 ? 0.1 : iy === 0 ? -0.2 : 0) - ((tuft & 3) === 0 ? 0.1 : 0)); },
  scale: (x, y) => { const row = y >> 2, sx = (x + (row & 1) * 3) % 6, iy = y & 3; return grey((sx === 0 && iy < 3) || (iy === 0 && (sx === 1 || sx === 5)) ? 0.68 : 0.9 + hash(Math.floor((x + (row & 1) * 3) / 6), row, 70) * 0.18 + (iy === 3 ? 0.12 : 0)); },
  hide: (x, y) => { const spot = noise(x, y, 8, 80), fold = Math.abs(noise(x, y, 16, 81, 8) - 0.5) < 0.05; return grey(fold ? 0.76 : 0.9 + step(spot, 3) * 0.18 + (hash(x, y, 82) > 0.93 ? -0.14 : 0)); },
  rust: (x, y) => { const r = noise(x, y, 8, 90) + noise(x, y, 4, 91) * 0.5; return r > 0.86 ? [1.05, 0.66, 0.44] : r > 0.72 ? [0.84, 0.66, 0.55] : grey(0.92 + (hash(x >> 1, y, 92) - 0.5) * 0.14); },
  earth: (x, y) => { const c = noise(x, y, 4, 95); return hash(x >> 1, y >> 1, 96) > 0.93 ? [1.2, 1.15, 1.1] : grey(0.74 + step(c, 4) * 0.4); },
};

let sheet: THREE.Texture | null = null;
export function skinSheet(): THREE.Texture {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL * 4;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(CELL * 4, CELL * 4);
  image.data.fill(EVEN);
  for (const [name, paint] of Object.entries(PAINT)) {
    const cell = SKIN[name as Skin], ox = (cell % 4) * CELL, oy = (cell >> 2) * CELL;
    // y는 위로 갈수록 커진다(벽의 아래에서 위로).
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { const at = ((oy + y) * CELL * 4 + ox + x) * 4, tone = paint(x, y); for (let k = 0; k < 3; k++) image.data[at + k] = clamp(tone[k]! * EVEN, 0, 255); }
  }
  for (let k = 3; k < image.data.length; k += 4) image.data[k] = 255;
  ctx.putImageData(image, 0, 0);
  sheet = pixelMap(canvas); sheet.flipY = false; sheet.colorSpace = THREE.NoColorSpace;
  return sheet;
}

/** 결과 모서리를 읽는 셰이더 조각. `aFace`는 면 안의 자리(칸)와 면의 크기, `aSkin`은 결의 번호다. */
export const SKIN_VERTEX = '#include <common>\nattribute vec4 aFace; attribute float aSkin; varying vec4 vFace; flat varying float vSkin; varying vec2 vGrain; varying float vHigh;';
export const SKIN_VERTEX_BODY = '#include <begin_vertex>\n vFace = aFace; vSkin = aSkin; vGrain = uv; vHigh = position.y;';
export const SKIN_FRAGMENT = '#include <common>\nuniform sampler2D uSkins; varying vec4 vFace; flat varying float vSkin; varying vec2 vGrain; varying float vHigh;';
export const skinPaint = (building: boolean): string => `#include <color_fragment>
  if (vSkin < 14.5) {
    vec2 dotAt = (floor(fract(vGrain * ${(DOTS / CELL).toFixed(3)}) * ${CELL}.) + .5) / ${CELL}.;
    diffuseColor.rgb *= texture2D(uSkins, (vec2(mod(vSkin, 4.), floor(vSkin / 4.)) + dotAt) * .25).rgb * ${(255 / EVEN).toFixed(3)};
    vec2 far = vFace.zw - vFace.xy; vec2 rim = min(vFace.xy, far); float slim = min(vFace.z, vFace.w);
    if (slim > .09) {
      // 위 모서리는 닳아 밝고, 아래와 옆은 때가 낀다.
      if (far.y < .034) diffuseColor.rgb *= 1.28; else if (vFace.y < .034) diffuseColor.rgb *= .7; else if (rim.x < .03) diffuseColor.rgb *= .84;
      ${building ? `if (vSkin == 2. && slim > .26) {
        vec2 run = abs(fract(vFace.xy / .25) - .5) * .25; vec2 row = abs(rim - .085);
        if ((row.x < .024 && run.y < .024) || (row.y < .024 && run.x < .024)) diffuseColor.rgb *= 1.32; else if ((row.x < .045 && run.y < .045) || (row.y < .045 && run.x < .045)) diffuseColor.rgb *= .74;
      }` : ''}
    }
    ${building ? 'diffuseColor.rgb *= mix(vec3(.6, .62, .62), vec3(1.), smoothstep(-.02, .34, vHigh));' : ''}
  }`;
