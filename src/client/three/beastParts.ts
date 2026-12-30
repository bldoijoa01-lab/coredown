import { Rig } from './rig';
import type { Skin } from './skins';

/** 적과 동물의 몸에 함께 쓰는 부분. */
export const SIDES = [-1, 1] as const, LEGS = [['FR', -1, 1], ['FL', 1, 1], ['BR', -1, -1], ['BL', 1, -1]] as const;
export const CLAW = '#f0dcc0', INK = '#241824';

/** 흰자에 또렷한 눈동자, 성난 눈꺼풀. 스스로 빛난다. */
export function eyes(r: Rig, x: number, y: number, z: number, size: number, tone: string, lid: string, pupil = INK): void {
  for (const m of SIDES) {
    r.as('lit').box(m * x, y, z, size, size, size * 0.5, tone, 0.004, -m * 0.35);
    r.as('plain').box(m * x * 0.96, y + size * 0.14, z + size * 0.17, size * 0.4, size * 0.62, size * 0.34, pupil, 0, -m * 0.35).box(m * x, y + size * 0.82, z + size * 0.04, size * 1.35, size * 0.32, size * 0.72, lid, 0.005, -m * 0.35);
  }
}
export const horn = (r: Rig, m: number, points: readonly (readonly [number, number, number])[], thick: number, tone: string, skin: Skin = 'plain'): void => {
  r.as(skin); for (let k = 0; k + 1 < points.length; k++) { const [a, b] = [points[k]!, points[k + 1]!], t = (n: number): number => thick * (1 - n / (points.length - 1) * 0.92); r.limbTo([a[0] * m, a[1], a[2]], [b[0] * m, b[1], b[2]], t(k), t(k + 1), tone, 5); }
};
/** 등줄기를 따라 난 가시. */
export const spine = (r: Rig, from: number, to: number, count: number, top: (t: number) => number, high: number, tone: string, skin: Skin = 'plain'): void => {
  for (let k = 0; k < count; k++) { const t = k / (count - 1), z = from + (to - from) * t, y = top(t), h = high * (0.65 + 0.5 * Math.sin(t * Math.PI)); r.as(skin).limbTo([0, y - 0.05, z], [0, y + h, z - h * 0.5], h * 0.3, 0.005, tone, 4); }
};
/** 보스는 뿔 왕관과 어깨 가시를 두른다. */
export const crown = (r: Rig, y: number, z: number, wide: number): void => {
  for (let k = 0; k < 5; k++) { const a = (k / 4 - 0.5) * 2.4; r.as('metal').limbTo([Math.sin(a) * wide, y, z + Math.cos(a) * wide * 0.4], [Math.sin(a) * wide * 1.45, y + 0.2 + (k % 2 ? 0 : 0.07), z + Math.cos(a) * wide * 0.4 - 0.08], 0.045, 0.006, '#ffcf5a', 4); }
};

/** 도트로 쌓는 몸. 가시와 발톱은 끝까지 한 도트로 이어진다. 덩치가 크면 도트도 조금 크다. */
export const rig = (dot = 0.04): Rig => { const r = new Rig(); r.dot = dot * grain; r.slim = r.dot * 0.85; return r; };
/** 크게 그리는 보스는 도트를 잘게 쪼개 둘레와 굵기를 맞춘다. */
let grain = 1;
export const setGrain = (size: number): void => { grain = size; };
