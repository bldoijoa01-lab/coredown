/**
 * 큰 지도의 표식. 색 네모 대신 모양으로 알아보게 한다(2026-12-26 사용자 요청).
 * 게임 화면처럼 옆면(어두움) 위에 윗면(밝음)을 얹어 두께를 낸다. 32칸 그림을 늘리거나 줄여 쓴다.
 */
import { TileObjectType, getObjectDefinition } from '../../core';

const T = TileObjectType;
export type MapShape = 'tree' | 'fir' | 'glow' | 'bush' | 'grain' | 'mushroom' | 'ore' | 'chest' | 'house' | 'wall' | 'torch' | 'tower';
export interface MapSign {
  readonly shape: MapShape;
  readonly color: string;
  /** 타일 하나에 대한 크기. */
  readonly size: number;
  /** 지도에 적는 이름. 없으면 적지 않는다(나무처럼 흔한 것). */
  readonly label?: string;
  /** 멀리서 작게 볼 때도 남긴다. */
  readonly keep?: boolean;
}

const ore = (color: string, label: string): MapSign => ({ shape: 'ore', color, size: 1.7, label, keep: true });
const SIGNS: Partial<Record<TileObjectType, MapSign>> = {
  [T.GlowTree]: { shape: 'glow', color: '#3fd0c0', size: 1.5 }, [T.CrystalTree]: { shape: 'glow', color: '#9fd4ff', size: 1.5, label: '결정 나무' },
  [T.WildBerry]: { shape: 'bush', color: '#e0567f', size: 1.2, label: '열매' }, [T.WildGrain]: { shape: 'grain', color: '#f2c94c', size: 1.2, label: '곡물' },
  [T.WildMushroom]: { shape: 'mushroom', color: '#5fe0c8', size: 1.2, label: '발광 버섯' },
  [T.CopperOreWall]: ore('#ff4f6d', '크리스탈'), [T.CrystalLump]: ore('#ff4f6d', '크리스탈'), [T.IronOreWall]: ore('#f0b084', '철'), [T.IronLump]: ore('#f0b084', '철'),
  [T.RareOreWall]: ore('#9dbdff', '티타늄'), [T.TitaniumLump]: ore('#9dbdff', '티타늄'), [T.CoalWall]: ore('#4a4750', '석탄'), [T.TinWall]: ore('#aeb4bd', '주석'),
  [T.QuartzWall]: ore('#d3b8e8', '석영'), [T.BlackIronWall]: ore('#4f6fe0', '흑철'), [T.FrostIronWall]: ore('#c8f6ff', '서리철'), [T.HeartStoneWall]: ore('#ff7a45', '심장석'),
  // 이름은 지도의 노란 표시가 적는다.
  [T.RichCrystalWall]: { shape: 'ore', color: '#ff2f5c', size: 2.2, keep: true }, [T.RichIronWall]: { shape: 'ore', color: '#ffbe72', size: 2.2, keep: true }, [T.RichTitaniumWall]: { shape: 'ore', color: '#7fa8ff', size: 2.2, keep: true },
  [T.GlitterRock]: ore('#ffe28a', '반짝이는 바위'),
  [T.CargoCrate]: { shape: 'chest', color: '#f08a3c', size: 1.7, label: '화물 상자', keep: true }, [T.Chest]: { shape: 'chest', color: '#c9924f', size: 1.5, label: '상자', keep: true },
  [T.Torch]: { shape: 'torch', color: '#ffc45a', size: 1.1 },
  [T.WoodWall]: { shape: 'wall', color: '#c79a5c', size: 1 }, [T.StoneWallBuilt]: { shape: 'wall', color: '#cfc9ba', size: 1 }, [T.ReinforcedWall]: { shape: 'wall', color: '#e6ecee', size: 1 },
  [T.SteelWall]: { shape: 'wall', color: '#a9c4ea', size: 1 }, [T.GreatWall]: { shape: 'wall', color: '#8fa3c4', size: 1 }, [T.Gate]: { shape: 'wall', color: '#f0a848', size: 1 },
};
/** 땅 그림이 맡는 것. */
const GROUND_ONLY = new Set<TileObjectType>([T.None, T.AlienGrass, T.Vine, T.StoneWall, T.Bedrock, T.BuildingPart, T.Core, T.WreckHull, T.ShipWreck]);

/** 지도에 따로 그리는 표식. 없으면 null. */
export function mapSign(object: TileObjectType, grove?: string): MapSign | null {
  if (GROUND_ONLY.has(object)) return null;
  if (object === T.AlienTree) return { shape: grove === 'teal' || grove === 'green' ? 'fir' : 'tree', color: GROVE_COLORS[grove ?? 'green'] ?? GROVE_COLORS.green!, size: 1.45 };
  const known = SIGNS[object];
  if (known) return known;
  const def = getObjectDefinition(object);
  if (!def.isPlayerBuilt) return null;
  return { shape: /Turret|Tower|Relay/.test(TileObjectType[object]) ? 'tower' : 'house', color: '#ffd78c', size: 1.6, label: def.displayName, keep: true };
}
const GROVE_COLORS: Record<string, string> = { green: '#3f8a3a', lemon: '#c2bc3c', amber: '#e08a30', plum: '#b266b0', teal: '#2c8478' };

const INK = '#12191c';
const cache = new Map<string, HTMLCanvasElement>();
export const SIGN_PIXELS = 32;

const blend = (hex: string, to: number, t: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `#${[16, 8, 0].map((s) => Math.round(((n >> s) & 255) * (1 - t) + to * t).toString(16).padStart(2, '0')).join('')}`;
};

export function signImage(shape: MapShape, color: string): HTMLCanvasElement {
  const key = `${shape}${color}`;
  let canvas = cache.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIGN_PIXELS;
  const c = canvas.getContext('2d')!, dark = blend(color, 0, 0.38), light = blend(color, 255, 0.38);
  c.lineJoin = 'round';
  const fill = (tone: string, path: () => void, edge = true): void => {
    c.beginPath(); path();
    if (edge) { c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); }
    c.fillStyle = tone; c.fill();
  };
  const circle = (x: number, y: number, r: number) => () => c.arc(x, y, r, 0, Math.PI * 2);
  const poly = (...p: number[]) => () => { c.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!); c.closePath(); };
  if (shape === 'tree' || shape === 'glow') {
    fill('#6a4527', () => c.rect(13, 20, 6, 10));
    fill(dark, circle(16, 14, 11)); fill(color, circle(15, 12, 9), false); fill(light, circle(12, 9, 4), false);
    if (shape === 'glow') { fill('#ffffff', circle(19, 14, 2.5), false); fill('#ffffff', circle(11, 17, 2), false); }
  } else if (shape === 'fir') {
    fill('#6a4527', () => c.rect(13, 23, 6, 7));
    fill(dark, poly(16, 2, 28, 25, 4, 25)); fill(color, poly(16, 2, 17, 22, 7, 22), false);
  } else if (shape === 'bush') {
    fill('#3f7a35', () => { c.arc(16, 19, 10, 0, Math.PI * 2); });
    for (const [x, y] of [[11, 15], [20, 14], [16, 22]] as const) fill(color, circle(x, y, 4));
  } else if (shape === 'grain') {
    c.lineWidth = 3; c.strokeStyle = '#8a7a2c';
    for (const x of [9, 16, 23]) { c.beginPath(); c.moveTo(16, 29); c.lineTo(x, 10); c.stroke(); }
    for (const x of [9, 16, 23]) fill(color, () => c.ellipse(x, 9, 4, 7, 0, 0, Math.PI * 2));
  } else if (shape === 'mushroom') {
    fill('#e8e2cf', () => c.rect(12, 16, 8, 12));
    fill(color, () => { c.arc(16, 17, 12, Math.PI, 0); c.closePath(); });
    fill('#ffffff', circle(12, 11, 2.5), false); fill('#ffffff', circle(20, 13, 2), false);
  } else if (shape === 'ore') {
    fill('#6f6a64', () => c.ellipse(16, 24, 13, 6, 0, 0, Math.PI * 2));
    fill(dark, poly(16, 2, 26, 13, 16, 27, 6, 13)); fill(color, poly(16, 2, 26, 13, 16, 16, 6, 13), false); fill(light, poly(16, 2, 16, 16, 6, 13), false);
  } else if (shape === 'chest') {
    fill(dark, () => c.roundRect(4, 11, 24, 17, 3));
    fill(color, () => c.roundRect(4, 7, 24, 11, 4));
    fill('#ffe9a8', () => c.rect(13, 14, 6, 7));
  } else if (shape === 'house' || shape === 'tower') {
    const [x, w] = shape === 'tower' ? [9, 14] : [5, 22];
    fill(dark, () => c.rect(x, 14, w, 15));
    fill(color, shape === 'tower' ? () => c.rect(6, 5, 20, 10) : poly(2, 15, 16, 3, 30, 15));
    fill(INK, () => c.rect(14, 21, 4, 8), false);
  } else if (shape === 'wall') {
    // 이어진 벽이 한 줄로 보이게 둘레를 칸 끝까지 채운다.
    c.fillStyle = INK; c.fillRect(0, 2, 32, 30); c.fillStyle = dark; c.fillRect(0, 18, 32, 12); c.fillStyle = color; c.fillRect(0, 4, 32, 16);
  } else {
    fill('#8a5a30', () => c.rect(14, 16, 4, 14));
    fill(color, poly(16, 3, 23, 14, 16, 19, 9, 14)); fill('#fff3c0', circle(16, 13, 3.5), false);
  }
  cache.set(key, canvas);
  return canvas;
}
