import type { PlayerFacing } from './pixelSprites';
import { Brush, groundShadow, mix, ramp, rgb, type Rgb } from './pixelRefine';

/** 캐릭터와 적. 좌표는 촘촘한 도트(타일 한 칸 = 32)이고, 그림자만 16칸 기준이다. */
const WHITE = rgb('#ffffff');

/** step: 0은 선 자세, 1과 2는 번갈아 내딛는 발. */
/** 입은 옷과 배낭의 색. 투구와 유리는 늘 고른 색이라 누구인지 알아볼 수 있다. */
export interface OutfitLook { readonly wear?: { readonly kind: 'hide' | 'plate' | 'core'; readonly main: string; readonly lining: string }; readonly pack?: string; readonly hat?: string; readonly gloves?: string; readonly shoes?: string }

export function finePlayer(suit?: string, visor?: string, facing: PlayerFacing = 'down', step = 0, look: OutfitLook = {}): HTMLCanvasElement {
  const b = new Brush(32, 40);
  const shell = ramp(suit ?? '#e4ebf3'), vest = ramp(suit ?? '#ffab47'), wear = look.wear, big = look.pack !== undefined;
  const cloth = ramp(!wear ? '#e07028' : wear.kind === 'hide' ? wear.main : wear.lining), pack = ramp(look.pack ?? '#a9582a');
  const main = ramp(wear?.main ?? '#b4c2cf'), trim = ramp(wear?.kind === 'hide' ? '#ead9b0' : '#6f7f92'), ember = ramp('#ff5a4a');
  const glass = ramp(visor ?? '#24c4f0'), boot = ramp(look.shoes ?? '#46536c'), glove = ramp(look.gloves ?? '#3a465c'), metal = ramp('#9fb0c2');
  const line = rgb('#171d29');
  const leg = (x: number, lift: boolean) => {
    const y = lift ? -2 : 0;
    b.plate(x, 28 + y, 5, 5, [cloth[0]!, cloth[0]!, cloth[1]!, cloth[2]!, cloth[2]!], 0);
    b.plate(x - 1, 32 + y, 7, 4, boot);
    b.rect(x - 1, 35 + y, 7, 1, line);
  };
  const helmet = (cx: number) => {
    b.ball(cx, 10, 9, 8.6, shell, 0.03);
    // 목을 잡아 주는 테
    b.rect(cx - 7, 17, 14, 2, metal[1]!); b.rect(cx - 6, 17, 12, 1, metal[3]!);
    // 헬멧 위에 눌러쓴 챙모자
    if (look.hat) { const hat = ramp(look.hat); b.plate(cx - 6, 0, 13, 5, hat, 2); b.rect(cx - 6, 3, 13, 1, hat[0]!); b.rect(cx - 10, 5, 21, 2, hat[2]!); b.rect(cx - 9, 5, 19, 1, hat[4]!); b.rect(cx - 9, 7, 19, 1, hat[0]!); }
  };
  // 어깨판과 뿔: 갑옷에만 있다.
  const shoulder = (x: number, w: number) => {
    if (wear?.kind === 'hide') { b.plate(x, 18, w, 4, trim, 1); b.dot(x + 1, 21, trim[1]!); b.dot(x + w - 2, 21, trim[1]!); }
    else if (wear) { b.plate(x, 17, w, 6, main, 1); b.rect(x + 1, 21, w - 2, 1, main[0]!); if (wear.kind === 'core') { b.rect(x + (w >> 1) - 1, 15, 2, 2, main[4]!); b.dot(x + (w >> 1), 19, ember[3]!); } }
  };
  const horn = (x: number, dir: number) => { if (wear?.kind === 'core') { b.rect(x, 3, 2, 4, main[2]!); b.rect(x + dir, 1, 2, 3, main[3]!); b.dot(x + dir * 2, 0, main[4]!); } };
  /** 옷자락: 가죽옷은 털 단을 댄 자락, 갑옷은 겹친 판. */
  const hem = (x: number, w: number) => {
    if (!wear) return;
    if (wear.kind === 'hide') { b.rect(x, 28, w, 3, cloth[2]!); b.rect(x, 28, w, 1, cloth[1]!); b.rect(x, 31, w, 1, trim[3]!); for (let i = 1; i < w; i += 3) b.dot(x + i, 31, trim[1]!); }
    else for (let i = 0; i + 3 < w + 1; i += 4) b.plate(x + i, 28, 4, 4, main, 0);
  };
  /** 가슴: 가죽옷은 여민 끈 사이로 우주복이 보이고, 갑옷은 판이 덮는다. */
  const chest = (x: number, w: number, mid: number) => {
    if (!wear) return;
    if (wear.kind === 'hide') {
      b.rect(x, 19, w, 8, cloth[2]!); b.rect(mid - 1, 19, 3, 7, vest[2]!); b.rect(mid - 2, 19, 1, 8, cloth[4]!); b.rect(mid + 2, 19, 1, 8, cloth[0]!);
      b.rect(mid - 2, 21, 5, 1, trim[3]!); b.rect(mid - 2, 24, 5, 1, trim[3]!); b.rect(x, 18, w, 2, trim[3]!); for (let i = 0; i < w; i += 2) b.dot(x + i, 19, trim[1]!);
    } else {
      b.plate(x, 18, w, 9, main, 1); b.rect(mid, 20, 1, 5, main[1]!); b.rect(x + 1, 25, w - 2, 1, main[1]!); b.dot(x + 1, 20, WHITE); b.dot(x + w - 2, 20, main[4]!);
      if (wear.kind === 'core') { b.ball(mid + 0.5, 22, 2.6, 2.6, ember, 0); b.dot(mid - 1, 20, WHITE); } else b.rect(mid - 1, 21, 3, 2, vest[3]!);
    }
  };
  const lamp = (x: number) => { if (look.hat) return; b.rect(x, 0, 2, 4, metal[1]!); b.rect(x, 0, 2, 2, '#ffd859'); b.dot(x, 0, rgb('#fff7cf')); };
  if (facing === 'side') {
    if (step === 0) { leg(12, false); leg(17, false); } else { leg(step === 1 ? 9 : 11, step === 2); leg(step === 1 ? 19 : 17, step === 1); }
    if (big) { b.plate(1, 14, 12, 16, pack, 2); b.rect(2, 20, 10, 1, pack[0]!); b.plate(2, 22, 6, 6, pack, 1); b.rect(4, 24, 2, 1, metal[4]!); b.plate(2, 10, 9, 5, trim, 1); b.rect(5, 10, 1, 5, pack[0]!); }
    else { b.plate(5, 16, 8, 14, pack, 2); b.rect(6, 21, 6, 1, pack[0]!); b.rect(7, 23, 3, 4, metal[2]!); b.dot(7, 23, WHITE); }
    b.plate(10, 18, 13, 12, cloth, 2);
    b.plate(13, 19, 10, 7, vest, 1); b.rect(10, 27, 13, 2, pack[0]!); b.rect(17, 27, 3, 2, metal[4]!);
    b.rect(20, 21, 2, 2, glass[3]!);
    chest(14, 9, 20); hem(10, 13);
    b.plate(12, 20, 6, 8, cloth, 2); b.plate(13, 26, 5, 4, glove, 1); shoulder(11, 7);
    helmet(15.5); horn(14, -1);
    b.ball(20, 10.5, 5, 5.6, [glass[0]!, glass[1]!, glass[2]!, glass[2]!, glass[3]!], 0);
    b.rect(20, 7, 3, 2, glass[4]!); b.rect(19, 14, 3, 1, glass[1]!); b.rect(21, 9, 2, 4, line); b.dot(21, 9, WHITE);
    b.rect(8, 9, 3, 4, metal[1]!); b.rect(8, 9, 2, 3, metal[3]!); b.rect(12, 3, 5, 1, shell[4]!); b.rect(10, 6, 1, 1, shell[4]!);
    lamp(11);
  } else if (facing === 'up') {
    leg(10, step === 1); leg(17, step === 2);
    b.plate(5, 19, 6, 9, cloth, 2); b.plate(21, 19, 6, 9, cloth, 2); b.plate(5, 26, 5, 4, glove, 1); b.plate(22, 26, 5, 4, glove, 1);
    b.plate(8, 18, 16, 12, cloth, 1); b.rect(9, 28, 14, 2, pack[0]!);
    hem(8, 16); shoulder(4, 7); shoulder(21, 7);
    helmet(16); horn(7, -1); horn(23, 1);
    b.rect(11, 5, 5, 1, shell[4]!); b.rect(15, 2, 1, 13, shell[1]!); b.rect(16, 2, 1, 13, shell[3]!);
    // 등에 멘 산소통 두 개
    if (big) {
      b.plate(6, 13, 20, 17, pack, 2); b.rect(7, 20, 18, 1, pack[0]!); b.plate(9, 22, 14, 7, pack, 1); b.rect(14, 19, 4, 3, metal[3]!); b.rect(15, 20, 2, 1, metal[0]!);
      b.plate(6, 9, 20, 5, trim, 2); b.rect(10, 9, 1, 5, pack[0]!); b.rect(21, 9, 1, 5, pack[0]!);
    } else b.plate(9, 16, 14, 12, pack, 2);
    if (!big) for (const x of [11, 17]) { b.plate(x, 17, 4, 9, metal, 1); b.rect(x, 20, 4, 1, metal[0]!); }
    if (!big) { b.rect(12, 23, 2, 2, '#ffd859'); b.rect(18, 23, 2, 2, glass[3]!); b.rect(15, 18, 2, 1, metal[4]!); }
    lamp(9);
  } else {
    if (big) { b.plate(2, 14, 28, 15, pack, 3); b.plate(4, 11, 24, 5, trim, 2); } else { b.plate(5, 17, 4, 11, pack, 1); b.plate(23, 17, 4, 11, pack, 1); }
    leg(10, step === 1); leg(17, step === 2);
    b.plate(8, 18, 16, 12, cloth, 2);
    b.plate(10, 19, 12, 7, vest, 1); b.rect(15, 20, 1, 6, vest[1]!); b.rect(16, 20, 1, 6, vest[4]!);
    b.rect(12, 21, 2, 2, glass[3]!); b.dot(12, 21, WHITE); b.rect(18, 21, 3, 1, metal[4]!); b.rect(18, 23, 3, 1, metal[1]!);
    b.rect(8, 27, 16, 2, pack[0]!); b.rect(14, 27, 4, 2, metal[4]!); b.dot(15, 28, metal[0]!);
    chest(9, 14, 16); hem(8, 16);
    if (big) { b.rect(10, 18, 2, 9, pack[1]!); b.rect(20, 18, 2, 9, pack[1]!); b.dot(10, 22, metal[4]!); b.dot(20, 22, metal[4]!); }
    b.plate(5, 19, 5, 9, cloth, 2); b.plate(22, 19, 5, 9, cloth, 2); b.plate(5, 26, 5, 4, glove, 1); b.plate(22, 26, 5, 4, glove, 1); shoulder(4, 7); shoulder(21, 7);
    helmet(16); horn(7, -1); horn(23, 1);
    b.ball(16, 11, 7, 5.6, [line, glass[0]!, glass[0]!], 0); b.ball(16, 11, 6.2, 4.8, [glass[1]!, glass[1]!, glass[2]!, glass[2]!, glass[3]!], 0);
    b.rect(12, 8, 4, 2, glass[4]!); b.rect(12, 10, 2, 1, glass[4]!); b.dot(12, 8, WHITE); b.dot(20, 14, glass[4]!);
    for (const x of [13, 18]) { b.rect(x, 10, 2, 4, line); b.dot(x, 10, WHITE); }
    b.rect(11, 3, 5, 1, shell[4]!); b.rect(7, 10, 2, 4, metal[1]!); b.rect(23, 10, 2, 4, metal[0]!);
    lamp(22);
  }
  return groundShadow(b.done('#171d29'), 8, 18, 5, 1.8, 0.4);
}

/** 만화 눈: 흰자에 또렷한 눈동자, 위에는 화난 눈꺼풀. */
const eye = (b: Brush, x: number, y: number, color: string, w = 3, h = 3): void => {
  const t = ramp(color), ink = mix(t[0]!, [0, 0, 0], 0.55);
  b.rect(x - 1, y - 2, w + 2, h + 3, ink); b.rect(x, y - 1, w, h + 1, mix(t[4]!, WHITE, 0.6)); b.rect(x, y - 1, w, 1, t[2]!);
  b.rect(x + (w >> 1), y, Math.max(1, w >> 1), h, t[1]!); b.dot(x + (w >> 1), y + 1, ink);
};

/** 돌격형: 등딱지가 갈라진 붉은 벌레. */
export function fineCharger(frame: number): HTMLCanvasElement {
  const b = new Brush(32, 36), shell = ramp('#a23355'), belly = ramp('#5a2140'), leg = ramp('#512238'), horn = ramp('#e6b89c');
  const s = frame ? 1 : -1;
  for (const m of [-1, 1]) for (const [i, y] of [[0, 14], [1, 19], [2, 24]] as const) {
    const k = (i % 2 ? s : -s) * m, x = 16 + m * 10 - (m < 0 ? 1 : 0), foot = 16 + m * (13.5 - i) - (m < 0 ? 1 : 0);
    b.line(16 + m * 6, y, x, y + 1 + k, leg[2]!, 2); b.line(x, y + 1 + k, foot, y + 7 + k, leg[1]!, 2); b.dot(foot, y + 8 + k, horn[3]!);
  }
  b.ball(16, 23, 8.5, 6.5, belly, 0.1);
  b.ball(16, 15.5, 11, 9.5, shell, 0.14, 3);
  // 등딱지의 이음매와 마디
  for (let y = 7; y < 21; y++) b.dot(16, y, shell[0]!);
  for (const y of [11, 16]) for (let x = 7; x < 26; x++) if (b.filled(x, y)) { const sag = Math.round(((x - 16) / 9) ** 2 * -2); b.dot(x, y + 2 + sag, shell[0]!, 0.75); b.dot(x, y + 3 + sag, shell[3]!, 0.55); }
  for (const [x, y] of [[9, 9], [22, 9], [12, 7], [19, 7]] as const) { b.rect(x, y - 3, 1, 3, horn[3]!); b.rect(x + 1, y - 2, 1, 3, horn[1]!); }
  // 머리와 집게턱
  b.ball(16, 23, 7, 4.8, ramp('#74294a'), 0.1);
  for (const m of [-1, 1]) { const x = m < 0 ? 11 : 19; b.line(x + (m < 0 ? 0 : 1), 26, x + (m < 0 ? 1 : 0), 30, horn[2]!, 2); b.dot(x + (m < 0 ? 2 : -1) , 31, horn[4]!); }
  eye(b, 11, 21, '#ff4d4d'); eye(b, 18, 21, '#ff4d4d'); b.rect(15, 26, 2, 1, rgb('#2a0d19'));
  return groundShadow(b.done('#1f0d16'), 8, 15.4, 5.6, 1.9, 0.4);
}

/** 풀뜯이: 통통한 몸에 짧은 뿔, 순한 눈. 오른쪽을 본다. */
export function fineGrazer(frame: number): HTMLCanvasElement {
  const b = new Brush(32, 32), fur = ramp('#c99a5b'), belly = ramp('#efd9ab'), leg = ramp('#8a6238'), horn = ramp('#f4efdc'), y = frame & 1;
  for (const [x, up] of [[8, 0], [11, 1], [18, 0], [21, 1]] as const) { const k = up === y ? 0 : 1; b.line(x, 21, x, 27 - k, leg[1]!, 2); b.rect(x - 1, 27 - k, 3, 2, leg[0]!); }
  b.ball(14, 17 + y, 9.5, 7.5, fur, 0.12);
  b.ball(14, 21 + y, 7, 3.5, belly, 0.08);
  b.ball(5.5, 15 + y, 2.2, 2.2, belly, 0);
  b.ball(23, 12 + y, 5.5, 5.5, fur, 0.1);
  b.ball(26.5, 14.5 + y, 3, 2.4, belly, 0); b.dot(28, 14 + y, rgb('#3a2a1c'));
  for (const x of [20, 25]) { b.line(x, 8 + y, x - 1, 4 + y, horn[2]!, 2); b.dot(x - 1, 3 + y, horn[4]!); }
  b.line(19, 10 + y, 17, 12 + y, fur[1]!, 2);
  b.rect(23, 11 + y, 2, 3, rgb('#2a1d12')); b.dot(23, 11 + y, WHITE);
  for (const [x, dy] of [[10, 13], [15, 11], [12, 17]] as const) b.rect(x, dy + y, 2, 2, fur[4]!);
  return groundShadow(b.done('#2a1c10'), 8, 14, 6, 1.9, 0.4);
}

/** 갈퀴늑대: 마른 몸에 곤두선 갈기와 송곳니. 오른쪽을 본다. */
export function fineBeast(frame: number): HTMLCanvasElement {
  const b = new Brush(32, 32), fur = ramp('#56607a'), mane = ramp('#2f3650'), claw = ramp('#eee8da'), y = frame & 1;
  for (const [x, up] of [[7, 0], [11, 1], [18, 1], [22, 0]] as const) { const k = up === y ? 0 : 1; b.line(x, 20, x + 1, 27 - k, fur[1]!, 2); b.rect(x, 27 - k, 4, 2, mane[1]!); b.dot(x + 4, 28 - k, claw[4]!); }
  b.line(7, 16 + y, 2, 11 + y, mane[2]!, 3);
  b.ball(12, 18 + y, 8, 6, fur, 0.14);
  b.ball(18, 16 + y, 7, 7, fur, 0.14, 4);
  for (const [x, h] of [[10, 9], [13, 7], [16, 6], [19, 7]] as const) { b.line(x + 2, h + 5 + y, x, h + y, mane[2]!, 2); b.dot(x, h - 1 + y, mane[4]!); }
  b.ball(24, 14 + y, 5.5, 5, fur, 0.1);
  b.rect(26, 15 + y, 5, 3, fur[2]!); b.rect(26, 18 + y, 4, 1, rgb('#20101a')); b.dot(27, 19 + y, claw[4]!); b.dot(29, 19 + y, claw[4]!); b.dot(30, 15 + y, mane[0]!);
  for (const x of [21, 25]) { b.line(x, 11 + y, x, 7 + y, mane[2]!, 2); b.dot(x, 6 + y, mane[4]!); }
  eye(b, 23, 13 + y, '#ffcf3d', 3, 2);
  return groundShadow(b.done('#12141f'), 8, 14, 6.2, 1.9, 0.4);
}

/** 바위등: 이끼 낀 돌을 진 낮은 몸. 오른쪽을 본다. */
export function fineRockback(frame: number): HTMLCanvasElement {
  const b = new Brush(40, 34), stone = ramp('#87898c'), skin = ramp('#8b6b4c'), moss = ramp('#6f8f3e'), leg = ramp('#5c4632'), y = frame & 1;
  for (const [x, up] of [[8, 0], [14, 1], [23, 0], [28, 1]] as const) { const k = up === y ? 0 : 1; b.plate(x, 23, 5, 7 - k, leg, 1); b.rect(x, 29 - k, 6, 2, leg[0]!); b.dot(x + 5, 29 - k, stone[4]!); }
  b.line(7, 22 + y, 2, 25 + y, skin[1]!, 3);
  b.ball(18, 21 + y, 13, 6, skin, 0.12);
  // 등에 진 돌덩이 셋
  b.ball(11, 14 + y, 7.5, 7.5, stone, 0.16, 2); b.ball(25, 14 + y, 7.5, 7.5, stone, 0.16, 6); b.ball(18, 11 + y, 8.5, 8, stone, 0.16, 4);
  for (const [x, dy] of [[14, 13], [21, 12], [10, 17], [27, 16]] as const) { b.line(x, dy + y, x + 2, dy + 4 + y, stone[0]!); b.line(x + 1, dy + y, x + 3, dy + 4 + y, stone[4]!); }
  for (const [x, dy, w] of [[12, 5, 7], [6, 9, 4], [25, 8, 5], [16, 7, 4]] as const) { b.rect(x, dy + y, w, 2, moss[2]!); b.rect(x + 1, dy - 1 + y, w - 2, 1, moss[4]!); b.dot(x + w - 2, dy + 2 + y, moss[1]!); }
  b.ball(33, 20 + y, 5.5, 5, skin, 0.1); b.plate(30, 13 + y, 7, 4, stone, 1);
  b.line(36, 17 + y, 38, 12 + y, rgb('#e6d8c3'), 2); b.rect(35, 23 + y, 4, 1, leg[0]!);
  eye(b, 33, 19 + y, '#ffb84a', 3, 2);
  return groundShadow(b.done('#17140f'), 10, 15.2, 8, 2, 0.42);
}

/** 독꼬리: 보랏빛 비늘에, 독주머니가 달린 꼬리를 머리 위로 쳐든다. 오른쪽을 본다. */
export function fineSpitter(frame: number): HTMLCanvasElement {
  const b = new Brush(36, 36), scale = ramp('#5b4b86'), belly = ramp('#b7a7cf'), sac = ramp(frame & 1 ? '#c4f04a' : '#9fd038'), leg = ramp('#40335f'), y = frame & 1;
  for (const [x, up] of [[8, 0], [13, 1], [20, 0], [25, 1]] as const) { const k = up === y ? 0 : 1; b.line(x, 25, x + 2, 31 - k, leg[1]!, 2); b.rect(x + 1, 31 - k, 4, 1, leg[3]!); }
  // 몸 뒤에서 머리 위로 말린 꼬리
  for (const [x1, y1, x2, y2] of [[8, 21, 4, 14], [4, 14, 7, 7], [7, 7, 14, 4]] as const) { b.line(x1, y1 + y, x2, y2 + y, scale[1]!, 4); b.line(x1, y1 - 1 + y, x2, y2 - 1 + y, scale[3]!, 1); }
  b.ball(17, 5.5 + y, 4.8, 4.2, sac, 0.06); b.dot(15, 4 + y, WHITE); b.line(21, 7 + y, 23, 10 + y, leg[1]!, 2);
  b.ball(15, 22 + y, 9, 5.5, scale, 0.14, 3); b.ball(16, 25 + y, 7, 2.6, belly, 0.06);
  for (const x of [9, 13, 17, 21]) { b.line(x + 1, 18 + y, x, 14 + y, sac[1]!, 2); b.dot(x, 13 + y, sac[4]!); }
  b.ball(26, 19 + y, 5.5, 4.6, scale, 0.1); b.rect(29, 20 + y, 5, 3, scale[2]!); b.rect(29, 23 + y, 5, 1, rgb('#1b1030')); b.dot(33, 24 + y, sac[4]!); b.dot(33, 20 + y, leg[0]!);
  eye(b, 26, 18 + y, '#c4f04a', 3, 2);
  return groundShadow(b.done('#150f22'), 9, 16.4, 6.6, 1.9, 0.4);
}

/** 굴곰: 산처럼 굽은 검은 등에 흰 발톱, 어둠 속에서 빛나는 눈. 오른쪽을 본다. */
export function fineCavebear(frame: number): HTMLCanvasElement {
  const b = new Brush(46, 40), fur = ramp('#3b3550'), dark = ramp('#292438'), snout = ramp('#7d6a72'), claw = ramp('#eee8da'), y = frame & 1;
  for (const [x, up] of [[7, 0], [14, 1], [26, 1], [32, 0]] as const) {
    const k = up === y ? 0 : 1;
    b.ball(x + 3, 29, 4, 5, x === 14 || x === 26 ? dark : fur, 0.12); b.rect(x, 33 - k, 8, 3, fur[1]!);
    for (const c of [2, 5, 7]) b.rect(x + c, 35 - k, 1, 2, claw[4]!);
  }
  b.ball(15, 22 + y, 13, 10, fur, 0.18, 3); b.ball(26, 18 + y, 11, 11, fur, 0.18, 5);
  // 등줄기의 거친 털
  for (const [x, dy, h] of [[8, 13, 4], [13, 10, 5], [18, 7, 5], [23, 5, 5], [28, 6, 4]] as const) { b.line(x + 2, dy + 3 + y, x - 1, dy - h + 3 + y, fur[3]!, 2); b.dot(x - 1, dy - h + 2 + y, fur[4]!); }
  for (const [x, dy] of [[9, 24], [14, 28], [20, 25], [25, 29], [18, 18]] as const) b.line(x, dy + y, x + 3, dy + 2 + y, dark[1]!);
  // 옛 흉터
  b.line(20, 13 + y, 26, 19 + y, snout[3]!); b.line(23, 12 + y, 27, 16 + y, snout[3]!);
  b.ball(29, 9 + y, 3, 3, fur, 0.1); b.ball(37, 9 + y, 2.6, 2.6, dark, 0.1);
  b.ball(35, 16 + y, 7, 6.5, fur, 0.12); b.ball(40, 19 + y, 4.6, 3.8, snout, 0.08); b.rect(42, 16 + y, 3, 2, dark[0]!);
  b.rect(36, 22 + y, 8, 1, rgb('#120d18')); b.rect(38, 22 + y, 1, 3, claw[4]!); b.rect(42, 22 + y, 1, 2, claw[4]!);
  eye(b, 34, 14 + y, '#9be8ff', 3, 2);
  return groundShadow(b.done('#0d0a14'), 11.5, 18.3, 9.5, 2.3, 0.45);
}

/** 서리뿔: 얼음 뿔을 인 털북숭이 큰사슴. 목덜미 털이 길고 등에 서리가 앉았다. 오른쪽을 본다. */
export function fineFrosthorn(frame: number): HTMLCanvasElement {
  const b = new Brush(48, 46), fur = ramp('#8fa9bd'), dark = ramp('#4d6479'), mane = ramp('#e4f0f5'), ice = ramp('#7fdcff'), hoof = ramp('#2c3947'), y = frame & 1;
  for (const [x, up] of [[8, 0], [14, 1], [25, 1], [30, 0]] as const) {
    const k = up === y ? 0 : 1, back = x === 14 || x === 25;
    b.line(x + 1, 29, x + 1, 38 - k, (back ? dark : fur)[1]!, 3); b.rect(x, 38 - k, 5, 3, hoof[2]!); b.rect(x, 36 - k, 5, 2, mane[back ? 1 : 3]!);
  }
  b.ball(14, 25 + y, 11, 8.5, fur, 0.16, 3); b.ball(25, 23 + y, 9.5, 9.5, fur, 0.16, 5);
  // 등에 앉은 서리와 옆구리의 짙은 털
  for (const [x, dy, w] of [[6, 18, 5], [12, 16, 6], [19, 14, 6]] as const) { b.rect(x, dy + y, w, 2, mane[4]!); b.rect(x + 1, dy + 2 + y, w - 2, 1, mane[2]!); }
  for (const [x, dy] of [[8, 27], [13, 29], [19, 28]] as const) b.line(x, dy + y, x + 3, dy + 2 + y, dark[2]!);
  // 앞으로 늘어진 목덜미 털
  for (const [x, dy, h] of [[24, 18, 13], [27, 19, 15], [30, 20, 14], [33, 21, 10]] as const) { b.line(x, dy + y, x - 1, dy + h + y, mane[3]!, 3); b.line(x + 1, dy + 2 + y, x, dy + h - 2 + y, mane[4]!, 1); b.dot(x - 1, dy + h + 1 + y, mane[1]!); }
  b.ball(34, 17 + y, 6, 5.5, fur, 0.1); b.ball(39, 20 + y, 4.4, 3.4, mane, 0.08); b.rect(41, 18 + y, 2, 2, hoof[1]!); b.rect(37, 22 + y, 5, 1, dark[0]!);
  b.line(29, 15 + y, 26, 13 + y, fur[2]!, 2);
  // 얼음 뿔: 뒤로 솟았다가 앞으로 갈라진다
  const horn = (x: number, tone: number): void => {
    b.line(x, 13 + y, x - 4, 5 + y, ice[tone]!, 3); b.line(x - 4, 5 + y, x + 1, 1 + y, ice[tone]!, 2); b.line(x - 2, 8 + y, x + 6, 5 + y, ice[tone]!, 2); b.line(x + 6, 5 + y, x + 8, 2 + y, ice[tone + 1]!, 1);
    b.line(x - 1, 12 + y, x - 4, 5 + y, mane[4]!, 1); b.dot(x + 1, 1 + y, WHITE); b.dot(x + 8, 1 + y, WHITE);
  };
  horn(31, 1); horn(35, 2);
  eye(b, 34, 15 + y, '#d8fbff', 3, 2);
  return groundShadow(b.done('#101a26'), 12, 21, 9.5, 2.2, 0.42);
}

/** 용암아귀: 식은 용암 껍질을 두른 커다란 두꺼비. 등에서 불이 새고 입안이 달아올라 있다. 오른쪽을 본다. */
export function fineMagmaw(frame: number): HTMLCanvasElement {
  const b = new Brush(48, 42), crust = ramp('#4a3038'), rock = ramp('#6e4a48'), fire = ramp('#ff6a2c'), glow = ramp('#ffcf5a'), claw = ramp('#d9c3a4'), y = frame & 1;
  for (const [x, up] of [[9, 0], [16, 1], [29, 1], [35, 0]] as const) {
    const k = up === y ? 0 : 1;
    b.ball(x + 2, 29, 4.5, 4.5, crust, 0.16, x); b.rect(x - 1, 34 - k, 8, 3, rock[1]!);
    for (const c of [0, 3, 6]) b.rect(x - 1 + c, 36 - k, 2, 2, claw[3]!);
  }
  b.ball(17, 22 + y, 14, 10.5, crust, 0.2, 3); b.ball(31, 23 + y, 12, 9.5, crust, 0.18, 7);
  // 껍질 틈으로 비치는 용암
  for (const [x, dy, x2, y2] of [[6, 22, 11, 17], [11, 17, 17, 21], [17, 21, 22, 15], [10, 27, 17, 25], [17, 25, 23, 28], [24, 22, 29, 17]] as const) { b.line(x, dy + y, x2, y2 + y, fire[2]!, 2); b.line(x, dy + y, x2, y2 + y, glow[3]!, 1); }
  // 등의 화구
  for (const [x, dy, h] of [[9, 13, 4], [17, 11, 6], [25, 13, 4]] as const) {
    b.ball(x, dy + 1 + y, 4, 3, rock, 0.18, x); b.rect(x - 2, dy - 2 + y, 4, 2, fire[3]!);
    b.line(x, dy - 2 + y, x - 1, dy - 2 - h + y * 2, fire[3]!, 3); b.line(x, dy - 2 + y, x - 1, dy - h + y * 2, glow[4]!, 1);
  }
  // 넓게 벌어진 입
  b.ball(35, 21 + y, 9, 7, rock, 0.14, 2); b.rect(27, 23 + y, 18, 5, fire[1]!); b.rect(28, 24 + y, 17, 3, glow[2]!); b.rect(30, 25 + y, 13, 1, WHITE);
  b.rect(26, 27 + y, 18, 4, rock[1]!); b.rect(26, 27 + y, 18, 1, rock[3]!);
  for (const x of [29, 34, 39, 43]) { b.rect(x, 23 + y, 2, 2, claw[4]!); if (x < 43) b.rect(x + 2, 26 + y, 2, 2, claw[3]!); }
  for (const x of [31, 39]) { b.ball(x, 14 + y, 3.4, 3, rock, 0.08); eye(b, x, 13 + y, '#ffe36a', 3, 2); }
  return groundShadow(b.done('#170b0d'), 12, 19.5, 10.5, 2.4, 0.44);
}

/** 불갈기: 검게 그을린 몸에 타오르는 갈기와 꼬리. 오른쪽을 본다. */
export function fineFiremane(frame: number): HTMLCanvasElement {
  const b = new Brush(38, 36), hide = ramp('#5a2f2a'), coal = ramp('#33232a'), fire = ramp('#ff7a2a'), glow = ramp('#ffd04a'), y = frame & 1;
  for (const [x, up] of [[8, 0], [13, 1], [23, 1], [28, 0]] as const) { const k = up === y ? 0 : 1; b.line(x, 23, x + 1, 31 - k, hide[1]!, 3); b.rect(x, 31 - k, 5, 2, coal[1]!); b.rect(x + 1, 28 - k, 2, 1, fire[3]!); }
  const flame = (x: number, dy: number, h: number, lean: number) => { b.line(x, dy + y, x - lean, dy - h + y, fire[2]!, 3); b.line(x, dy + y, x - lean + 1, dy - h + 3 + y, glow[3]!, 1); b.dot(x - lean, dy - h - 1 + y, fire[4]!); };
  flame(6, 19, 7 + y, 4); flame(4, 17, 4 - y, 2);
  b.ball(14, 20 + y, 9, 6.5, hide, 0.14); b.ball(22, 18 + y, 8, 8, hide, 0.14, 4);
  // 몸의 달아오른 틈
  for (const [x, dy] of [[10, 20], [15, 22], [19, 24]] as const) { b.line(x, dy + y, x + 3, dy - 3 + y, fire[3]!); b.dot(x + 1, dy - 1 + y, glow[4]!); }
  for (const [x, h] of [[13, 7], [17, 10], [21, 11], [25, 9]] as const) flame(x + 2, 14, h + ((x + y) & 1), 3);
  b.ball(29, 15 + y, 5.8, 5.2, hide, 0.1); b.rect(31, 16 + y, 6, 4, hide[2]!); b.rect(31, 20 + y, 5, 1, glow[2]!); b.dot(32, 21 + y, WHITE); b.dot(35, 21 + y, WHITE); b.dot(36, 16 + y, coal[0]!);
  for (const x of [26, 30]) { b.line(x, 11 + y, x - 1, 6 + y, coal[2]!, 2); b.dot(x - 1, 5 + y, fire[4]!); }
  eye(b, 28, 14 + y, '#ffe36a', 3, 2);
  return groundShadow(b.done('#160b0c'), 9.5, 16.4, 7.2, 2, 0.42);
}

/** 땅굴형: 마디진 몸에 삽날 같은 발톱. 오른쪽을 본다. */
export function fineBurrower(frame: number): HTMLCanvasElement {
  const b = new Brush(32, 32), hide = ramp('#9a5c33'), plate = ramp('#6e4326'), claw = ramp('#e6d8c3'), y = frame & 1;
  for (const [x, up] of [[7, 0], [13, 1], [19, 0]] as const) { const k = up === y ? 0 : 1; b.line(x, 21 + y, x + 1, 26 - k, plate[1]!, 3); b.rect(x + 1, 27 - k, 4, 1, claw[3]!); b.rect(x + 2, 28 - k, 3, 1, claw[1]!); }
  b.ball(7, 18 + y, 5, 5, plate, 0.18); b.ball(11, 15.5 + y, 6.5, 7, hide, 0.18, 2); b.ball(16, 14 + y, 7, 8, hide, 0.18, 5);
  for (const x of [9, 14, 19]) for (let j = 6; j < 21; j++) { const at = Math.round(x + ((j - 13) / 7) ** 2 * -3); if (b.filled(at, j + y)) { b.dot(at, j + y, plate[0]!); b.dot(at + 1, j + y, hide[3]!, 0.6); } }
  b.ball(22, 14 + y, 6, 6.5, hide, 0.14, 8);
  for (const [x, h] of [[8, 9], [13, 6], [18, 5]] as const) { b.rect(x, h + y - 1, 2, 3, claw[2]!); b.dot(x, h + y - 2, claw[4]!); }
  b.line(26, 11 + y, 30, 13 + y, claw[3]!, 2); b.line(26, 18 + y, 30, 16 + y, claw[1]!, 2); b.rect(25, 14 + y, 3, 2, rgb('#2a130a'));
  eye(b, 21, 11 + y, '#ffae38');
  return groundShadow(b.done('#1c0f08'), 8, 14, 6, 1.9, 0.4);
}

export function fineMound(frame: number): HTMLCanvasElement {
  const b = new Brush(32, 24), soil = ramp('#7d5735'), s = frame & 1;
  b.ball(16 + s, 17, 13, 5.5, ramp('#5e4128'), 0.3, 4); b.ball(15 - s, 13.5, 9, 5.5, soil, 0.35, 7);
  b.ball(16, 11, 4.5, 2, [rgb('#2a190d'), rgb('#3d2817')], 0.2);
  for (const [x, y, r] of [[5, 16, 2.4], [26, 15, 2.2], [22, 19, 1.8], [10, 19, 1.6]] as const) b.ball(x + s, y, r, r * 0.8, ramp('#a3774c'), 0.2);
  b.ball(12 + s * 3, 6 - s * 2, 1.7, 1.5, ramp('#b98556'), 0); b.ball(20 - s, 7 + s * 2, 1.3, 1.2, ramp('#b98556'), 0);
  return b.done('#21150b');
}

/** 정전 사냥꾼: 전기를 두른 해파리. */
export function fineAttracted(frame: number): HTMLCanvasElement {
  const b = new Brush(32, 32), bell = ramp('#7a3fc0'), arc = ramp('#42d8ff'), y = (frame & 1) * 2;
  for (const [i, x] of [9, 13, 18, 22].entries()) for (let j = 0; j < 9; j++) {
    const at = x + Math.round(Math.sin(j * 0.8 + i * 1.7 + frame * 2.2) * 1.6);
    b.rect(at, 17 + y + j, j < 6 ? 2 : 1, 1, j > 5 ? arc[3]! : j % 3 === 2 ? arc[2]! : bell[1]!);
  }
  b.ball(16, 13 + y, 9.5, 8.5, bell, 0.08);
  for (let x = 7; x < 25; x++) { b.dot(x, 18 + y - (x % 4 === 0 ? 1 : 0), bell[0]!); if (x % 4 === 2) b.dot(x, 19 + y, bell[3]!); }
  b.ball(16, 13 + y, 5.4, 4.6, ramp('#b866ff'), 0.05); b.ball(16, 13 + y, 3, 2.6, [rgb('#e0b8ff'), rgb('#f6e8ff'), WHITE], 0);
  b.rect(15, 11 + y, 2, 4, bell[0]!); b.rect(10, 7 + y, 4, 1, bell[4]!); b.rect(8, 9 + y, 2, 2, bell[4]!);
  for (const m of [0, 1]) {
    const x = m ? 27 : 4, d = m ? 1 : -1, k = m === (frame & 1) ? 2 : 0;
    b.line(x - d * 3, 9 + k, x, 11 + k, arc[3]!); b.line(x, 11 + k, x - d * 2, 14 + k, arc[4]!); b.line(x - d * 2, 14 + k, x + d, 17 + k, arc[2]!);
  }
  return groundShadow(b.done('#150821'), 8, 14.4, 4.6, 1.5, 0.34);
}

/** 비행형: 결맥이 비치는 막 날개. */
export function fineFlyer(frame: number): HTMLCanvasElement {
  const b = new Brush(44, 28), wing = ramp('#3a88ad'), body = ramp('#3a6480'), up = frame === 0;
  for (const m of [-1, 1]) {
    const at = (d: number) => 22 + m * d - (m < 0 ? 1 : 0);
    for (let d = 4; d < 21; d++) {
      const t = (d - 4) / 16, arch = Math.round(Math.sin(t * 2.4) * 6);
      const top = up ? 11 - arch - Math.round(t * 3) : 12 + Math.round(t * 6) - Math.round(arch * 0.4);
      const deep = Math.max(1, Math.round((1 - t) * 6 + (d % 5 === 0 ? 0 : 2)));
      for (let j = 0; j < deep; j++) b.dot(at(d), top + j, j === 0 ? wing[4]! : d % 5 === 0 ? wing[0]! : j >= deep - 1 ? wing[1]! : t > 0.55 ? wing[2]! : wing[3]!);
    }
    b.dot(at(21), up ? 3 : 18, WHITE);
  }
  b.ball(22, 14.5, 5.5, 7, body, 0.16); b.ball(22, 9.5, 5, 4.2, ramp('#4a7f9e'), 0.1);
  for (const y of [15, 18]) for (let x = 18; x < 27; x++) if (b.filled(x, y)) b.dot(x, y, body[0]!, 0.7);
  for (const x of [19, 24]) { b.rect(x, 21, 1, 3, body[0]!); b.rect(x - 1, 24, 1, 1, rgb('#e6c28a')); b.rect(x + 1, 24, 1, 1, rgb('#e6c28a')); }
  for (const x of [18, 25]) { b.rect(x, 4, 1, 3, body[1]!); b.dot(x, 3, wing[4]!); }
  eye(b, 18, 8, '#ffd24a', 2, 3); eye(b, 24, 8, '#ffd24a', 2, 3); b.rect(21, 11, 3, 2, rgb('#e6c28a')); b.rect(22, 13, 1, 2, rgb('#b98b50'));
  return b.done('#0c1a24');
}

/** 중장갑: 겹겹의 앞판과 물렁한 뒤. 오른쪽을 본다. */
export function fineTank(frame: number): HTMLCanvasElement {
  const b = new Brush(48, 44), steel = ramp('#6c7783'), front = ramp('#a3afbc'), flesh = ramp('#a04a5c'), leg = ramp('#454d58'), k = frame & 1;
  for (const [x, up] of [[8, 0], [21, 1], [33, 0]] as const) { const y = up === k ? 0 : 2; b.plate(x, 30, 8, 9 - y, leg, 1); b.rect(x - 1, 38 - y, 10, 3, leg[1]!); for (const d of [0, 3, 6]) b.rect(x + d, 39 - y, 2, 2, rgb('#d8cbb4')); }
  b.ball(13, 23, 10.5, 10, flesh, 0.22, 6);
  for (const [x, y, r] of [[8, 19, 2.4], [12, 27, 2], [6, 26, 1.7]] as const) { b.ball(x, y, r, r, ramp('#d27a88'), 0); b.dot(x, y, flesh[0]!); }
  b.ball(26, 20, 14, 13.5, steel, 0.1, 3);
  // 겹친 판: 판마다 앞 가장자리가 빛난다.
  for (const [x, tone] of [[19, 0], [27, 1], [35, 2]] as const) for (let y = 6; y < 35; y++) {
    const at = Math.round(x + 3 - ((y - 20) / 13) ** 2 * 5);
    if (!b.filled(at, y)) continue;
    b.dot(at, y, steel[0]!); b.dot(at + 1, y, tone ? front[3]! : steel[4]!); b.dot(at + 2, y, steel[3]!);
  }
  b.ball(37, 22, 6.5, 12, front, 0.08, 9);
  for (const [x, y] of [[22, 12], [22, 28], [30, 11], [30, 30]] as const) { b.rect(x, y, 2, 2, steel[4]!); b.dot(x + 1, y + 1, steel[0]!); }
  b.line(26, 17, 30, 22, steel[0]!); b.line(27, 17, 31, 22, steel[4]!);
  // 뿔과 눈
  b.line(41, 18, 46, 13, rgb('#e6d8c3'), 2); b.dot(47, 12, WHITE); b.line(41, 29, 45, 27, rgb('#cbbb9f'), 2);
  eye(b, 37, 19, '#ff5b3d', 4, 3); b.rect(36, 17, 6, 1, front[0]!); b.rect(39, 26, 4, 1, front[0]!);
  return groundShadow(b.done('#12161b'), 12, 20, 9.5, 2.3, 0.44);
}

/** 포자형: 갓을 부풀렸다 오므리는 버섯. */
export function fineSpore(frame: number): HTMLCanvasElement {
  const b = new Brush(36, 40), cap = ramp('#86a834'), stem = ramp('#a59a62'), p = frame & 1;
  b.plate(10, 29, 6, 7, ramp('#5f5534'), 1); b.plate(20, 29, 6, 7, ramp('#5f5534'), 1);
  b.ball(18, 25, 9, 8.5, stem, 0.16);
  for (let x = 8; x < 29; x++) if (x % 2) b.rect(x, 18, 1, 3, stem[0]!);
  b.ball(18, 18.5 - p, 16, 14.5 + p, cap, 0.12, 5, (_, y) => y < 19);
  for (let x = 3; x < 33; x++) if (b.filled(x, 18)) { b.dot(x, 18, cap[0]!); if (x % 5 === 0) b.rect(x, 19, 1, 2 + (x % 3), cap[1]!); }
  for (const [x, y, r] of [[11, 9, 2.8], [21, 7, 2.1], [26, 13, 2.4], [6, 15, 1.7], [17, 14, 1.8]] as const) { b.ball(x, y - p, r, r * 0.8, ramp('#d8f07a'), 0); b.dot(x - 1, y - p - 1, WHITE); }
  eye(b, 13, 24, '#ffd24a', 3, 3); eye(b, 21, 24, '#ffd24a', 3, 3); b.rect(16, 29, 5, 2, rgb('#2a1e10')); b.dot(17, 29, WHITE); b.dot(19, 29, WHITE);
  if (p) for (const [x, y] of [[3, 24], [32, 23], [6, 29]] as const) b.dot(x, y, rgb('#d8f07a'));
  return groundShadow(b.done('#1a1e0c'), 9, 18, 6.4, 1.8, 0.4);
}

/** 둥지: 뿌리가 뻗은 살덩이와 뛰는 알주머니. */
export function fineNest(size: 'small' | 'medium' | 'large', frame: number): HTMLCanvasElement {
  const dim = size === 'large' ? 64 : size === 'medium' ? 48 : 36, r = dim * 0.36, c = dim / 2, cy = c + 3, p = frame & 1;
  const b = new Brush(dim, dim), flesh = ramp('#7d2c48'), root = ramp('#4a1a30'), sac = ramp(p ? '#ff5ed6' : '#c9349f');
  const arms = size === 'small' ? 6 : 9;
  for (let i = 0; i < arms; i++) {
    const a = i / arms * Math.PI * 2 + 0.3, x = c + Math.cos(a) * r * 0.7, y = cy + Math.sin(a) * r * 0.6;
    const ex = c + Math.cos(a + 0.2) * r * 1.3, ey = cy + Math.sin(a + 0.2) * r * 0.98;
    b.line(x, y, ex, ey, root[2]!, 3); b.line(x, y - 1, ex, ey - 1, root[3]!); b.dot(ex + 1, ey + 2, root[1]!);
  }
  b.ball(c, cy, r, r * 0.86, root, 0.2, 2); b.ball(c - r * 0.1, cy - r * 0.14, r * 0.84, r * 0.72, flesh, 0.24, 5);
  // 살결의 주름
  for (let i = 0; i < 5; i++) for (let t = 0; t < 14; t++) {
    const a = i * 1.26 + t * 0.055, d = r * (0.3 + t * 0.038), x = c + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.8;
    b.dot(x, y, flesh[0]!); b.dot(x, y - 1, flesh[3]!, 0.6);
  }
  for (const [dx, dy] of [[-0.62, -0.42], [0.1, -0.78], [0.66, -0.3]] as const) { const x = Math.round(c + dx * r), y = Math.round(cy + dy * r); b.rect(x, y - 4, 1, 5, rgb('#f0cdb8')); b.rect(x + 1, y - 2, 1, 4, rgb('#a87366')); }
  const sacs: ReadonlyArray<readonly [number, number, number]> = [[0, -0.1, 0.27], ...(size === 'small' ? [] : [[-0.5, 0.2, 0.16], [0.5, 0.12, 0.17]] as const), ...(size === 'large' ? [[-0.24, 0.5, 0.13], [0.28, -0.52, 0.14], [0.3, 0.5, 0.11]] as const : [])];
  sacs.forEach(([dx, dy, q], i) => {
    const x = c + dx * r, y = cy + dy * r, rr = q * r + (i % 2 === p ? 0.6 : 0);
    b.ball(x, y + 0.5, rr + 1.4, rr + 1.2, [root[0]!, root[0]!, root[1]!], 0); b.ball(x, y, rr, rr, i ? ramp('#ff7a90') : sac, 0.05); b.rect(x - rr * 0.4, y - rr * 0.5, Math.max(1, rr * 0.4), 1, WHITE as Rgb);
  });
  return groundShadow(b.done('#170712'), dim / 4, dim / 2 - 2.5, r / 2 + 1, 2.8, 0.46);
}
