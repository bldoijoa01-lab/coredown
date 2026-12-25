import type { OutfitLook } from '../render/outfitLook';
import type { Bones } from './rig';
import { Rig } from './rig';
import type { Stance } from './cast';

export interface Person { readonly shirt: string; readonly hair: string; readonly style: number; readonly look: OutfitLook }

const SKIN_TONE = '#efb98f', SKIN_LOW = '#d99a72', JEANS = '#4a6288', JEANS_LOW = '#364a6b', BOOT = '#6a4630', LEATHER = '#8a5a34', BUCKLE = '#ffd76a', DARK = '#241c22';
const shade = (hex: string, k: number): string => `#${[1, 3, 5].map((at) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(at, at + 2), 16) * k))).toString(16).padStart(2, '0')).join('')}`;

/** 불시착한 개척자. 맨얼굴에 셔츠와 청바지, 등에는 배낭. 만든 옷을 입으면 겉이 바뀐다. */
export function personRig({ shirt, hair, style, look }: Person): Rig {
  const r = new Rig(), wear = look.wear, hide = wear?.kind === 'hide', plate = !!wear && !hide, glove = look.gloves, boot = look.shoes ?? BOOT, top = hide ? wear!.main : shirt, sleeve = plate ? shade(shirt, 0.85) : top;
  r.girth = 0.3; r.tall = 1.45; r.dot = 0.04;
  // 골반과 다리.
  r.bone('hips', '', 0, 0.56, 0).as('cloth').box(0, -0.08, 0, 0.34, 0.14, 0.22, JEANS, 0.01).as('hide').box(0, 0.02, 0, 0.37, 0.07, 0.25, LEATHER).as('plain').box(0, 0.025, 0.125, 0.08, 0.06, 0.02, BUCKLE);
  r.as('hide').box(0.17, -0.07, 0.03, 0.08, 0.13, 0.14, LEATHER, 0.01).box(-0.15, -0.05, -0.08, 0.1, 0.1, 0.1, shade(LEATHER, 0.8), 0.01);
  for (const m of [-1, 1]) {
    const side = m < 0 ? 'R' : 'L';
    r.bone(`thigh${side}`, 'hips', m * 0.095, -0.04, 0).as('cloth').limbTo([0, 0.02, 0], [0, -0.25, 0], 0.092, 0.078, JEANS, 7);
    r.bone(`shin${side}`, `thigh${side}`, 0, -0.24, 0).as('cloth').limbTo([0, 0.01, 0], [0, -0.13, 0], 0.079, 0.07, JEANS_LOW, 7);
    r.as('hide').box(0, -0.28, 0.0, 0.142, 0.17, 0.15, boot, 0.006).box(0, -0.285, 0.05, 0.142, 0.085, 0.22, boot, 0.012).as('plain').box(0, -0.29, 0.05, 0.155, 0.03, 0.235, shade(boot, 0.5)).box(0, -0.14, 0, 0.155, 0.035, 0.165, shade(boot, 1.35));
    if (plate) r.as('metal').box(0, -0.04, 0.06, 0.13, 0.1, 0.06, wear!.main, 0.02);
  }
  // 몸통.
  r.bone('chest', 'hips', 0, 0.08, 0).as('cloth').box(0, 0, 0, 0.36, 0.2, 0.22, shade(shirt, 0.94)).box(0, 0.18, 0, 0.42, 0.21, 0.25, shirt, 0.03);
  r.as('plain').box(0, 0.36, 0, 0.13, 0.05, 0.13, SKIN_LOW);
  if (!wear) {
    // 앞을 연 셔츠 안의 흰 속옷과 단추, 주머니.
    r.as('cloth').box(0, 0.03, 0.115, 0.09, 0.33, 0.03, '#f4efe2').box(-0.075, 0.37, 0.07, 0.1, 0.04, 0.1, shade(shirt, 1.12), 0, 0.5).box(0.075, 0.37, 0.07, 0.1, 0.04, 0.1, shade(shirt, 1.12), 0, -0.5).box(0.13, 0.21, 0.12, 0.1, 0.08, 0.02, shade(shirt, 0.8)).box(0, -0.01, 0, 0.38, 0.05, 0.245, shade(shirt, 0.78));
  } else if (hide) {
    r.as('fur').box(0, -0.12, 0, 0.42, 0.17, 0.29, shade(top, 0.86), 0.02).box(0, 0, 0, 0.43, 0.38, 0.28, top, 0.02).box(0, 0.33, 0, 0.44, 0.11, 0.32, '#ead9b0', 0.03).box(0, -0.14, 0, 0.45, 0.05, 0.32, '#ead9b0');
    r.as('cloth').box(0, 0.02, 0.14, 0.08, 0.3, 0.02, wear.lining); for (const y of [0.08, 0.17, 0.26]) r.as('plain').box(0, y, 0.15, 0.15, 0.025, 0.02, '#ead9b0');
  } else {
    const tone = wear.main;
    r.as('metal').box(0, 0.16, 0, 0.47, 0.23, 0.31, tone, 0.035).box(0, 0.03, 0, 0.42, 0.15, 0.28, shade(tone, 0.82), 0.01).box(0, 0.3, 0.13, 0.05, 0.08, 0.06, shade(tone, 1.2)).box(0, -0.12, 0, 0.44, 0.13, 0.3, shade(tone, 0.72), 0.015).box(0, 0.36, 0, 0.26, 0.07, 0.26, shade(tone, 0.9), 0.02);
    if (wear.kind === 'core') { r.as('lit').box(0, 0.2, 0.155, 0.12, 0.12, 0.03, '#ff5a4a', 0.02); for (const m of [-1, 1]) r.as('scale').limbTo([m * 0.15, 0.35, -0.1], [m * 0.24, 0.62, -0.2], 0.05, 0.005, shade(tone, 1.2), 5); }
  }
  // 등짐.
  const pack = look.pack;
  if (pack) {
    r.as('hide').box(0, -0.04, -0.25, 0.42, 0.42, 0.25, pack, 0.03).box(0, 0.24, -0.25, 0.44, 0.16, 0.28, shade(pack, 1.15), 0.05).box(0, 0.02, -0.39, 0.28, 0.2, 0.08, shade(pack, 0.82), 0.02).as('cloth').limbTo([-0.27, 0.46, -0.24], [0.27, 0.46, -0.24], 0.085, 0.085, '#b9c08a', 8);
    r.as('plain').box(0, 0.13, -0.435, 0.07, 0.05, 0.02, BUCKLE).as('hide'); for (const m of [-1, 1]) r.box(m * 0.12, -0.05, -0.25, 0.04, 0.5, 0.27, LEATHER);
  } else r.as('hide').box(0, 0.02, -0.19, 0.3, 0.3, 0.14, '#a9582a', 0.03).box(0, 0.21, -0.19, 0.31, 0.12, 0.16, '#c06c38', 0.03).as('plain').box(0, 0.19, -0.275, 0.05, 0.05, 0.02, BUCKLE);
  for (const m of [-1, 1]) r.as('hide').box(m * 0.125, 0.0, 0.0, 0.05, 0.41, wear ? 0.33 : 0.275, LEATHER, 0.0);
  // 머리: 얼굴은 정면, 머리카락은 고른 모양.
  r.bone('head', 'chest', 0, 0.41, 0).as('plain').ball(0, 0.17, 0.0, 0.178, 0.19, 0.178, SKIN_TONE, SKIN_LOW, 12, 8).box(0, 0.115, 0.165, 0.05, 0.05, 0.035, shade(SKIN_TONE, 1.06), 0.008).box(0, 0.055, 0.155, 0.075, 0.016, 0.02, '#a8574a');
  for (const m of [-1, 1]) {
    r.box(m * 0.18, 0.13, 0, 0.035, 0.075, 0.06, SKIN_LOW, 0.005).box(m * 0.075, 0.13, 0.15, 0.07, 0.085, 0.03, '#fffaf0').box(m * 0.068, 0.13, 0.158, 0.042, 0.085, 0.03, DARK).box(m * 0.078, 0.232, 0.143, 0.085, 0.024, 0.04, shade(hair, 0.7));
    r.box(m * 0.115, 0.08, 0.132, 0.05, 0.026, 0.025, '#f09a80');
  }
  const low = shade(hair, 0.74);
  r.as('fur').ball(0, 0.215, -0.035, 0.2, 0.185, 0.19, hair, low, 11, 7);
  if (!look.hat) for (const [x, y, z, tx, ty, tz, w] of [[-0.12, 0.32, 0.08, -0.175, 0.24, 0.13, 0.055], [-0.05, 0.36, 0.1, -0.09, 0.275, 0.19, 0.055], [0.05, 0.36, 0.1, 0.03, 0.285, 0.2, 0.055], [0.13, 0.32, 0.07, 0.165, 0.235, 0.13, 0.055], [0, 0.38, -0.02, 0.06, 0.45, 0.02, 0.05]] as const) r.limbTo([x, y, z], [tx, ty, tz], w, 0.014, hair, 5);
  if (style === 1) { r.as('plain').limbTo([0, 0.27, -0.2], [0, 0.27, -0.25], 0.05, 0.05, '#d8483c', 6).as('fur').limbTo([0, 0.27, -0.24], [0, 0.06, -0.36], 0.075, 0.02, hair, 6); }
  else if (style === 2) { r.as('fur').box(0, -0.04, -0.12, 0.37, 0.26, 0.18, low, 0.0).box(-0.17, -0.03, 0.0, 0.07, 0.24, 0.17, hair, 0.01).box(0.17, -0.03, 0.0, 0.07, 0.24, 0.17, hair, 0.01); }
  else for (const [x, y] of [[-0.1, 0.05], [0, 0.03], [0.1, 0.05]] as const) r.as('fur').limbTo([x, y + 0.08, -0.16], [x * 1.1, y - 0.03, -0.2], 0.06, 0.012, low, 5);
  if (look.hat) r.as('cloth').tube(0, 0.285, -0.01, 0.31, 0.29, 0.035, shade(look.hat, 0.82), 12).tube(0, 0.31, -0.02, 0.205, 0.165, 0.15, look.hat, 10).as('hide').tube(0, 0.315, -0.02, 0.212, 0.206, 0.045, shade(look.hat, 0.5), 10);
  // 팔: 소매를 걷어 팔뚝이 보인다.
  for (const m of [-1, 1]) {
    const side = m < 0 ? 'R' : 'L';
    r.bone(`arm${side}`, 'chest', m * 0.255, 0.33, 0).as(hide ? 'fur' : 'cloth').limbTo([0, 0.04, 0], [0, -0.17, 0], 0.082, 0.07, sleeve, 7);
    if (plate) r.as('metal').ball(m * 0.02, 0.03, 0, 0.13, 0.1, 0.13, wear!.main, shade(wear!.main, 0.7), 8, 5); else if (hide) r.as('fur').box(m * 0.02, 0.0, 0, 0.18, 0.08, 0.19, '#ead9b0', 0.03); else r.as('cloth').limbTo([0, -0.14, 0], [0, -0.18, 0], 0.08, 0.08, shade(shirt, 0.78), 7);
    r.bone(`fore${side}`, `arm${side}`, 0, -0.18, 0).as(wear ? 'hide' : 'plain').limbTo([0, 0.01, 0], [0, -0.16, 0], 0.058, 0.05, wear ? shade(sleeve, 0.8) : SKIN_TONE, 7);
    if (glove) r.as('hide').limbTo([0, -0.06, 0], [0, -0.13, 0], 0.072, 0.064, shade(glove, 0.8), 7);
    r.bone(`hand${side}`, `fore${side}`, 0, -0.2, 0).as(glove ? 'hide' : 'plain').ball(0, 0, 0, 0.062, 0.066, 0.062, glove ?? SKIN_TONE, glove ? shade(glove, 0.7) : SKIN_LOW, 7, 5);
  }
  return r;
}

const ease = (t: number): number => 1 - (1 - t) ** 3;
/** 뒤로 젖혔다가 내리찍고 돌아온다. 1이면 들어 올린 끝, -1이면 내리친 끝. */
const strike = (t: number): number => (t < 0.35 ? Math.sin((t / 0.35) * Math.PI / 2) : t < 0.62 ? 1 - 2 * ((t - 0.35) / 0.27) ** 2 : -1 + (t - 0.62) / 0.38);

export function posePerson(b: Bones, s: Stance): void {
  const { hips, chest, head } = b as Record<string, Bones[string]>, armR = b.armR!, armL = b.armL!, foreR = b.foreR!, foreL = b.foreL!, hand = b.handR!, thighR = b.thighR!, thighL = b.thighL!, shinR = b.shinR!, shinL = b.shinL!;
  // 뒷걸음질이면 다리는 뒤로 놀린다.
  const back = Math.abs(s.drift) > 1.75, lean = back ? s.drift - Math.sign(s.drift) * Math.PI : s.drift, stride = Math.sin(s.walk) * (back ? -1 : 1), move = s.moving, breath = Math.sin(s.time * 2.4 + s.seed);
  hips!.rotation.y = lean * 0.75 * move; chest!.rotation.y = -lean * 0.75 * move + stride * 0.12 * move;
  chest!.rotation.x = 0.1 * move + breath * 0.012; head!.rotation.x = -0.2 - 0.06 * move + breath * 0.015;
  chest!.scale.y = 1 + breath * 0.012;
  thighR.rotation.x = -stride * 0.85 * move; thighL.rotation.x = stride * 0.85 * move;
  shinR.rotation.x = Math.max(0, Math.cos(s.walk + (back ? Math.PI : 0)) * -1.1 + 0.15) * move; shinL.rotation.x = Math.max(0, Math.cos(s.walk + (back ? Math.PI : 0)) * 1.1 + 0.15) * move;
  armR.rotation.x = stride * 0.75 * move; armL.rotation.x = -stride * 0.75 * move; armR.rotation.z = -0.1 - breath * 0.015; armL.rotation.z = 0.1 + breath * 0.015;
  foreR.rotation.x = foreL.rotation.x = -0.2 - 0.6 * move;
  // 가끔 둘레를 살핀다.
  if (!move) head!.rotation.y = Math.sin(s.time * 0.5 + s.seed) > 0.8 ? Math.sin(s.time * 1.1 + s.seed) * 0.35 : 0;

  /** 쥔 것이 땅에서 잰 이 각(아래가 +)을 보게 손목을 돌린다. */
  const point = (pitch: number): void => { hand.rotation.x = pitch - armR.rotation.x - foreR.rotation.x - chest!.rotation.x; };
  if (s.reach) {
    // 채집: 몸을 숙이고 두 손으로 뜯는다.
    const pull = Math.sin(s.time * 9);
    hips!.position.y -= 0.14; thighR.rotation.x = -1.1; shinR.rotation.x = 1.5; thighL.rotation.x = -0.35; shinL.rotation.x = 1.1;
    chest!.rotation.x = 0.5 + pull * 0.05; head!.rotation.x = -0.15; armR.rotation.x = -1.1 + pull * 0.22; armL.rotation.x = -1.1 - pull * 0.22; foreR.rotation.x = -0.5; foreL.rotation.x = -0.5; armR.rotation.z = 0.2; armL.rotation.z = -0.2;
    if (s.grip !== 'none') { const k = strike((s.time * 1.6) % 1); armR.rotation.x = -1.35 - k * 0.75; foreR.rotation.x = -0.5 - Math.max(0, k) * 0.5; point(0.45 - k * 0.9); }
  } else if (s.eat) {
    armR.rotation.x = -1.0; foreR.rotation.x = -1.75 + Math.sin(s.time * 14) * 0.08; armR.rotation.z = 0.28; head!.rotation.x = 0.1 + Math.sin(s.time * 14) * 0.05; point(0);
  } else if (s.grip === 'carry') {
    armR.rotation.x = -0.55 - (1 - s.act) * Math.sin(s.act * Math.PI) * 1.4; foreR.rotation.x = -0.95; armL.rotation.x = -0.45; foreL.rotation.x = -1.1; armL.rotation.z = -0.15; armR.rotation.z = 0.1; point(0);
  } else if (s.grip === 'gun') {
    const kick = 1 - s.act;
    chest!.rotation.y -= 0.45; head!.rotation.y = 0.45; armR.rotation.x = -1.5 - kick * 0.12; armR.rotation.y = 0.45; armR.rotation.z = 0; foreR.rotation.x = -0.06; armL.rotation.x = -1.45; armL.rotation.y = 0.1; armL.rotation.z = 0; foreL.rotation.x = -1.2 + kick * 1.1; point(-kick * 0.15);
  } else if (s.grip === 'thrust') {
    const out = s.act < 1 ? Math.sin(Math.PI * ease(s.act)) : 0;
    chest!.rotation.y += -0.35 + out * 0.7; chest!.rotation.x += out * 0.18; head!.rotation.y = 0.3 - out * 0.6; armR.rotation.x = 0.25 - out * 1.5; foreR.rotation.x = -1.35 + out * 1.2; armL.rotation.x = -0.75 - out * 0.4; foreL.rotation.x = -0.75; armL.rotation.z = -0.2; if (out > 0.05) { thighL.rotation.x = -0.6 * out; thighR.rotation.x = 0.45 * out; }
    armR.rotation.y = 0.35 - out * 0.35; point(-0.12 * (1 - out)); hand.rotation.y = -0.05;
  } else if (s.grip === 'slash') {
    if (s.act < 1) {
      const swing = -1 + 2 * ease(s.act), low = Math.sin(s.act * Math.PI);
      chest!.rotation.y += swing * 0.75; chest!.rotation.x += 0.12 * low; head!.rotation.y = -swing * 0.5; armR.rotation.set(-1.3, swing * 0.85, 0, 'YXZ'); foreR.rotation.x = -0.25; armL.rotation.x = 0.4; armL.rotation.z = 0.5; point(0.05); hand.rotation.z = 1.35; thighL.rotation.x = -0.45 * low; thighR.rotation.x = 0.35 * low;
    } else { armR.rotation.x = -0.35 + stride * 0.2 * move; foreR.rotation.x = -1.05; armR.rotation.z = -0.22; point(-0.62); }
  } else if (s.grip === 'tool') {
    if (s.act < 1) { const k = strike(s.act); chest!.rotation.x += 0.12 - k * 0.22; armR.rotation.x = -1.45 - k * 1.05; foreR.rotation.x = -0.45 - Math.max(0, k) * 0.9; armL.rotation.x = -1.2 - k * 0.8; foreL.rotation.x = -0.7; armL.rotation.z = -0.35; armR.rotation.z = 0.12; point(0.25 - k * 1.35); }
    else { armR.rotation.x = -0.3 + stride * 0.2 * move; foreR.rotation.x = -1.0; armR.rotation.z = -0.18; point(-0.85); }
  }
  if (s.draw > 0 && s.act >= 1) { armR.rotation.x += s.draw * 0.7; hand.rotation.x += s.draw * 0.9; }
  if (s.ride) {
    hips!.rotation.y = 0; thighR.rotation.set(-1.35, 0, -0.55); thighL.rotation.set(-1.35, 0, 0.55); shinR.rotation.x = shinL.rotation.x = 1.1; armL.rotation.x = -0.9; foreL.rotation.x = -0.5; if (s.grip === 'none') { armR.rotation.x = -0.9; foreR.rotation.x = -0.5; }
    hips!.position.y += Math.abs(Math.sin(s.walk * 0.6)) * 0.05 * move - 0.12;
  }
  if (s.roll < 1) {
    // 앞으로 한 바퀴 구른다.
    const turn = ease(s.roll) * Math.PI * 2, tuck = Math.sin(Math.min(1, s.roll * 1.15) * Math.PI);
    hips!.rotation.set(turn, 0, 0); hips!.position.y = 0.56 - tuck * 0.18; chest!.rotation.set(0.7 * tuck, 0, 0); head!.rotation.x = 0.6 * tuck; thighR.rotation.x = thighL.rotation.x = -1.9 * tuck; shinR.rotation.x = shinL.rotation.x = 2 * tuck; armR.rotation.set(-1.4 * tuck, 0, 0); armL.rotation.set(-1.4 * tuck, 0, 0); foreR.rotation.x = foreL.rotation.x = -1.3 * tuck;
  }
  if (s.down > 0) {
    // 무릎이 꺾이며 옆으로 쓰러진다.
    const k = s.down; hips!.rotation.set(-1.45 * k, 0, 0.25 * k); hips!.position.y = 0.56 - 0.41 * k; chest!.rotation.set(0.1, 0.2 * k, 0); head!.rotation.set(0.1, 0.5 * k, 0); thighR.rotation.x = -0.75 * k; shinR.rotation.x = 1.2 * k; thighL.rotation.x = -0.15 * k; shinL.rotation.x = 0.2 * k; armR.rotation.set(-0.4 * k + breath * 0.05, 0, -1.0 * k); armL.rotation.set(-0.2 * k, 0, 1.1 * k); foreR.rotation.x = foreL.rotation.x = -0.5 * k;
  }
  if (s.hit > 0) { chest!.rotation.x -= s.hit * 0.3; head!.rotation.x -= s.hit * 0.25; }
}
