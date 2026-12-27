import type * as THREE from 'three';
import { TileObjectType as O } from '../../core';
import { BLOCK } from './blocks';
import { Sculpt, type V3 } from './shapes';

/** 건물에 덧붙이는 살림: 창문, 통나무 더미, 자루, 배관, 난간. `models.ts`의 뼈대 위에 얹는다. */
const DARK = '#6b4028', PLANK = '#8a5a3a', LOG = '#a9703f', CUT = '#dcb07a', STEEL = '#8b98aa', IRON = '#5d687a', COAL = '#39414e', PALE = '#dfe6ee', COPPER = '#b87a4a', ROCKS = ['#a59586', '#8f8072', '#b5a595'] as const;

function logs(m: Sculpt, x: number, z: number, long = 0.8, rows = 3, y = 0): void {
  for (let r = 0; r < rows; r++) for (let k = 0; k < rows - r; k++) {
    const at = z + (k - (rows - r - 1) / 2) * 0.17, up = y + 0.085 + r * 0.145;
    m.as('wood').limbTo([x - long / 2, up, at], [x + long / 2, up, at], 0.085, 0.085, r % 2 ? '#9a6236' : LOG, 6).as('plain').limbTo([x + long / 2, up, at], [x + long / 2 + 0.015, up, at], 0.066, 0.06, CUT, 6).limbTo([x - long / 2 - 0.015, up, at], [x - long / 2, up, at], 0.06, 0.066, CUT, 6);
  }
  m.as();
}
function barrel(m: Sculpt, x: number, z: number, y = 0, size = 1, tone = LOG): void {
  m.as('wood').tube(x, y, z, 0.13 * size, 0.165 * size, 0.2 * size, tone, 9).tube(x, y + 0.2 * size, z, 0.165 * size, 0.13 * size, 0.2 * size, tone, 9).as('metal').tube(x, y + 0.08 * size, z, 0.155 * size, 0.162 * size, 0.045 * size, COAL, 9).tube(x, y + 0.29 * size, z, 0.162 * size, 0.155 * size, 0.045 * size, COAL, 9).as('plain').tube(x, y + 0.385 * size, z, 0.11 * size, 0.11 * size, 0.02 * size, CUT, 9).as();
}
function sack(m: Sculpt, x: number, z: number, y = 0, tone = '#cbb083', size = 1): void {
  m.as('cloth').ball(x, y + 0.12 * size, z, 0.15 * size, 0.14 * size, 0.12 * size, tone, undefined, 9, 6).tube(x, y + 0.22 * size, z, 0.045 * size, 0.075 * size, 0.08 * size, tone, 6).as();
}
function box(m: Sculpt, x: number, z: number, y = 0, size = 0.32, tone = '#b98050', turn = 0): void {
  m.as('wood').box(x, y, z, size, size * 0.8, size, tone, 0.01, turn).box(x, y + size * 0.28, z, size * 1.05, size * 0.16, size * 1.05, DARK, 0, turn).as();
}
/** 앞벽에 단 창: 틀, 창살, 창턱. */
function pane(m: Sculpt, x: number, y: number, z: number, w = 0.34, h = 0.32, frame = PALE): void {
  m.as('wood').box(x, y - 0.05, z + 0.03, w + 0.12, 0.05, 0.1, frame).box(x, y + h, z + 0.01, w + 0.1, 0.05, 0.06, frame).box(x - w / 2 - 0.025, y, z + 0.01, 0.05, h, 0.05, frame).box(x + w / 2 + 0.025, y, z + 0.01, 0.05, h, 0.05, frame).box(x, y, z + 0.02, 0.03, h, 0.03, frame).as();
}
/** 여러 점을 잇는 배관과 이음매. */
function pipe(m: Sculpt, path: readonly V3[], r = 0.05, tone = COPPER): void {
  m.as('metal');
  for (let k = 1; k < path.length; k++) m.limbTo(path[k - 1]!, path[k]!, r, r, tone, 6);
  for (const [x, y, z] of path) m.ball(x, y, z, r * 1.35, r * 1.35, r * 1.35, '#8d5a36', undefined, 6, 4);
  m.as();
}
/** 둘레에 두른 돌이나 모래주머니. */
function ring(m: Sculpt, r: number, count: number, size: number, kind: 'stone' | 'cloth', from = 0, to = Math.PI * 2, z = 0): void {
  for (let k = 0; k < count; k++) {
    const a = from + (to - from) * (k / count), big = size * (0.88 + ((k * 7) % 5) * 0.06);
    m.as(kind).ball(Math.cos(a) * r, big * 0.52, z + Math.sin(a) * r, big, big * 0.68, big * 0.9, kind === 'cloth' ? k % 2 ? '#c8ad7c' : '#b89a69' : ROCKS[k % 3]!, undefined, 7, 5);
  }
  m.as();
}
function bolts(m: Sculpt, r: number, y: number, count: number, tone = '#c3ccd8'): void { m.as('plain'); for (let k = 0; k < count; k++) { const a = (k + 0.5) / count * Math.PI * 2; m.box(Math.cos(a) * r, y, Math.sin(a) * r, 0.06, 0.06, 0.06, tone, 0, a); } m.as(); }
function lantern(m: Sculpt, x: number, y: number, z: number): void { m.as('metal').box(x, y + 0.16, z, 0.13, 0.04, 0.13, COAL).box(x, y, z, 0.13, 0.03, 0.13, COAL).as('lit').box(x, y + 0.03, z, 0.085, 0.13, 0.085, '#ffd27a').as(); }
function flag(m: Sculpt, x: number, y: number, z: number, tone: string, h = 0.7): void { m.as('wood').tube(x, y, z, 0.03, 0.025, h, DARK, 5).as('cloth').box(x + 0.17, y + h - 0.24, z, 0.32, 0.2, 0.03, tone).box(x + 0.36, y + h - 0.2, z, 0.08, 0.12, 0.03, tone).as(); }

function turret(m: Sculpt, kind: string): void {
  switch (kind) {
    case 'cannon': ring(m, 0.94, 11, 0.17, 'cloth', 0.75, Math.PI * 2 + 0.2); bolts(m, 0.6, 0.5, 8); m.as('metal'); for (const [x, y, z] of [[0.55, 0, 0.86], [0.72, 0, 0.76], [0.63, 0.13, 0.82]] as const) m.ball(x, y + 0.08, z, 0.085, 0.085, 0.085, COAL, undefined, 7, 5); m.as(); break;
    case 'frost': ring(m, 0.44, 8, 0.1, 'stone'); m.as('lit'); for (const [x, z, h] of [[-0.36, 0.3, 0.3], [0.38, 0.26, 0.24], [0.1, 0.44, 0.18]] as const) m.tube(x, 0.05, z, 0.055, 0, h, '#a9e6ff', 5, [x * 0.3, 0.05]); m.as(); pipe(m, [[-0.3, 0.12, -0.28], [-0.32, 0.5, -0.28], [-0.12, 0.62, -0.16]], 0.035, '#7fa6c0'); break;
    case 'flame': bolts(m, 0.42, 0.3, 7, '#d08a5a'); m.as('metal').tube(-0.4, 0, 0.3, 0.11, 0.11, 0.36, '#b8402c', 8).tube(-0.4, 0.36, 0.3, 0.05, 0.04, 0.08, COAL, 6).as(); pipe(m, [[-0.4, 0.42, 0.3], [-0.2, 0.52, 0.24], [0, 0.5, 0.1]], 0.03); break;
    case 'sniper': m.as('wood').limbTo([-0.25, 0.1, 0.27], [0.25, 0.56, 0.27], 0.03, 0.03, PLANK, 5).limbTo([0.25, 0.1, 0.27], [-0.25, 0.56, 0.27], 0.03, 0.03, PLANK, 5).as('cloth').box(0, 1.16, 0.37, 0.7, 0.18, 0.05, '#8f7bb0').as(); sack(m, 0.36, 0.3, 0, '#c8ad7c', 0.8); break;
    case 'mortar': ring(m, 1.24, 9, 0.17, 'cloth', Math.PI * 1.04, Math.PI * 1.96); m.as('metal'); for (let k = 0; k < 5; k++) m.ball(-0.32 + k * 0.16, 0.2, 1.18, 0.09, 0.09, 0.09, COAL, undefined, 7, 5); for (let k = 0; k < 4; k++) m.ball(-0.24 + k * 0.16, 0.34, 1.18, 0.09, 0.09, 0.09, '#4a5362', undefined, 7, 5); m.as(); bolts(m, 1.02, 0.46, 10); break;
    case 'steam': pipe(m, [[0.38, 0.5, -0.4], [0.46, 0.5, 0.1], [0.3, 0.3, 0.4]], 0.055); bolts(m, 0.42, 0.62, 8, '#e0b070'); m.as('metal').tube(-0.2, 0.62, -0.1, 0.09, 0.09, 0.03, PALE, 8).as(); logs(m, 0, 0.88, 0.7, 2); break;
    case 'laser': pipe(m, [[-0.7, 0.3, -0.5], [-0.78, 0.7, 0.1], [-0.5, 0.72, 0.4]], 0.05, '#8a6ab8'); pipe(m, [[0.7, 0.3, -0.5], [0.78, 0.7, 0.1], [0.5, 0.72, 0.4]], 0.05, '#8a6ab8'); m.as('metal'); for (let k = 0; k < 5; k++) m.box(-0.5 + k * 0.25, 0.92, -0.8, 0.1, 0.12, 0.7, '#6a7488', 0.02); m.as(); bolts(m, 0.72, 0.6, 9); break;
    default: ring(m, 0.42, 8, 0.09, 'stone'); m.as('wood').limbTo([-0.2, 0.1, 0.24], [0.2, 0.5, 0.24], 0.03, 0.03, PLANK, 5).as('cloth').box(0, 0.48, 0.31, 0.34, 0.16, 0.03, '#c2553f').as(); m.as('wood'); for (const [i, l] of [[0, 0.02], [0.06, -0.03], [0.12, 0.04]] as const) m.limbTo([0.3 + i, 0.02, 0.34], [0.28 + i, 0.42 + l, 0.28], 0.014, 0.014, CUT, 4); m.as(); break;
  }
}

/** 그 건물에 덧붙일 살림. 없으면 null. */
export function trims(object: O, kind: string | undefined, w: number, d: number): THREE.BufferGeometry | null {
  const m = new Sculpt(); m.fine = BLOCK;
  switch (object) {
    case O.Core: ring(m, 0.76, 12, 0.11, 'stone'); bolts(m, 0.52, 0.52, 8); pipe(m, [[-0.55, 0.36, 0.42], [-0.62, 0.62, 0.2], [-0.34, 0.6, 0.1]], 0.04); pipe(m, [[0.55, 0.46, 0.42], [0.62, 0.66, 0.2], [0.34, 0.6, 0.1]], 0.04, '#7f9ab8'); m.as('metal').box(0, 0.32, 0.5, 0.36, 0.24, 0.05, IRON, 0.02).as('lit').box(-0.08, 0.42, 0.53, 0.06, 0.06, 0.03, '#7dffa8').box(0.08, 0.42, 0.53, 0.06, 0.06, 0.03, '#ffbe55').as(); break;
    case O.Workbench:
      if (w === 4) {
        for (const x of [-1.4, -0.9, -0.4]) pane(m, x, 0.98, 0.25, 0.3, 0.22); pipe(m, [[0.1, 0.3, 0.35], [0.1, 1.1, 0.35], [0.45, 1.1, 0.1]], 0.06); pipe(m, [[1.6, 0.2, 0.45], [1.75, 0.8, 0.3], [1.5, 1.1, -0.2]], 0.05, '#7f9ab8');
        m.as('metal').tube(-1.55, 1.5, -0.8, 0.05, 0.03, 0.8, STEEL, 5).ball(-1.55, 2.3, -0.8, 0.07, 0.07, 0.07, '#ff6a6a', undefined, 6, 4).tube(-0.4, 1.56, -0.6, 0.16, 0.3, 0.12, PALE, 9).as(); box(m, -1.65, 1.05, 0.12, 0.42, '#7fa3b8', 0.2); box(m, -1.2, 1.16, 0.12, 0.28, '#d99a3a'); bolts(m, 0.28, 1.06, 6); lantern(m, 1.75, 1.0, 0.42);
      } else if (d === 3) {
        for (const x of [-1.15, 1.15]) pane(m, x, 0.6, 0.76, 0.24, 0.3, '#c9a27c'); logs(m, -1.02, 1.42, 0.7, 2); barrel(m, 1.25, 1.35); barrel(m, 0.98, 1.42, 0, 0.8, '#8a5a3a'); m.as('metal').box(-0.1, 0.6, 1.0, 0.16, 0.1, 0.16, COAL).box(-0.1, 0.7, 1.0, 0.36, 0.08, 0.14, STEEL).tube(-0.8, 1.2, -0.5, 0.2, 0.26, 0.1, IRON, 8).as('cloth').box(0, 1.24, 0.92, 2.5, 0.05, 0.5, '#4f8a7a', 0.01).as(); pipe(m, [[1.3, 0.2, 0.7], [1.38, 1.1, 0.5], [1.2, 1.5, -0.2]], 0.05);
      } else {
        pane(m, -w * 0.22, 0.66, -d * 0.36 + 0.09, 0.4, 0.34); logs(m, w * 0.27, d * 0.42, 0.55, 2); barrel(m, -w * 0.44, d * 0.36, 0.1, 0.85); sack(m, -w * 0.3, d * 0.46);
        m.as('metal').box(-w * 0.24, 0.62, 0.3, 0.1, 0.05, 0.3, STEEL).box(-w * 0.1, 0.62, 0.2, 0.28, 0.04, 0.08, STEEL, 0, 0.5).as('wood').box(-w * 0.1, 0.6, 0.34, 0.24, 0.05, 0.05, CUT, 0, -0.5).box(w * 0.18, 0.78, -d * 0.24, w * 0.34, 0.05, 0.2, PLANK).as(); box(m, w * 0.14, -d * 0.24, 0.83, 0.16); sack(m, w * 0.28, -d * 0.24, 0.83, '#d8c29a', 0.6); lantern(m, w * 0.3, 0.98, d * 0.42); flag(m, -w * 0.46, 1.25, d * 0.4, '#e0b04a', 0.55);
      }
      break;
    case O.Furnace: case O.AlloyFurnace: logs(m, -w * 0.3, d * 0.5 + 0.02, 0.44, 2); m.as('stone'); for (const [x, z, r] of [[w * 0.3, d * 0.46, 0.12], [w * 0.4, d * 0.42, 0.1], [w * 0.34, d * 0.52, 0.08]] as const) m.ball(x, r * 0.6, z, r, r * 0.75, r, COAL, undefined, 6, 4); m.as('brick').box(0, 0.64, d * 0.43, w * 0.5, 0.13, 0.12, '#c79a7a').as('metal').tube(w * 0.22, 1.98, -d * 0.15, 0.24, 0.24, 0.1, COAL, 7).box(-w * 0.3, 0.62, d * 0.43, 0.05, 0.4, 0.05, STEEL).as(); pipe(m, [[-w * 0.44, 0.3, d * 0.3], [-w * 0.47, 0.9, d * 0.2], [-w * 0.3, 1.2, 0]], 0.045); break;
    case O.ResearchStation: pane(m, 0.45, 0.4, 0.8, 0.44, 0.32); m.as('metal').tube(-0.72, 1.06, -0.45, 0.14, 0.26, 0.12, PALE, 9).tube(-0.72, 0.9, -0.45, 0.04, 0.04, 0.2, IRON, 5).as('cloth').box(0.45, 0.82, 0.92, 0.6, 0.04, 0.26, '#4fa08a').as('stone').tube(0.3, 1.09, 0.35, 0.08, 0.05, 0.16, '#b48cff', 5).as(); pipe(m, [[0.86, 0.2, 0.3], [0.94, 0.7, 0.1], [0.6, 1.1, -0.1]], 0.045, '#7f9ab8'); box(m, -0.72, 0.92, 0, 0.26, '#7fa3b8', 0.3); bolts(m, 0.38, 1.1, 7); break;
    case O.Turret: turret(m, kind ?? 'arrow'); break;
    case O.WoodWall: m.as('wood'); for (const x of [-0.33, 0, 0.33]) m.box(x, x ? 0.98 : 1.1, 0, 0.2, 0.12, 0.36, CUT, 0.06); m.as('plain'); for (const x of [-0.33, 0, 0.33]) m.box(x, 0.38, 0.36, 0.05, 0.05, 0.03, PALE); m.as('wood').limbTo([-0.44, 0.02, 0.44], [-0.3, 0.6, 0.3], 0.045, 0.04, PLANK, 5).as(); break;
    case O.StoneWallBuilt: m.as('stone'); for (const [x, z, r] of [[-0.36, 0.46, 0.09], [0.3, 0.48, 0.11], [0.12, 0.5, 0.07]] as const) m.ball(x, r * 0.5, z, r, r * 0.7, r, ROCKS[1], undefined, 6, 4); for (const x of [-0.33, 0.33]) m.box(x, 1.06, 0, 0.3, 0.16, 0.8, '#c0977a', 0.03); m.as('plain').box(0.2, 0.86, 0.5, 0.26, 0.04, 0.03, '#7f9a45').box(0.24, 0.72, 0.5, 0.08, 0.14, 0.03, '#6d8a3c').as(); break;
    case O.ReinforcedWall: m.as('metal'); for (const x of [-0.4, 0.4]) m.box(x, 0, 0.46, 0.1, 1.14, 0.08, IRON); m.box(0, 1.13, 0, 0.9, 0.1, 0.5, IRON, 0.04).as('plain'); for (const x of [-0.4, 0.4]) for (const y of [0.08, 0.5, 1]) m.box(x, y, 0.51, 0.05, 0.05, 0.03, PALE); m.as(); break;
    case O.SteelWall: m.as('metal').limbTo([-0.42, 0.06, 0.5], [0.42, 0.48, 0.5], 0.045, 0.045, '#8ea0c0', 5).limbTo([0.42, 0.06, 0.5], [-0.42, 0.48, 0.5], 0.045, 0.045, '#8ea0c0', 5).as('plain'); for (const x of [-0.4, 0, 0.4]) m.box(x, 0.57, 0.51, 0.06, 0.06, 0.03, PALE); m.as(); break;
    case O.Gate: m.as('metal'); for (const x of [-0.17, 0.17]) for (const y of [0.18, 0.84]) m.box(x, y, 0.08, 0.28, 0.07, 0.03, COAL); m.as(); lantern(m, -0.42, 1.02, 0.36); lantern(m, 0.42, 1.02, 0.36); break;
    case O.Relay: ring(m, 0.29, 6, 0.08, 'stone'); m.as('plain'); for (const x of [-0.26, 0.26]) m.tube(x, 1.17, 0, 0.045, 0.03, 0.1, PALE, 6); m.as('metal').limbTo([-0.2, 0.1, 0], [-0.05, 0.6, 0], 0.025, 0.025, IRON, 4).as(); break;
    case O.WatchTower: m.as('wood').limbTo([-0.6, 0.1, 0.65], [0.1, 0.7, 0.65], 0.045, 0.045, PLANK, 5).limbTo([0.62, 0.05, 0.62], [0.62, 1.3, -0.5], 0.045, 0.045, PLANK, 5); for (let k = 0; k < 7; k++) m.box(0.125, 0.16 + k * 0.2, 0.82, 0.34, 0.045, 0.05, CUT); m.as(); flag(m, 0, 3.05, 0, '#e07a4a', 0.6); sack(m, -0.5, 0.45, 1.64, '#c8ad7c', 0.8); logs(m, -0.45, 0.85, 0.5, 2); break;
    case O.RepairTower: ring(m, 0.9, 9, 0.12, 'stone', 0.6, Math.PI * 2 + 0.1); bolts(m, 0.8, 0.38, 9); pipe(m, [[-0.6, 0.4, 0.2], [-0.5, 1, 0.2], [-0.3, 1.36, 0.1]], 0.05); box(m, 0.62, 0.66, 0, 0.32, '#e0a03a', 0.4); break;
    case O.ShieldTower: pipe(m, [[-0.95, 0.5, 0.3], [-0.5, 0.35, 0.62], [0, 0.4, 0.72]], 0.055, '#7f9ab8'); pipe(m, [[0.95, 0.5, 0.3], [0.5, 0.35, 0.62], [0, 0.4, 0.72]], 0.055, '#7f9ab8'); bolts(m, 0.64, 0.6, 10); break;
    case O.AutoMiner: pipe(m, [[0.38, 0.2, 0.2], [0.42, 0.5, 0], [0.24, 0.7, -0.05]], 0.04); m.as('stone').ball(-0.34, 0.06, 0.42, 0.1, 0.08, 0.09, '#d0504a', undefined, 6, 4).ball(0.36, 0.05, 0.44, 0.08, 0.07, 0.08, ROCKS[0], undefined, 6, 4).as('metal'); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; m.tube(Math.cos(a) * 0.12, 0.15 + Math.sin(a) * 0.12, 0.5, 0.035, 0, 0.09, PALE, 4); } m.as(); break;
    case O.Gatherer: logs(m, 0, 0.3, 0.6, 2); sack(m, -0.3, 0.02, 0.52, '#d8c29a', 0.7); break;
    case O.Assembler:
      if (kind === 'magazine') { m.as('plain'); for (const x of [-0.17, 0, 0.17]) m.tube(x, 0.3, 0.445, 0.035, 0.012, 0.16, '#ffd76a', 5); m.as(); }
      else if (kind === 'ammo' || w === 2) { box(m, 0.72, 0.42, 0, 0.3, '#b98050', 0.2); pipe(m, [[-0.86, 0.2, 0.2], [-0.88, 0.9, 0.1], [-0.6, 1.02, 0]], 0.045); m.as('plain'); for (let k = 0; k < 4; k++) m.tube(0.2 + k * 0.09, 0.8, 0.28, 0.03, 0.012, 0.16, '#ffd76a', 5); m.as(); bolts(m, 0.2, 0.84, 6); }
      else { pane(m, -0.8, 0.82, 0.36, 0.5, 0.16); box(m, 1.1, 0.72, 0.12, 0.34, '#b98050', 0.3); box(m, 0.72, 0.78, 0.12, 0.24, '#7fa3b8'); pipe(m, [[-1.28, 0.3, 0.2], [-1.34, 0.9, 0], [-1, 1.2, -0.3]], 0.055); m.as('metal'); for (let k = 0; k < 7; k++) m.box(0.16 + k * 0.18, 0.6, -0.1, 0.05, 0.02, 0.5, STEEL); m.as(); }
      break;
    case O.OutpostCore: ring(m, 1.36, 16, 0.14, 'cloth', 0.4, Math.PI * 2 - 0.2); barrel(m, -0.4, 1.2, 0.3); logs(m, 0.62, 1.2, 0.6, 2, 0.3); lantern(m, 0.34, 0.72, 1); bolts(m, 1.02, 1.16, 12, '#a05a3c'); break;
    case O.Generator: case O.GeothermalGenerator: pipe(m, [[0.42, 0.2, 0.2], [0.46, 0.6, 0], [0.24, 0.7, -0.1]], 0.045); bolts(m, 0.3, 0.55, 5); break;
    case O.Elevator: case O.DeepShaft: case O.ElevatorBroken: m.as('metal').limbTo([-0.42, 0.1, -0.37], [0.42, 1.3, -0.37], 0.035, 0.035, IRON, 4).limbTo([0.42, 0.1, -0.37], [-0.42, 1.3, -0.37], 0.035, 0.035, IRON, 4).as(); lantern(m, -0.36, 1.1, 0.42); break;
    default: return null;
  }
  return m.done();
}
