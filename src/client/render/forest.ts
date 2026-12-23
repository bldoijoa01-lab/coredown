import { ART, Brush, clamp, hash, markPainted, rgb, smoothNoise, type Rgb } from './pixelRefine';
import { DOT } from './easel';

/**
 * 깊은 숲의 나무와 덤불. 굵은 도트(타일 한 칸 = 16개)로 찍는다. 잎 덩어리마다 왼쪽 위는 볕에 노랗게 타고
 * 아래는 검푸르게 가라앉는다. `wave`는 바람 물결이 나무를 지나가는 정도(0~1)이고 null이면 고요하다.
 */
export const WAVE_FRAMES = 6;
type Lobe = readonly [x: number, y: number, rx: number, ry: number];

/** 도트 그림을 화면용으로 키운다. */
export function chunky(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), k = DOT * ART;
  canvas.width = source.width * k; canvas.height = source.height * k;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return markPainted(canvas);
}

/** 물결이 왼쪽에서 오른쪽으로 지나갈 때 그 자리가 받는 힘(0~1). */
const gustOn = (at: number, wave: number | null): number => (wave === null ? 0 : Math.exp(-(((wave * 1.8 - 0.4 - at) / 0.32) ** 2)));

/** 발밑의 옅은 그늘. */
function shade(b: Brush, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 + (hash(x, y, 61) - 0.5) * 0.3;
    if (d < 1) b.dot(x, y, [8, 24, 30], 0.42);
  }
}

/** 잎 덩어리를 뒤에서 앞으로 겹친다. tones는 어두운 쪽부터이고, 잎끝은 들쭉날쭉하다. */
function foliage(b: Brush, lobes: readonly Lobe[], tones: readonly Rgb[], salt: number, wave: number | null): void {
  const left = Math.min(...lobes.map((l) => l[0] - l[2])), right = Math.max(...lobes.map((l) => l[0] + l[2]));
  const top = Math.min(...lobes.map((l) => l[1] - l[3])), bottom = Math.max(...lobes.map((l) => l[1] + l[3]));
  [...lobes].sort((p, q) => p[1] - q[1]).forEach(([lx, ly, rx, ry], n) => {
    const push = gustOn((lx - left) / (right - left), wave), cx = lx + Math.round(push * 2), cy = ly + Math.round(push * 0.8);
    for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++) for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, px = x - (cx - lx), py = y - (cy - ly);
      // 잎은 두 도트쯤 뭉쳐 있고, 가장자리는 잎 모양대로 들고 난다.
      const leaf = hash((px + (py >> 1 & 1)) >> 1, py >> 1, salt + n), fringe = smoothNoise(px / 2.6, py / 2.2, salt + n * 3);
      if (nx * nx + ny * ny > 0.72 + fringe * 0.5) continue;
      const sun = 0.5 - (x - left) / (right - left) * 0.42 - (y - top) / (bottom - top) * 0.34;
      const v = sun + -nx * 0.2 - ny * 0.42 + (leaf - 0.5) * 0.34 + push * 0.22 + 0.16;
      // 덩어리의 아래 끝은 앞 덩어리와 갈라지도록 가장 어둡다.
      const tone = ny > 0.62 + fringe * 0.2 ? 0 : clamp(Math.floor(v * tones.length), 0, tones.length - 1);
      b.dot(x, y, tones[tone]!);
    }
  });
}

/** 껍질 결이 있는 줄기와 땅을 움켜쥔 뿌리. */
function trunk(b: Brush, cx: number, top: number, base: number, half: number, tones: readonly Rgb[], salt: number, roots = 4): void {
  for (let y = top; y <= base; y++) {
    const flare = Math.max(0, y - (base - 5)), w = half + flare * flare * roots / 25, bend = Math.round(Math.sin(y / 9 + salt) * 0.9);
    for (let x = Math.floor(cx - w); x <= cx + w; x++) {
      const u = (x - cx) / w;
      if (flare > 2 && Math.abs(u) > 0.45 && hash(x, 3, salt) < 0.34) continue;
      const grain = hash(x, y >> 2, salt);
      b.dot(x + bend, y, tones[clamp(Math.floor((0.62 - u * 0.42 + (grain - 0.5) * 0.5) * tones.length), 0, tones.length - 1)]!);
    }
  }
}

const BARK = ['#241917', '#3a261f', '#543629', '#6f4a33', '#8f6543'].map(rgb);
const PALE_BARK = ['#4b4a42', '#7d7868', '#a8a08a', '#cfc6ac', '#e8dfc6'].map(rgb);
const LEAVES = {
  gold: ['#16241f', '#223528', '#364829', '#57602c', '#8b7a30', '#c08a34', '#e2ae4c'],
  green: ['#142622', '#1f3a2c', '#30502f', '#4a6a33', '#6f853a', '#98a045', '#c2bd5c'],
  birch: ['#132a2b', '#1c3b36', '#2b5038', '#48683a', '#7d8241', '#bd9d48', '#e8c86c'],
  bush: ['#11272a', '#1a3a36', '#26503f', '#3a6741', '#587f45', '#7f974c'],
  // 색 있는 숲. 테두리도 검은색이 아니라 제 빛깔의 가장 어두운 색으로 두른다.
  moss: ['#1d3a2c', '#2a5233', '#3f6e37', '#5e8b3c', '#83a644', '#a9c052', '#cdd76a'],
  lemon: ['#4a3f1c', '#6f5c1e', '#9a7f22', '#c4a22a', '#e0c136', '#f1d952', '#fbec86'],
  amber: ['#4a2618', '#703a1a', '#9d541c', '#c87322', '#e5932f', '#f5b447', '#ffd673'],
  plum: ['#3a2145', '#583062', '#7c4385', '#a159a6', '#c074c0', '#d997d3', '#efbfe4'],
  teal: ['#16363f', '#1d4b50', '#276460', '#357d6f', '#4d977d', '#71b08c', '#9fc9a0'],
  glow: ['#0d2436', '#123b50', '#17566a', '#1f7886', '#38a3a6', '#73d2c4', '#c4f5e2'],
} as const;
const leaves = (name: keyof typeof LEAVES): Rgb[] => LEAVES[name].map(rgb);

const OAK: readonly Lobe[] = [[26, 10, 10, 7], [17, 14, 9, 6], [36, 15, 9, 7], [10, 22, 8, 6], [27, 20, 10, 7], [42, 24, 8, 6], [19, 28, 9, 6], [34, 29, 9, 6], [8, 31, 6, 4], [26, 34, 8, 5], [43, 32, 6, 4]];
const OAK_WIDE: readonly Lobe[] = [[22, 11, 9, 6], [33, 10, 9, 6], [13, 18, 9, 6], [26, 18, 10, 6], [40, 18, 8, 6], [7, 26, 6, 5], [19, 26, 9, 6], [33, 27, 10, 6], [45, 26, 5, 5], [13, 33, 7, 4], [39, 33, 7, 4]];

/** 색 있는 숲의 빛깔. */
export type Colour = 'moss' | 'lemon' | 'amber' | 'plum' | 'teal';

export function oak(kind: 0 | 1, wave: number | null, tint: 'gold' | 'green' | Colour = kind ? 'green' : 'gold'): HTMLCanvasElement {
  const b = new Brush(52, 60), salt = 40 + kind * 17;
  shade(b, 27, 54, 15, 4);
  trunk(b, 26, 28, 54, 3.4, BARK, salt, 6);
  for (const [dx, x1] of [[-1, 15], [1, 38]] as const) for (let i = 0; i < 9; i++) b.rect(26 + dx * 2 + (x1 - 26) * i / 9, 40 - i * 1.1, 2, 2, BARK[dx < 0 ? 3 : 1]!);
  foliage(b, kind ? OAK_WIDE : OAK, leaves(tint), salt, wave);
  return chunky(b.done(tint === 'gold' || tint === 'green' ? '#0f1b1c' : LEAVES[tint][0]));
}

export function birch(wave: number | null): HTMLCanvasElement {
  const b = new Brush(52, 60);
  shade(b, 27, 54, 12, 3.4);
  trunk(b, 25, 16, 54, 2.2, PALE_BARK, 71, 3);
  // 자작나무 껍질의 검은 눈
  for (let i = 0; i < 9; i++) { const y = 34 + i * 2.4; b.rect(23 + hash(i, 1, 72) * 3, y, 1 + hash(i, 2, 72) * 2, 1, '#2e2f2c'); }
  for (let i = 0; i < 8; i++) { b.rect(25 - i, 38 - i, 1, 2, PALE_BARK[2]!); b.rect(26 + i, 34 - i, 1, 2, PALE_BARK[1]!); }
  foliage(b, [[25, 8, 7, 6], [19, 14, 7, 5], [31, 15, 8, 6], [14, 21, 7, 5], [26, 21, 7, 5], [37, 23, 7, 6], [17, 29, 7, 5], [34, 31, 8, 5]], leaves('birch'), 77, wave);
  return chunky(b.done('#0f1b1c'));
}

/** 늘어진 가지가 층층이 쌓인 침엽수. 층 사이로 검은 속이 비친다. */
export function spruce(kind: 0 | 1, wave: number | null): HTMLCanvasElement {
  const b = new Brush(44, 64), salt = 90 + kind * 13, tones = (kind ? ['#132522', '#1f3a31', '#2f5240', '#4b6b47', '#74854c', '#a3a35a'] : ['#141f1c', '#24332a', '#3a4a30', '#5a6638', '#838146', '#b3a35c']).map(rgb);
  shade(b, 23, 57, 13, 3.6);
  trunk(b, 22, 20, 57, 2.1, BARK, salt, 4);
  const tiers = 8;
  for (let t = tiers - 1; t >= 0; t--) {
    const y0 = 2 + t * 5.6, half = 3 + t * 2.15 + (hash(t, 1, salt) - 0.5) * 2, tall = 8.5, push = gustOn(0.5 + (t / tiers - 0.5) * 0.5, wave), slide = Math.round(push * (2.2 - t * 0.18));
    for (let y = 0; y < tall + 3; y++) for (let x = -Math.ceil(half); x <= half; x++) {
      const u = Math.abs(x) / half, droop = u * u * 4.2, saw = hash((x + 40) >> 1, t, salt) * 3.4, from = u * 4.4 - 1, to = 4 + droop * 0.7 + saw;
      if (y < from || y > to || u > 1) continue;
      const v = 0.78 - (y - from) / (to - from + 0.01) * 0.62 - x / half * 0.26 + (hash((x + 40) >> 1, y + t * 9, salt + 1) - 0.5) * 0.4 + push * 0.2 - (u < 0.2 ? 0.16 : 0);
      b.dot(22 + x + slide, y0 + y, tones[clamp(Math.floor(v * tones.length), 0, tones.length - 1)]!);
    }
  }
  b.rect(22, 0, 1, 4, tones[3]!);
  return chunky(b.done('#0f1b1c'));
}

/** 다섯 칸이 넘는 키 큰 침엽수. 비늘 같은 가지가 촘촘히 겹치고, 볕 쪽만 밝다. */
export function fir(kind: number, wave: number | null): HTMLCanvasElement {
  const tall = [84, 74, 92][kind % 3]!, b = new Brush(46, tall), salt = 180 + kind * 11, base = tall - 7;
  const tones = (kind % 3 === 1 ? ['#1c3f38', '#27574a', '#377258', '#528c62', '#7ca86c', '#a9c47c'] : ['#15323e', '#1d4750', '#28605f', '#397a70', '#5b9881', '#8cb896']).map(rgb);
  shade(b, 23, base, 14, 3.8);
  trunk(b, 22, Math.round(tall * 0.5), base, 2.3, BARK, salt, 4);
  const tiers = Math.round((tall - 20) / 5);
  for (let t = tiers - 1; t >= 0; t--) {
    const y0 = 3 + t * 5, half = 2.6 + (t / tiers) ** 0.85 * 15 + (hash(t, 1, salt) - 0.5) * 2.4, push = gustOn(0.5 + (t / tiers - 0.5) * 0.5, wave), slide = Math.round(push * (2.4 - t / tiers * 1.6));
    for (let x = -Math.ceil(half); x <= half; x++) {
      const u = Math.abs(x) / half; if (u > 1) continue;
      const scale = (x + 60) >> 2, tip = ((x + 60) & 3) === 1 || ((x + 60) & 3) === 2 ? 1.4 : 0, from = u * u * 7.5 - 1, to = 6.8 + u * u * 3 + tip + hash(scale, t, salt) * 1.6;
      for (let y = Math.floor(from); y <= to; y++) {
        const v = 0.74 - (y - from) / (to - from) * 0.5 - x / half * 0.24 + (hash(scale, t * 3 + (y >> 2), salt + 1) - 0.5) * 0.34 + push * 0.2;
        b.dot(22 + x + slide, y0 + y, tones[clamp(Math.floor(v * tones.length), 0, tones.length - 1)]!);
      }
    }
  }
  b.rect(22, 1, 1, 4, tones[3]!);
  return chunky(b.done('#15323e'));
}

/** 물가의 고사리. 잎이 사방으로 늘어진다. */
export function fern(kind: number): HTMLCanvasElement {
  const b = new Brush(28, 20), tones = ['#1f432c', '#2c5a30', '#437a36', '#6d9a44'].map(rgb);
  for (let i = 0; i < 9; i++) {
    const at = (i - 4) / 4, reach = 12 - Math.abs(Math.abs(at) - 0.5) * 3 + hash(i, kind, 640) * 2, lift = 13 - Math.abs(at) * 7;
    for (let k = 0; k <= reach; k++) {
      const s = k / reach, x = 14 + at * reach * s, y = 17 - Math.sin(s * 2.3) * lift * 0.9;
      b.rect(x, y, 1, s < 0.85 ? 3 : 1, tones[at > 0.3 ? 1 : 2]!); b.dot(x, y, tones[k % 3 ? 3 : 2]!); if (k % 2) b.dot(x, y + 3, tones[0]!);
    }
  }
  return chunky(b.done());
}

export function glowOak(wave: number | null): HTMLCanvasElement {
  const b = new Brush(52, 60);
  shade(b, 27, 54, 14, 4);
  trunk(b, 26, 28, 54, 3.2, ['#14222e', '#1f3644', '#2f5160', '#47707b', '#6d979b'].map(rgb), 140, 6);
  foliage(b, OAK_WIDE, leaves('glow'), 143, wave);
  for (const [x, y, h] of [[9, 36, 5], [16, 38, 7], [35, 38, 7], [42, 36, 4]] as const) { b.rect(x, y, 1, h, '#1f7886'); b.rect(x - 1, y + h, 2, 2, '#d8fff0'); }
  return chunky(b.done('#0a1622'));
}

/** 둥근 덤불. `spots`를 주면 열매나 꽃이 점점이 박힌다. */
export function bush(w: number, h: number, salt: number, spots: readonly (readonly [string, string])[] = [], count = 0, tint: 'bush' | 'green' = 'bush'): HTMLCanvasElement {
  const b = new Brush(w + 4, h + 4), cx = w / 2 + 2, rx = w / 2;
  shade(b, cx, h + 0.6, rx * 0.95, 2.4);
  foliage(b, [[cx, h * 0.36 + 1, rx * 0.62, h * 0.32], [cx - rx * 0.45, h * 0.56 + 1, rx * 0.5, h * 0.32], [cx + rx * 0.45, h * 0.58 + 1, rx * 0.5, h * 0.32], [cx, h * 0.7 + 1, rx * 0.6, h * 0.28]], leaves(tint), salt, null);
  for (let i = 0; i < count; i++) {
    const [color, light] = spots[i % spots.length]!, a = hash(i, 1, salt) * 6.28, r = Math.sqrt(hash(i, 2, salt)) * 0.8, x = cx + Math.cos(a) * r * rx, y = h * 0.52 + 1 + Math.sin(a) * r * h * 0.4;
    b.rect(x, y, 2, 2, color); b.dot(x, y, rgb(light));
  }
  return chunky(b.done('#0f1b1c'));
}

/** 캘 수 있는 외계 풀. 꾸밈 풀보다 크고 끝에 불씨 같은 이삭이 달린다. */
export function frond(kind: number): HTMLCanvasElement {
  const b = new Brush(20, 20), stem = ['#1f4541', '#2f6248', '#5a8a48', '#93ab52'].map(rgb), [tip, light] = (kind ? ['#c9823a', '#f0c070'] : ['#b8567a', '#eba0b0']).map(rgb) as [Rgb, Rgb];
  shade(b, 10, 17.5, 7, 2);
  for (let i = 0; i < 7; i++) {
    const at = (i - 3) / 3, len = 13 - Math.abs(at) * 4 + hash(i, kind, 610) * 2;
    for (let k = 0; k < len; k++) {
      const x = 9 + at * 2.5 + at * k * k * 0.045, y = 17 - k;
      b.rect(x, y, k < 3 ? 2 : 1, 1, stem[clamp(Math.floor(k / len * 3) + (at < 0 ? 1 : 0), 0, 3)]!);
      if (i % 2 === 1 && k > len - 4) { b.rect(x - 0.5, y, 2, 1, tip); if (k > len - 2) b.dot(x, y, light); }
    }
  }
  return chunky(b.done('#0f1b1c'));
}

/** 풀밭에 드문드문 난 작은 풀잎. */
export function blades(tones: readonly Rgb[], salt: number, tall: boolean): HTMLCanvasElement {
  const b = new Brush(tall ? 18 : 14, tall ? 15 : 8), n = tall ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const at = (i / (n - 1) - 0.5) * 2, len = (tall ? 8 + hash(i, 1, salt) * 5 : 3 + hash(i, 1, salt) * 3) * (1 - Math.abs(at) * 0.35), tone = tones[Math.floor(hash(i, 2, salt) * tones.length)]!;
    for (let k = 0; k < len; k++) b.dot(b.w / 2 + at * (tall ? 3 : 4) + at * k * (tall ? 0.42 : 0.5), b.h - 1 - k, k > len - 2 ? tones[tones.length - 1]! : tone);
  }
  return chunky(b.done());
}

