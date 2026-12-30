import type * as THREE from 'three';
import { TileObjectType as O } from '../../core';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cabinModel } from './cabinModels';
import { Sculpt } from './shapes';
import { BLOCK, stackBlocks } from './blocks';
import { trims } from './trims';

/** 건물 하나의 모양. 좌표는 차지한 땅의 한가운데가 (0, 0)이고 앞은 +z다. */
export interface Model {
  readonly body: THREE.BufferGeometry;
  /** 켜져 있을 때 빛나는 곳. */
  readonly lit?: THREE.BufferGeometry;
  /** 겨누는 쪽으로 도는 머리와 그 높이. */
  readonly head?: THREE.BufferGeometry;
  readonly headLit?: THREE.BufferGeometry;
  readonly headAt?: number;
  readonly lamp?: { readonly color: string; readonly radius: number; readonly power: number };
  readonly smoke?: readonly [number, number, number];
  /** 불꽃이나 불티가 이는 자리(가운데에서의 칸). */
  readonly fires?: readonly { readonly at: readonly [number, number, number]; readonly size: number; readonly kind?: 'fire' | 'ember' | 'mote'; readonly color?: string }[];
  /** 체력바를 띄울 높이. */
  readonly high: number;
}

const WOOD = ['#a9703f', '#b97d48', '#a36a3a'] as const, DARK = '#6b4028', PLANK = '#8a5a3a', STEEL = '#8b98aa', IRON = '#5d687a', COAL = '#39414e', PALE = '#dfe6ee', GOLD = '#ffd76a';
const s = (): Sculpt => { const m = new Sculpt(); m.fine = BLOCK; return m; };

/** 벽돌이 층층이 어긋난 벽. 줄눈이 도트 하나만큼 들어가고, 옆 칸의 벽과 그대로 이어진다. */
function bricks(m: Sculpt, high: number, tones: readonly string[], w = 1, d = 1): Sculpt {
  const rows = Math.round(high / 0.25);
  m.as('stone').box(0, 0, 0, w, rows * 0.25 - 0.02, d * 0.9, '#6e6260');
  for (let y = 0; y < rows; y++) for (let k = 0; k <= 2 * w; k++) {
    const from = Math.max(-w / 2, -w / 2 + k * 0.5 - (y % 2 ? 0.25 : 0)), to = Math.min(w / 2, -w / 2 + k * 0.5 + (y % 2 ? 0.195 : 0.445));
    if (to - from > 0.1) m.box((from + to) / 2, y * 0.25, 0, to - from, y === rows - 1 ? 0.25 : 0.195, d, tones[(k * 3 + y * 2) % tones.length]!);
  }
  return m.as();
}
const legs = (m: Sculpt, w: number, d: number, h: number, tone: string, thick = 0.14): Sculpt => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.box(i * w / 2, 0, j * d / 2, thick, h, thick, tone); return m; };
/** 양쪽으로 기운 지붕. */
function roof(m: Sculpt, y: number, w: number, d: number, h: number, tone: string, under: string): Sculpt {
  const x = w / 2, z = d / 2;
  m.quad([-x, y, z], [x, y, z], [x, y + h, 0], [-x, y + h, 0], tone, 1.1); m.quad([x, y, -z], [-x, y, -z], [-x, y + h, 0], [x, y + h, 0], tone, 0.9);
  m.quad([x, y, z], [x, y, -z], [x, y + h, 0], [x, y + h, 0], under); m.quad([-x, y, -z], [-x, y, z], [-x, y + h, 0], [-x, y + h, 0], under);
  for (let k = 0; k < Math.round(w * 2); k++) m.box(-x + (k + 0.5) / 2, y + h - 0.05, 0, 0.44, 0.13, 0.2, under, 0.02);
  // 기와의 줄.
  for (const t of [0.3, 0.65]) for (const side of [1, -1]) m.box(0, y + h * t - 0.03, side * z * (1 - t), w, 0.05, 0.06, under);
  return m;
}
const crate = (m: Sculpt, x: number, y: number, z: number, size: number, tone: string, band: string): Sculpt => m.box(x, y, z, size, size * 0.8, size * 0.8, tone, 0.02).box(x, y + size * 0.3, z, size * 1.04, size * 0.14, size * 0.84, band);
/** 땅에 박힌 굵은 나사 다리와 넓은 받침. */
const pad = (m: Sculpt, w: number, d: number, tone: string): Sculpt => m.box(0, 0, 0, w, 0.14, d, tone, 0.04);

const TURRETS: Record<string, (w: number, d: number) => Omit<Model, 'high'>> = {
  arrow: () => ({
    body: legs(s().tube(0, 0, 0, 0.5, 0.44, 0.22, '#c2b8a4', 8), 0.4, 0.4, 0.62, '#c08a50', 0.12).box(0, 0.56, 0, 0.66, 0.12, 0.66, PLANK).box(0, 0.24, 0.27, 0.3, 0.34, 0.05, '#d84a3a').box(0, 0.36, 0.3, 0.1, 0.1, 0.03, GOLD).done(), headAt: 0.68,
    head: s().box(0, 0, 0, 0.62, 0.16, 0.16, '#a9703f').box(0.16, 0.08, 0.26, 0.1, 0.1, 0.5, '#c9a45c', 0, 0.4).box(0.16, 0.08, -0.26, 0.1, 0.1, 0.5, '#c9a45c', 0, -0.4).box(0.36, 0.16, 0, 0.7, 0.05, 0.05, '#eaf2f8').box(-0.2, 0.1, 0, 0.24, 0.2, 0.3, '#7b8698', 0.04).done(),
  }),
  cannon: () => ({
    body: s().tube(0, 0, 0, 0.94, 0.84, 0.32, '#7b8698', 10).tube(0, 0.32, 0, 0.6, 0.54, 0.22, IRON, 10).done(), headAt: 0.5,
    head: s().box(0, 0, 0, 0.95, 0.55, 0.85, '#d99a3a', 0.1).box(0.75, 0.16, 0, 0.9, 0.32, 0.32, '#4a5362', 0.02).box(1.2, 0.12, 0, 0.2, 0.4, 0.4, COAL, 0.02).box(-0.5, 0.1, 0, 0.2, 0.36, 0.5, '#8a93a2', 0.04).done(),
  }),
  frost: () => ({
    body: s().tube(0, 0, 0, 0.46, 0.38, 0.4, '#7b8698', 8).tube(0, 0.4, 0, 0.26, 0.24, 0.22, IRON, 8).done(), headAt: 0.6,
    head: s().box(0, 0, 0, 0.5, 0.32, 0.44, '#6fb8e8', 0.07).box(0.4, 0.08, 0, 0.42, 0.16, 0.16, '#4a6a86').done(),
    headLit: s().tube(-0.02, 0.3, 0, 0.16, 0.02, 0.36, '#c8f4ff', 5).box(0.62, 0.07, 0, 0.1, 0.2, 0.2, '#9fe8ff').done(), lamp: { color: '#8fdcff', radius: 2.4, power: 0.5 },
  }),
  flame: () => ({
    body: s().tube(0, 0, 0, 0.46, 0.38, 0.4, '#6a5a58', 8).tube(0, 0.4, 0, 0.26, 0.24, 0.22, '#4a3c3c', 8).done(), headAt: 0.6,
    head: s().box(0, 0, 0, 0.46, 0.34, 0.44, '#e0673a', 0.05).tube(-0.26, 0, 0, 0.16, 0.16, 0.46, '#b8402c', 7).box(0.44, 0.1, 0, 0.46, 0.18, 0.18, '#4a3c3c').done(),
    headLit: s().box(0.7, 0.1, 0, 0.1, 0.18, 0.18, '#ffb04a').done(), lamp: { color: '#ff8a3c', radius: 2.6, power: 0.5 },
  }),
  sniper: () => ({
    body: legs(s().box(0, 1.12, 0, 0.72, 0.1, 0.72, PLANK), 0.5, 0.5, 1.14, '#7b8698', 0.1).box(0, 0.55, 0, 0.56, 0.07, 0.56, IRON).done(), headAt: 1.24,
    head: s().box(0, 0, 0, 0.44, 0.26, 0.36, '#8d7bd0', 0.05).box(0.66, 0.1, 0, 1.1, 0.09, 0.09, '#4a5362').box(1.2, 0.08, 0, 0.12, 0.13, 0.13, COAL).box(0.1, 0.28, 0, 0.3, 0.09, 0.09, COAL).done(),
    headLit: s().box(0.27, 0.29, 0, 0.05, 0.07, 0.07, '#ff6ad5').done(),
  }),
  mortar: () => ({
    body: pad(s(), 2.7, 2.7, '#7a6a58').tube(0, 0.12, 0, 1.1, 0.98, 0.34, '#8f8172', 10).box(-1, 0.12, 1, 0.5, 0.36, 0.5, PLANK, 0.02).box(1, 0.12, 1, 0.5, 0.36, 0.5, PLANK, 0.02).tube(-1, 0.46, 1, 0.16, 0.05, 0.18, COAL, 6).tube(1, 0.46, 1, 0.16, 0.05, 0.18, COAL, 6).done(), headAt: 0.46,
    head: s().tube(-0.2, 0.02, 0, 0.5, 0.42, 1.25, '#d8a35c', 9, [0.62, 0]).tube(0.42, 1.2, 0, 0.5, 0.48, 0.16, '#4a5362', 9, [0.1, 0]).box(-0.2, 0, 0.55, 0.7, 0.6, 0.16, IRON, 0.06).box(-0.2, 0, -0.55, 0.7, 0.6, 0.16, IRON, 0.06).done(),
  }),
  steam: () => ({
    body: pad(s(), 0.96, 1.9, IRON).tube(0, 0.12, -0.5, 0.4, 0.4, 0.85, '#b87a4a', 9).tube(0, 0.95, -0.5, 0.4, 0.12, 0.22, '#d89a5c', 9).tube(0.2, 1, -0.62, 0.09, 0.09, 0.5, COAL, 6).box(0, 0.4, -0.5, 0.86, 0.08, 0.86, '#6b4a34').tube(0, 0.12, 0.45, 0.36, 0.3, 0.3, '#7b8698', 8).done(), headAt: 0.44,
    lit: s().box(0, 0.24, -0.08, 0.3, 0.2, 0.06, '#ff9a3c').done(), head: s().box(0, 0, 0.45, 0.5, 0.34, 0.44, '#8f9db0', 0.05).box(0.44, 0.08, 0.45, 0.44, 0.2, 0.2, '#b87a4a').done(), lamp: { color: '#ff9a4c', radius: 2.4, power: 0.5 }, smoke: [0.2, 1.6, -0.62],
  }),
  laser: () => ({
    body: pad(s(), 1.9, 2.8, IRON).box(0, 0.12, -0.8, 1.5, 0.8, 0.9, '#4c5568', 0.08).tube(0, 0.12, 0.35, 0.78, 0.64, 0.7, '#6a7488', 9).box(-0.6, 0.12, 1.1, 0.4, 0.5, 0.4, COAL, 0.04).box(0.6, 0.12, 1.1, 0.4, 0.5, 0.4, COAL, 0.04).done(), headAt: 0.82,
    lit: s().box(-0.4, 0.4, -0.34, 0.4, 0.2, 0.05, '#ff8ae4').box(0.4, 0.4, -0.34, 0.4, 0.2, 0.05, '#ff8ae4').done(),
    head: s().box(0, 0, 0, 0.8, 0.44, 0.6, '#5c6680', 0.08).box(0.7, 0.12, 0.16, 0.9, 0.12, 0.1, '#3a4256').box(0.7, 0.12, -0.16, 0.9, 0.12, 0.1, '#3a4256').done(),
    headLit: s().box(0.7, 0.15, 0, 0.95, 0.08, 0.12, '#ff4ad0').tube(-0.1, 0.44, 0, 0.2, 0.1, 0.2, '#ffb0f0', 7).done(), lamp: { color: '#ff6ad8', radius: 3.4, power: 0.55 },
  }),
};

function rocket(stage: number, d: number): Omit<Model, 'high'> {
  const m = pad(s(), 2.8, d * 0.94, '#6d7684').box(0, 0.12, 0, 2.2, 0.1, 2.2, COAL).box(-1.2, 0.1, -0.9, 0.2, 3.4, 0.2, '#c8553a').box(-1.2, 1.2, -0.9, 0.26, 0.1, 0.8, '#c8553a').box(-1.2, 2.4, -0.9, 0.26, 0.1, 0.8, '#c8553a');
  const lit = s(), done = Math.min(5, stage);
  for (const a of [0, 1, 2, 3]) lit.box(a < 2 ? 1.2 : -1.2, 0.14, a % 2 ? 1.2 : -1.2, 0.14, 0.1, 0.14, '#ff6a4a');
  if (done >= 1) m.tube(0, 0.6, 0, 0.62, 0.62, 1.5, PALE, 10).tube(0, 1.1, 0, 0.64, 0.64, 0.18, '#e0673a', 10);
  if (done >= 2) { m.tube(0, 0.2, 0, 0.5, 0.36, 0.42, COAL, 9); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) m.box(i * 0.68, 0.2, j * 0.68, i ? 0.4 : 0.1, 0.9, j ? 0.4 : 0.1, '#c8553a', 0.02); }
  if (done >= 3) m.tube(0, 2.1, 0, 0.62, 0.5, 0.8, '#cfd8e2', 10).tube(0, 2.3, 0, 0.61, 0.58, 0.14, '#3a86c8', 10);
  if (done >= 4) { m.tube(0, 2.9, 0, 0.5, 0.06, 0.9, '#e0673a', 10); lit.box(0, 2.4, 0.52, 0.3, 0.3, 0.12, '#9fe8ff'); }
  if (stage >= 6) lit.tube(0, 0.16, 0, 0.8, 0.5, 0.1, stage === 7 ? '#ffd27a' : '#7ff0ff', 10);
  if (stage === 7) lit.tube(0, 0.05, 0, 0.2, 0.5, 0.4, '#ff9a3a', 8);
  return { body: m.done(), lit: lit.done(), lamp: { color: stage === 7 ? '#ffaa38' : stage === 6 ? '#4be8ff' : '#ff8a6a', radius: stage === 7 ? 9 : stage === 6 ? 6.4 : 3, power: stage >= 6 ? 1 : 0.4 } };
}

/** 밭. frame 1~3은 곡물, 4~6은 버섯, 7~9는 약초다. 버섯밭은 양옆에 통나무를 두고, 큰 텃밭은 칸마다 심는다. */
function crop(frame: number, w = 1, d = 1, bed = false): Omit<Model, 'high'> {
  const wide = w - 1, deep = d - 1, lit = s();
  const m = s().box(0, 0, 0, 0.98 + wide, 0.2, 0.94 + deep, PLANK, 0.02).box(0, 0.14, 0, 0.84 + wide, 0.09, 0.8 + deep, bed ? '#35443c' : '#5a3a2c');
  if (bed) for (const x of [-0.44, 0.44]) m.box(x, 0.16, 0, 0.14, 0.2, 0.84, '#6a4a30', 0.05).box(x, 0.34, 0.1, 0.06, 0.05, 0.3, '#5f8a4a');
  const herb = frame > 6, shroom = frame > 3 && !herb, age = herb ? frame - 6 : shroom ? frame - 3 : frame;
  if (frame) for (let cx = 0; cx < w; cx++) for (let cz = 0; cz < d; cz++) for (const i of [-0.28, 0, 0.28]) for (const j of [-0.24, 0.02, 0.28]) {
    const x = cx - wide / 2 + (bed ? i * 0.82 : i), z = cz - deep / 2 + j;
    if (shroom) { m.tube(x, 0.2, z, 0.05, 0.04, 0.08 + age * 0.06, '#fff4e0', 5); lit.tube(x, 0.26 + age * 0.06, z, 0.06 + age * 0.035, 0.02, 0.1, '#7ff0d8', 6); }
    else if (herb) { m.box(x, 0.2, z, 0.05, 0.08 + age * 0.06, 0.05, '#3f8a5a').box(x, 0.2 + age * 0.05, z, 0.18, 0.06, 0.1, '#5fc98a').box(x, 0.24 + age * 0.06, z, 0.1, 0.05, 0.16, '#7fe0a0'); if (age === 3) m.box(x, 0.46, z, 0.09, 0.09, 0.09, '#fff2b8', 0.03); }
    else { m.box(x, 0.2, z, 0.06, 0.14 + age * 0.14, 0.06, age === 3 ? '#c8a03a' : '#6da63e'); if (age === 3) m.box(x, 0.56, z, 0.12, 0.2, 0.12, '#ffd45a', 0.03); else m.box(x, 0.2 + age * 0.12, z, 0.16, 0.05, 0.05, '#8cc24a'); }
  }
  return { body: m.done(), ...(shroom ? { lit: lit.done(), lamp: { color: '#7ff0d8', radius: 1.8 + wide, power: 0.35 } } : {}) };
}

/** 추락한 함선: 가로 일곱 칸, 세로 세 칸. 두 번 부러진 동체와 꺾인 날개. */
function ship(): Omit<Model, 'high'> {
  const hull = '#8fa3ad', side = '#6d818c', trim = '#e08347';
  return {
    body: s().box(0, 0, 0, 3.2, 1.25, 1.9, hull, 0.24).box(0, 1.2, -0.1, 2.2, 0.42, 1.2, side, 0.2).box(2.3, 0.05, 0.05, 1.7, 1.02, 1.5, hull, 0.22, 0.1).box(3.25, 0.1, 0.12, 0.7, 0.66, 1, side, 0.2, 0.16)
      .box(-2.3, 0.02, -0.05, 1.6, 1.1, 1.6, side, 0.16, -0.12).box(-3.2, 0.2, -0.1, 0.44, 0.8, 1.1, COAL, 0.06, -0.12).box(0, 0.62, 0.02, 3.26, 0.16, 1.86, trim).box(2.3, 0.5, 0.05, 1.72, 0.12, 1.44, trim, 0, 0.1)
      .box(-1.3, 0.2, 1.4, 1.1, 0.12, 1.4, side, 0.06, 0.3).box(-1.4, 0.4, -1.4, 1, 0.12, 1.3, side, 0.06, -0.3).box(-2.5, 0.9, -0.1, 0.7, 0.9, 0.12, trim, 0.1, -0.12)
      .box(0, 0, 0.98, 0.78, 0.95, 0.14, '#3c5560', 0.03).box(1.5, 0, 1.15, 0.5, 0.2, 0.4, COAL, 0.06, 0.6).box(-0.9, 0, 1.3, 0.36, 0.16, 0.3, side, 0.05, 0.9).done(),
    lit: s().box(0, 1.3, 0.48, 1.7, 0.2, 0.1, '#9fe8ff').box(0, 0.08, 1.04, 0.5, 0.7, 0.06, '#ffc271').box(2.7, 0.62, 0.8, 0.5, 0.16, 0.08, '#9fe8ff').box(-3.4, 0.36, -0.06, 0.2, 0.44, 0.7, '#ff8a3c').done(),
    lamp: { color: '#ffb46a', radius: 5, power: 0.6 },
  };
}

/** 코어에 다는 코어 특화의 살림: 방어는 포신과 깃발, 생산은 굴뚝과 화물, 탐험은 안테나. 고른 차례대로 왼쪽·오른쪽·뒤에 붙는다. */
function gear(m: Sculpt, kind = ''): Sculpt {
  kind.split(',').forEach((pick, i) => {
    const x = [-0.74, 0.74, 0][i]!, out = i ? 1 : -1;
    const z = (at: number): number => (i === 2 ? at - 0.5 : at);
    if (pick === 'defense') m.box(x, 0, z(-0.3), 0.34, 0.62, 0.34, '#5c6b80', 0.04).box(x, 0.62, z(-0.28), 0.4, 0.26, 0.42, '#e8eef4', 0.05).box(x - 0.09, 0.7, z(0.1), 0.09, 0.09, 0.5, COAL).box(x + 0.09, 0.7, z(0.1), 0.09, 0.09, 0.5, COAL).box(x, 0.88, z(-0.4), 0.05, 0.8, 0.05, IRON).box(x + out * 0.2, 1.36, z(-0.4), 0.36, 0.26, 0.05, '#d8443a');
    else if (pick === 'industry') m.tube(x, 0, z(-0.34), 0.2, 0.15, 1.35, '#8a5a44', 8).tube(x, 1.3, z(-0.34), 0.19, 0.19, 0.14, COAL, 8).box(x, 0, z(0.12), 0.36, 0.3, 0.32, '#a8743e', 0.03).box(x, 0.12, z(0.12), 0.38, 0.06, 0.34, GOLD).box(x, 0.3, z(0.1), 0.24, 0.14, 0.2, '#e8534a', 0.03);
    else if (pick === 'explore') m.box(x, 0, z(-0.32), 0.3, 0.26, 0.3, '#5c6b80', 0.04).box(x, 0.26, z(-0.32), 0.08, 1.25, 0.08, PALE).box(x, 0.8, z(-0.32), 0.44, 0.05, 0.05, IRON).tube(x, 1.46, z(-0.3), 0.1, 0.3, 0.16, '#e8eef4', 9).tube(x, 1.6, z(-0.3), 0.05, 0.05, 0.2, '#3a86c8', 6);
  });
  return m;
}

/** 책상 하나: 네 다리와 두툼한 상판. 상판의 윗면은 y=DESK다. */
const DESK = 0.75;
function desk(m: Sculpt, x: number, z: number, w: number, d: number, top: string, leg: string, edge: string): Sculpt {
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.box(x + i * (w / 2 - 0.12), 0, z + j * (d / 2 - 0.12), 0.16, DESK - 0.1, 0.16, leg);
  m.box(x, DESK - 0.25, z + d / 2 - 0.1, w - 0.3, 0.15, 0.06, edge).box(x, DESK - 0.25, z - d / 2 + 0.1, w - 0.3, 0.15, 0.06, edge);
  return m.box(x, DESK - 0.12, z, w, 0.12, d, top, 0.02);
}
/** 앞을 보는 서랍장. */
function drawers(m: Sculpt, x: number, z: number, w: number, d: number, tone: string, face: string, knob: string): Sculpt {
  m.box(x, 0.06, z, w, DESK - 0.18, d, tone);
  for (const y of [0.1, 0.36]) m.box(x, y, z + d / 2 + 0.01, w - 0.1, 0.22, 0.04, face).box(x, y + 0.09, z + d / 2 + 0.05, 0.12, 0.05, 0.05, knob);
  return m;
}
const stool = (m: Sculpt, x: number, z: number, seat: string, leg: string): Sculpt => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) m.box(x + i * 0.13, 0, z + j * 0.13, 0.07, 0.36, 0.07, leg); return m.tube(x, 0.35, z, 0.24, 0.24, 0.1, seat, 10); };

/** 제작대의 레벨마다 붙는 살림(2026-12-30 사용자 요청): 쇠 테두리와 선반 → 등불 기둥 → 깃발 줄 → 금장과 빛나는 결정. `half`는 상판의 반 너비, `back`은 뒤 판의 z, `high`는 뒤 판의 꼭대기. */
function fitted(m: Sculpt, lit: Sculpt, steps: number, half: number, back: number, high: number, front: number): void {
  if (steps < 1) return;
  const gilt = steps > 3, rim = gilt ? GOLD : STEEL, tall = high + 0.62;
  m.as('metal').box(0, DESK - 0.15, front, half * 2, 0.1, 0.06, rim);
  for (const x of [-half, half]) m.box(x, DESK - 0.17, front - 0.06, 0.12, 0.2, 0.2, rim).box(x, DESK - 0.17, back + 0.1, 0.12, 0.2, 0.2, rim);
  for (const x of [-0.8, 0.8]) m.box(x * half, DESK, back + 0.02, 0.08, high - DESK, 0.08, rim);
  m.as('wood').box(0, high, back + 0.1, half * 1.8, 0.07, 0.34, '#7a4d2e');
  for (const [at, w, h, tone] of [[-0.72, 0.3, 0.26, '#d0a066'], [-0.36, 0.2, 0.18, '#5a8ab0'], [0.1, 0.36, 0.2, '#b0523a'], [0.5, 0.18, 0.3, '#7da07a'], [0.76, 0.22, 0.16, '#d8b04a']] as const) m.box(at * half, high + 0.07, back + 0.1, w, h, 0.22, tone, 0.02);
  if (steps < 2) return;
  for (const x of [-half - 0.04, half + 0.04]) {
    m.as('metal').box(x, 0, back, 0.11, tall, 0.11, gilt ? '#8a6a30' : '#4a5362').box(x, tall - 0.06, back + 0.16, 0.07, 0.06, 0.36, rim).box(x, tall - 0.14, back + 0.3, 0.2, 0.05, 0.2, rim);
    lit.box(x, tall - 0.36, back + 0.3, 0.15, 0.22, 0.15, '#ffd27a');
  }
  if (steps < 3) return;
  m.as('wood').box(0, tall - 0.08, back, half * 2, 0.07, 0.07, '#7a4d2e').as('cloth');
  for (let k = 0; k < 7; k++) m.box((k / 6 - 0.5) * half * 1.7, tall - 0.3 + (k % 2) * 0.05, back + 0.03, 0.2, 0.24 - (k % 2) * 0.05, 0.04, k % 2 ? '#e8d8a8' : '#c8543a', 0.02);
  if (steps < 4) return;
  m.as('metal').box(0, tall - 0.02, back, 0.5, 0.1, 0.24, GOLD, 0.02);
  for (const x of [-half - 0.04, half + 0.04]) m.box(x, tall, back, 0.2, 0.12, 0.2, GOLD, 0.03);
  lit.tube(0, tall + 0.08, back, 0.16, 0.02, 0.44, '#ff7a6a', 6).tube(-0.16, tall + 0.08, back, 0.09, 0.02, 0.24, '#ffa08a', 5).tube(0.16, tall + 0.08, back, 0.09, 0.02, 0.28, '#ffa08a', 5);
}
/** 제작소: 나무 작업 책상. 뒤 판에 연장이 걸리고 상판에 도면과 바이스가 있다. */
function workDesk(steps: number): Omit<Model, 'high'> {
  const m = s().as('wood');
  desk(m, 0, 0, 2.7, 1.25, '#c98d52', '#7a4d2e', '#9a6238');
  drawers(m, 0.86, 0, 0.7, 0.95, '#93603a', '#b97d48', GOLD);
  m.box(-0.45, 0.16, 0, 1.6, 0.07, 0.9, '#8a5a3a');
  // 연장을 거는 뒤 판.
  m.box(0, DESK, -0.56, 2.6, 0.75, 0.08, '#a36a3a').box(0, DESK + 0.72, -0.55, 2.7, 0.07, 0.14, '#7a4d2e');
  m.as('metal').box(-0.95, 1.0, -0.49, 0.05, 0.36, 0.05, '#7a4d2e').box(-0.95, 1.27, -0.48, 0.28, 0.11, 0.08, STEEL)
    .box(-0.45, 0.98, -0.49, 0.1, 0.38, 0.05, PALE).box(-0.45, 1.3, -0.49, 0.13, 0.1, 0.06, '#c8543a').tube(0.05, 1.05, -0.48, 0.04, 0.04, 0.34, STEEL, 5).box(0.05, 1.34, -0.48, 0.17, 0.08, 0.06, STEEL);
  // 상판: 도면, 망치, 바이스, 자르다 만 나무.
  m.as('cloth').box(-0.35, DESK, 0.1, 0.72, 0.03, 0.5, '#4f86b8').box(-0.35, DESK + 0.02, 0.1, 0.5, 0.02, 0.05, '#dcefff').box(-0.45, DESK + 0.02, 0.1, 0.05, 0.02, 0.34, '#dcefff');
  m.as('wood').box(0.28, DESK, 0.3, 0.42, 0.06, 0.07, '#7a4d2e', 0, 0.5).as('metal').box(0.12, DESK, 0.4, 0.13, 0.14, 0.24, IRON, 0, 0.5)
    .box(-1.12, DESK, 0.42, 0.3, 0.12, 0.3, IRON).box(-1.12, DESK + 0.12, 0.33, 0.32, 0.17, 0.09, STEEL).box(-1.12, DESK + 0.12, 0.52, 0.32, 0.17, 0.09, STEEL).box(-1.12, DESK - 0.02, 0.68, 0.06, 0.06, 0.2, PALE);
  m.as('wood').box(0.8, DESK, -0.2, 0.7, 0.1, 0.2, '#e0b478').box(0.72, DESK + 0.1, -0.2, 0.6, 0.1, 0.18, '#d0a066');
  stool(m, -0.3, 0.82, '#b97d48', '#7a4d2e').as();
  const lit = s().box(1.15, DESK + 0.08, 0.35, 0.14, 0.2, 0.14, '#ffd27a'); fitted(m, lit, steps, 1.33, -0.6, DESK + 0.79, 0.62); m.as();
  return { body: m.done(), lit: lit.done(), lamp: { color: '#ffb35c', radius: 3.6, power: 0.6 } };
}
/** 옛 저장에서 한 칸으로 남은 제작소. */
function smallDesk(): Omit<Model, 'high'> {
  const m = desk(s().as('wood'), 0, 0, 0.94, 0.72, '#c98d52', '#7a4d2e', '#9a6238');
  m.box(0, DESK, -0.32, 0.9, 0.4, 0.06, '#a36a3a').box(-0.12, DESK, 0.08, 0.3, 0.05, 0.06, '#7a4d2e', 0, 0.5).as('metal').box(-0.24, DESK, 0.14, 0.1, 0.11, 0.18, IRON, 0, 0.5).as();
  return { body: m.done(), lit: s().box(0.32, DESK + 0.05, 0.1, 0.12, 0.18, 0.12, '#ffd27a').done(), lamp: { color: '#ffb35c', radius: 3.6, power: 0.6 } };
}
/** 고급 제작대: ㄱ자 쇠 책상. 왼쪽 상판에 작은 화덕, 앞에 모루가 있다. */
function forgeDesk(steps: number): Omit<Model, 'high'> {
  const m = s().as('metal');
  desk(m, 0, -0.75, 2.8, 1.15, '#8792a4', '#4a5362', IRON);
  desk(m, -0.88, 0.55, 1.04, 1.5, '#8792a4', '#4a5362', IRON);
  drawers(m, 0.92, -0.75, 0.75, 0.9, '#5d4a44', '#8a5a3a', GOLD);
  // 상판에 덧댄 나무.
  m.as('wood').box(0.45, DESK, -0.7, 1.7, 0.04, 0.8, '#b97d48').box(0, DESK, -1.26, 2.7, 0.72, 0.08, '#8a5a3a').box(0, DESK + 0.7, -1.25, 2.8, 0.07, 0.14, '#4a5362');
  m.as('metal').box(-0.1, 1.0, -1.19, 0.12, 0.4, 0.05, PALE).box(0.25, 1.05, -1.19, 0.05, 0.34, 0.05, '#7a4d2e').box(0.25, 1.3, -1.18, 0.26, 0.12, 0.08, STEEL).tube(0.65, 1.08, -1.18, 0.15, 0.15, 0.05, STEEL, 9).box(1.02, 1.0, -1.19, 0.05, 0.4, 0.05, STEEL).box(1.1, 1.0, -1.19, 0.05, 0.4, 0.05, STEEL);
  // 화덕과 굴뚝 갓.
  m.as('brick').box(-0.88, DESK, 0.62, 0.86, 0.24, 0.8, '#a06a52').as('metal').box(-0.88, DESK + 0.23, 0.62, 0.92, 0.05, 0.86, '#4a3c3c').box(-1.24, DESK, 0.62, 0.08, 0.72, 0.6, '#4a5362').box(-1.02, DESK + 0.68, 0.62, 0.55, 0.08, 0.72, '#5d687a');
  // 주괴, 집게, 숫돌.
  m.box(0.05, DESK + 0.04, -0.6, 0.3, 0.1, 0.15, STEEL).box(0.05, DESK + 0.04, -0.4, 0.3, 0.1, 0.15, STEEL).box(0.05, DESK + 0.14, -0.5, 0.3, 0.1, 0.15, PALE).box(0.55, DESK + 0.04, -0.45, 0.5, 0.04, 0.05, COAL, 0, 0.3).box(0.55, DESK + 0.04, -0.4, 0.5, 0.04, 0.05, COAL, 0, 0.1);
  // 그루터기 위의 모루.
  m.as('wood').tube(0.6, 0, 0.65, 0.34, 0.32, 0.4, '#8a5a3a', 10).as('metal').box(0.6, 0.4, 0.65, 0.3, 0.12, 0.24, COAL).box(0.6, 0.52, 0.65, 0.62, 0.15, 0.28, STEEL).box(0.98, 0.56, 0.65, 0.2, 0.09, 0.14, STEEL).as();
  const lit = s().box(-0.88, DESK + 0.24, 0.62, 0.62, 0.08, 0.56, '#ff8a3c').box(-0.88, DESK + 0.28, 0.62, 0.34, 0.08, 0.3, '#ffe08a'); fitted(m, lit, steps, 1.38, -1.3, DESK + 0.77, -0.17); m.as();
  return { body: m.done(), lit: lit.done(), lamp: { color: '#ffb35c', radius: 4.6, power: 0.7 }, fires: [{ at: [-0.88, DESK + 0.3, 0.62], size: 0.55 }], smoke: [-0.95, 1.6, 0.62] };
}
/** 첨단 제작대: 빛나는 판이 박힌 흰 책상. 화면과 조립 팔이 있다. */
function eliteDesk(steps: number): Omit<Model, 'high'> {
  const m = s().as('metal'), navy = '#4c5568';
  desk(m, 0, -0.5, 3.7, 1.45, PALE, navy, '#5c7fb8');
  desk(m, -1.36, 0.8, 0.98, 1.1, PALE, navy, '#5c7fb8');
  drawers(m, 1.36, -0.5, 0.8, 1.15, '#7e8fa4', '#aab6c6', '#7fd8ff');
  // 화면 둘과 받침.
  m.box(-0.35, DESK, -0.95, 0.12, 0.24, 0.1, navy).box(-0.35, DESK + 0.2, -0.98, 1.24, 0.72, 0.08, navy, 0.02).box(0.72, DESK, -0.95, 0.12, 0.24, 0.1, navy).box(0.72, DESK + 0.2, -0.98, 0.74, 0.55, 0.08, navy, 0.02);
  // 빛나는 작업판의 테두리.
  m.box(-0.05, DESK, -0.25, 1.5, 0.05, 0.74, '#5d687a');
  // 조립 팔.
  m.tube(1.3, DESK, -0.55, 0.24, 0.2, 0.16, IRON, 9).box(1.3, DESK + 0.14, -0.55, 0.15, 0.7, 0.15, GOLD).box(1.0, DESK + 0.78, -0.5, 0.75, 0.13, 0.13, GOLD, 0, 0.15).ball(1.3, DESK + 0.85, -0.55, 0.12, 0.12, 0.12, navy).box(0.66, DESK + 0.5, -0.44, 0.08, 0.3, 0.08, STEEL).box(0.66, DESK + 0.44, -0.44, 0.2, 0.08, 0.1, navy);
  // 곁 상판의 부품 상자와 판.
  m.box(-1.36, DESK, 1.0, 0.5, 0.2, 0.36, '#d99a3a').box(-1.36, DESK + 0.14, 1.0, 0.38, 0.1, 0.26, STEEL).box(-1.36, DESK, 0.55, 0.55, 0.06, 0.3, '#7fa3b8').box(-1.32, DESK + 0.06, 0.55, 0.45, 0.06, 0.26, '#a9c4d6');
  // 바퀴 의자.
  m.tube(0.1, 0, 0.85, 0.28, 0.24, 0.07, navy, 8).tube(0.1, 0.07, 0.85, 0.06, 0.06, 0.32, STEEL, 6).tube(0.1, 0.38, 0.85, 0.28, 0.28, 0.12, '#5c7fb8', 10).as();
  const lit = s().box(-0.35, DESK + 0.28, -0.92, 1.08, 0.56, 0.05, '#7fe8ff').box(0.72, DESK + 0.27, -0.92, 0.6, 0.4, 0.05, '#c9a2ff').box(-0.05, DESK + 0.03, -0.25, 1.34, 0.05, 0.58, '#7fe8ff'); fitted(m, lit, steps, 1.83, -1.16, DESK + 0.95, 0.22); m.as();
  return { body: m.done(), lit: lit.done(), lamp: { color: '#7fd8ff', radius: 5, power: 0.65 }, fires: [{ at: [0.66, DESK + 0.12, -0.3], size: 0.5, kind: 'ember' }] };
}

function design(object: O, kind: string | undefined, w: number, d: number, frame: number): Omit<Model, 'high'> {
  switch (object) {
    case O.Core: return {
      body: gear(s(), kind).tube(0, 0, 0, 0.72, 0.62, 0.3, '#b9c4d0', 8).tube(0, 0.3, 0, 0.5, 0.46, 0.35, '#e8eef4', 8).box(0.55, 0, 0.4, 0.3, 0.5, 0.3, '#e07028', 0.03).box(-0.55, 0, 0.4, 0.3, 0.4, 0.3, '#5c6b80', 0.03).done(),
      lit: s().tube(0, 0.62, 0, 0.36, 0.3, 0.5, '#4fe6ff', 8).tube(0, 1.12, 0, 0.3, 0.05, 0.24, '#c8fbff', 8).done(), lamp: { color: '#4bd0ff', radius: 7.4, power: 0.8 }, fires: [{ at: [0, 0.7, 0], size: 1, kind: 'mote', color: '#7fe8ff' }],
    };
    case O.Workbench: return w === 4 ? eliteDesk(frame - 4) : d === 3 ? forgeDesk(frame - 3) : w === 3 ? workDesk(frame - 1) : smallDesk();
    case O.Furnace: case O.AlloyFurnace: return {
      body: bricks(s(), 1.1, ['#9b7460', '#8a6454', '#ab8268'], Math.max(1, w), d * 0.85).box(0, 1.05, 0, w * 0.8, 0.25, d * 0.65, '#7a584a', 0.16).tube(w * 0.22, 1.2, -d * 0.15, 0.26, 0.2, 0.95, '#6b4c42', 6).box(0, 0.02, d * 0.41, w * 0.42, 0.62, 0.1, '#3a2a28').done(),
      lit: s().box(0, 0.12, d * 0.43, w * 0.32, 0.46, 0.1, '#ff8a2c', 0.02).box(0, 0.16, d * 0.45, w * 0.18, 0.24, 0.1, '#ffe08a').done(), lamp: { color: '#ff8a38', radius: 4.6, power: 0.85 }, fires: [{ at: [0, 0.1, d * 0.5], size: 0.8 }, { at: [w * 0.22, 2.1, -d * 0.15], size: 0.7, kind: 'ember' }], smoke: [w * 0.22, 2.2, -d * 0.15],
    };
    case O.ResearchStation: return {
      body: s().box(0, 0, 0, 1.8, 0.95, 1.6, PALE, 0.06).box(0, 0.95, 0, 1.5, 0.14, 1.3, '#7e8fa4', 0.04).tube(-0.4, 1.05, -0.1, 0.42, 0.36, 0.3, '#b7c6d6', 8).box(0.55, 1.05, -0.3, 0.08, 0.9, 0.08, '#5c6b80').done(),
      lit: s().tube(-0.4, 1.35, -0.1, 0.34, 0.12, 0.3, '#8df0c8', 8).box(-0.35, 0.36, 0.8, 0.7, 0.3, 0.06, '#7fe8ff').box(0.55, 1.9, -0.3, 0.16, 0.16, 0.16, '#ff6a6a').done(), lamp: { color: '#5ef2ff', radius: 4, power: 0.7 },
    };
    case O.Turret: return (TURRETS[kind ?? 'arrow'] ?? TURRETS.arrow!)(w, d);
    case O.StoneThrower: return { body: legs(s().box(0, 0, 0, 0.9, 0.14, 0.9, DARK).box(0, 0.6, 0, 0.7, 0.1, 0.14, PLANK), 0.6, 0.3, 0.72, PLANK, 0.1).box(0.05, 0.62, 0, 0.09, 0.1, 0.9, '#b98050').tube(0.05, 0.7, 0.4, 0.17, 0.12, 0.2, '#9a8f86', 6).box(-0.3, 0.1, -0.3, 0.26, 0.22, 0.26, '#8f8478', 0.05).done() };
    case O.WoodWall: return { body: s().box(-0.33, 0, 0, 0.32, 1.02, 0.6, WOOD[0], 0.05).box(0, 0, 0, 0.32, 1.14, 0.6, WOOD[1], 0.05).box(0.33, 0, 0, 0.32, 0.98, 0.6, WOOD[2], 0.05).box(0, 0.35, 0, 1, 0.12, 0.7, DARK).done() };
    case O.StoneWallBuilt: return { body: bricks(s(), 1.08, ['#c9a27c', '#b88f6c', '#d6b18c']).done() };
    case O.ReinforcedWall: return { body: s().box(0, 0, 0, 1, 1.15, 0.92, STEEL, 0.03).box(0, 0.2, 0, 1.02, 0.14, 0.98, IRON).box(0, 0.8, 0, 1.02, 0.14, 0.98, IRON).done() };
    case O.SteelWall: return { body: s().box(0, 0, 0, 1, 1.3, 0.96, '#66738c', 0.02).box(0, 0.5, 0, 1.03, 0.2, 1, '#3c475c').box(-0.34, 1.26, 0, 0.26, 0.2, 0.9, '#8ea0c0', 0.03).box(0.34, 1.26, 0, 0.26, 0.2, 0.9, '#8ea0c0', 0.03).done() };
    case O.GreatWall: { const m = bricks(s().box(0, 0, 0, 1.98, 0.3, 1.98, '#4c5568', 0.04), 1.62, ['#7a8498', '#6c768a', '#8a94a8'], 2, 1.8).box(0, 0.7, 0, 2.02, 0.2, 1.94, '#2f3a50'); for (const i of [-0.75, 0, 0.75]) for (const j of [-0.72, 0.72]) m.box(i, 1.6, j, 0.42, 0.34, 0.4, '#8a94a8', 0.03); return { body: m.done(), lit: s().box(0, 0.76, 0.98, 0.5, 0.08, 0.06, '#8fb0ff').done(), lamp: { color: '#8fb0ff', radius: 2.2, power: 0.3 } }; }
    case O.GlassWall: case O.GreenhouseWall: return { body: legs(s().box(0, 1, 0, 1, 0.1, 0.4, PALE), 0.9, 0.3, 1, PALE, 0.08).done(), lit: s().box(0, 0.1, 0, 0.84, 0.88, 0.08, '#8fd8d0').done() };
    case O.CargoBulkhead: return { body: s().box(0, 0, 0, 1, 1.7, 1, '#6f8290', 0.02).box(0, 0.5, 0, 1.02, 0.16, 1.02, '#e08347').box(0, 1.66, 0, 1.02, 0.1, 1.02, '#4f606c').done() };
    case O.CabinWall: case O.CabinDoor: case O.CabinThing: case O.CabinProp: return cabinModel(object, kind);
    case O.CabinLocker: {
      const tone = kind === 'combat' ? '#c8452e' : kind === 'craft' ? '#e0a030' : kind === 'build' ? '#4f7fc8' : '#4f9a4c', m = s().box(0, 0, -0.1, 0.86, 1.42, 0.5, '#55666f', 0.03).box(0, 0.06, 0.02, 0.66, 1.28, 0.36, '#2b363d').box(0, 1.4, -0.1, 0.9, 0.1, 0.56, tone, 0.02).box(-0.42, 0.04, 0.3, 0.06, 1.3, 0.34, tone, 0.02).box(0, 0.06, 0.24, 0.62, 0.08, 0.1, tone);
      if (kind === 'combat') m.box(-0.12, 0.14, 0.24, 0.06, 1.12, 0.06, '#8a5a34').tube(-0.12, 1.14, 0.24, 0.08, 0.01, 0.2, '#dfe9f0', 5).box(0.14, 0.5, 0.24, 0.3, 0.42, 0.08, '#aebcc6', 0.06);
      else if (kind === 'craft') m.box(-0.12, 0.16, 0.24, 0.08, 0.66, 0.08, '#8a5a34').box(-0.12, 0.78, 0.24, 0.32, 0.2, 0.16, '#c9d3da', 0.03).box(0.16, 0.14, 0.24, 0.26, 0.24, 0.16, '#a87048', 0.02);
      else if (kind === 'build') m.box(0, 0.14, 0.24, 0.52, 0.16, 0.18, '#c9855c', 0.02).box(-0.08, 0.32, 0.24, 0.4, 0.16, 0.18, '#d89a6e', 0.02).ball(0.02, 0.92, 0.22, 0.2, 0.15, 0.17, '#ffc83c');
      else m.box(0, 0.14, 0.24, 0.44, 0.34, 0.2, '#b98a50', 0.04).tube(-0.1, 0.48, 0.24, 0.05, 0.13, 0.26, '#6fc04a', 6).tube(0.12, 0.46, 0.24, 0.04, 0.1, 0.36, '#9ad65a', 6);
      return { body: m.done(), lit: s().box(0, 1.24, 0.16, 0.6, 0.07, 0.05, '#ffe2a8').done(), lamp: { color: '#ffd9a0', radius: 2.4, power: 0.5 } };
    }
    case O.CabinSeat: return cabinModel(object, 'seat');
    case O.Gate: return { body: s().box(-0.42, 0, 0, 0.18, 1.5, 0.6, DARK, 0.02).box(0.42, 0, 0, 0.18, 1.5, 0.6, DARK, 0.02).box(0, 1.35, 0, 1.1, 0.18, 0.66, PLANK).box(-0.17, 0, 0, 0.3, 1.1, 0.14, '#b98050').box(0.17, 0, 0, 0.3, 1.1, 0.14, '#a87048').box(0, 0.5, 0.09, 0.62, 0.1, 0.06, GOLD).done() };
    case O.Torch: return { body: s().tube(0, 0, 0, 0.09, 0.06, 0.8, '#7a4a30', 5).tube(0, 0.74, 0, 0.09, 0.15, 0.14, '#4a3a38', 6).done(), lit: s().tube(0, 0.86, 0, 0.08, 0.02, 0.2, '#ffb648', 5).done(), lamp: { color: '#ff9a3c', radius: 5.4, power: 0.95 }, fires: [{ at: [0, 0.88, 0], size: 1 }] };
    case O.ElectricLamp: return { body: s().tube(0, 0, 0, 0.16, 0.06, 1.3, IRON, 6).box(0, 1.5, 0, 0.4, 0.08, 0.4, STEEL).done(), lit: s().box(0, 1.28, 0, 0.26, 0.24, 0.26, '#f4fbff').done(), lamp: { color: '#eef8ff', radius: 10, power: 1 } };
    case O.Chest: return { body: s().box(0, 0, 0, 0.8, 0.42, 0.58, '#b0703c', 0.02).box(0, 0.42, 0, 0.84, 0.2, 0.62, '#c88848', 0.09).box(0, 0.3, 0.3, 0.14, 0.2, 0.06, GOLD).box(-0.3, 0, 0, 0.08, 0.6, 0.64, DARK, 0.02).box(0.3, 0, 0, 0.08, 0.6, 0.64, DARK, 0.02).done() };
    case O.CargoCrate: return { body: s().box(0, 0, 0, 0.82, 0.62, 0.66, '#d88a3a', 0.02).box(0, 0.58, 0, 0.86, 0.12, 0.7, '#b06a30', 0.03).box(0, 0.22, 0.34, 0.5, 0.2, 0.04, '#e8d4a8').box(-0.36, 0, 0, 0.1, 0.66, 0.7, '#4a5a6e').box(0.36, 0, 0, 0.1, 0.66, 0.7, '#4a5a6e').done(), lit: s().box(0, 0.28, 0.37, 0.14, 0.08, 0.03, '#8dffb0').done() };
    case O.Relay: {
      const m = s().tube(0, 0, 0, 0.3, 0.2, 0.2, '#6d7a8a', 6).tube(0, 0.2, 0, 0.09, 0.07, 1.15, '#a9b6c4', 5).box(0, 1.1, 0, 0.62, 0.08, 0.08, '#6d7a8a');
      if (kind === 'armored') bricks(m, 0.82, ['#8f98a8', '#7e8798', '#a0a9b8']);
      return { body: m.done(), lit: s().tube(0, 1.34, 0, 0.13, 0.13, 0.2, '#ffe36a', 6).done(), lamp: { color: '#ffd860', radius: 2.6, power: 0.45 } };
    }
    case O.WatchTower: return { body: roof(legs(s().box(0, 1.5, 0, 1.6, 0.14, 1.6, PLANK).box(0, 1.6, 0.72, 1.5, 0.35, 0.1, '#b98050').box(0, 1.6, -0.72, 1.5, 0.35, 0.1, '#b98050').box(0, 0.7, 0.62, 1.3, 0.1, 0.08, PLANK).box(0.3, 0, 0.8, 0.08, 1.6, 0.06, '#c9a45c').box(-0.05, 0, 0.8, 0.08, 1.6, 0.06, '#c9a45c'), 1.3, 1.3, 2.5, DARK), 2.45, 1.9, 1.9, 0.7, '#4f8a7a', '#2f5a54').done(), lit: s().box(0, 2.2, 0, 0.2, 0.24, 0.2, '#ffe08a').done(), lamp: { color: '#ffd27a', radius: 4.4, power: 0.6 } };
    case O.RepairTower: return { body: s().tube(0, 0, 0, 0.92, 0.76, 0.4, '#8a94a4', 8).tube(0, 0.4, 0, 0.44, 0.34, 1, PALE, 8).box(0, 1.4, 0, 0.9, 0.12, 0.9, IRON, 0.04).box(0.5, 1.46, 0, 0.5, 0.1, 0.12, '#e08347').box(-0.5, 1.46, 0, 0.5, 0.1, 0.12, '#e08347').box(0, 0.5, 0.42, 0.3, 0.5, 0.06, '#e08347').done(), lit: s().tube(0, 1.52, 0, 0.22, 0.08, 0.4, '#7dffa8', 7).done(), lamp: { color: '#7dffa8', radius: 4, power: 0.6 } };
    case O.ShieldTower: return { body: pad(s(), w * 0.96, d * 0.92, '#4c5568').tube(-0.95, 0.12, 0, 0.36, 0.3, 0.9, PALE, 8).tube(0.95, 0.12, 0, 0.36, 0.3, 0.9, PALE, 8).tube(0, 0.12, 0, 0.72, 0.6, 0.5, '#6a7a94', 9).box(0, 0.4, 0, 2, 0.12, 0.2, IRON).done(), lit: s().tube(0, 0.62, 0, 0.48, 0.42, 0.44, '#58c8ff', 9).tube(0, 1.06, 0, 0.42, 0.04, 0.4, '#bfeaff', 9).tube(-0.95, 1.02, 0, 0.2, 0.05, 0.3, '#8fdcff', 7).tube(0.95, 1.02, 0, 0.2, 0.05, 0.3, '#8fdcff', 7).done(), lamp: { color: '#58c8ff', radius: 5.5, power: 0.75 } };
    case O.DischargeCoil: { const m = s().tube(0, 0, 0, 0.4, 0.34, 0.24, IRON, 8).tube(0, 0.2, 0, 0.12, 0.1, 0.95, '#b87a4a', 6); for (const y of [0.36, 0.56, 0.76]) m.tube(0, y, 0, 0.27, 0.27, 0.09, '#d89a5c', 8); return { body: m.done(), lit: s().tube(0, 1.1, 0, 0.12, 0.2, 0.12, '#dec6ff', 7).tube(0, 1.22, 0, 0.2, 0.08, 0.14, '#ffffff', 7).done(), lamp: { color: '#c8a8ff', radius: 3.2, power: 0.6 } }; }
    case O.ElectricFence: return { body: s().box(-0.42, 0, 0, 0.12, 1, 0.12, IRON).box(0.42, 0, 0, 0.12, 1, 0.12, IRON).box(0, 0.12, 0, 0.8, 0.06, 0.05, STEEL).done(), lit: s().box(0, 0.4, 0, 0.8, 0.05, 0.04, '#9ad8ff').box(0, 0.68, 0, 0.8, 0.05, 0.04, '#9ad8ff').box(-0.42, 1, 0, 0.14, 0.1, 0.14, '#ffe36a').box(0.42, 1, 0, 0.14, 0.1, 0.14, '#ffe36a').done(), lamp: { color: '#9ad8ff', radius: 2, power: 0.4 } };
    case O.AutoMiner: return { body: s().box(0, 0, 0, 0.8, 0.44, 0.7, '#e0a03a', 0.05).box(-0.2, 0.42, 0, 0.3, 0.26, 0.5, '#c8862c', 0.04).tube(0.2, 0.42, 0, 0.16, 0.12, 0.5, IRON, 6).box(0, 0.12, 0.38, 0.5, 0.2, 0.1, COAL).tube(0, 0.1, 0.42, 0.14, 0.14, 0.1, STEEL, 6).done(), lit: s().box(-0.2, 0.54, 0.26, 0.16, 0.08, 0.04, '#7dffa8').done(), smoke: [0.2, 1, 0] };
    case O.Gatherer: return { body: legs(s().box(0, 0.42, 0, 0.8, 0.1, 0.6, PLANK), 0.6, 0.4, 0.45, DARK, 0.1).tube(0, 0.5, 0, 0.3, 0.36, 0.3, '#c9a45c', 8).box(0.3, 0.5, 0, 0.08, 0.6, 0.08, DARK).box(0.12, 1.05, 0, 0.5, 0.08, 0.08, DARK).box(-0.14, 0.86, 0, 0.16, 0.2, 0.1, STEEL).done() };
    case O.SpikeTrap: { const m = s().box(0, 0, 0, 0.9, 0.06, 0.9, DARK); for (const i of [-0.28, 0, 0.28]) for (const j of [-0.28, 0, 0.28]) m.tube(i, 0.05, j, 0.07, 0, 0.32, '#c8d2dc', 4); return { body: m.done() }; }
    case O.StickyBog: return { body: s().box(0, 0, 0, 0.96, 0.05, 0.96, '#4a5a2c', 0.06).tube(0.05, 0.03, 0, 0.36, 0.3, 0.05, '#7f9c2c', 8).tube(-0.24, 0.05, 0.2, 0.12, 0.05, 0.1, '#b8d84a', 6).tube(0.26, 0.05, -0.18, 0.1, 0.04, 0.08, '#b8d84a', 6).tube(0.2, 0.05, 0.28, 0.07, 0.03, 0.06, '#d8f07a', 6).done() };
    case O.Assembler: return kind === 'magazine' ? {
      body: pad(s(), w * 0.95, 0.9, IRON).box(0, 0.12, 0, w * 0.87, 0.56, 0.77, '#6b7652', 0.05)
        .box(0, 0.68, 0, w * 0.92, 0.15, 0.84, '#8a9161', 0.04).box(0, 0.28, 0.4, 0.7, 0.26, 0.06, COAL)
        .box(-0.68, 0.1, 0.4, 0.12, 0.67, 0.06, IRON).box(0.68, 0.1, 0.4, 0.12, 0.67, 0.06, IRON).done(),
    } : kind === 'ammo' || w === 2 ? {
      body: s().box(0, 0, 0, w * 0.92, 0.7, 0.82, '#8f7a5c', 0.04).box(0, 0.7, 0, w * 0.8, 0.1, 0.7, IRON).box(-0.5, 0.76, 0, 0.44, 0.36, 0.5, '#d99a3a', 0.06).tube(0.45, 0.78, 0, 0.2, 0.08, 0.34, '#c8553a', 7).box(0.45, 0.1, 0.43, 0.5, 0.3, 0.06, COAL).tube(0.35, 0.12, 0.46, 0.05, 0.02, 0.2, GOLD, 5).tube(0.55, 0.12, 0.46, 0.05, 0.02, 0.2, GOLD, 5).done(), lit: s().box(-0.5, 0.26, 0.42, 0.4, 0.2, 0.05, '#ffbe55').done(), lamp: { color: '#ffbe55', radius: 3, power: 0.5 },
    } : {
      body: pad(s(), w * 0.96, d * 0.92, '#5d687a').box(-0.8, 0.12, -0.2, 1, 0.95, 1.1, '#d99a3a', 0.07).box(0.7, 0.12, -0.1, 1.3, 0.42, 0.9, STEEL, 0.03).box(0.7, 0.54, -0.1, 1.3, 0.06, 0.5, COAL).box(0.3, 0.5, -0.4, 0.14, 0.8, 0.14, '#c8553a').box(0.6, 1.24, -0.36, 0.8, 0.12, 0.12, '#c8553a').box(0.96, 0.9, -0.3, 0.12, 0.4, 0.12, PALE).tube(-0.8, 1.05, -0.4, 0.18, 0.14, 0.6, IRON, 6).done(),
      lit: s().box(-0.8, 0.5, 0.36, 0.6, 0.26, 0.05, '#ffbe55').box(0.9, 0.6, -0.1, 0.26, 0.12, 0.26, '#ffd27a').done(), lamp: { color: '#ffbe55', radius: 4, power: 0.65 }, smoke: [-0.8, 1.75, -0.4],
    };
    case O.OutpostCore: return { body: s().box(0, 0, 0, 2.8, 0.3, 2.8, '#7a6a5e', 0.08).tube(0, 0.3, 0, 1, 0.84, 0.9, '#c9a27c', 8).tube(0, 1.2, 0, 1.12, 0.1, 0.8, '#d8683c', 8).box(0, 1.8, 0, 0.08, 1, 0.08, PALE).box(0.3, 2.45, 0, 0.56, 0.3, 0.05, '#4fb8e8').box(-1.05, 0.3, 1.05, 0.5, 0.6, 0.5, STEEL, 0.05).box(1.05, 0.3, 1.05, 0.5, 0.6, 0.5, STEEL, 0.05).box(0, 0.3, 0.86, 0.5, 0.7, 0.2, DARK).done(), lit: s().box(-0.55, 0.62, 0.74, 0.24, 0.24, 0.08, '#ffd27a', 0, 0.5).box(0.55, 0.62, 0.74, 0.24, 0.24, 0.08, '#ffd27a', 0, -0.5).tube(-1.05, 0.9, 1.05, 0.12, 0.04, 0.2, '#7fe8ff', 6).tube(1.05, 0.9, 1.05, 0.12, 0.04, 0.2, '#7fe8ff', 6).done(), lamp: { color: '#ffd27a', radius: 6, power: 0.8 } };
    case O.RocketPad: return rocket(frame, d);
    case O.Planter: case O.GrowTray: return crop(frame);
    case O.MushroomBed: return crop(frame, 1, 1, true);
    case O.BigGarden: return crop(frame, w, d);
    case O.ShipWreck: case O.SurveyedWreck: case O.RestoredWreck: return frame ? ship() : { body: s().box(0, 0, 0, 0.98, 0.75, 0.8, '#7f939e', 0.14, 0.2).box(0.2, 0.7, 0, 0.4, 0.3, 0.1, '#e08347', 0.05, 0.4).box(-0.3, 0, 0.42, 0.3, 0.16, 0.24, IRON, 0.04, 0.7).done(), lit: s().box(-0.1, 0.32, 0.4, 0.3, 0.14, 0.06, '#ff9a52', 0, 0.2).done(), lamp: { color: '#ff9a52', radius: 4, power: 0.5 } };
    case O.WreckHull: return { body: s().box(0, 0, 0, 0.96, 0.6, 0.86, '#6d818c', 0.1, 0.1).box(0, 0.3, 0, 0.98, 0.1, 0.9, '#e08347', 0, 0.1).done() };
    case O.AncientTerminal: case O.SurveyedTerminal: return { body: s().box(0, 0, 0, 0.8, 0.2, 0.7, '#5a5470', 0.04).box(0, 0.2, -0.1, 0.5, 0.9, 0.24, '#6f6890', 0.05).done(), lit: s().box(0, 0.5, 0.03, 0.34, 0.4, 0.04, object === O.AncientTerminal ? '#b48cff' : '#7fe8d8').done(), lamp: { color: '#a98cff', radius: 3.4, power: 0.6 } };
    case O.Elevator: case O.ElevatorBroken: case O.DeepShaft: { const m = legs(s().box(0, 0, 0, 0.98, 0.1, 0.98, IRON).box(0, 1.4, 0, 1, 0.12, 0.9, '#c8553a').box(0, 0.1, 0, 0.62, 0.03, 0.62, '#0a0f16'), 0.84, 0.74, 1.45, STEEL, 0.1).tube(0, 1.5, 0, 0.16, 0.16, 0.14, COAL, 7).box(0, 0.5, 0, 0.03, 0.9, 0.03, '#c9a45c'); return { body: m.done(), ...(object === O.ElevatorBroken ? {} : { lit: s().box(0, 1.22, 0.4, 0.3, 0.12, 0.06, '#8ff0e0').done(), lamp: { color: '#8ff0e0', radius: 5, power: 0.7 } }) }; }
    case O.CookTable: return { body: legs(s().box(0, 0.42, 0, 0.94, 0.12, 0.7, '#b98050'), 0.7, 0.5, 0.45, DARK, 0.1).tube(0, 0.54, 0, 0.2, 0.24, 0.2, COAL, 8).done(), lit: s().tube(0, 0.72, 0, 0.18, 0.18, 0.03, '#ff9a4a', 8).done() };
    case O.HeartyPot: return { body: s().tube(0, 0.14, 0, 0.26, 0.34, 0.34, COAL, 8).box(0, 0, 0, 0.6, 0.12, 0.12, DARK).box(0, 0, 0, 0.12, 0.12, 0.6, DARK).done(), lit: s().tube(0, 0.44, 0, 0.29, 0.29, 0.04, '#ffb04a', 8).done(), lamp: { color: '#ff9a4a', radius: 2.8, power: 0.6 }, fires: [{ at: [0, 0.02, 0.26], size: 0.6 }] };
    case O.GeothermalVent: return { body: s().tube(0, 0, 0, 0.5, 0.26, 0.3, '#5a4442', 7).done(), lit: s().tube(0, 0.24, 0, 0.22, 0.16, 0.07, '#ff8a2b', 7).done(), lamp: { color: '#ff8a2b', radius: 3.4, power: 0.7 }, fires: [{ at: [0, 0.3, 0], size: 1, kind: 'ember' }], smoke: [0, 0.4, 0] };
    case O.Generator: case O.GeothermalGenerator: return { body: s().box(0, 0, 0, 0.88, 0.56, 0.7, '#a05a3c', 0.05).tube(0.2, 0.54, -0.1, 0.13, 0.1, 0.5, COAL, 6).box(-0.2, 0.54, 0, 0.3, 0.14, 0.4, IRON).done(), lit: s().box(0, 0.16, 0.36, 0.4, 0.2, 0.05, '#ff9a3c').done(), lamp: { color: '#ff9038', radius: 3.6, power: 0.6 }, fires: [{ at: [0, 0.16, 0.42], size: 0.45 }] };
    case O.SolarPanel: return { body: s().tube(0, 0, 0, 0.12, 0.08, 0.5, IRON, 6).box(0, 0.5, 0, 0.9, 0.08, 0.7, '#2f5a9a', 0.02).box(0, 0.56, 0, 0.04, 0.05, 0.7, PALE).box(0, 0.56, 0, 0.9, 0.05, 0.04, PALE).done() };
    case O.Pipe: return { body: s().box(0, 0.06, 0, 1, 0.18, 0.2, STEEL).box(0, 0.06, 0, 0.2, 0.18, 1, STEEL).done() };
    default: return { body: s().box(0, 0, 0, w * 0.86, 0.62, d * 0.8, '#7e8fa4', 0.05).box(0, 0.62, 0, w * 0.6, 0.16, d * 0.56, IRON, 0.04).box(0, 0.2, d * 0.4, w * 0.44, 0.24, 0.06, COAL).done(), lit: s().box(0, 0.26, d * 0.42, w * 0.3, 0.1, 0.05, '#7fe8ff').done() };
  }
}

/** 맵 위의 표식(원정지의 짐·낮 사건)도 작은 물건으로 세운다. */
export function markModel(kind: string): Model {
  const make = (): Omit<Model, 'high'> => {
    switch (kind) {
      case 'trap': return { body: s().tube(-0.3, 0, 0.12, 0.12, 0, 0.36, '#9a8f86', 4).tube(0, 0, -0.18, 0.12, 0, 0.42, '#9a8f86', 4).tube(0.3, 0, 0.16, 0.12, 0, 0.34, '#9a8f86', 4).done() };
      case 'stash': return { body: s().tube(0, 0, 0, 0.36, 0.42, 0.36, '#b98a4a', 7).tube(0, 0.36, 0, 0.42, 0.1, 0.24, '#d8a860', 7).box(0, 0.3, 0, 0.86, 0.07, 0.3, DARK).done(), lamp: { color: GOLD, radius: 2.4, power: 0.4 } };
      case 'vein': return { body: s().box(0, 0, 0, 0.7, 0.2, 0.6, '#5a5470', 0.1).done(), lit: s().tube(0.05, 0.1, 0, 0.17, 0, 1, '#d8ccff', 5, [0.1, 0]).tube(-0.26, 0.08, 0.1, 0.13, 0, 0.6, '#b8a4ff', 5, [-0.14, 0]).tube(0.32, 0.08, 0.12, 0.12, 0, 0.54, '#f0eaff', 5, [0.14, 0.05]).done(), lamp: { color: '#c8b4ff', radius: 3.6, power: 0.75 } };
      case 'trace': return { body: s().box(0, 0, 0, 0.62, 0.36, 0.4, '#5d6a62', 0.04).box(0, 0.36, 0, 0.5, 0.05, 0.3, DARK).box(-0.16, 0.12, 0.2, 0.22, 0.16, 0.05, DARK).tube(0.24, 0.36, -0.1, 0.03, 0.02, 0.9, PALE, 4, [0.18, 0]).box(0.4, 0, 0.26, 0.2, 0.07, 0.14, '#e08347').done(), lit: s().box(0.16, 0.18, 0.2, 0.13, 0.1, 0.06, '#8ff5ff').done(), lamp: { color: '#7fe8ff', radius: 3, power: 0.7 } };
      case 'door': return { body: s().box(0, 0, 0.42, 0.98, 1.6, 0.2, '#e8dcc4', 0.03).box(0, 0, 0.52, 0.76, 1.42, 0.08, '#b5683a', 0.02).box(0, 0.95, 0.57, 0.4, 0.3, 0.05, DARK).box(0.26, 0.62, 0.58, 0.08, 0.12, 0.08, GOLD).done(), lit: s().box(0, 0.98, 0.58, 0.34, 0.22, 0.05, '#ffcf7a').done(), lamp: { color: '#ffc26a', radius: 3, power: 0.6 } };
      // 추락한 자리에 흩어진 객실의 조각.
      case 'wreck-burn': return { body: s().as('rust').box(0, 0, 0, 1.2, 0.14, 0.22, COAL, 0, 0.5).box(-0.1, 0.1, 0.05, 1, 0.14, 0.2, '#4a4048', 0, -0.6).box(0.2, 0.04, 0.24, 0.6, 0.2, 0.4, '#5a4a48', 0.02, 0.9).box(-0.4, 0, -0.2, 0.4, 0.3, 0.3, '#3a3238', 0.02, 0.3).done(),
        lit: s().box(0, 0.24, 0.06, 0.5, 0.06, 0.12, '#ff8a2c', 0, -0.6).box(-0.36, 0.28, -0.16, 0.2, 0.06, 0.16, '#ffb04a').done(), lamp: { color: '#ff8a38', radius: 4.6, power: 0.9 }, fires: [{ at: [0.05, 0.16, 0.05], size: 1.15 }, { at: [-0.38, 0.22, -0.16], size: 0.7 }, { at: [0.2, 0.3, 0.2], size: 1, kind: 'ember' }], smoke: [0, 0.8, 0] };
      case 'wreck-panel': return { body: s().as('rust').box(-0.45, 0, 0, 0.86, 0.12, 1, '#a9b6c0', 0.02, 0.2).box(0.4, 0.06, 0.1, 0.8, 0.5, 0.12, '#8d9ba8', 0.02, 0.35).box(0.42, 0.4, 0.1, 0.8, 0.16, 0.14, '#e08347', 0, 0.35).box(-0.45, 0.12, -0.3, 0.8, 0.06, 0.1, IRON, 0, 0.2).box(-0.45, 0.12, 0.3, 0.8, 0.06, 0.1, IRON, 0, 0.2).box(0.1, 0, 0.62, 0.34, 0.1, 0.2, '#39414e', 0, 0.8).done() };
      case 'wreck-seat': return { body: s().box(0, 0, 0.06, 0.12, 0.2, 0.4, IRON, 0, 0.35).box(0, 0.16, 0.06, 0.66, 0.16, 0.6, '#3d6f86', 0.05, 0.35).box(-0.1, 0.24, -0.22, 0.66, 0.6, 0.16, '#4a839c', 0.05, 0.35).box(-0.1, 0.78, -0.22, 0.4, 0.2, 0.14, '#e9dcc0', 0.04, 0.35).box(0.36, 0.3, -0.04, 0.09, 0.16, 0.44, '#2b4a53', 0, 0.35).box(0.05, 0.31, 0.12, 0.6, 0.05, 0.08, '#e08347', 0, 0.35).done() };
      case 'wreck-bag': return { body: s().box(0, 0, 0, 0.6, 0.26, 0.4, '#a8623c', 0.05, -0.3).box(0.02, 0.24, -0.24, 0.6, 0.36, 0.08, '#8f4f30', 0.03, -0.3).box(0, 0.2, 0.04, 0.44, 0.1, 0.26, '#efe6d4', 0.02, -0.3).box(0.46, 0, 0.2, 0.32, 0.08, 0.26, '#c9a24a', 0.02, 0.5).box(-0.4, 0, 0.34, 0.24, 0.05, 0.3, '#5c8a5a', 0.02, 0.2).done() };
      // 관제실의 바닥과 책상·의자·선반. 한가운데가 방의 한가운데 칸이다.
      case 'office': {
        const b = s();
        for (let x = -3; x <= 3; x++) for (let z = -2; z <= 2; z++) b.box(x, 0, z, 1, 0.1, 1, (x + z) % 2 ? '#8e9a98' : '#7f8c8c');
        b.box(0, 0.1, 1.4, 1.6, 0.05, 1.2, '#a8563c');
        b.box(0, 0, -1.7, 2.6, 0.5, 0.6, '#a87c52', 0.04).box(0, 0.5, -1.7, 2.7, 0.06, 0.68, '#c79a68').box(-0.8, 0.56, -1.84, 0.68, 0.46, 0.12, DARK).box(0, 0.56, -1.84, 0.78, 0.56, 0.12, DARK).box(0.8, 0.56, -1.84, 0.68, 0.46, 0.12, DARK).tube(1.18, 0.56, -1.5, 0.08, 0.08, 0.14, '#efe6d4', 6);
        b.tube(0.9, 0.04, -0.7, 0.2, 0.05, 0.24, DARK, 6).box(0.9, 0.28, -0.7, 0.46, 0.1, 0.46, '#e08347', 0.04).box(1.1, 0.38, -0.66, 0.08, 0.46, 0.44, '#e08347', 0.04);
        b.box(-2.9, 0, -1.7, 0.9, 1.2, 0.5, '#6d5138', 0.02);
        for (const [y, tint] of [[0.12, '#4f8a7c'], [0.5, '#c4553d'], [0.88, '#d8b25a']] as const) b.box(-3.05, y, -1.42, 0.4, 0.26, 0.08, tint).box(-2.68, y, -1.42, 0.22, 0.2, 0.08, '#efe6d4');
        // 넘어간 달력들.
        b.box(2.7, 0.1, -1.5, 0.34, 0.05, 0.26, '#f4ecdc').box(2.3, 0.1, -0.9, 0.3, 0.05, 0.24, '#e4d6ba').box(2.8, 0.1, -0.3, 0.32, 0.05, 0.26, '#f4ecdc').box(-2.4, 0.1, 0.2, 0.3, 0.05, 0.26, '#f4ecdc');
        return { body: b.done(), lit: s().box(-0.8, 0.64, -1.76, 0.56, 0.3, 0.05, '#7ff0c8').box(0, 0.64, -1.76, 0.66, 0.4, 0.05, '#8ff5ff').box(0.8, 0.64, -1.76, 0.56, 0.3, 0.05, '#ff9a5a').done(), lamp: { color: '#ffdca0', radius: 6, power: 0.8 } };
      }
      case 'hatch': return { body: s().box(0, 0, 0, 0.96, 1.1, 0.3, '#ffa23a', 0.03).box(0, 0.5, 0.16, 0.5, 0.12, 0.06, DARK).box(-0.3, 0, 0, 0.1, 1.12, 0.34, DARK).box(0.3, 0, 0, 0.1, 1.12, 0.34, DARK).done() };
      case 'crate': return { body: crate(s(), 0, 0, 0, 0.9, '#4f9fc0', '#12303a').done(), lit: s().box(0, 0.32, 0.38, 0.18, 0.14, 0.05, '#bff4ff').done(), lamp: { color: '#6fd6ff', radius: 2.6, power: 0.5 } };
      case 'cargo': return { body: crate(crate(s(), 0, 0, 0, 0.9, '#d9a24a', DARK), 0.5, 0, 0.45, 0.5, '#c08a3a', DARK).tube(-0.4, 0, -0.4, 0.03, 0.02, 1.3, PALE, 4).box(-0.2, 1.1, -0.4, 0.4, 0.24, 0.03, '#ff6a4a').done() };
      case 'seed': return { body: s().tube(0, 0, 0, 0.3, 0.1, 0.3, '#4f8a48', 6).done(), lit: s().tube(0, 0.24, 0, 0.14, 0.34, 0.24, '#d45cd4', 7).tube(0, 0.48, 0, 0.34, 0.06, 0.3, '#ff9af0', 7).done(), lamp: { color: '#e07ae0', radius: 3, power: 0.6 } };
      case 'robot': return { body: s().box(0, 0.16, 0, 0.56, 0.46, 0.4, '#9fd8e8', 0.05).box(0, 0.66, 0, 0.42, 0.3, 0.34, '#c8ecf4', 0.05).box(-0.18, 0, 0, 0.14, 0.2, 0.24, IRON).box(0.18, 0, 0, 0.14, 0.2, 0.24, IRON).box(-0.36, 0.3, 0, 0.1, 0.3, 0.14, IRON).box(0.36, 0.3, 0, 0.1, 0.3, 0.14, IRON).done(), lit: s().box(-0.1, 0.78, 0.18, 0.08, 0.1, 0.04, '#ffe36a').box(0.1, 0.78, 0.18, 0.08, 0.1, 0.04, '#ffe36a').done() };
      case 'meteor': return { body: s().box(0, -0.1, 0, 0.9, 0.6, 0.8, '#5a4a55', 0.18, 0.4).box(0.3, 0, 0.3, 0.4, 0.3, 0.4, '#4a3c46', 0.1, 1).done(), lit: s().box(-0.05, 0.42, 0.1, 0.4, 0.12, 0.3, '#ff8a4a', 0.08, 0.4).box(0.1, 0.12, 0.42, 0.3, 0.12, 0.1, '#ff5a2a', 0, 0.2).done(), lamp: { color: '#ff8a4a', radius: 4, power: 0.8 } };
      case 'bug': return { body: s().box(0, 0.08, 0, 0.7, 0.3, 0.44, '#ffd83a', 0.12).box(0.42, 0.1, 0, 0.24, 0.22, 0.26, '#e0a82a', 0.05).done(), lamp: { color: '#ffe36a', radius: 2, power: 0.4 } };
      default: return { body: roof(legs(s().box(0, 0.3, 0.3, 1.1, 0.1, 0.4, PLANK).tube(0, 0, -0.1, 0.24, 0.16, 0.62, '#4ac27a', 7).box(0, 0.6, -0.1, 0.26, 0.26, 0.24, '#f0c9a0', 0.04).box(0, 0.84, -0.1, 0.42, 0.06, 0.4, DARK), 1.1, 0.8, 1.25, DARK, 0.08), 1.2, 1.4, 1.2, 0.36, '#4ac27a', '#2a7a4a').done(), lit: s().box(0.5, 0.95, 0.4, 0.12, 0.16, 0.12, '#ffd27a').done(), lamp: { color: '#ffd27a', radius: 3.4, power: 0.6 } };
    }
  };
  return cached(`mark:${kind}`, make);
}

/** 합류한 사람을 내려 주는 작은 수송선. */
export const shuttleModel = (): Model => {
  const make = (): Omit<Model, 'high'> => ({ body: s().box(0, 0.3, 0, 2.6, 0.75, 1.5, '#789896', 0.16).box(0, 1, -0.05, 1.8, 0.44, 1.05, '#8fb0ac', 0.16).box(0, 0.6, 0, 2.66, 0.12, 1.44, '#e08347').box(-1, 0, 0, 0.4, 0.34, 1.3, '#2b4a53', 0.04).box(1, 0, 0, 0.4, 0.34, 1.3, '#2b4a53', 0.04).box(0, 0.24, 0.72, 0.7, 0.66, 0.12, '#3c5560').done(), lit: s().box(0, 1.12, 0.46, 1.1, 0.22, 0.08, '#8fe6ff').box(0, 0.3, 0.79, 0.5, 0.54, 0.04, '#ffc271').done() });
  return cached('shuttle', make);
};

const topOf = (m: Omit<Model, 'high'>): number => {
  m.body.computeBoundingBox(); m.head?.computeBoundingBox();
  return Math.max(m.body.boundingBox!.max.y, m.head ? m.head.boundingBox!.max.y + (m.headAt ?? 0) : 0);
};
const models = new Map<string, Model>();
/** 매끈하게 빚은 뼈대를 도트로 쌓는다. */
function stacked(m: Omit<Model, 'high'>, more: THREE.BufferGeometry | null): Model {
  const high = topOf(m), join = (base: THREE.BufferGeometry, lit?: THREE.BufferGeometry): THREE.BufferGeometry => lit ? mergeGeometries([base, lit]) : base, whole = more ? mergeGeometries([m.body, more]) : m.body;
  const { body, lit } = stackBlocks(join(whole, m.lit), whole.getAttribute('position').count, true), top = m.head && stackBlocks(join(m.head, m.headLit), m.head.getAttribute('position').count, false);
  const { lit: _lit, head: _head, headLit: _headLit, ...rest } = m;
  return { ...rest, body: body!, high, ...(lit ? { lit } : {}), ...(top?.body ? { head: top.body } : {}), ...(top?.lit ? { headLit: top.lit } : {}) };
}
/** 같은 건물은 모양을 한 번만 만든다. */
function cached(key: string, make: () => Omit<Model, 'high'>, more: () => THREE.BufferGeometry | null = () => null): Model {
  let model = models.get(key);
  if (!model) models.set(key, model = stacked(make(), more()));
  return model;
}
const nameOf = (object: O, kind: string | undefined, w: number, d: number, frame: number): string => `${object}:${kind}:${w}:${d}:${frame}`;
/** 이미 쌓아 둔 모양인지. 처음 쌓는 데는 수십 ms가 든다. */
export const isStacked = (...look: Parameters<typeof nameOf>): boolean => models.has(nameOf(...look));
export const modelOf = (object: O, kind: string | undefined, w: number, d: number, frame: number): Model => cached(nameOf(object, kind, w, d, frame), () => design(object, kind, w, d, frame), () => trims(object, kind, w, d));
