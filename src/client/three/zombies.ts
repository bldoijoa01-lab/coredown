import { CLAW, SIDES, crown, horn, rig } from './beastParts';
import type { Stance } from './cast';
import type { Bones, Rig } from './rig';

/** 밤마다 오는 것들. 사람의 몸에 둥지의 혹이 돋았다. 피나 상처는 그리지 않는다. */
export type ZombieKey = 'charger' | 'charger2' | 'charger3' | 'burrower' | 'attracted' | 'tank' | 'spore';

const EYE = '#e6ff5a', POD = '#ff5ac8', POD_LOW = '#a02a84', DARK = '#1c1a20', TOOTH = '#e8dfc0';
interface Look {
  readonly skin: string; readonly low: string; readonly coat: string; readonly coatLow: string; readonly pants: string; readonly pantsLow: string;
  readonly hair?: string;
  /** 몸통과 팔다리의 굵기. */ readonly bulk?: number;
  /** 소매가 뜯겨 나간 팔. */ readonly bare?: 1 | -1;
  /** 머리는 따로 그린다. */ readonly faceless?: boolean;
}

/** 달리는 좀비는 한 마리씩 다른 차림이다. */
export const zombieLook = <K extends string>(kind: K, id: number, boss = false): K | ZombieKey => (kind === 'charger' && !boss ? (['charger', 'charger2', 'charger3'] as const)[Math.abs(id) % 3]! : kind);

/** 사람과 같은 마디의 몸. 발바닥이 0이고 키는 1.35칸쯤이다. */
function corpse(r: Rig, l: Look): void {
  const k = l.bulk ?? 1, bare = l.bare ?? 1, leg = 0.09 * Math.sqrt(k);
  r.girth = 0.3 * k; r.tall = 1.4;
  r.bone('hips', '', 0, 0.56, 0).as('cloth').box(0, -0.09, 0, 0.33 * k, 0.16, 0.22 * k, l.pants, 0.01).as('hide').box(0, 0.03, 0, 0.35 * k, 0.06, 0.24 * k, '#4a3626');
  for (const m of SIDES) {
    const side = m < 0 ? 'R' : 'L', torn = m === bare;
    r.bone(`thigh${side}`, 'hips', m * 0.1 * k, -0.04, 0).as('cloth').limbTo([0, 0.02, 0], [0, -0.25, 0], leg, leg * 0.88, l.pants, 7);
    // 한쪽은 바짓단이 뜯겨 맨다리와 맨발이다.
    r.bone(`shin${side}`, `thigh${side}`, 0, -0.24, 0);
    if (torn) r.as('cloth').box(0, -0.08, 0, leg * 2, 0.1, leg * 2, l.pantsLow, 0.02, 0.3).as('plain').limbTo([0, -0.02, 0], [0, -0.23, 0], leg * 0.66, leg * 0.52, l.skin, 7).box(0, -0.28, 0.04, leg * 1.3, 0.07, leg * 2.3, l.low, 0.01);
    else r.as('cloth').limbTo([0, 0.01, 0], [0, -0.14, 0], leg * 0.86, leg * 0.8, l.pantsLow, 7).as('hide').box(0, -0.28, 0.0, leg * 1.6, 0.17, leg * 1.7, '#3f342e', 0.006).box(0, -0.28, 0.05, leg * 1.6, 0.08, leg * 2.5, '#3f342e', 0.012);
  }
  r.bone('chest', 'hips', 0, 0.08, 0).as('cloth').box(0, 0, 0, 0.33 * k, 0.2, 0.2 * k, l.coatLow).box(0, 0.17, 0, 0.42 * k, 0.21, 0.24 * k, l.coat, 0.03);
  // 뜯어진 옷 사이로 보이는 살과 너덜거리는 옷자락, 바랜 개척단 띠.
  r.as('plain').box(-bare * 0.07 * k, 0.05, 0.1 * k + 0.012, 0.13 * k, 0.13, 0.03, l.skin).box(-bare * 0.05 * k, 0.11, 0.1 * k + 0.02, 0.1 * k, 0.022, 0.03, l.low).box(-bare * 0.05 * k, 0.065, 0.1 * k + 0.02, 0.1 * k, 0.022, 0.03, l.low);
  r.as('cloth').box(bare * 0.12 * k, -0.12, 0.09 * k, 0.09, 0.15, 0.03, l.coat).box(-bare * 0.13 * k, -0.15, -0.09 * k, 0.1, 0.18, 0.03, l.coatLow).box(bare * 0.1 * k, 0.24, 0.12 * k + 0.012, 0.13 * k, 0.05, 0.03, '#d8c8a0');
  r.as('plain').box(0, 0.36, 0.02, 0.12, 0.07, 0.12, l.low);
  r.bone('head', 'chest', 0, 0.42, 0.03);
  if (!l.faceless) face(r, l); else r.as('plain').ball(0, 0.12, 0, 0.13, 0.15, 0.13, l.skin, l.low, 10, 7);
  if (!l.faceless) r.bone('jaw', 'head', 0, 0.065, 0.05).as('plain').box(0, -0.05, 0.06, 0.15, 0.05, 0.12, l.low, 0.01).box(-0.03, 0, 0.115, 0.03, 0.03, 0.02, TOOTH).box(0.045, 0, 0.115, 0.03, 0.03, 0.02, TOOTH);
  for (const m of SIDES) {
    const side = m < 0 ? 'R' : 'L', torn = m === bare, arm = 0.07 * Math.sqrt(k);
    r.bone(`arm${side}`, 'chest', m * 0.25 * k, 0.32, 0);
    if (torn) r.as('cloth').box(0, -0.06, 0, arm * 2.3, 0.12, arm * 2.3, l.coat, 0.02).as('plain').limbTo([0, -0.02, 0], [0, -0.2, 0], arm * 0.8, arm * 0.68, l.skin, 7);
    else r.as('cloth').limbTo([0, 0.04, 0], [0, -0.2, 0], arm * 1.12, arm, l.coat, 7);
    r.bone(`fore${side}`, `arm${side}`, 0, -0.2, 0);
    if (!torn) r.as('cloth').limbTo([0, 0.01, 0], [0, -0.1, 0], arm, arm * 0.95, l.coatLow, 7);
    r.as('plain').limbTo([0, 0.01, 0], [0, -0.2, 0], arm * 0.72, arm * 0.6, l.skin, 7);
    // 길어진 손가락.
    r.bone(`hand${side}`, `fore${side}`, 0, -0.22, 0).as('plain').box(0, -0.05, 0, arm * 1.3, 0.09, arm * 1.1, l.low, 0.01);
    for (const x of [-0.034, 0, 0.034]) r.limbTo([x * k, -0.04, 0.01], [x * 1.3 * k, -0.13, 0.035], 0.015, 0.008, l.low, 4);
  }
}
/** 움푹한 눈자위에 빛나는 눈, 벌어진 입, 듬성한 머리카락. */
function face(r: Rig, l: Look): void {
  r.as('plain').ball(0, 0.17, 0, 0.165, 0.185, 0.17, l.skin, l.low, 12, 8).box(0, 0.045, 0.125, 0.12, 0.06, 0.05, DARK, 0.005).box(0, 0.125, 0.16, 0.04, 0.05, 0.03, l.low);
  for (const m of SIDES) r.box(m * 0.075, 0.14, 0.135, 0.085, 0.085, 0.04, DARK).box(m * 0.165, 0.12, 0, 0.03, 0.08, 0.06, l.low).as('lit').box(m * 0.075, 0.155, 0.158, 0.05, 0.05, 0.03, EYE).as('plain');
  if (l.hair) { r.as('fur').ball(-0.02, 0.24, -0.05, 0.175, 0.13, 0.15, l.hair, undefined, 10, 6).limbTo([0.08, 0.31, 0.06], [0.14, 0.2, 0.14], 0.04, 0.012, l.hair, 5).limbTo([-0.1, 0.18, -0.13], [-0.13, 0.02, -0.17], 0.045, 0.012, l.hair, 5).limbTo([0.07, 0.18, -0.14], [0.09, 0.04, -0.18], 0.045, 0.012, l.hair, 5); }
}
/** 어깨와 등에 돋은 둥지의 혹. 밤에는 이것과 눈만 보인다. */
function pods(r: Rig, at: readonly (readonly [number, number, number, number])[]): void {
  r.on('chest'); for (const [x, y, z, s] of at) r.as('hide').ball(x, y - s * 0.35, z, s * 1.25, s * 0.8, s * 1.25, '#6a2448', undefined, 8, 5).as('lit').ball(x, y, z, s, s, s, POD, POD_LOW, 7, 5);
}
/** 대장과 보스: 뿔 왕관에 어깨 가시, 가슴에서 뛰는 혹. */
function lord(r: Rig, y: number, wide: number, k = 1): void {
  r.on('head'); crown(r, y, -0.02, wide);
  for (const m of SIDES) { r.on('chest'); horn(r, m, [[0.2 * k, 0.34, -0.02], [0.32 * k, 0.5, -0.05], [0.34 * k, 0.68, -0.1]], 0.06, CLAW); }
  r.on('chest').as('lit').ball(0, 0.2, 0.12 * k + 0.01, 0.075, 0.08, 0.05, POD, POD_LOW, 8, 5);
}

const RUNNERS: Record<'charger' | 'charger2' | 'charger3', Look> = {
  charger: { skin: '#9db98a', low: '#6f8c66', coat: '#c9682f', coatLow: '#9a4a24', pants: '#4a5670', pantsLow: '#384258', hair: '#3a2e2a', bare: 1 },
  charger2: { skin: '#a8b7a4', low: '#768a78', coat: '#4f7f98', coatLow: '#38607a', pants: '#6a5a44', pantsLow: '#4f4232', hair: '#8a7a5a', bare: -1 },
  charger3: { skin: '#8fae96', low: '#61806e', coat: '#b8a878', coatLow: '#8c7c56', pants: '#53483f', pantsLow: '#3d352f', bare: 1 },
};
const runner = (key: keyof typeof RUNNERS) => (boss: boolean): Rig => {
  const r = rig(); corpse(r, RUNNERS[key]);
  pods(r, key === 'charger2' ? [[-0.17, 0.37, -0.06, 0.065], [0.08, 0.3, -0.13, 0.075]] : [[0.18, 0.37, -0.04, 0.07], [-0.06, 0.28, -0.13, 0.08], [0.09, 0.12, -0.12, 0.055]]);
  if (key === 'charger3') r.on('head').as('lit').ball(0.08, 0.31, -0.05, 0.06, 0.06, 0.06, POD, POD_LOW, 7, 5);
  if (boss) lord(r, 0.3, 0.15);
  return r;
};

export const ZOMBIES: Record<ZombieKey, (boss: boolean) => Rig> = {
  // 달리는 좀비: 바랜 탐사복 차림 셋.
  charger: runner('charger'), charger2: runner('charger2'), charger3: runner('charger3'),
  // 땅굴 좀비: 광부 안전모를 쓰고 네 발로 기며 큰 손톱으로 판다.
  burrower: (boss) => {
    const r = rig(); corpse(r, { skin: '#b09a7c', low: '#7f6a52', coat: '#6b5a48', coatLow: '#4f4234', pants: '#5a4a3a', pantsLow: '#43372c', bare: 1 });
    r.on('head').as('metal').ball(0, 0.25, -0.01, 0.2, 0.14, 0.2, '#e0a83a', '#a8782a', 12, 6).box(0, 0.23, 0.13, 0.24, 0.03, 0.16, '#c08a2e', 0.01).box(0, 0.29, 0.17, 0.09, 0.09, 0.05, '#5a5048').as('lit').box(0, 0.305, 0.195, 0.06, 0.06, 0.03, '#ffe9a0');
    for (const side of ['R', 'L']) { r.on(`hand${side}`).as('plain'); for (const x of [-0.05, 0, 0.05]) r.limbTo([x, -0.06, 0], [x * 1.4, -0.24, 0.07], 0.03, 0.01, CLAW, 5); r.as('hide').box(0, -0.06, 0, 0.15, 0.1, 0.13, '#7a5a3c', 0.02); }
    pods(r, [[0, 0.3, -0.13, 0.085], [0.1, 0.14, -0.12, 0.065], [-0.11, 0.1, -0.12, 0.06]]);
    if (boss) lord(r, 0.34, 0.16);
    return r;
  },
  // 불빛 좀비: 깨진 우주복 안에 결정이 자라 파랗게 비친다. 꺼진 등불을 들고 다닌다.
  attracted: (boss) => {
    const r = rig(), ice = '#6af0ff', shell = '#d4d8dc', dim = '#9aa2ac';
    corpse(r, { skin: '#8f9cc0', low: '#66709a', coat: shell, coatLow: dim, pants: '#bcc2c8', pantsLow: dim, bare: -1 });
    r.on('head').as('metal').tube(0, -0.02, 0, 0.2, 0.2, 0.07, dim, 12).ball(0, 0.2, -0.06, 0.225, 0.22, 0.19, shell, dim, 12, 8).box(0.15, 0.32, 0.06, 0.1, 0.07, 0.12, shell, 0.02);
    r.as('lit'); for (const [x, y, z, tx, ty, tz] of [[0.05, 0.34, 0.02, 0.1, 0.52, 0.0], [-0.06, 0.34, -0.04, -0.13, 0.48, -0.06], [0.0, 0.36, -0.1, 0.02, 0.56, -0.14]] as const) r.limbTo([x, y, z], [tx, ty, tz], 0.05, 0.015, ice, 5);
    r.on('chest').as('metal').box(0, 0.02, -0.2, 0.32, 0.34, 0.16, dim, 0.03).as('lit').box(0.07, 0.2, 0.135, 0.1, 0.08, 0.03, ice).limbTo([-0.14, 0.36, -0.12], [-0.24, 0.56, -0.18], 0.05, 0.015, ice, 5).limbTo([0.1, 0.34, -0.2], [0.17, 0.54, -0.28], 0.045, 0.015, ice, 5);
    r.on('handL').as('metal').box(0, -0.14, 0.03, 0.03, 0.08, 0.03, '#4a4038').box(0, -0.18, 0.03, 0.14, 0.03, 0.14, '#4a4038').box(0, -0.35, 0.03, 0.15, 0.03, 0.15, '#4a4038').as('lit').box(0, -0.32, 0.03, 0.09, 0.14, 0.09, ice);
    if (boss) lord(r, 0.42, 0.18);
    return r;
  },
  // 중장갑 좀비: 떨어진 선체 판을 몸 앞에 두른 덩치. 등은 물컹하게 드러나 있다.
  tank: (boss) => {
    const r = rig(0.047), plate = '#94a0ae', low = '#626d7c', rust = '#a8623a';
    corpse(r, { skin: '#93a884', low: '#667a5e', coat: '#5a5f52', coatLow: '#43483f', pants: '#4a4038', pantsLow: '#352e29', bulk: 1.75, bare: -1 });
    r.girth = 0.5; r.tall = 1.45;
    r.on('chest').as('metal').box(0, -0.06, 0.26, 0.76, 0.46, 0.1, plate, 0.02).box(0, 0.14, 0.32, 0.8, 0.07, 0.05, rust).box(0, -0.22, 0.24, 0.6, 0.18, 0.1, low, 0.02);
    for (const m of SIDES) { r.box(m * 0.3, 0.3, 0.32, 0.06, 0.06, 0.04, '#d8dfe6').box(m * 0.3, 0, 0.32, 0.06, 0.06, 0.04, '#d8dfe6'); r.on(`arm${m < 0 ? 'R' : 'L'}`).as('metal').box(m * 0.03, -0.1, 0.05, 0.27, 0.22, 0.3, plate, 0.04).limbTo([m * 0.08, 0.08, 0], [m * 0.17, 0.26, 0], 0.05, 0.012, '#c8d0da', 5); r.on(`fore${m < 0 ? 'R' : 'L'}`).as('metal').box(0, -0.18, 0.05, 0.22, 0.2, 0.2, low, 0.02); r.on('chest'); }
    // 눈구멍만 뚫린 용접 가면.
    r.on('head').as('metal').box(0, 0.02, 0.15, 0.33, 0.32, 0.08, low, 0.02).box(0, 0.3, 0.05, 0.35, 0.08, 0.3, plate, 0.03).as('lit').box(-0.08, 0.16, 0.19, 0.075, 0.045, 0.03, EYE).box(0.08, 0.16, 0.19, 0.075, 0.045, 0.03, EYE).as('metal').box(0, 0.06, 0.195, 0.2, 0.025, 0.02, DARK).box(0, 0.1, 0.195, 0.2, 0.025, 0.02, DARK);
    pods(r, [[0, 0.3, -0.24, 0.14], [0.19, 0.18, -0.22, 0.11], [-0.2, 0.2, -0.22, 0.115], [0.04, 0.02, -0.22, 0.11]]);
    if (boss) { r.on('head'); crown(r, 0.36, 0, 0.19); r.on('chest'); for (const m of SIDES) horn(r, m, [[0.34, 0.4, 0], [0.54, 0.58, -0.04], [0.54, 0.82, -0.08]], 0.08, CLAW); }
    return r;
  },
  // 버섯 좀비: 머리 대신 갓이 자랐다.
  spore: (boss) => {
    const r = rig(), cap = '#8fc42e';
    corpse(r, { skin: '#b8b684', low: '#85845a', coat: '#6d7a52', coatLow: '#525d3e', pants: '#5a5040', pantsLow: '#433b30', bare: 1, faceless: true });
    r.on('head').as('plain').box(-0.055, 0.1, 0.115, 0.07, 0.08, 0.04, DARK).box(0.055, 0.1, 0.115, 0.07, 0.08, 0.04, DARK).box(0, 0.0, 0.11, 0.09, 0.05, 0.04, DARK).as('lit').box(-0.055, 0.115, 0.135, 0.04, 0.04, 0.03, EYE).box(0.055, 0.115, 0.135, 0.04, 0.04, 0.03, EYE);
    r.bone('jaw', 'head', 0, 0.22, 0).as('hide').ball(0, 0.03, -0.02, 0.4, 0.24, 0.38, cap, '#e4dca4', 13, 8).as('plain').tube(0, -0.05, -0.02, 0.26, 0.33, 0.06, '#d8d098', 12);
    for (const [x, z, s] of [[0.18, 0.18, 0.075], [-0.2, 0.12, 0.085], [0.02, -0.02, 0.09], [0.25, -0.1, 0.07], [-0.13, -0.22, 0.08], [-0.02, 0.3, 0.06]] as const) r.as('lit').ball(x, 0.03 + 0.24 * Math.sqrt(Math.max(0, 1 - (x * x + z * z) / 0.15)), z - 0.02, s, s * 0.45, s, '#e8ff8a', undefined, 7, 4);
    r.on('chest'); for (const [x, y, z, s] of [[0.22, 0.38, 0.02, 0.1], [-0.2, 0.37, -0.06, 0.085], [-0.1, 0.24, -0.16, 0.1], [0.12, 0.12, -0.15, 0.085]] as const) r.as('plain').tube(x, y - 0.05, z, 0.03, 0.03, 0.09, '#e4dca4', 6).as('hide').ball(x, y + 0.05, z, s, s * 0.55, s, cap, '#e4dca4', 9, 5);
    if (boss) { r.on('jaw'); crown(r, 0.2, -0.02, 0.2); }
    return r;
  },
};

const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
/** 비틀거리는 걸음: 한 다리를 끌고, 팔을 앞으로 뻗고, 고개는 한쪽으로 꺾인다. `run`이면 몸을 던지며 뛴다. */
function shamble(b: Bones, s: Stance, run: number, reach = 1): void {
  const m = s.moving, step = Math.sin(s.walk), side = s.seed % 2 ? 1 : -1, breath = Math.sin(s.time * 1.7 + s.seed), up = Math.max(m, s.lunge) * reach;
  const { hips, chest, head } = b as Record<string, Bones[string]>;
  hips!.position.y += Math.abs(Math.cos(s.walk)) * 0.04 * m - 0.02; hips!.rotation.z = step * 0.09 * m; hips!.rotation.y = step * 0.12 * m;
  chest!.rotation.set(0.16 + (0.1 + run * 0.28) * m + breath * 0.02 + s.lunge * 0.45 - s.ready * 0.25 - s.hit * 0.35, -step * 0.22 * m, breath * 0.05 + side * 0.06);
  head!.rotation.set(-0.12 - run * 0.25 * m + breath * 0.06 - s.lunge * 0.3 + s.hit * 0.3, Math.sin(s.time * 0.6 + s.seed) * 0.3 * (1 - m), side * 0.24 + Math.sin(s.time * 1.1 + s.seed) * 0.08);
  b.thighR!.rotation.x = -step * mix(0.55, 0.9, run) * m; b.thighL!.rotation.x = step * mix(0.4, 0.9, run) * m;
  b.shinR!.rotation.x = Math.max(0, -Math.cos(s.walk)) * mix(0.6, 1.2, run) * m + 0.08; b.shinL!.rotation.x = Math.max(0, Math.cos(s.walk)) * mix(0.15, 1.2, run) * m + 0.04;
  for (const [name, k] of [['R', 1], ['L', -1]] as const) {
    b[`arm${name}`]!.rotation.set(mix(-0.18, -1.3, up) + step * k * (0.18 + run * 0.35) * m + breath * k * 0.05 - s.ready * 0.7 - Math.sin(s.lunge * Math.PI) * 0.5 + s.lunge * 0.35, 0, k * -0.08 + up * k * 0.16);
    b[`fore${name}`]!.rotation.x = mix(-0.25, -0.3 - k * 0.12, up) - s.ready * 0.4; b[`hand${name}`]!.rotation.x = mix(0.1, 0.55, up) - s.lunge * 0.5;
  }
}
const chew = (b: Bones, s: Stance): void => { b.jaw!.rotation.x = 0.16 + Math.max(0, Math.sin(s.time * 2.3 + s.seed)) * 0.18 + s.lunge * 0.45 + s.ready * 0.4; };
const run = (b: Bones, s: Stance): void => { shamble(b, s, 1); chew(b, s); };

export const ZOMBIE_POSES: Record<ZombieKey, (b: Bones, s: Stance) => void> = {
  charger: run, charger2: run, charger3: run,
  attracted: (b, s) => { shamble(b, s, 0, 0.75); chew(b, s); b.armL!.rotation.x = Math.min(b.armL!.rotation.x, -0.75); b.foreL!.rotation.x = -0.6; b.handL!.rotation.x = -b.armL!.rotation.x - b.foreL!.rotation.x - b.chest!.rotation.x + Math.sin(s.time * 3 + s.seed) * 0.15; },
  tank: (b, s) => { shamble(b, s, 0, 0.7); chew(b, s); b.chest!.rotation.y *= 1.4; },
  spore: (b, s) => { shamble(b, s, 0, 0.8); const puff = Math.sin(s.time * 2 + s.seed) * 0.04 + s.ready * 0.2 + s.lunge * 0.2; b.jaw!.scale.set(1 + puff, 1 - puff * 0.6, 1 + puff); },
  burrower: (b, s) => {
    // 네 발로 긴다.
    const m = s.moving, step = Math.sin(s.walk), breath = Math.sin(s.time * 2 + s.seed);
    b.hips!.position.y -= 0.16 - Math.abs(step) * 0.03 * m; b.hips!.rotation.set(1.02 - s.lunge * 0.4 - s.hit * 0.2, 0, step * 0.1 * m); b.chest!.rotation.set(0.16 + breath * 0.03, -step * 0.2 * m, 0);
    b.head!.rotation.set(-0.95 - s.lunge * 0.3, Math.sin(s.time * 0.8 + s.seed) * 0.3 * (1 - m), Math.sin(s.time * 1.3 + s.seed) * 0.15);
    for (const [name, k] of [['R', 1], ['L', -1]] as const) {
      b[`thigh${name}`]!.rotation.x = -1.75 - step * k * 0.4 * m; b[`shin${name}`]!.rotation.x = 1.35 - step * k * 0.25 * m;
      b[`arm${name}`]!.rotation.set(-1.45 + step * k * 0.55 * m - s.lunge * 0.9 - s.ready * 0.5, 0, k * -0.2); b[`fore${name}`]!.rotation.x = -0.15 - Math.max(0, step * k) * 0.5 * m; b[`hand${name}`]!.rotation.x = 0.35;
    }
    chew(b, s);
  },
};
