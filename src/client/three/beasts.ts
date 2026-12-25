import type * as THREE from 'three';
import type { EnemyKind } from '../../core/simulation/entities';
import type { Bones } from './rig';
import { Rig } from './rig';
import type { Skin } from './skins';
import type { Stance } from './cast';

export type BeastKey = EnemyKind | 'mound' | 'nest_small' | 'nest_medium' | 'nest_large' | 'drone' | 'bag';
interface Beast { readonly build: (boss: boolean) => Rig; readonly pose: (b: Bones, s: Stance) => void }

const SIDES = [-1, 1] as const, LEGS = [['FR', -1, 1], ['FL', 1, 1], ['BR', -1, -1], ['BL', 1, -1]] as const;
const CLAW = '#f0dcc0', INK = '#241824';

interface Legs { readonly wide: number; readonly long: number; readonly high: number; readonly thick: number; readonly coat: string; readonly foot: string; readonly skin: Skin; readonly claws?: number; readonly back?: number; readonly drop?: number }
/** 무릎이 있는 네 다리. 몸통 마디(`body`) 아래에 단다. */
function legs(r: Rig, { wide, long, high, thick, coat, foot, skin, claws = 0, back = 1, drop = 0 }: Legs): void {
  for (const [name, m, f] of LEGS) {
    const t = f < 0 ? thick * back : thick, up = high * 0.52;
    r.bone(`hip${name}`, 'body', m * wide, -drop, f * long).as(skin).limbTo([0, 0.06, 0], [0, -up, f < 0 ? -0.05 : 0.02], t * 1.35, t, coat, 7);
    r.bone(`knee${name}`, `hip${name}`, 0, -up, f < 0 ? -0.05 : 0.02).as(skin).limbTo([0, 0.02, 0], [0, -(high - up) + 0.05, f < 0 ? 0.05 : -0.01], t * 0.98, t * 0.8, coat, 7);
    r.as('hide').box(0, -(high - up), (f < 0 ? 0.05 : 0) + t * 0.3, t * 2.1, 0.08, t * 2.5, foot, 0.015);
    for (let k = 0; k < claws; k++) r.as('plain').limbTo([(k - (claws - 1) / 2) * t * 0.75, -(high - up) + 0.035, t * 1.4 + (f < 0 ? 0.05 : 0)], [(k - (claws - 1) / 2) * t * 0.8, -(high - up) + 0.005, t * 1.4 + 0.075], 0.026, 0.004, CLAW, 4);
  }
}
/** 흰자에 또렷한 눈동자, 성난 눈꺼풀. 스스로 빛난다. */
function eyes(r: Rig, x: number, y: number, z: number, size: number, tone: string, lid: string, pupil = INK): void {
  for (const m of SIDES) {
    r.as('lit').box(m * x, y, z, size, size, size * 0.5, tone, 0.004, -m * 0.35);
    r.as('plain').box(m * x * 0.96, y + size * 0.14, z + size * 0.17, size * 0.4, size * 0.62, size * 0.34, pupil, 0, -m * 0.35).box(m * x, y + size * 0.82, z + size * 0.04, size * 1.35, size * 0.32, size * 0.72, lid, 0.005, -m * 0.35);
  }
}
const horn = (r: Rig, m: number, points: readonly (readonly [number, number, number])[], thick: number, tone: string, skin: Skin = 'plain'): void => {
  r.as(skin); for (let k = 0; k + 1 < points.length; k++) { const [a, b] = [points[k]!, points[k + 1]!], t = (n: number): number => thick * (1 - n / (points.length - 1) * 0.92); r.limbTo([a[0] * m, a[1], a[2]], [b[0] * m, b[1], b[2]], t(k), t(k + 1), tone, 5); }
};
/** 등줄기를 따라 난 가시. */
const spine = (r: Rig, from: number, to: number, count: number, top: (t: number) => number, high: number, tone: string, skin: Skin = 'plain'): void => {
  for (let k = 0; k < count; k++) { const t = k / (count - 1), z = from + (to - from) * t, y = top(t), h = high * (0.65 + 0.5 * Math.sin(t * Math.PI)); r.as(skin).limbTo([0, y - 0.05, z], [0, y + h, z - h * 0.5], h * 0.3, 0.005, tone, 4); }
};
/** 보스는 뿔 왕관과 어깨 가시를 두른다. */
const crown = (r: Rig, y: number, z: number, wide: number): void => {
  for (let k = 0; k < 5; k++) { const a = (k / 4 - 0.5) * 2.4; r.as('metal').limbTo([Math.sin(a) * wide, y, z + Math.cos(a) * wide * 0.4], [Math.sin(a) * wide * 1.45, y + 0.2 + (k % 2 ? 0 : 0.07), z + Math.cos(a) * wide * 0.4 - 0.08], 0.045, 0.006, '#ffcf5a', 4); }
};

/** 도트로 쌓는 몸. 가시와 발톱은 끝까지 한 도트로 이어진다. 덩치가 크면 도트도 조금 크다. */
const rig = (dot = 0.04): Rig => { const r = new Rig(); r.dot = dot * grain; r.slim = r.dot * 0.85; return r; };
/** 크게 그리는 보스는 도트를 잘게 쪼개 둘레와 굵기를 맞춘다. */
let grain = 1;

const RIGS: Record<BeastKey, Beast['build']> = {
  // 돌격형: 가시 돋은 붉은 딱지와 여섯 다리, 집게턱.
  charger: (boss) => {
    const r = rig(); r.girth = 0.4; r.tall = 0.75;
    r.bone('body', '', 0, 0.42, 0).as('scale').ball(0, 0.04, -0.06, 0.4, 0.31, 0.42, '#b02c5c', '#5a2140', 12, 8).as('scale').ball(0, 0.1, -0.12, 0.415, 0.27, 0.34, '#c93a68', '#8a2448', 12, 6).as('plain').box(0, 0.32, -0.12, 0.03, 0.05, 0.5, '#6a1c38');
    for (const [x, z, h] of [[0.2, 0.04, 0.2], [0.24, -0.2, 0.22], [0.1, -0.36, 0.2]] as const) for (const m of SIDES) r.as('plain').limbTo([m * x, 0.26, z], [m * (x + 0.07), 0.3 + h, z - 0.08], 0.05, 0.005, CLAW, 5);
    r.bone('head', 'body', 0, -0.04, 0.3).as('scale').ball(0, 0, 0.04, 0.25, 0.19, 0.2, '#8f2a50', '#4a1a34', 10, 6); eyes(r, 0.1, 0.0, 0.2, 0.095, '#ff5a4a', '#4a1a30');
    for (const m of SIDES) { r.bone(`jaw${m}`, 'head', m * 0.1, -0.1, 0.17); horn(r, m, [[0, 0, 0], [0.06, -0.03, 0.12], [-0.03, -0.05, 0.22]], 0.045, '#f0c8a0'); }
    if (boss) crown(r, 0.16, 0.02, 0.18);
    for (const m of SIDES) for (let k = 0; k < 3; k++) {
      const z = 0.16 - k * 0.2, spread = [0.5, 0, -0.5][k]!;
      r.bone(`leg${k}${m}`, 'body', m * 0.3, -0.06, z).as('scale').limbTo([0, 0, 0], [m * 0.24, 0.13, spread * 0.24], 0.058, 0.05, '#6e2846', 6);
      r.bone(`shin${k}${m}`, `leg${k}${m}`, m * 0.24, 0.13, spread * 0.24).as('scale').limbTo([0, 0, 0], [m * 0.13, -0.47, spread * 0.16], 0.052, 0.012, '#50203a', 5).as('plain').limbTo([m * 0.1, -0.36, spread * 0.12], [m * 0.14, -0.49, spread * 0.17], 0.03, 0.006, CLAW, 4);
    }
    return r;
  },
  // 굴착형: 겹친 등판과 파는 발톱, 긴 주둥이.
  burrower: (boss) => {
    const r = rig(); r.girth = 0.32; r.tall = 0.7;
    r.bone('body', '', 0, 0.38, 0).as('hide').ball(0, 0, 0, 0.29, 0.25, 0.44, '#a86a3c', '#6a3c26', 11, 7);
    for (const [z, k] of [[-0.3, 0.84], [-0.13, 1], [0.05, 1.02], [0.21, 0.9]] as const) r.as('scale').ball(0, 0.04, z, 0.31 * k, 0.26 * k, 0.13, '#c48448', '#7a4a2a', 11, 6);
    spine(r, 0.24, -0.36, 5, (t) => 0.27 - (t - 0.4) ** 2 * 0.3, 0.17, CLAW);
    r.bone('head', 'body', 0, 0.02, 0.4).as('hide').ball(0, 0, 0.05, 0.18, 0.16, 0.2, '#b87644', '#7a4a2a', 9, 6).limbTo([0, -0.03, 0.14], [0, -0.07, 0.4], 0.115, 0.05, '#e0b088', 7).as('plain').box(0, -0.06, 0.4, 0.07, 0.06, 0.04, '#5a2a2a'); eyes(r, 0.1, 0.03, 0.18, 0.075, '#ffd24a', '#6a3c26');
    for (const m of SIDES) r.as('plain').limbTo([m * 0.07, -0.08, 0.28], [m * 0.09, -0.17, 0.35], 0.022, 0.004, '#fff2dc', 4);
    if (boss) crown(r, 0.12, 0.02, 0.16);
    legs(r, { wide: 0.2, long: 0.23, high: 0.34, thick: 0.075, coat: '#7a4a30', foot: '#5a3424', skin: 'hide', claws: 3, drop: 0.05 });
    return r;
  },
  // 유인형: 떠다니는 외눈과 촉수.
  attracted: () => {
    const r = rig(); r.girth = 0.35; r.tall = 1;
    r.bone('body', '', 0, 0.78, 0).as('hide').ball(0, 0, 0, 0.36, 0.33, 0.34, '#9a52e0', '#4a2a7a', 12, 8);
    for (const [x, y, z] of [[0.2, 0.22, -0.12], [-0.22, 0.17, -0.1], [0.05, 0.3, -0.1], [-0.1, 0.26, 0.08]] as const) r.as('lit').ball(x, y, z, 0.06, 0.05, 0.06, '#7fe8ff', undefined, 6, 4);
    r.bone('head', 'body', 0, 0.0, 0.2).as('plain').ball(0, 0, 0.06, 0.2, 0.2, 0.12, '#f2eaff', '#b8a4e0', 10, 6).as('lit').ball(0, 0, 0.13, 0.105, 0.13, 0.08, '#6af0ff', undefined, 8, 5).as('plain').box(0, -0.075, 0.2, 0.05, 0.15, 0.03, INK, 0.01).as('hide').limbTo([-0.2, 0.15, 0.08], [0.2, 0.15, 0.08], 0.05, 0.05, '#5a3490', 6);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2, x = Math.cos(a), z = Math.sin(a);
      r.bone(`arm${k}`, 'body', x * 0.24, -0.2, z * 0.22).as('hide').limbTo([0, 0.04, 0], [x * 0.06, -0.2, z * 0.06], 0.05, 0.036, '#4a3a86', 5);
      r.bone(`tip${k}`, `arm${k}`, x * 0.06, -0.2, z * 0.06).as('hide').limbTo([0, 0, 0], [x * 0.03, -0.17, z * 0.03], 0.036, 0.016, '#2f5a8a', 5).as('lit').ball(x * 0.03, -0.18, z * 0.03, 0.03, 0.03, 0.03, '#5ff0e8', undefined, 5, 4);
    }
    return r;
  },
  // 비행형: 깃을 겹친 큰 날개의 올빼미.
  flyer: (boss) => {
    const r = rig(); r.girth = 0.25; r.tall = 0.6;
    r.bone('body', '', 0, 0.42, 0).as('fur').ball(0, 0, 0, 0.21, 0.25, 0.24, '#3f7fa8', '#c8b89a', 10, 7);
    r.bone('head', 'body', 0, 0.22, 0.1).as('fur').ball(0, 0.04, 0, 0.18, 0.16, 0.16, '#4a8cb8', '#2f5f86', 9, 6); eyes(r, 0.085, 0.01, 0.13, 0.1, '#ffd23a', '#1f3f5c'); r.as('plain').limbTo([0, 0.03, 0.14], [0, -0.05, 0.24], 0.045, 0.006, '#f0a050', 4);
    for (const m of SIDES) horn(r, m, [[0.09, 0.14, 0], [0.15, 0.3, -0.05]], 0.05, '#28506e', 'fur');
    if (boss) crown(r, 0.15, -0.02, 0.13);
    for (const m of SIDES) {
      r.bone(`wing${m}`, 'body', m * 0.16, 0.1, 0).as('fur').box(m * 0.17, -0.02, 0, 0.36, 0.05, 0.26, '#3a76a0', 0.01); for (let k = 0; k < 3; k++) r.box(m * (0.08 + k * 0.11), -0.035, -0.22, 0.1, 0.035, 0.24, k % 2 ? '#2b5a80' : '#64aed0', 0.01);
      r.bone(`tip${m}`, `wing${m}`, m * 0.34, 0, 0).as('fur').box(m * 0.14, -0.015, 0.01, 0.3, 0.04, 0.2, '#4a8cb8', 0.01); for (let k = 0; k < 4; k++) r.box(m * (0.03 + k * 0.09), -0.03, -0.2 + k * 0.035, 0.08, 0.03, 0.28 - k * 0.04, k % 2 ? '#64aed0' : '#24506f', 0.01, m * k * -0.12);
      r.bone(`foot${m}`, 'body', m * 0.08, -0.2, 0.02).as('plain').limbTo([0, 0, 0], [0, -0.12, 0.02], 0.026, 0.02, '#d8a050', 5); for (const x of [-0.04, 0, 0.04]) r.limbTo([0, -0.12, 0.02], [x, -0.15, 0.09], 0.016, 0.005, INK, 4);
    }
    r.bone('tail', 'body', 0, -0.05, -0.2).as('fur'); for (const x of [-0.08, 0, 0.08]) r.box(x, -0.02, -0.12, 0.08, 0.03, 0.26, x ? '#2b5a80' : '#64aed0', 0.01, x * 2);
    return r;
  },
  // 중장갑: 얼굴부터 등까지 겹친 철판, 뒤에는 물컹한 약점.
  tank: (boss) => {
    const r = rig(0.047); r.girth = 0.5; r.tall = 1.1;
    r.bone('body', '', 0, 0.62, 0).as('hide').ball(0, 0, -0.32, 0.38, 0.36, 0.4, '#d0566e', '#8a3048', 11, 7); for (const [x, y, z] of [[0.2, 0.24, -0.5], [-0.15, 0.28, -0.45], [0.02, 0.12, -0.7], [-0.28, 0.02, -0.52], [0.3, 0.0, -0.45]] as const) r.as('plain').ball(x, y, z, 0.07, 0.07, 0.07, '#ffa0a8', undefined, 6, 4);
    for (const [z, k] of [[-0.12, 0.98], [0.08, 1.06], [0.28, 1]] as const) r.as('metal').ball(0, 0.02, z, 0.5 * k, 0.46 * k, 0.19, '#8d98a6', '#586272', 12, 8);
    for (const m of SIDES) for (const z of [-0.12, 0.1, 0.3]) r.as('metal').limbTo([m * 0.4, 0.2, z], [m * 0.56, 0.34, z - 0.04], 0.06, 0.01, '#c8d0da', 5);
    r.bone('head', 'body', 0, -0.04, 0.44).as('metal').ball(0, 0, 0.05, 0.31, 0.34, 0.2, '#a4b0be', '#66707f', 10, 7).box(0, -0.32, 0.18, 0.2, 0.52, 0.12, '#b8c4d0', 0.03).box(0, 0.12, 0.2, 0.44, 0.09, 0.12, '#7a8492', 0.02).as('hide').limbTo([0, -0.2, 0.22], [0, -0.42, 0.3], 0.08, 0.05, '#6a7484', 7); eyes(r, 0.17, 0.0, 0.21, 0.095, '#ff4a3a', '#4a5260');
    for (const m of SIDES) horn(r, m, [[0.2, -0.14, 0.16], [0.28, -0.2, 0.36], [0.24, -0.06, 0.54]], 0.06, '#fff0d4');
    if (boss) crown(r, 0.3, 0, 0.22);
    legs(r, { wide: 0.3, long: 0.27, high: 0.5, thick: 0.13, coat: '#5c6676', foot: '#48505e', skin: 'hide', claws: 3, drop: 0.12 });
    return r;
  },
  // 포자형: 걸어 다니는 버섯.
  spore: () => {
    const r = rig(); r.girth = 0.42; r.tall = 1.05;
    r.bone('body', '', 0, 0.2, 0).as('hide').tube(0, -0.04, 0, 0.25, 0.2, 0.5, '#c0b070', 9).as('lit').box(-0.09, 0.2, 0.2, 0.08, 0.12, 0.04, '#ffe04a').box(0.09, 0.2, 0.2, 0.08, 0.12, 0.04, '#ffe04a').as('plain').box(-0.085, 0.21, 0.215, 0.035, 0.09, 0.03, INK).box(0.085, 0.21, 0.215, 0.035, 0.09, 0.03, INK).box(0, 0.09, 0.215, 0.18, 0.06, 0.03, '#3a3020'); for (const x of [-0.05, 0.02, 0.07]) r.box(x, 0.11, 0.225, 0.03, 0.04, 0.03, '#fffbe8');
    r.bone('head', 'body', 0, 0.42, 0).as('hide').ball(0, 0.02, 0, 0.47, 0.34, 0.47, '#8fc42e', '#e8e0a0', 13, 8).as('plain').tube(0, -0.07, 0, 0.3, 0.38, 0.07, '#d8d098', 12);
    for (const [x, z, s] of [[0.2, 0.22, 0.09], [-0.24, 0.14, 0.1], [0.02, -0.02, 0.1], [0.3, -0.12, 0.08], [-0.16, -0.26, 0.09], [-0.03, 0.36, 0.07]] as const) r.as('lit').ball(x, 0.02 + 0.34 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 0.22)), z, s, s * 0.45, s, '#e8ff8a', undefined, 7, 4);
    for (const m of SIDES) { r.bone(`leg${m}`, 'body', m * 0.12, 0, 0).as('hide').limbTo([0, 0.04, 0], [0, -0.14, 0.01], 0.085, 0.075, '#9a8a54', 7).box(0, -0.2, 0.04, 0.17, 0.08, 0.22, '#7a6c40', 0.02); r.bone(`arm${m}`, 'body', m * 0.22, 0.24, 0.04).as('hide').limbTo([0, 0, 0], [m * 0.13, -0.14, 0.05], 0.05, 0.035, '#a89a60', 6); }
    return r;
  },
  // 풀뜯이: 큰 귀와 흰 배, 순한 눈.
  grazer: () => {
    const r = rig(); r.girth = 0.26; r.tall = 0.85;
    r.bone('body', '', 0, 0.52, 0).as('fur').ball(0, 0, 0, 0.24, 0.23, 0.38, '#d09a58', '#f6e8cc', 11, 7); for (const [x, z] of [[0.12, -0.1], [-0.1, -0.2], [0.06, -0.26], [-0.14, 0.02]] as const) r.as('plain').ball(x, 0.17, z, 0.04, 0.03, 0.04, '#f8e8c0', undefined, 5, 4);
    r.bone('tail', 'body', 0, 0.08, -0.35).as('fur').limbTo([0, 0, 0], [0, 0.1, -0.09], 0.06, 0.03, '#fff6e4', 6);
    r.bone('neck', 'body', 0, 0.08, 0.28).as('fur').limbTo([0, -0.06, -0.03], [0, 0.2, 0.11], 0.14, 0.095, '#cc9452', 8);
    r.bone('head', 'neck', 0, 0.23, 0.12).as('fur').ball(0, 0, 0.03, 0.13, 0.125, 0.15, '#d8a262', '#f4e2c0', 9, 6).limbTo([0, -0.03, 0.12], [0, -0.055, 0.25], 0.075, 0.055, '#f0dcb8', 7).as('plain').box(0, -0.05, 0.25, 0.06, 0.05, 0.03, '#3a2620'); for (const m of SIDES) { r.as('plain').box(m * 0.11, 0.0, 0.09, 0.035, 0.07, 0.06, INK, 0.004).box(m * 0.125, 0.035, 0.105, 0.015, 0.022, 0.02, '#ffffff'); horn(r, m, [[0.05, 0.1, 0], [0.07, 0.24, -0.02]], 0.028, '#6a4a34'); r.as('fur').limbTo([m * 0.1, 0.08, -0.03], [m * 0.22, 0.2, -0.06], 0.055, 0.012, '#b07a44', 5); }
    legs(r, { wide: 0.13, long: 0.24, high: 0.48, thick: 0.045, coat: '#8a5a34', foot: '#3a2620', skin: 'fur', back: 1.15, drop: 0.04 });
    return r;
  },
  // 갈퀴늑대: 곤두선 갈기와 노란 눈.
  beast: (boss) => {
    const r = rig(); r.girth = 0.26; r.tall = 0.85;
    r.bone('body', '', 0, 0.5, 0).as('fur').ball(0, 0.03, 0.12, 0.25, 0.25, 0.28, '#56698e', '#36405c', 10, 7).ball(0, 0.0, -0.2, 0.2, 0.2, 0.26, '#4c5d80', '#30384f', 10, 7); spine(r, 0.3, -0.36, 8, (t) => 0.27 - t * 0.09, 0.2, '#232c44', 'fur');
    r.bone('tail', 'body', 0, 0.05, -0.42).as('fur').limbTo([0, 0, 0], [0, 0.04, -0.2], 0.075, 0.1, '#3f4d6c', 7).limbTo([0, 0.04, -0.2], [0, 0.12, -0.38], 0.1, 0.01, '#28324a', 7);
    r.bone('neck', 'body', 0, 0.1, 0.32).as('fur').limbTo([0, -0.06, -0.08], [0, 0.08, 0.1], 0.19, 0.15, '#4c5d80', 8);
    r.bone('head', 'neck', 0, 0.1, 0.14).as('fur').ball(0, 0, 0, 0.17, 0.15, 0.17, '#5c7096', '#3a4662', 9, 6).limbTo([0, -0.02, 0.1], [0, -0.05, 0.31], 0.1, 0.06, '#6a7ea4', 7).as('plain').box(0, -0.02, 0.31, 0.06, 0.05, 0.04, INK); eyes(r, 0.095, 0.02, 0.13, 0.075, '#ffe04a', '#28324a');
    r.bone('jaw', 'head', 0, -0.08, 0.08).as('fur').box(0, -0.035, 0.1, 0.12, 0.04, 0.22, '#36405c', 0.01); for (const m of SIDES) { r.as('plain').limbTo([m * 0.045, 0.0, 0.19], [m * 0.045, 0.07, 0.2], 0.018, 0.004, '#fff6e4', 4); r.on('head').as('plain').limbTo([m * 0.055, -0.07, 0.24], [m * 0.055, -0.15, 0.25], 0.02, 0.004, '#fff6e4', 4); horn(r, m, [[0.1, 0.1, -0.04], [0.14, 0.27, -0.1]], 0.06, '#36405c', 'fur'); r.on('jaw'); }
    if (boss) { r.on('head'); crown(r, 0.13, -0.05, 0.13); }
    legs(r, { wide: 0.15, long: 0.25, high: 0.46, thick: 0.062, coat: '#3a4662', foot: '#28324a', skin: 'fur', claws: 3, back: 1.15, drop: 0.04 });
    return r;
  },
  // 바위등: 이끼 낀 바위를 진 거북.
  rockback: (boss) => {
    const r = rig(); r.girth = 0.42; r.tall = 0.85; const s = (n: number) => (k: number): number => (((k * 73 + n * 37) % 11) / 11 - 0.5) * 0.09;
    r.bone('body', '', 0, 0.36, 0).as('hide').ball(0, 0, 0, 0.38, 0.23, 0.5, '#96643c', '#5e3c28', 11, 6);
    r.as('stone').box(0, 0.02, -0.04, 0.78, 0.3, 0.84, '#8a8c90', 0.09, 0, s(1)).box(-0.08, 0.28, -0.08, 0.5, 0.22, 0.52, '#a0a2a6', 0.09, 0.3, s(2)).box(0.2, 0.26, 0.18, 0.26, 0.17, 0.26, '#7a7c82', 0.06, 0.8, s(3)).box(0.16, 0.26, -0.3, 0.26, 0.2, 0.24, '#94969a', 0.06, 0.4, s(4)).box(-0.3, 0.2, 0.2, 0.2, 0.16, 0.24, '#8a8c90', 0.05, 0.2, s(5));
    r.as('cloth').box(-0.1, 0.49, -0.1, 0.3, 0.03, 0.3, '#7da33c', 0.05, 0.3).box(0.22, 0.42, 0.18, 0.18, 0.03, 0.16, '#6b9034', 0.04, 0.8).box(-0.24, 0.3, 0.05, 0.16, 0.04, 0.24, '#6b9034', 0.03); for (const [x, z] of [[-0.12, -0.05], [0.2, 0.2], [-0.02, -0.18]] as const) r.as('plain').limbTo([x, 0.5, z], [x + 0.02, 0.6, z], 0.02, 0.006, '#9ac24a', 4);
    r.bone('head', 'body', 0, 0.0, 0.48).as('hide').ball(0, 0, 0.06, 0.18, 0.15, 0.2, '#a87046', '#6e4830', 9, 6).as('plain').box(0, -0.08, 0.22, 0.2, 0.05, 0.08, '#e8cca0', 0.02); eyes(r, 0.11, 0.0, 0.19, 0.07, '#ffb03a', '#5e3c28'); for (const m of SIDES) horn(r, m, [[0.1, 0.08, 0.1], [0.17, 0.17, 0.22], [0.15, 0.3, 0.26]], 0.045, '#fff0d4');
    if (boss) crown(r, 0.12, -0.02, 0.15);
    r.bone('tail', 'body', 0, -0.04, -0.46).as('hide').limbTo([0, 0, 0], [0, -0.04, -0.2], 0.09, 0.05, '#7e5434', 7).as('stone').ball(0, -0.04, -0.24, 0.09, 0.08, 0.09, '#8a8c90', undefined, 6, 4);
    legs(r, { wide: 0.29, long: 0.29, high: 0.32, thick: 0.1, coat: '#80542f', foot: '#5e3c28', skin: 'hide', claws: 3, drop: 0.04 });
    return r;
  },
  // 독꼬리: 등 위로 말아 올린 꼬리 끝의 독주머니.
  spitter: () => {
    const r = rig(); r.girth = 0.28; r.tall = 0.95;
    r.bone('body', '', 0, 0.36, 0).as('scale').ball(0, 0, 0, 0.23, 0.19, 0.38, '#7a52b0', '#c8b0e0', 11, 7); spine(r, 0.26, -0.3, 6, () => 0.18, 0.14, '#8ad03a');
    r.bone('tail', 'body', 0, 0.06, -0.34).as('scale').limbTo([0, 0, 0], [0, 0.22, -0.2], 0.12, 0.1, '#64409a', 7);
    r.bone('tail2', 'tail', 0, 0.22, -0.2).as('scale').limbTo([0, 0, 0], [0, 0.3, 0.0], 0.1, 0.075, '#583690', 7);
    r.bone('tail3', 'tail2', 0, 0.3, 0).as('scale').limbTo([0, 0, 0], [0, 0.13, 0.2], 0.075, 0.055, '#4c2e80', 7);
    r.bone('sac', 'tail3', 0, 0.13, 0.22).as('lit').ball(0, 0.02, 0.04, 0.14, 0.135, 0.15, '#a8f03a', '#5aa01e', 9, 6).as('plain').limbTo([0, -0.02, 0.15], [0, -0.1, 0.28], 0.035, 0.004, INK, 5);
    r.bone('head', 'body', 0, 0.05, 0.36).as('scale').ball(0, 0, 0.05, 0.16, 0.12, 0.17, '#8a60c4', '#5a3a90', 9, 6).limbTo([0, -0.02, 0.14], [0, -0.05, 0.32], 0.095, 0.05, '#7a52b0', 7); eyes(r, 0.1, 0.0, 0.14, 0.075, '#c8ff4a', '#3a2466'); for (const m of SIDES) horn(r, m, [[0.08, 0.08, -0.02], [0.13, 0.17, -0.12]], 0.035, '#8ad03a');
    legs(r, { wide: 0.2, long: 0.23, high: 0.34, thick: 0.05, coat: '#5a3a90', foot: '#3a2466', skin: 'scale', claws: 3, drop: 0.04 });
    return r;
  },
  // 불갈기: 타오르는 갈기와 꼬리.
  firemane: (boss) => {
    const r = rig(); r.girth = 0.28; r.tall = 1;
    r.bone('body', '', 0, 0.58, 0).as('fur').ball(0, 0, 0.1, 0.24, 0.25, 0.3, '#8a3426', '#4a1c1a', 10, 7).ball(0, 0, -0.2, 0.21, 0.22, 0.26, '#7a2c22', '#421818', 10, 7); for (const m of SIDES) for (const z of [-0.2, -0.02, 0.16]) r.as('lit').box(m * 0.225, -0.02, z, 0.03, 0.05, 0.13, '#ff9a3a', 0, 0.2);
    r.bone('tail', 'body', 0, 0.1, -0.42).as('lit').limbTo([0, 0, 0], [0, 0.16, -0.16], 0.075, 0.09, '#ff7a2a', 6).limbTo([0, 0.16, -0.16], [0, 0.42, -0.24], 0.09, 0.006, '#ffd24a', 6);
    r.bone('neck', 'body', 0, 0.12, 0.3).as('fur').limbTo([0, -0.08, -0.08], [0, 0.2, 0.12], 0.18, 0.13, '#8a3426', 8);
    r.bone('mane', 'neck', 0, 0.05, -0.02).as('lit'); for (const [y, z, h, t] of [[-0.02, -0.16, 0.26, '#ff6a1e'], [0.07, -0.12, 0.32, '#ff9a2a'], [0.15, -0.06, 0.36, '#ffc23a'], [0.22, 0.02, 0.34, '#ff9a2a'], [0.26, 0.1, 0.26, '#ffe06a']] as const) for (const m of [-1, 0, 1]) r.limbTo([m * 0.06, y, z], [m * 0.13, y + h * (m ? 0.8 : 1), z - 0.12], 0.075, 0.005, t, 5);
    r.bone('head', 'neck', 0, 0.22, 0.14).as('fur').ball(0, 0, 0.02, 0.14, 0.14, 0.16, '#963c2a', '#5a2420', 9, 6).limbTo([0, -0.02, 0.12], [0, -0.08, 0.32], 0.095, 0.065, '#6a2a22', 7); eyes(r, 0.09, 0.0, 0.13, 0.075, '#ffe86a', '#3a1412'); for (const m of SIDES) { horn(r, m, [[0.07, 0.11, -0.02], [0.1, 0.25, -0.05]], 0.04, '#5a2420', 'fur'); r.as('lit').box(m * 0.04, -0.09, 0.33, 0.03, 0.03, 0.02, '#ffb03a'); }
    if (boss) crown(r, 0.13, -0.02, 0.12);
    legs(r, { wide: 0.15, long: 0.24, high: 0.54, thick: 0.058, coat: '#5a2420', foot: '#ff8a2a', skin: 'fur', back: 1.15, drop: 0.05 });
    return r;
  },
  // 동굴곰: 넓은 어깨와 흰 발톱, 푸르게 빛나는 눈.
  cavebear: (boss) => {
    const r = rig(0.047); r.girth = 0.48; r.tall = 1.25;
    r.bone('body', '', 0, 0.68, 0).as('fur').ball(0, 0.08, 0.2, 0.44, 0.42, 0.42, '#5a4c70', '#3a3050', 12, 8).ball(0, 0, -0.26, 0.4, 0.38, 0.44, '#50435f', '#332a46', 12, 8); spine(r, 0.42, -0.5, 7, (t) => 0.47 - t * 0.14, 0.26, '#2c243e', 'fur'); for (const [x, z] of [[0.3, 0.25], [0.24, 0.16], [0.34, 0.34]] as const) r.as('plain').limbTo([x, 0.32, z], [x + 0.08, 0.1, z - 0.04], 0.018, 0.01, '#c8a0a8', 4);
    r.bone('tail', 'body', 0, 0.06, -0.66).as('fur').ball(0, 0, 0, 0.09, 0.09, 0.1, '#3a3050', undefined, 7, 5);
    r.bone('head', 'body', 0, 0.04, 0.58).as('fur').ball(0, 0, 0.04, 0.27, 0.25, 0.24, '#64557c', '#453a5c', 11, 7).limbTo([0, -0.06, 0.18], [0, -0.1, 0.4], 0.16, 0.12, '#b09a98', 8).as('plain').box(0, -0.05, 0.4, 0.12, 0.08, 0.05, INK, 0.01); eyes(r, 0.14, 0.02, 0.23, 0.095, '#8fe4ff', '#2c243e'); for (const m of SIDES) r.as('fur').ball(m * 0.2, 0.2, -0.02, 0.08, 0.09, 0.05, '#453a5c', undefined, 7, 5);
    r.bone('jaw', 'head', 0, -0.15, 0.16).as('fur').box(0, -0.06, 0.12, 0.2, 0.07, 0.24, '#8a7478', 0.02); for (const m of SIDES) { r.as('plain').limbTo([m * 0.08, 0, 0.21], [m * 0.08, 0.09, 0.22], 0.025, 0.005, '#fff6e4', 4); r.on('head').as('plain').limbTo([m * 0.09, -0.17, 0.34], [m * 0.09, -0.29, 0.35], 0.03, 0.005, '#fff6e4', 4); r.on('jaw'); }
    if (boss) { r.on('head'); crown(r, 0.24, -0.02, 0.2); }
    legs(r, { wide: 0.27, long: 0.32, high: 0.56, thick: 0.125, coat: '#453a5c', foot: '#332a46', skin: 'fur', claws: 4, drop: 0.12 });
    return r;
  },
  // 서리뿔: 얼음 뿔과 흰 앞가슴 털.
  frosthorn: (boss) => {
    const r = rig(); r.girth = 0.38; r.tall = 1.4;
    r.bone('body', '', 0, 0.76, 0).as('fur').ball(0, 0, 0.04, 0.33, 0.32, 0.5, '#a8c4d8', '#7f9fb8', 12, 8).ball(0, 0.02, 0.3, 0.34, 0.36, 0.26, '#f4f8fb', '#dce8f0', 11, 7).as('plain').ball(0, 0.22, -0.15, 0.22, 0.12, 0.3, '#ffffff', undefined, 9, 5);
    for (let k = 0; k < 5; k++) r.as('fur').limbTo([(k - 2) * 0.1, -0.1, 0.42], [(k - 2) * 0.09, -0.36, 0.44], 0.09, 0.01, '#ffffff', 5);
    r.bone('tail', 'body', 0, 0.12, -0.46).as('fur').limbTo([0, 0, 0], [0, -0.06, -0.14], 0.08, 0.02, '#ffffff', 6);
    r.bone('neck', 'body', 0, 0.14, 0.4).as('fur').limbTo([0, -0.1, -0.08], [0, 0.22, 0.14], 0.23, 0.16, '#eaf2f8', 9);
    r.bone('head', 'neck', 0, 0.26, 0.16).as('fur').ball(0, 0, 0.02, 0.17, 0.16, 0.19, '#b8d0e0', '#93b0c6', 9, 6).limbTo([0, -0.03, 0.14], [0, -0.1, 0.36], 0.115, 0.08, '#cfe0ec', 7).as('plain').box(0, -0.08, 0.37, 0.09, 0.06, 0.04, '#2c4256'); eyes(r, 0.12, 0.0, 0.13, 0.08, '#e8fbff', '#5f7f98', '#2f6a9a');
    for (const m of SIDES) { r.as('fur').limbTo([m * 0.14, 0.04, -0.06], [m * 0.28, 0.06, -0.12], 0.05, 0.012, '#93b0c6', 5); horn(r, m, [[0.08, 0.13, 0], [0.2, 0.36, -0.06], [0.3, 0.62, 0.02], [0.24, 0.84, 0.1]], 0.062, '#7fdcff', 'lit'); horn(r, m, [[0.2, 0.36, -0.06], [0.38, 0.46, 0.06], [0.42, 0.62, 0.12]], 0.042, '#b8f0ff', 'lit'); horn(r, m, [[0.28, 0.56, 0], [0.42, 0.74, -0.08]], 0.036, '#d8f8ff', 'lit'); horn(r, m, [[0.13, 0.24, -0.02], [0.13, 0.36, 0.14]], 0.036, '#b8f0ff', 'lit'); }
    if (boss) crown(r, 0.12, 0.06, 0.12);
    legs(r, { wide: 0.19, long: 0.32, high: 0.68, thick: 0.075, coat: '#93b0c6', foot: '#2f4a60', skin: 'fur', back: 1.15, drop: 0.08 });
    return r;
  },
  // 용암아귀: 갈라진 등에서 불이 새고, 큰 입이 벌어진다.
  magmaw: (boss) => {
    const r = rig(0.047); r.girth = 0.5; r.tall = 1.05;
    r.bone('body', '', 0, 0.5, 0).as('stone').ball(0, 0, -0.06, 0.48, 0.38, 0.56, '#7a4c46', '#4a2c2e', 13, 8);
    for (const [x, z, h] of [[0, -0.04, 0.34], [0.22, 0.08, 0.24], [-0.24, 0.02, 0.26], [0.1, -0.36, 0.24], [-0.14, -0.34, 0.2]] as const) r.as('stone').tube(x, 0.24, z, 0.13, 0.075, h * 0.6, '#5a3634', 6).as('lit').tube(x, 0.24 + h * 0.52, z, 0.066, 0.02, h * 0.55, '#ff9a2a', 6);
    for (const m of SIDES) for (const [y, z] of [[0.08, -0.3], [-0.06, -0.12], [0.1, 0.06]] as const) r.as('lit').limbTo([m * 0.45, y, z], [m * 0.44, y - 0.09, z + 0.15], 0.032, 0.02, '#ff7a1e', 4);
    r.bone('head', 'body', 0, 0.06, 0.36).as('stone').ball(0, 0.02, 0.06, 0.41, 0.23, 0.32, '#8a564c', '#5a3634', 12, 7); for (const m of SIDES) r.ball(m * 0.2, 0.22, 0.12, 0.1, 0.1, 0.1, '#7a4c46', undefined, 8, 5); eyes(r, 0.2, 0.18, 0.2, 0.1, '#ffe86a', '#4a2c2e');
    r.as('lit').box(0, -0.12, 0.22, 0.6, 0.07, 0.24, '#ffb02e', 0.02); for (let k = 0; k < 6; k++) r.as('plain').limbTo([(k - 2.5) * 0.105, -0.05, 0.35], [(k - 2.5) * 0.105, -0.14, 0.36], 0.036, 0.006, '#fff0c8', 4);
    r.bone('jaw', 'head', 0, -0.14, 0).as('stone').box(0, -0.13, 0.16, 0.74, 0.15, 0.44, '#6a403c', 0.03); for (let k = 0; k < 5; k++) r.as('plain').limbTo([(k - 2) * 0.13, 0.0, 0.35], [(k - 2) * 0.13, 0.1, 0.36], 0.036, 0.006, '#fff0c8', 4);
    if (boss) { r.on('head'); crown(r, 0.26, -0.04, 0.24); }
    legs(r, { wide: 0.34, long: 0.3, high: 0.4, thick: 0.12, coat: '#5e3a38', foot: '#4a2c2e', skin: 'stone', claws: 4, drop: 0.1 });
    return r;
  },
  // 땅속으로 다니는 자리: 밀려 올라온 흙더미.
  mound: () => {
    const r = rig(); r.girth = 0.1; r.tall = 0.3;
    r.bone('body', '', 0, 0, 0).as('earth').ball(0, 0, 0, 0.42, 0.17, 0.4, '#8a6038', '#6a4628', 11, 6);
    for (let k = 0; k < 7; k++) { const a = k * 0.9, d = 0.2 + (k % 3) * 0.1; r.bone(`clod${k}`, 'body', Math.cos(a) * d, 0.08, Math.sin(a) * d).as('earth').box(0, 0, 0, 0.13 + (k % 2) * 0.05, 0.11, 0.13, k % 2 ? '#a5764a' : '#7a5230', 0.025, a); }
    return r;
  },
  nest_small: () => nest(0.62, 1), nest_medium: () => nest(0.98, 3), nest_large: () => nest(1.35, 5),
  drone: () => {
    const r = rig(); r.tall = 0.3;
    r.bone('body', '', 0, 0, 0).as('metal').box(0, -0.08, 0, 0.3, 0.15, 0.3, '#dfe6ee', 0.03).box(0, 0.06, 0, 0.16, 0.05, 0.16, '#5d687a', 0.02).as('lit').box(0, -0.04, 0.15, 0.14, 0.06, 0.02, '#7dffa8').as('plain').limbTo([0, -0.08, 0], [0, -0.2, 0.03], 0.03, 0.015, '#e08347', 5);
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([x, z], k) => { r.on('body').as('metal').limbTo([x! * 0.1, 0, z! * 0.1], [x! * 0.25, 0.03, z! * 0.25], 0.025, 0.02, '#5d687a', 5); r.bone(`rotor${k}`, 'body', x! * 0.25, 0.06, z! * 0.25).as('plain').box(0, 0, 0, 0.26, 0.012, 0.04, '#39414e').box(0, 0, 0, 0.04, 0.012, 0.26, '#39414e'); });
    return r;
  },
  bag: () => {
    const r = rig(); r.tall = 0.5;
    r.bone('body', '', 0, 0, 0).as('cloth').ball(0, 0.18, 0, 0.24, 0.2, 0.2, '#b98a4a', '#8a6030', 10, 7).tube(0, 0.32, 0, 0.09, 0.16, 0.12, '#d0a060', 9).as('hide').tube(0, 0.315, 0, 0.105, 0.105, 0.04, '#7a4a2c', 9).as('plain').box(0, 0.13, 0.19, 0.12, 0.1, 0.03, '#ffd76a', 0.01).as('hide').limbTo([-0.18, 0.02, 0.1], [-0.2, 0.3, 0.06], 0.02, 0.02, '#7a4a2c', 5);
    return r;
  },
};

/** 둥지: 숨 쉬는 살덩이와 빛나는 알집, 땅을 움켜쥔 뿌리. */
function nest(size: number, pods: number): Rig {
  const r = rig(0.055); r.tall = size;
  r.bone('body', '', 0, 0, 0).as('hide').ball(0, size * 0.42, 0, size * 0.56, size * 0.52, size * 0.54, '#94305a', '#4a1a34', 14, 9).ball(size * 0.22, size * 0.22, size * 0.16, size * 0.36, size * 0.3, size * 0.36, '#7e284e', '#431830', 11, 7).ball(-size * 0.26, size * 0.2, -size * 0.05, size * 0.34, size * 0.32, size * 0.38, '#862a52', '#431830', 11, 7);
  for (let k = 0; k < 6 + pods; k++) { const a = k * 2.4, y = 0.55 + (k % 3) * 0.12, d = 0.42 * Math.sqrt(Math.max(0.1, 1.15 - y)); r.as('plain').limbTo([Math.cos(a) * d * size, y * size, Math.sin(a) * d * size], [Math.cos(a) * (d + 0.12) * size, (y + 0.2) * size, Math.sin(a) * (d + 0.12) * size], size * 0.055, 0.006, '#f0c8a0', 5); }
  r.bone('heart', 'body', 0, size * 0.52, size * 0.42).as('hide').ball(0, 0, -size * 0.02, size * 0.2, size * 0.2, size * 0.14, '#5a1c3c', undefined, 10, 6).as('lit').ball(0, 0, size * 0.03, size * 0.145, size * 0.15, size * 0.13, '#ff4ad0', '#b01e94', 9, 6);
  for (let k = 0; k < pods; k++) { const a = 0.35 + k * 1.25 + (k > 1 ? 0.5 : 0), y = size * (0.24 + (k % 2) * 0.32); r.bone(`pod${k}`, 'body', Math.sin(a) * size * 0.5, y, Math.cos(a) * size * 0.48).as('lit').ball(0, 0, 0, size * 0.1, size * 0.11, size * 0.1, '#ff9ab0', '#e0506e', 8, 5); }
  for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2 + 0.3, x = Math.cos(a), z = Math.sin(a), s = size; r.bone(`root${k}`, 'body', x * s * 0.42, s * 0.16, z * s * 0.42).as('hide').limbTo([0, 0, 0], [x * s * 0.24, s * 0.08, z * s * 0.24], s * 0.1, s * 0.075, '#7a2448', 7).limbTo([x * s * 0.24, s * 0.08, z * s * 0.24], [x * s * 0.42, -s * 0.16, z * s * 0.42], s * 0.075, s * 0.02, '#5a1a38', 7); }
  return r;
}

const bone = (b: Bones, name: string): THREE.Bone | undefined => b[name];
/** 네 발 걸음: 대각선의 두 발이 함께 나간다. */
function trot(b: Bones, s: Stance): void {
  const m = s.moving, w = s.walk;
  for (const [name, side, f] of LEGS) {
    const p = w + (side * f > 0 ? 0 : Math.PI);
    b[`hip${name}`]!.rotation.x = -Math.sin(p) * 0.6 * m - (f > 0 ? s.lunge * 0.9 : -s.lunge * 0.5); b[`knee${name}`]!.rotation.x = Math.max(0, Math.cos(p)) * 0.8 * m * (f > 0 ? 1 : -1) * -1;
  }
  const body = b.body!, head = b.head!, breath = Math.sin(s.time * 2.2 + s.seed);
  body.rotation.x = Math.sin(w * 2) * 0.03 * m - s.lunge * 0.25 + s.hit * 0.2; body.rotation.z = Math.sin(w) * 0.05 * m; body.position.y += Math.abs(Math.sin(w)) * 0.03 * m; body.scale.y = 1 + breath * 0.015;
  head.rotation.x = -Math.sin(w * 2) * 0.06 * m + breath * 0.03 + s.lunge * 0.35 - s.ready * 0.2;
  const neck = bone(b, 'neck'); if (neck) neck.rotation.x = s.lunge * 0.5 + (s.angry ? 0.18 : 0) + breath * 0.02;
  const tail = bone(b, 'tail'); if (tail) { tail.rotation.y = Math.sin(s.time * (3 + m * 5) + s.seed) * (0.25 + 0.2 * m); }
  const jaw = bone(b, 'jaw'); if (jaw) jaw.rotation.x = Math.max(s.lunge * 0.75, s.ready * 0.55, s.angry ? 0.12 + breath * 0.05 : 0);
}

const POSES: Partial<Record<BeastKey, Beast['pose']>> = {
  charger: (b, s) => {
    const m = s.moving, breath = Math.sin(s.time * 3 + s.seed);
    b.body!.position.y += breath * 0.012 + Math.abs(Math.sin(s.walk)) * 0.04 * m; b.body!.rotation.set(Math.sin(s.walk * 2) * 0.04 * m - s.lunge * 0.35 + s.hit * 0.25, 0, Math.sin(s.walk) * 0.06 * m); b.head!.rotation.x = s.lunge * 0.4;
    for (const n of SIDES) { b[`jaw${n}`]!.rotation.y = n * (0.12 + Math.sin(s.time * 6 + s.seed) * 0.1 + s.lunge * 0.55); for (let k = 0; k < 3; k++) { const p = s.walk + (k % 2 ? 0 : Math.PI) + (n > 0 ? Math.PI : 0); b[`leg${k}${n}`]!.rotation.set(0, Math.sin(p) * 0.4 * m * -n, Math.max(0, Math.cos(p)) * 0.4 * m * n); b[`shin${k}${n}`]!.rotation.z = Math.max(0, Math.cos(p)) * -0.25 * m * n; } }
  },
  attracted: (b, s) => {
    b.body!.position.y += Math.sin(s.time * 2 + s.seed) * 0.06; b.body!.rotation.x = 0.18 * s.moving - s.lunge * 0.3; b.head!.rotation.set(Math.sin(s.time * 0.9 + s.seed) * 0.12, Math.sin(s.time * 0.7 + s.seed) * 0.2, 0); b.head!.scale.setScalar(1 + s.lunge * 0.25);
    for (let k = 0; k < 8; k++) { const w = Math.sin(s.time * 3.4 + k * 1.3 + s.seed) * 0.28, a = (k / 8) * Math.PI * 2 + 0.2; b[`arm${k}`]!.rotation.set(w * Math.cos(a) + 0.4 * s.moving - s.lunge * 0.8, 0, -w * Math.sin(a)); b[`tip${k}`]!.rotation.set(w * 1.4 + 0.3 * s.moving, 0, w); }
  },
  flyer: (b, s) => {
    const beat = Math.sin(s.time * 11 + s.seed); b.body!.position.y -= beat * 0.04; b.body!.rotation.x = 0.25 * s.moving + s.lunge * 0.6; b.head!.rotation.x = -0.25 * s.moving; b.tail!.rotation.x = 0.1 + beat * 0.1;
    for (const m of SIDES) { b[`wing${m}`]!.rotation.z = m * (beat * 0.6 + 0.12 + s.lunge * 0.5); b[`tip${m}`]!.rotation.z = m * (Math.sin(s.time * 11 + s.seed - 0.9) * 0.55); b[`foot${m}`]!.rotation.x = 0.5 - s.lunge * 1.4; }
  },
  spore: (b, s) => {
    const m = s.moving, w = Math.sin(s.walk); b.body!.rotation.set(-s.lunge * 0.3, 0, w * 0.1 * m); b.body!.position.y += Math.abs(w) * 0.04 * m; b.head!.scale.set(1 + Math.sin(s.time * 2 + s.seed) * 0.025 + s.lunge * 0.12, 1 - Math.sin(s.time * 2 + s.seed) * 0.03 - s.lunge * 0.2, 1 + Math.sin(s.time * 2 + s.seed) * 0.025 + s.lunge * 0.12); b.head!.rotation.z = -w * 0.06 * m;
    for (const n of SIDES) { b[`leg${n}`]!.rotation.x = w * n * 0.7 * m; b[`arm${n}`]!.rotation.x = -w * n * 0.6 * m - s.lunge * 1.2; }
  },
  spitter: (b, s) => {
    trot(b, s); const sway = Math.sin(s.time * 1.8 + s.seed); b.tail!.rotation.set(-s.ready * 0.3 + s.lunge * 0.5, 0, sway * 0.1); b.tail2!.rotation.set(s.lunge * 0.5 - s.ready * 0.25, 0, sway * 0.14); b.tail3!.rotation.x = s.lunge * 0.5 + sway * 0.06; b.sac!.scale.setScalar(1 + Math.sin(s.time * 3) * 0.05 + s.ready * 0.35);
  },
  firemane: (b, s) => { trot(b, s); b.mane!.scale.set(1, 1 + Math.sin(s.time * 13 + s.seed) * 0.12 + s.ready * 0.35 + (s.angry ? 0.12 : 0), 1); b.mane!.rotation.x = -0.25 * s.moving + Math.sin(s.time * 9) * 0.05; b.tail!.scale.y = 1 + Math.sin(s.time * 11 + 1) * 0.14; },
  mound: (b, s) => { b.body!.scale.set(1 + Math.sin(s.time * 9) * 0.03, 1 + Math.sin(s.time * 7 + s.seed) * 0.1, 1); for (let k = 0; k < 7; k++) { b[`clod${k}`]!.position.y += Math.max(0, Math.sin(s.time * 9 + k * 1.9)) * 0.1; b[`clod${k}`]!.rotation.y = s.time * 2 + k; } },
  nest_small: (b, s) => beat(b, s), nest_medium: (b, s) => beat(b, s), nest_large: (b, s) => beat(b, s),
  drone: (b, s) => { b.body!.rotation.z = Math.sin(s.time * 2) * 0.08; for (let k = 0; k < 4; k++) b[`rotor${k}`]!.rotation.y = s.time * 40 * (k % 2 ? 1 : -1); },
  bag: (b, s) => { b.body!.rotation.y = s.time * 0.6; },
};
function beat(b: Bones, s: Stance): void {
  const pulse = Math.max(0, Math.sin(s.time * 2.6 + s.seed)) ** 3; b.heart!.scale.setScalar(1 + pulse * 0.16);
  for (let k = 0; b[`pod${k}`]; k++) b[`pod${k}`]!.scale.setScalar(1 + Math.max(0, Math.sin(s.time * 2.6 + k)) * 0.14);
  for (let k = 0; k < 7; k++) b[`root${k}`]!.rotation.set(Math.sin(s.time * 1.1 + k) * 0.06, Math.sin(s.time * 0.9 + k * 2) * 0.08, 0);
}

const made = new Map<string, Rig>();
/** 한 종류의 몸은 한 번만 만들어 함께 쓴다. */
export function beastRig(key: BeastKey, boss = false): Rig {
  const name = `${key}${boss}`; let r = made.get(name);
  if (!r) { grain = boss ? 0.72 : 1; made.set(name, r = RIGS[key](boss)); grain = 1; }
  return r;
}
/** 처음 만나는 순간 끊기지 않게 한가할 때 하나씩 미리 만든다. */
export function warmBeasts(): void {
  const kinds = Object.keys(RIGS) as BeastKey[], todo = [...kinds.map((key) => [key, false] as const), ...kinds.filter((key) => !key.startsWith('nest') && !['mound', 'drone', 'bag', 'grazer'].includes(key)).map((key) => [key, true] as const)];
  const next = (): void => { const one = todo.shift(); if (one) { void beastRig(one[0], one[1]).geometry; setTimeout(next, 400); } };
  setTimeout(next, 3000);
}
export const poseBeast = (key: BeastKey): ((b: Bones, s: Stance) => void) => POSES[key] ?? trot;
