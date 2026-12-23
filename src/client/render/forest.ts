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
  scrub: ['#3b3a28', '#55512f', '#767038', '#989045', '#b9ae57', '#d6ca75'],
  // 발광수: 청록·보라·파랑, 암석 지대의 붉은 것
  violet: ['#1f1540', '#34215f', '#4f3186', '#7048ad', '#9a6fd2', '#c6a2ee', '#eddcff'],
  azure: ['#0e1d42', '#17305f', '#214b86', '#2f6fb0', '#4f9bd3', '#8bc8ee', '#d5f1ff'],
  ember: ['#3b1622', '#5e2027', '#8c302a', '#b84a2e', '#da6c37', '#f09a4a', '#ffd07a'],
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

/** 발광수의 빛깔. 어느 모양이든 가지 끝에 빛방울이 맺혀 있어 발광수인지 알아본다. */
export type Glow = 'glow' | 'violet' | 'azure' | 'ember';
const GLOW_BARK = ['#14222e', '#1f3644', '#2f5160', '#47707b', '#6d979b'].map(rgb);
const DEW: Record<Glow, string> = { glow: '#d8fff0', violet: '#f6e0ff', azure: '#dff6ff', ember: '#ffe9a8' };
const drops = (b: Brush, at: readonly (readonly [number, number, number])[], tint: Glow): void => { for (const [x, y, h] of at) { b.rect(x, y, 1, h, LEAVES[tint][3]); b.rect(x - 1, y + h, 2, 2, DEW[tint]); } };

export function glowOak(wave: number | null, tint: Glow = 'glow', kind = 1): HTMLCanvasElement {
  const b = new Brush(52, 60);
  shade(b, 27, 54, 14, 4);
  trunk(b, 26, 28, 54, 3.2, tint === 'ember' ? BARK : GLOW_BARK, 140, 6);
  foliage(b, kind ? OAK_WIDE : OAK, leaves(tint), 143 + kind, wave);
  drops(b, [[9, 36, 5], [16, 38, 7], [35, 38, 7], [42, 36, 4]], tint);
  return chunky(b.done(LEAVES[tint][0]));
}

/** 실가지가 길게 늘어진 발광수. 바람이 지나가면 가지가 차례로 쏠린다. */
export function glowWillow(wave: number | null, tint: Glow): HTMLCanvasElement {
  const b = new Brush(56, 76), t = leaves(tint);
  shade(b, 28, 70, 16, 4.2);
  trunk(b, 27, 26, 70, 3.4, GLOW_BARK, 151, 7);
  const strands = (front: boolean): void => {
    for (let i = 0; i < 17; i++) {
      if ((i % 2 === 0) === front) continue;
      const u = (i - 8) / 8, x0 = 28 + u * 23, y0 = 20 + u * u * 9, len = 20 + hash(i, 1, 152) * 17 - Math.abs(u) * 4, push = gustOn((u + 1) / 2, wave);
      for (let k = 0; k < len; k++) {
        const x = x0 + u * Math.sin(k / len * 2) * 2 + push * k * k * 0.006, tone = clamp((front ? 4 : 2) - Math.floor(k / len * 2) + (hash(i, k >> 1, 153) > 0.62 ? 1 : 0), 0, 6);
        b.rect(x, y0 + k, k > len - 5 ? 1 : 2, 1, t[tone]!);
        if (front && k % 7 === 5) b.dot(x + 1, y0 + k, t[6]!);
      }
      if (front) b.rect(x0 + push * len * len * 0.006, y0 + len, 2, 2, DEW[tint]);
    }
  };
  strands(false);
  foliage(b, [[28, 12, 13, 8], [16, 17, 9, 7], [40, 18, 9, 7], [27, 21, 12, 7], [9, 25, 6, 5], [47, 26, 6, 5]], t, 154, wave);
  strands(true);
  return chunky(b.done(LEAVES[tint][0]));
}

/** 갓이 층층이 난 거대한 버섯 모양의 발광수. */
export function glowCap(wave: number | null, tint: Glow, kind: number): HTMLCanvasElement {
  const b = new Brush(50, 70), t = leaves(tint), stem = ['#3d4a63', '#64748a', '#92a3ad', '#c0cfcb', '#e6efe0'].map(rgb);
  shade(b, 25, 64, 14, 3.8);
  trunk(b, 24, 20, 64, 3, stem, 161 + kind, 4);
  const caps: readonly Lobe[] = kind ? [[36, 44, 9, 6], [13, 34, 10, 7], [27, 17, 19, 13]] : [[13, 48, 8, 5], [37, 38, 10, 7], [23, 16, 20, 13]];
  caps.forEach(([cx, cy, rx, ry], n) => {
    const slide = Math.round(gustOn(cx / 50, wave) * 1.6), dir = cx < 24 ? 1 : -1;
    if (n < 2) for (let i = 0; i < rx; i++) b.rect(cx + dir * i, cy + 2 + i * 0.5, 2, 3, stem[1]!);
    for (let y = Math.floor(cy - ry); y <= cy + 5; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, rim = Math.sqrt(Math.max(0, 1 - nx * nx)) * 3.4;
      if (y > cy ? y - cy > rim : nx * nx + ny * ny > 1) continue;
      // 갓 아래는 빛나는 주름이고, 위는 볕을 받는 둥근 면이다.
      const v = 0.5 - nx * 0.3 - ny * 0.42 + (smoothNoise(x / 4, y / 3, 162 + n) - 0.5) * 0.25 + gustOn(cx / 50, wave) * 0.12;
      b.dot(x + slide, y, y > cy ? t[(x + n) % 3 ? 5 : 3]! : y > cy - 1.5 ? t[1]! : t[clamp(Math.floor(v * 7), 1, 5)]!);
    }
    for (let i = 0; i < rx / 3; i++) { const a = hash(i, n, 163) * 2 - 1, r = hash(i, n, 164); b.rect(cx + slide + a * rx * 0.7, cy - ry * (0.25 + r * 0.45), 2 + (i & 1), 2, t[6]!); }
    drops(b, [[cx - rx * 0.6 + slide, cy + 3, 3], [cx + rx * 0.5 + slide, cy + 3, 5]], tint);
  });
  return chunky(b.done(LEAVES[tint][0]));
}

/** 바위틈에서 버틴 붉은 소나무. 굽은 줄기에 구름 같은 잎이 층층이 얹힌다. */
export function crag(wave: number | null, kind: number): HTMLCanvasElement {
  const b = new Brush(54, 66), side = kind ? -1 : 1, bark = ['#2a1a1a', '#472a24', '#6b3f2f', '#93593c', '#b87a50'].map(rgb), at = (x: number): number => 27 + side * (x - 27);
  shade(b, 28, 60, 14, 3.8);
  for (let y = 12; y <= 60; y++) { const u = (y - 12) / 48, x = at(27 + Math.sin(u * 4.4) * 6 - (1 - u) * 3), w = 1.6 + u * 2.2 + (y > 56 ? (y - 56) * 0.9 : 0); for (let i = -w; i <= w; i++) b.dot(x + i, y, bark[clamp(Math.floor((0.6 - i / w * 0.4 + (hash(Math.round(i), y >> 2, 171) - 0.5) * 0.4) * 5), 0, 4)]!); }
  const pads: readonly Lobe[] = [[42, 34, 10, 5], [11, 28, 9, 5], [36, 21, 11, 6], [21, 12, 12, 7], [15, 41, 7, 4]];
  for (const [x, y] of pads) { const x0 = at(x), x1 = 27; for (let i = 0; i <= 12; i++) b.rect(x0 + (x1 - x0) * i / 12, y + 3 + i * 0.35, 2, 1, bark[1]!); }
  foliage(b, pads.map(([x, y, rx, ry]) => [at(x), y, rx, ry] as const), leaves('ember'), 172 + kind, wave);
  drops(b, [[at(42), 39, 4], [at(11), 33, 5], [at(33), 27, 4]], 'ember');
  return chunky(b.done('#3b1622'));
}

/** 흩어진 돌 몇 개. */
export function pebbles(kind: number): HTMLCanvasElement {
  const b = new Brush(20, 12), t = ['#39373f', '#57524f', '#7c7262', '#a29578', '#c9b993'].map(rgb), sets = [[[7, 6, 5, 4], [14, 8, 3.4, 2.6]], [[6, 8, 3, 2.4], [12, 6, 5.4, 4.2], [17, 9, 2, 1.6]], [[5, 8, 2.6, 2], [10, 8.5, 2, 1.6], [15, 7.5, 3.2, 2.6]]] as const;
  for (const [x, y, rx, ry] of sets[kind % 3]!) { shade(b, x + 0.8, y + ry * 0.7, rx + 0.6, 1.8); b.ball(x, y, rx, ry, t, 0.2, 180 + kind); }
  return chunky(b.done());
}

/** 발치에 돋은 작은 빛버섯. 캐는 발광 버섯보다 훨씬 작고 보랏빛이다. */
export function shrooms(kind: number): HTMLCanvasElement {
  const b = new Brush(16, 13), cap = (kind === 1 ? ['#2b57a0', '#5aa6e8', '#d9f4ff'] : ['#6a3fae', '#a877ea', '#f0d8ff']).map(rgb);
  for (let i = 0; i < 3; i++) { const x = 3 + i * 4.6 + hash(i, kind, 190), h = 2 + Math.floor(hash(i, kind, 191) * 5), y = 12 - h; b.rect(x, y, 1, h, '#6f86a0'); b.rect(x - 2, y - 1, 5, 2, cap[1]!); b.rect(x - 1, y - 2, 3, 1, cap[1]!); b.rect(x - 1, y - 1, 2, 1, cap[2]!); b.rect(x + 1, y, 2, 1, cap[0]!); b.dot(x - 2, y, cap[0]!); }
  return chunky(b.done());
}

/** 불에 타 줄기만 남은 나무. */
export function snag(kind: number): HTMLCanvasElement {
  const b = new Brush(22, 30), t = ['#120e12', '#231a1e', '#372a2c', '#54403d', '#7a5f55'].map(rgb), top = kind ? 9 : 4;
  shade(b, 11, 27, 7, 2);
  for (let y = top; y < 28; y++) { const x = 10 + Math.sin(y / 6 + kind) * 1.4, w = 1 + (y - top) / 14 + (y > 25 ? 1 : 0); for (let i = -w; i <= w; i++) b.dot(x + i, y, t[i < -w * 0.3 ? 3 : i < w * 0.4 ? 2 : 1]!); }
  for (const [y, dx, n] of kind ? [[14, 1, 6], [18, -1, 5]] as const : [[10, -1, 6], [14, 1, 7], [19, -1, 4]] as const) for (let i = 0; i < n; i++) b.rect(11 + dx * (i + 1), y - i * 0.8, 1, 2, t[dx < 0 ? 3 : 1]!);
  b.dot(10, 22, rgb('#ff7a2a')); b.dot(11, 23, rgb('#c93e18')); b.dot(10, 17 + kind, rgb('#e2571f'));
  return chunky(b.done('#0c090c'));
}

/** 속이 아직 붉은 화산돌. */
export function cinder(kind: number): HTMLCanvasElement {
  const b = new Brush(18, 12), t = ['#17121a', '#2a2026', '#40302f', '#5d4641', '#80645a'].map(rgb);
  for (const [x, y, rx, ry] of kind ? [[6, 7, 4.4, 3.6], [13, 8.5, 3, 2.2]] as const : [[9, 6.5, 6, 4.4]] as const) {
    shade(b, x + 0.6, y + ry * 0.7, rx + 0.5, 1.8); b.ball(x, y, rx, ry, t, 0.2, 200 + kind);
    for (let i = 0; i < rx * 1.4; i++) b.dot(x - rx * 0.6 + i, y + Math.round(Math.sin(i * 1.3) * 1.2), rgb(i % 3 ? '#e2571f' : '#ffa63e'));
  }
  return chunky(b.done());
}

/** 둥근 덤불. `spots`를 주면 열매나 꽃이 점점이 박힌다. */
export function bush(w: number, h: number, salt: number, spots: readonly (readonly [string, string])[] = [], count = 0, tint: 'bush' | 'green' | 'scrub' = 'bush'): HTMLCanvasElement {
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

