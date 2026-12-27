import type { Model } from './models';
import { TileObjectType as O } from '../../core';
import { BLOCK } from './blocks';
import { Sculpt } from './shapes';

/** 구조선 안의 모양: 선체, 창틀, 문, 의자, 부엌, 계기판, 짐. 어느 칸이 무엇인지는 규칙의 `cabinPart`가 정한다. */
const s = (): Sculpt => { const m = new Sculpt(); m.fine = BLOCK; return m; };
const HULL = '#8fa3ad', RIB = '#5d707b', TRIM = '#e08347', IRON = '#5d687a', COAL = '#2b363d', PALE = '#dfe6ee', WOOD = '#a97a4c', DARK = '#6b4028';
/** 벽의 높이와 창의 아래·위. `cabinView.ts`가 같은 자리에 창밖을 그린다. */
export const WALL = { HIGH: 2.3, SILL: 0.72, HEAD: 1.86, FRONT: 0.35 } as const;

function wall(kind: string): Omit<Model, 'high'> {
  const { HIGH, SILL, HEAD } = WALL;
  if (kind.startsWith('roof')) {
    const m = s().box(0, 1.9, 0, 1, HIGH - 1.9, 1, '#76899a'), n = Number(kind[4]);
    if (n === 0) m.box(0, HIGH, 0, 0.6, 0.12, 0.6, RIB, 0.04).box(0, HIGH + 0.1, 0, 0.4, 0.06, 0.4, COAL);
    else if (n === 1) m.box(0, HIGH, 0.1, 1, 0.07, 0.16, TRIM);
    else if (n === 2) m.box(-0.2, HIGH, 0, 0.12, 0.1, 1, '#64767f').box(0.14, HIGH, 0, 0.12, 0.1, 1, '#64767f');
    else if (n === 3) m.box(0, HIGH, 0, 0.84, 0.05, 0.84, '#8497a6', 0.02);
    else return { body: m.box(0, HIGH, 0, 0.3, 0.08, 0.3, COAL).done(), lit: s().box(0, HIGH + 0.08, 0, 0.14, 0.06, 0.14, '#ff6a4a').done() };
    return { body: m.done() };
  }
  if (kind.startsWith('keel')) {
    const m = s().box(0, 0, 0, 1, 0.3, 1, '#6d818c'), n = Number(kind[4]);
    if (n === 1) m.box(0, 0.3, 0, 1, 0.06, 0.14, TRIM); else if (n === 2) m.box(0, 0.3, 0, 0.7, 0.07, 0.5, RIB, 0.03); else if (n === 4) m.box(0.2, 0.3, 0, 0.12, 0.08, 1, '#586a74');
    return { body: m.done() };
  }
  if (kind === 'hull') return { body: s().box(0, 0, 0, 1, 0.9, 1, '#7f939f').box(0, 0.9, 0, 0.9, 0.12, 0.9, '#8fa3ad', 0.04).done() };
  // 앞쪽 벽은 낮게 잘라 안이 보인다.
  if (kind === 'low') return { body: s().box(0, 0, 0, 1, 0.3, 1, '#6d818c').box(0, 0.3, 0, 1, 0.07, 1, '#56666f').box(0, 0.36, 0, 1, 0.05, 0.16, TRIM).done() };
  if (kind === 'side') return { body: s().box(0, 0, 0, 0.5, HIGH, 1, HULL).box(0, 0.42, 0, 0.54, 0.12, 1, TRIM).box(0, HIGH - 0.08, 0, 0.56, 0.12, 1, RIB).done() };
  const m = s();
  if (kind === 'glass' || kind === 'view') {
    m.box(0, 0, 0, 1, SILL, 0.7, HULL).box(0, 0.4, 0, 1, 0.1, 0.74, TRIM).box(0, SILL - 0.06, 0.06, 1, 0.08, 0.76, PALE).box(0, HEAD, 0, 1, HIGH - HEAD, 0.7, HULL).box(0, HIGH - 0.06, 0, 1, 0.1, 0.76, RIB);
    return { body: m.box(-0.47, SILL, 0.2, 0.07, HEAD - SILL, 0.3, RIB).box(0.47, SILL, 0.2, 0.07, HEAD - SILL, 0.3, RIB).done(), lamp: { color: '#8fc4ff', radius: 1.7, power: 0.32 } };
  }
  m.box(0, 0, 0, 1, HIGH, 0.7, HULL).box(0, 0.4, 0, 1, 0.1, 0.74, TRIM).box(0, HIGH - 0.06, 0, 1, 0.1, 0.76, RIB);
  return { body: m.box(-0.3, 1.0, 0.34, 0.07, 1.1, 0.08, '#c07a4a').box(-0.18, 1.0, 0.34, 0.05, 1.1, 0.06, RIB).box(0.18, 1.1, 0.34, 0.34, 0.5, 0.05, '#7c8f9a').done(), lit: s().box(0.18, 1.72, 0.35, 0.3, 0.06, 0.05, '#ffe2b0').done() };
}

const crates = (): Omit<Model, 'high'> => ({ body: s().as('wood').box(-0.05, 0, -0.05, 0.84, 0.6, 0.78, '#b98a50').box(-0.05, 0.24, -0.05, 0.88, 0.1, 0.82, DARK).box(0.06, 0.6, -0.1, 0.56, 0.46, 0.54, '#8f9a6a').box(0.06, 0.78, -0.1, 0.6, 0.09, 0.58, '#5c6642').as().box(0.3, 0, 0.38, 0.26, 0.24, 0.2, TRIM).done() });
const THINGS: Record<string, () => Omit<Model, 'high'>> = {
  crates,
  mat: () => ({ body: s().box(0, 0, 0, 0.6, 0.05, 0.5, '#39454d').done() }),
  seat: () => ({ body: s().box(0, 0, 0, 0.3, 0.26, 0.3, IRON).box(0, 0.24, 0.04, 0.68, 0.18, 0.62, '#3f5a6c', 0.05).box(0, 0.36, -0.28, 0.66, 0.74, 0.16, '#4d6d82', 0.05).box(0, 1.02, -0.28, 0.4, 0.18, 0.14, '#5f8298', 0.04).box(-0.36, 0.4, 0.04, 0.08, 0.16, 0.5, IRON).box(0.36, 0.4, 0.04, 0.08, 0.16, 0.5, IRON).done() }),
  counter: () => ({ body: s().box(0, 0, 0, 1, 0.62, 0.6, '#c4b49a').box(0, 0.2, 0.02, 1, 0.08, 0.6, TRIM).box(0, 0.62, 0, 1, 0.08, 0.72, PALE).tube(-0.2, 0.7, 0.06, 0.13, 0.17, 0.07, '#d8a860', 8).ball(-0.2, 0.8, 0.06, 0.1, 0.06, 0.1, '#c9853c').box(0.25, 0.7, 0, 0.16, 0.05, 0.2, WOOD).done() }),
  stove: () => ({ body: s().box(0, 0, 0, 0.86, 0.8, 0.62, '#5b666e').box(0, 0.1, 0.3, 0.6, 0.4, 0.06, COAL).box(0, 0.8, 0, 0.9, 0.06, 0.66, '#39444b').tube(-0.16, 0.86, 0, 0.17, 0.19, 0.24, '#b9c3ca', 8).tube(0.24, 0.86, 0, 0.1, 0.12, 0.14, '#c4553d', 7).done(), lit: s().box(0, 0.2, 0.33, 0.44, 0.16, 0.04, '#ff9a4a').done(), lamp: { color: '#ffa860', radius: 2.4, power: 0.45 }, smoke: [-0.16, 1.2, 0] }),
  table: () => ({ body: s().tube(0, 0, 0, 0.18, 0.09, 0.56, IRON, 7).as('wood').tube(0, 0.56, 0, 0.48, 0.48, 0.08, WOOD, 12).as().tube(-0.16, 0.64, 0.05, 0.12, 0.14, 0.04, PALE, 8).tube(0.18, 0.64, -0.08, 0.06, 0.07, 0.13, '#4f9a8c', 7).done() }),
  stool: () => ({ body: s().tube(0, 0, 0, 0.1, 0.07, 0.34, IRON, 6).tube(0, 0.34, 0, 0.23, 0.23, 0.09, '#c4553d', 9).done() }),
  console: () => ({ body: s().box(0, 0, 0, 1, 0.56, 0.6, '#46556a').box(0, 0.56, -0.08, 1, 0.24, 0.4, '#38465a', 0.03).box(0, 0.5, 0.3, 1, 0.07, 0.08, TRIM).done(), lit: s().box(-0.22, 0.6, 0.13, 0.34, 0.14, 0.04, '#7fe8d8').box(0.2, 0.62, 0.13, 0.08, 0.08, 0.04, '#ffcf5a').box(0.34, 0.62, 0.13, 0.08, 0.08, 0.04, '#ff6a4a').done(), lamp: { color: '#7fe8d8', radius: 1.8, power: 0.3 } }),
  relic: () => ({ body: s().as('wood').box(0, 0, 0, 0.9, 0.42, 0.62, '#7d5a3c').box(0, 0.36, -0.26, 0.92, 0.4, 0.12, '#6b4a30').as().box(-0.24, 0.42, 0.04, 0.28, 0.08, 0.34, '#8a2f2a').box(0.18, 0.42, 0, 0.12, 0.26, 0.12, '#c9d3da').box(0.32, 0.42, 0.12, 0.1, 0.16, 0.1, '#e8c27a').done(), lit: s().box(-0.24, 0.5, 0.04, 0.2, 0.03, 0.24, '#fff0c8').done(), lamp: { color: '#ffe0a0', radius: 1.8, power: 0.4 } }),
  supply: () => ({ body: s().box(0, 0, 0, 0.8, 0.5, 0.6, '#c4553d', 0.03).box(0, 0.5, 0, 0.84, 0.08, 0.64, PALE).box(0, 0.16, 0.3, 0.1, 0.26, 0.04, PALE).box(0, 0.24, 0.3, 0.26, 0.1, 0.04, PALE).done(), lit: s().box(0.3, 0.4, 0.31, 0.06, 0.06, 0.03, '#8affa0').done() }),
  kettle: () => ({ body: s().box(0, 0, 0, 0.8, 0.6, 0.6, '#c4b49a').box(0, 0.6, 0, 0.86, 0.07, 0.66, PALE).tube(-0.08, 0.67, 0, 0.18, 0.12, 0.24, '#c98a3a', 8).limbTo([0.08, 0.76, 0], [0.26, 0.92, 0], 0.04, 0.03, '#c98a3a').tube(0.28, 0.67, 0.14, 0.06, 0.07, 0.12, PALE, 7).done(), smoke: [0.26, 1, 0] }),
  radio: () => ({ body: s().box(0, 0, 0, 0.86, 0.56, 0.5, '#46556a').box(0, 0.56, 0, 0.7, 0.5, 0.36, '#6a5a44', 0.02).tube(-0.16, 0.66, 0.16, 0.12, 0.12, 0.04, COAL, 8).limbTo([0.26, 1.04, 0], [0.4, 1.6, -0.06], 0.025, 0.02, PALE).done(), lit: s().box(0.16, 0.78, 0.19, 0.24, 0.12, 0.03, '#ffcf5a').box(0.16, 0.66, 0.19, 0.08, 0.06, 0.03, '#ff5a4a').done(), lamp: { color: '#ffb45a', radius: 2, power: 0.45 } }),
  helm: () => ({ body: s().box(0, 0, 0, 1, 0.56, 0.6, '#46556a').box(0, 0.5, 0.3, 1, 0.07, 0.08, TRIM).limbTo([0, 0.5, 0.05], [0, 0.9, 0.24], 0.06, 0.05, COAL).box(0, 0.86, 0.26, 0.5, 0.07, 0.08, COAL).box(-0.24, 0.86, 0.26, 0.08, 0.24, 0.1, TRIM).box(0.24, 0.86, 0.26, 0.08, 0.24, 0.1, TRIM).done(), lit: s().box(0, 0.57, 0, 0.6, 0.05, 0.2, '#7fe8d8').done(), lamp: { color: '#7fe8d8', radius: 2, power: 0.4 } }),
};

export function cabinModel(object: O, kind = ''): Omit<Model, 'high'> {
  if (object === O.CabinWall || kind === 'view') return wall(kind);
  if (object === O.CabinDoor) return kind === 'panel'
    ? { body: s().box(0, 0, 0, 0.16, 1.5, 0.98, '#c9d3da').box(0, 0.5, 0, 0.2, 0.2, 0.98, TRIM).box(0, 1.44, 0, 0.22, 0.1, 0.98, RIB).done(), lit: s().box(0, 1.52, 0, 0.1, 0.05, 0.6, '#8affa0').done() }
    : { body: s().box(0, 0, 0, 0.5, 0.05, 1, '#39454d').done(), lit: s().box(0, 0.04, 0, 0.08, 0.04, 0.8, '#ffcf5a').done() };
  return (THINGS[kind] ?? crates)();
}
