import { GroundType } from '../../core';
import { ART, Brush, ROCK_LINK, TILE_PX, clamp, groundShadow, hash, mix, ramp, rgb, smoothNoise, type Rgb } from './pixelRefine';
import { barrenTile } from './barrens';
import { brushed } from './easel';
import { blades, bush, cinder, fern, pebbles, shrooms, snag } from './forest';
import { FLOWERS, meadowTile } from './meadow';

/** 땅·나무·바위. 좌표는 촘촘한 도트(타일 한 칸 = 32)이고, 그림자만 16칸 기준이다. */
const T = TILE_PX * ART;
function paintVent(): HTMLCanvasElement {
  const b = new Brush(T, T), floor = ['#281f27', '#372a2f', '#483637', '#5c4541', '#73584d'].map(rgb), hot = ['#5a1e12', '#a83619', '#ff7a22', '#ffb53c', '#fff2a0'].map(rgb);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot(x - 15.5, (y - 15.5) * 1.15) + (smoothNoise(x / 4, y / 4, 611) - 0.5) * 5;
    b.dot(x, y, d < 3.5 ? hot[4]! : d < 5.5 ? hot[3]! : d < 7.5 ? hot[2]! : d < 9 ? hot[1]! : d < 10.4 ? hot[0]! : d < 12 ? floor[4]! : floor[2]!);
  }
  return b.done();
}

let vent: HTMLCanvasElement | null = null;

/** 타일 (wx, wy)의 땅 무늬에서 (x, y)부터 w×h 도트를 캔버스의 (dx, dy)에 옮긴다. */
export function drawGround(ctx: CanvasRenderingContext2D, ground: GroundType, wx: number, wy: number, x: number, y: number, w: number, h: number, dx: number, dy: number): void {
  const tile = ground === GroundType.Grass ? meadowTile(wx, wy) : ground === GroundType.GeothermalVent ? vent ??= paintVent() : barrenTile(ground, wx, wy);
  ctx.drawImage(tile, x, y, w, h, dx, dy, w, h);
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

export const fineBerryBush = (): HTMLCanvasElement => bush(20, 18, 80, [['#d8325c', '#ffb0c0'], ['#b8234c', '#ff7f9c']], 11, 'green');

/** 꾸밈 풀의 그림 번호: 풀잎(그늘 셋, 볕 셋), 고사리 같은 키 큰 풀, 덤불, 꽃 핀 덤불(종류마다 둘), 강가 고사리,
 * 그리고 마른 풀·마른 덤불·돌무더기(암석), 빛버섯·빛나는 풀(발광 숲), 탄 나무·불씨 돌(화산). */
export const TUFT = { grass: 0, reed: 6, shrub: 9, flower: 12, fern: 12 + FLOWERS.length * 2, straw: 20, scrub: 23, pebble: 25, shroom: 28, sprout: 31, snag: 33, cinder: 35, count: 37 } as const;

/** 빈 풀밭에 드문드문 난 풀과 덤불. */
export function fineTuft(kind: number): HTMLCanvasElement {
  if (kind >= TUFT.cinder) return cinder(kind - TUFT.cinder);
  if (kind >= TUFT.snag) return snag(kind - TUFT.snag);
  if (kind >= TUFT.sprout) return blades(['#1c4a66', '#2a7f8c', '#6fe0cf'].map(rgb), 90 + kind, true);
  if (kind >= TUFT.shroom) return shrooms(kind - TUFT.shroom);
  if (kind >= TUFT.pebble) return pebbles(kind - TUFT.pebble);
  if (kind >= TUFT.scrub) return bush(17 + (kind & 1) * 5, 12 + (kind & 1) * 3, 300 + kind, [], 0, 'scrub');
  if (kind >= TUFT.straw) return blades(['#6e6137', '#94823f', '#cdb866'].map(rgb), 90 + kind, kind === TUFT.straw);
  if (kind >= TUFT.fern) return fern(kind);
  if (kind >= TUFT.flower) {
    const at = Math.floor((kind - TUFT.flower) / 2);
    return bush(17 + (kind & 1) * 3, 13 + (kind & 1) * 2, 500 + kind, [FLOWERS[at]!, FLOWERS[at]!, FLOWERS[(at + 1) % FLOWERS.length]!], 7);
  }
  if (kind >= TUFT.shrub) return bush([18, 24, 30][kind - TUFT.shrub]!, [14, 18, 21][kind - TUFT.shrub]!, 300 + kind);
  if (kind >= TUFT.reed) return blades(['#1f4541', '#2f5c46', '#4c7443', '#7d9048'].map(rgb), 90 + kind, true);
  return blades((kind < 3 ? ['#2a544c', '#356349', '#4b7545'] : ['#5c7c3a', '#7a8f3e', '#b0b355']).map(rgb), 90 + kind, false);
}

/** 바위산의 돌빛: 평원과 얕은 암석, 깊은 암석, 화산. */
export type RockKind = 'stone' | 'deep' | 'basalt';
const ROCKS: Record<RockKind, { readonly top: readonly Rgb[]; readonly face: readonly Rgb[]; readonly cover: readonly Rgb[] }> = {
  stone: { top: ['#262b33', '#3a4045', '#525552', '#6d6c62', '#8b8674', '#b3a98c'].map(rgb), face: ['#231f2a', '#3a323a', '#5c4d49', '#83705d', '#ab9474', '#d6bf94'].map(rgb), cover: ['#2c4632', '#456037', '#6b7f40', '#98a24e'].map(rgb) },
  deep: { top: ['#171a2a', '#262c41', '#38415a', '#4d5771', '#687288', '#929aa6'].map(rgb), face: ['#151626', '#232840', '#38405e', '#535d7c', '#76809a', '#a7b0bf'].map(rgb), cover: ['#2a3a55', '#37506b', '#4d6d82', '#729299'].map(rgb) },
  basalt: { top: ['#140f15', '#231a20', '#35272b', '#4a3738', '#634a46', '#8a6b5e'].map(rgb), face: ['#120d13', '#21171c', '#38262a', '#543a38', '#745247', '#a0765c'].map(rgb), cover: ['#37343a', '#4c474c', '#676063', '#8a8180'].map(rgb) },
};
const EDGE = '#0f1b1c';

/**
 * 바위 한 칸(32×40). 윗면은 두 칸마다 되풀이되는 큰 돌덩이와 이끼이고, 아래가 트인 칸만 볕과 그늘로
 * 갈라진 앞면 절벽이 보인다. `variant`는 두 칸 무늬 안의 자리(0~3)다.
 * 그림의 위 32줄이 타일 한 칸이고 나머지는 아래 칸으로 드리운다.
 */
export function fineRock(mask: number, variant: number, kind: RockKind, ore?: readonly [string, string], lump?: readonly [string, string, string]): HTMLCanvasElement {
  const L = ROCK_LINK, b = new Brush(32, 40);
  const n = !!(mask & L.N), e = !!(mask & L.E), s = !!(mask & L.S), w = !!(mask & L.W);
  const x0 = w ? 0 : 1, x1 = e ? 31 : 30, y0 = n ? 0 : 1, y1 = s ? 39 : 37, lip = s ? 99 : 16, { top: STONE, face, cover } = ROCKS[kind], tx = (variant & 1) * 32, ty = (variant >> 1) * 32;
  const wave = (k: number, side: number) => Math.round(Math.sin(Math.PI * clamp(k / 32, 0, 1)) ** 0.5 * smoothNoise(k / 6, side, 520 + variant) * 5);
  const inside = (x: number, y: number): boolean => {
    if (y < y0 || y > y1) return false;
    const l = w ? x : x - x0 - wave(y, 1), r = e ? 31 - x : x1 - x - wave(y, 2), t = n ? y : y - y0 - wave(x, 3), d = s ? 39 - y : y1 - y;
    if (l < 0 || r < 0 || t < 0) return false;
    const round = 13 + (variant & 1) * 2, corner = (a: number, c: number, q: number) => a < q && c < q && Math.hypot(q - a, q - c) > q + 0.4;
    if (!n && !w && corner(l, t, round)) return false;
    if (!n && !e && corner(r, t, round + 1)) return false;
    if (!s && !w && corner(l, d, 9)) return false;
    return s || e || !corner(r, d, 9);
  };
  // 트인 쪽에서 안으로 들어갈수록 어두워져, 큰 바위산은 속이 찬 덩어리로 보인다.
  const depth = (x: number, y: number): number => {
    let d = 99;
    if (!n) d = Math.min(d, y); if (!e) d = Math.min(d, 31 - x); if (!s) d = Math.min(d, 16 - y); if (!w) d = Math.min(d, x);
    if (!(mask & L.NE)) d = Math.min(d, Math.hypot(31 - x, y)); if (!(mask & L.SE)) d = Math.min(d, Math.hypot(31 - x, 31 - y));
    if (!(mask & L.SW)) d = Math.min(d, Math.hypot(x, 31 - y)); if (!(mask & L.NW)) d = Math.min(d, Math.hypot(x, y));
    return d;
  };
  // 무늬는 두 칸(64도트)마다 이어지므로 이웃 칸과 어긋나지 않는다.
  const stone = (x: number, y: number): readonly [number, number, number, number] => {
    const S = 64 / 3, gx = Math.floor(x / S), gy = Math.floor(y / S);
    let d1 = 1e9, d2 = 1e9, id = 0, cx = 0, cy = 0;
    for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
      const wi = ((i % 3) + 3) % 3, wj = ((j % 3) + 3) % 3, k = 700;
      const px = (i + 0.12 + hash(wi, wj, k) * 0.76) * S, py = (j + 0.12 + hash(wi, wj, k + 9) * 0.76) * S, d = Math.hypot(x - px, (y - py) * 1.2);
      if (d < d1) { d2 = d1; d1 = d; id = wj * 3 + wi; cx = px; cy = py; } else if (d < d2) d2 = d;
    }
    return [id, d2 - d1, x - cx, y - cy];
  };
  const patch = (x: number, y: number): number => smoothNoise(x / 16, y / 16, 530, 4) * 0.7 + smoothNoise(x / 4, y / 4, 531, 16) * 0.3;
  for (let y = 0; y < 40; y++) for (let x = 0; x < 32; x++) {
    if (!inside(x, y)) continue;
    const gx = tx + x;
    if (y >= lip) {
      // 앞면: 비스듬히 갈라진 돌기둥마다 왼쪽은 볕, 오른쪽은 그늘이다. 턱에서 이끼가 늘어진다.
      const deepness = (y - lip) / (y1 - lip), at = gx + (smoothNoise(gx / 8, y / 8, 532, 8) - 0.5) * 9 + deepness * 3, n0 = Math.floor(at / 16), u = at / 16 - n0, id = ((n0 % 4) + 4) % 4;
      const turn = 0.4 + hash(id, 1, 533) * 0.25 + (deepness - 0.5) * (hash(id, 2, 533) - 0.5) * 0.7, ledge = Math.abs(deepness - 0.35 - hash(id, 3, 533) * 0.4 - u * 0.12) < 0.05;
      let tone = u < 0.07 ? 1 : ledge ? 1 : u < turn ? 4 : 2;
      if (y < lip + 3) tone = Math.max(tone, 3) + (u < turn ? 1 : 0);
      if (deepness > 0.68) tone -= 1; if (deepness > 0.9) tone -= 1;
      const hang = kind === 'basalt' ? 0 : 2 + Math.floor(smoothNoise(gx / 3.2, 7.5, 534, 20) * 8 - 2);
      if (y - lip < hang && patch(gx, 9) > 0.42) b.dot(x, y, cover[y - lip === hang - 1 ? 0 : y - lip < 2 ? 3 : 1]!);
      else b.dot(x, y, face[clamp(tone, 0, 5)]!);
      continue;
    }
    // 윗면: 큼직한 돌덩이마다 빛·바탕·그늘이 한 번씩만 바뀌고, 이끼(화산은 재)가 넓게 덮는다.
    const [id, gap, dx, dy] = stone(gx, ty + y), d = depth(x, y), shade = d < 9 ? 0 : d < 20 ? 1 : 2, moss = patch(gx, ty + y) + (d < 13 ? (1 - d / 13) * 0.3 : -1);
    const lit = -(dx * 0.6 + dy) + (hash(id, 1, 5) - 0.5) * 3;
    if (moss > 0.68 + (gap < 2.5 ? -0.05 : 0)) b.dot(x, y, cover[clamp((lit > 4 ? 3 : lit > -3 ? 2 : 1) - shade - (moss < 0.71 ? 1 : 0), 0, 3)]!);
    else b.dot(x, y, STONE[clamp((gap < 1.8 ? 1 : lit > 7 && !shade ? 4 : lit < -6 ? 2 : 3) - shade, 0, 5)]!);
  }
  // 빛은 위에서 온다: 드러난 윗변은 밝다.
  if (!n) for (let x = 0; x < 32; x++) for (let y = 0; y < 14; y++) if (inside(x, y)) { b.dot(x, y, STONE[5]!); if (inside(x, y + 1)) b.dot(x, y + 1, STONE[4]!); break; }
  if (!w) for (let y = 4; y < Math.min(lip, 40); y++) for (let x = 0; x < 9; x++) if (inside(x, y)) { b.dot(x, y, STONE[4]!, 0.7); break; }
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
  // 돌의 잔금을 뭉개 붓으로 넓게 칠한 면만 남긴다. 광석은 멀리서도 알아보게 선명한 도트로 둔다.
  const rock = b.done(EDGE);
  return ore || lump ? rock : brushed(rock, 2);
}
