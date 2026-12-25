import { personShot } from '../three/portrait';
import { ItemId, type CardId } from '../../core';
import {
  buildChargerCanvas, buildRepairDroneCanvas, buildStoneWallBuiltCanvas, buildTankCanvas, buildTurretBarrelCanvas, buildTurretBaseCanvas,
  buildWoodWallCanvas, coarseArt, smoothNoise,
} from '../render/pixelSprites';
import { getItemSprite } from './pixelUiSprites';

/** 카드 그림 크기(픽셀). 화면에서는 정수배로 키운다. */
export const CARD_ART_W = 60;
export const CARD_ART_H = 40;
const GROUND = 31;

/** 묶음마다 다른 하늘색. 위에서 아래로 네 단. */
const SKIES = {
  화력: ['#2a1420', '#5a2226', '#a2442a', '#e88a3c'],
  기지: ['#0d2230', '#14404a', '#22705c', '#6cbf78'],
  개척자: ['#101a3a', '#1c3a68', '#2c6c9c', '#79c4dc'],
  도박: ['#1a0f33', '#3a1c5e', '#74338f', '#d07ad6'],
} as const;
export type CardSky = keyof typeof SKIES;

type Ctx = CanvasRenderingContext2D;
const box = (ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };

/** 색 줄무늬 사이를 점무늬로 섞은 하늘, 먼 산, 땅. */
function backdrop(ctx: Ctx, sky: CardSky, salt: number): void {
  const colors = SKIES[sky];
  for (let y = 0; y < GROUND; y++) for (let x = 0; x < CARD_ART_W; x++) {
    const v = (y / GROUND) * 3 + ((x + y) % 2 ? 0.22 : -0.22);
    box(ctx, x, y, 1, 1, colors[Math.max(0, Math.min(3, Math.round(v)))]!);
  }
  for (let i = 0; i < 9; i++) box(ctx, (i * 23 + salt * 11) % CARD_ART_W, (i * 7 + salt * 3) % 13, 1, 1, i % 3 ? '#ffffff66' : '#ffffffcc');
  for (let x = 0; x < CARD_ART_W; x++) {
    const far = Math.round(19 + smoothNoise(x / 9, salt, 71) * 9);
    box(ctx, x, far, 1, GROUND - far, '#0b142055');
    const near = Math.round(25 + smoothNoise(x / 5, salt, 72) * 5);
    box(ctx, x, near, 1, GROUND - near, '#0b142077');
  }
  box(ctx, 0, GROUND, CARD_ART_W, CARD_ART_H - GROUND, '#1b2a2c');
  box(ctx, 0, GROUND, CARD_ART_W, 1, '#4c6f58');
  for (let i = 0; i < 16; i++) box(ctx, (i * 17 + salt * 5) % CARD_ART_W, GROUND + 2 + (i * 5) % 6, 2, 1, i % 2 ? '#27403a' : '#121e22');
}

/** 발이 (x, y)에 닿게 놓는다. */
function stand(ctx: Ctx, sprite: HTMLCanvasElement, x: number, y: number, flip = false): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y - sprite.height + 2));
  if (flip) { ctx.translate(sprite.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(sprite, 0, 0);
  ctx.restore();
}
function turret(ctx: Ctx, x: number, y: number, barrels: readonly number[] = [0]): void {
  stand(ctx, buildTurretBaseCanvas(), x, y);
  for (const dy of barrels) ctx.drawImage(buildTurretBarrelCanvas(), x + 3, y - 14 + dy);
}
function spark(ctx: Ctx, x: number, y: number, r: number, color = '#ffd659'): void {
  box(ctx, x - r, y, r * 2 + 1, 1, color); box(ctx, x, y - r, 1, r * 2 + 1, color);
  box(ctx, x - 1, y - 1, 3, 3, color); box(ctx, x, y, 1, 1, '#ffffff');
}
function plus(ctx: Ctx, x: number, y: number): void { box(ctx, x - 2, y, 5, 1, '#8dffaa'); box(ctx, x, y - 2, 1, 5, '#8dffaa'); box(ctx, x, y, 1, 1, '#ffffff'); }
function big(ctx: Ctx, id: ItemId, x: number, y: number, scale: number): void { const s = getItemSprite(id); ctx.drawImage(s, x, y, s.width * scale, s.height * scale); }

/** 개척자. 게임 속 3D 몸을 작게 찍는다. */
function person(ctx: Ctx, x: number, y: number, suit = '#e07a3c', visor?: string): void {
  const sprite = personShot(suit, visor, {}, 0.6, 20, 25);
  stand(ctx, sprite, x + 4 - sprite.width / 2, y);
}
function lying(ctx: Ctx, x: number, y: number): void {
  box(ctx, x - 1, y - 7, 16, 8, '#131a24'); box(ctx, x, y - 6, 6, 6, '#f1ead8'); box(ctx, x + 1, y - 5, 3, 4, '#8a3d4c'); box(ctx, x + 6, y - 5, 5, 5, '#a8522a'); box(ctx, x + 11, y - 4, 3, 3, '#3f5266');
}
/** 가운데가 밝은 불꽃. */
function flame(ctx: Ctx, x: number, y: number, h: number): void {
  for (let i = 0; i < h; i++) {
    const w = Math.max(1, Math.round((1 - i / h) * h * 0.55 + (i % 3 === 0 ? 1 : 0)));
    box(ctx, x - w, y - i, w * 2, 1, i < h * 0.5 ? '#ffd659' : '#ff7a3c');
    if (i < h * 0.4) box(ctx, x - Math.floor(w / 2), y - i, w, 1, '#fff2cf');
  }
}
function bolt(ctx: Ctx, points: readonly (readonly [number, number])[], color = '#5ee0ff'): void {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!;
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
    for (let k = 0; k <= n; k++) {
      const x = Math.round(ax + ((bx - ax) * k) / n), y = Math.round(ay + ((by - ay) * k) / n);
      box(ctx, x - 1, y, 3, 1, `${color}77`); box(ctx, x, y - 1, 1, 2, '#ffffff');
    }
  }
}
function ring(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x + 0.5, y + 0.5, r, 0, Math.PI * 2); ctx.stroke();
}
function blast(ctx: Ctx, x: number, y: number, r: number): void {
  for (const [k, color] of [[1, '#a2442a'], [0.78, '#ff7a3c'], [0.5, '#ffd659'], [0.26, '#ffffff']] as const) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.hypot(dx, dy) < r * k * (0.86 + 0.2 * Math.sin(Math.atan2(dy, dx) * 7))) box(ctx, x + dx, y + dy, 1, 1, color);
    }
  }
}
function snow(ctx: Ctx, x: number, y: number, r: number): void {
  box(ctx, x - r, y, r * 2 + 1, 1, '#d8f3ff'); box(ctx, x, y - r, 1, r * 2 + 1, '#d8f3ff');
  for (let i = 1; i < r; i++) for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) box(ctx, x + i * sx, y + i * sy, 1, 1, '#9fd8ff');
}
function moon(ctx: Ctx, x: number, y: number): void {
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (Math.hypot(dx, dy) < 5.4 && Math.hypot(dx - 3, dy + 2) > 4.6) box(ctx, x + dx, y + dy, 1, 1, '#ffe9a8');
}
function core(ctx: Ctx, x: number, y: number, glow = '#5ee0ff'): void {
  box(ctx, x - 1, y - 17, 16, 18, '#131a24'); box(ctx, x, y - 16, 14, 16, '#5c728a'); box(ctx, x, y - 16, 14, 2, '#a9bfd4'); box(ctx, x + 3, y - 12, 8, 8, '#131a24'); box(ctx, x + 4, y - 11, 6, 6, glow); box(ctx, x + 5, y - 10, 2, 2, '#ffffff');
}

const SCENES: Record<CardId, readonly [CardSky, (ctx: Ctx) => void]> = {
  pierce: ['화력', (ctx) => {
    stand(ctx, buildChargerCanvas(0), 21, GROUND + 4, true);
    stand(ctx, buildChargerCanvas(1), 40, GROUND + 4, true);
    box(ctx, 0, 24, 60, 3, '#ff9c5466'); box(ctx, 0, 25, 60, 1, '#ffe9a8'); box(ctx, 52, 24, 6, 3, '#ffd659'); box(ctx, 58, 25, 2, 1, '#ffffff');
    spark(ctx, 23, 25, 3); spark(ctx, 42, 25, 3);
  }],
  twin: ['화력', (ctx) => {
    turret(ctx, 12, GROUND + 5, [-3, 3]);
    for (const [y, xs] of [[23, [36, 46, 55]], [29, [40, 50]]] as const) for (const x of xs) { box(ctx, x - 5, y, 5, 1, '#ff9c54aa'); box(ctx, x, y - 1, 3, 2, '#ffe9a8'); }
    spark(ctx, 32, 23, 3); spark(ctx, 32, 29, 2, '#ff9c54');
  }],
  tower: ['화력', (ctx) => {
    for (let r = 26; r <= 42; r += 8) { ctx.strokeStyle = '#ffd65955'; ctx.beginPath(); ctx.arc(20.5, 14.5, r, -0.5, 0.75); ctx.stroke(); }
    for (const x of [13, 27]) { box(ctx, x - 1, 17, 4, 19, '#1b120a'); box(ctx, x, 17, 2, 18, '#a8703b'); }
    for (let i = 0; i < 12; i++) { box(ctx, 15 + i, 20 + i, 2, 1, '#6b4423'); box(ctx, 26 - i, 20 + i, 2, 1, '#87572c'); }
    box(ctx, 9, 15, 24, 4, '#1b120a'); box(ctx, 10, 16, 22, 2, '#c48d4f');
    turret(ctx, 13, 15);
  }],
  thorns: ['기지', (ctx) => {
    for (let i = 0; i < 2; i++) stand(ctx, buildStoneWallBuiltCanvas(), 6 + i * 15, GROUND + 5);
    for (const [x, y] of [[36, 17], [37, 23], [36, 29]] as const) { box(ctx, x - 1, y - 1, 4, 4, '#131a24'); box(ctx, x - 1, y, 5, 2, '#dce8f5'); box(ctx, x + 4, y, 3, 1, '#ffffff'); }
    for (const x of [9, 16, 24, 31]) { box(ctx, x - 1, 13, 3, 4, '#131a24'); box(ctx, x, 12, 1, 4, '#dce8f5'); }
    stand(ctx, buildChargerCanvas(0), 43, GROUND + 5, true);
    spark(ctx, 43, 24, 3, '#ff6e66');
  }],
  mend: ['기지', (ctx) => {
    stand(ctx, buildWoodWallCanvas(), 7, GROUND + 5); stand(ctx, buildWoodWallCanvas(), 22, GROUND + 5);
    ctx.globalAlpha = 0.45; stand(ctx, buildWoodWallCanvas(), 37, GROUND + 5); ctx.globalAlpha = 1;
    for (let y = 18; y < 36; y += 3) { box(ctx, 37, y, 1, 2, '#8dffaa'); box(ctx, 52, y, 1, 2, '#8dffaa'); }
    ctx.drawImage(buildRepairDroneCanvas(), 38, 2);
    box(ctx, 44, 13, 2, 6, '#8dffaa55'); plus(ctx, 33, 11); plus(ctx, 55, 14); plus(ctx, 14, 10);
  }],
  mines: ['기지', (ctx) => {
    box(ctx, 0, 27, 60, 6, '#131a24'); box(ctx, 0, 28, 60, 2, '#5c728a');
    for (let x = 2; x < 60; x += 7) { box(ctx, x, 30, 4, 3, '#2b3440'); box(ctx, x + 1, 31, 2, 1, '#8faac4'); }
    box(ctx, 0, 6, 15, 22, '#131a24'); box(ctx, 1, 7, 13, 21, '#3f5266'); box(ctx, 1, 7, 13, 2, '#8faac4'); box(ctx, 3, 12, 5, 4, '#ffd659'); box(ctx, 8, 18, 7, 10, '#0d141c'); box(ctx, 4, 1, 4, 6, '#4c5c70');
    for (const [x, y, r] of [[8, -1, 3], [12, 2, 2]] as const) box(ctx, x, y, r, r, '#cfd8d577');
    big(ctx, ItemId.Arrow, 19, 14, 1); big(ctx, ItemId.Arrow, 34, 14, 1); big(ctx, ItemId.Arrow, 49, 14, 1);
  }],
  mechanic: ['개척자', (ctx) => {
    stand(ctx, buildStoneWallBuiltCanvas(), 2, GROUND + 5); stand(ctx, buildStoneWallBuiltCanvas(), 42, GROUND + 5);
    big(ctx, ItemId.IronWrench, 14, 2, 2);
    spark(ctx, 42, 8, 4); spark(ctx, 48, 15, 2, '#5ee0ff'); plus(ctx, 9, 11); plus(ctx, 53, 9);
  }],
  marksman: ['개척자', (ctx) => {
    const boss = buildTankCanvas(0);
    ctx.drawImage(boss, 22, 36 - boss.height * 1.5, boss.width * 1.5, boss.height * 1.5);
    ctx.strokeStyle = '#ff6e66'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(34.5, 20.5, 11, 0, Math.PI * 2); ctx.stroke();
    for (const [x, y, w, h] of [[34, 5, 1, 9], [34, 27, 1, 9], [19, 20, 9, 1], [41, 20, 9, 1]] as const) box(ctx, x, y, w, h, '#ff6e66');
    box(ctx, 33, 19, 3, 3, '#ffffff'); box(ctx, 34, 20, 1, 1, '#ff3b3b');
    big(ctx, ItemId.Bow, 0, 25, 1);
  }],
  overcharge: ['도박', (ctx) => {
    big(ctx, ItemId.BatteryItem, 14, 3, 2);
    for (const [x, y, d] of [[8, 6, 1], [50, 4, -1], [54, 20, -1]] as const) for (let i = 0; i < 9; i++) {
      box(ctx, x + (i % 4 < 2 ? i % 4 : 4 - i % 4) * d, y + i, 2, 1, i % 2 ? '#ffffff' : '#ffe066');
    }
    spark(ctx, 30, 3, 4, '#ffe066'); spark(ctx, 13, 24, 2, '#e08aff'); spark(ctx, 47, 27, 3, '#e08aff');
  }],
  lastblast: ['화력', (ctx) => {
    stand(ctx, buildChargerCanvas(0), 1, GROUND + 5); stand(ctx, buildChargerCanvas(1), 44, GROUND + 5, true);
    blast(ctx, 30, 20, 15); turret(ctx, 21, GROUND + 5);
    for (const [x, y] of [[12, 7], [47, 5], [40, 2], [18, 3]] as const) box(ctx, x, y, 3, 2, '#8faac4');
  }],
  chain: ['화력', (ctx) => {
    turret(ctx, 0, GROUND + 4);
    stand(ctx, buildChargerCanvas(0), 21, GROUND + 4, true); stand(ctx, buildChargerCanvas(1), 43, GROUND + 6, true);
    bolt(ctx, [[17, 21], [23, 17], [28, 24]]); bolt(ctx, [[29, 23], [35, 13], [41, 19], [50, 26]]); bolt(ctx, [[29, 23], [37, 7], [44, 10], [54, 3]]);
    spark(ctx, 29, 24, 4, '#5ee0ff'); spark(ctx, 51, 27, 3, '#5ee0ff');
  }],
  execute: ['화력', (ctx) => {
    ctx.globalAlpha = 0.55; stand(ctx, buildChargerCanvas(0), 23, GROUND + 5, true); ctx.globalAlpha = 1;
    box(ctx, 19, 8, 22, 4, '#0a0f17'); box(ctx, 20, 9, 3, 2, '#ff5252');
    for (let i = 0; i < 26; i++) { box(ctx, 17 + i, 34 - i, 2, 1, '#ffffff'); box(ctx, 17 + i, 35 - i, 3, 1, '#ff9c54'); }
    spark(ctx, 30, 21, 5, '#ff6e66');
  }],
  recycle: ['화력', (ctx) => {
    ctx.strokeStyle = '#8dffaa'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(30, 19, 14, -2.6, -0.4); ctx.stroke(); ctx.beginPath(); ctx.arc(30, 19, 14, 0.5, 2.7); ctx.stroke();
    for (let i = 0; i < 4; i++) { box(ctx, 40 + i, 10 + i, 7 - i * 2 > 0 ? 7 - i * 2 : 1, 1, '#8dffaa'); box(ctx, 14 + i, 27 - i, 7 - i * 2 > 0 ? 7 - i * 2 : 1, 1, '#8dffaa'); }
    big(ctx, ItemId.Arrow, 22, 11, 1);
  }],
  firstshot: ['화력', (ctx) => {
    stand(ctx, buildChargerCanvas(0), 38, GROUND + 5, true); turret(ctx, 2, GROUND + 5);
    box(ctx, 20, 25, 20, 3, '#ff9c5488'); box(ctx, 20, 26, 20, 1, '#fff2cf'); blast(ctx, 41, 25, 6);
    for (const [x, h] of [[29, 9], [47, 7]] as const) { box(ctx, x, 6, 2, h, '#ffd659'); box(ctx, x, 7 + h, 2, 2, '#ffd659'); }
  }],
  fire: ['화력', (ctx) => {
    turret(ctx, 1, GROUND + 5); for (const x of [22, 29]) { box(ctx, x, 25, 5, 2, '#ff7a3c'); box(ctx, x + 3, 25, 2, 1, '#fff2cf'); }
    flame(ctx, 47, GROUND + 3, 25); stand(ctx, buildChargerCanvas(0), 39, GROUND + 5, true); flame(ctx, 41, GROUND + 4, 9); flame(ctx, 54, GROUND + 4, 11);
  }],
  frost: ['화력', (ctx) => {
    turret(ctx, 1, GROUND + 5); for (const x of [22, 30]) { box(ctx, x, 25, 5, 2, '#5ecbff'); box(ctx, x + 3, 25, 2, 1, '#ffffff'); }
    stand(ctx, buildChargerCanvas(0), 40, GROUND + 5, true);
    ctx.globalAlpha = 0.5; box(ctx, 38, 18, 19, 18, '#9fd8ff'); ctx.globalAlpha = 1; box(ctx, 38, 18, 19, 1, '#ffffff'); box(ctx, 38, 18, 1, 18, '#ffffff'); box(ctx, 42, 21, 1, 7, '#ffffff');
    snow(ctx, 31, 9, 5); snow(ctx, 50, 8, 4); snow(ctx, 16, 7, 3);
  }],
  sticky: ['기지', (ctx) => {
    box(ctx, 4, 31, 52, 7, '#3f7a35'); box(ctx, 7, 30, 46, 2, '#8fdc5a'); for (const [x, y] of [[12, 34], [25, 35], [40, 34], [49, 36]] as const) { box(ctx, x, y, 4, 2, '#8fdc5a'); box(ctx, x + 1, y, 1, 1, '#ffffff'); }
    stand(ctx, buildChargerCanvas(0), 23, GROUND + 4, true); for (const x of [25, 30, 36]) box(ctx, x, 28, 2, 6, '#8fdc5a');
    big(ctx, ItemId.ShockMine, 43, 20, 1); big(ctx, ItemId.ShockMine, 2, 20, 1);
  }],
  double: ['기지', (ctx) => {
    ctx.globalAlpha = 0.55; stand(ctx, buildStoneWallBuiltCanvas(), 15, GROUND + 1); ctx.globalAlpha = 1;
    stand(ctx, buildStoneWallBuiltCanvas(), 21, GROUND + 5); bolt(ctx, [[28, 17], [31, 23], [27, 28], [30, 35]], '#131a24');
    stand(ctx, buildChargerCanvas(0), 41, GROUND + 5, true); spark(ctx, 39, 25, 4);
    ring(ctx, 24, 22, 17, '#62d88aaa'); plus(ctx, 9, 10);
  }],
  shockwall: ['기지', (ctx) => {
    stand(ctx, buildStoneWallBuiltCanvas(), 5, GROUND + 5); stand(ctx, buildStoneWallBuiltCanvas(), 21, GROUND + 5);
    bolt(ctx, [[5, 15], [12, 20], [18, 14], [27, 19], [36, 13]]); bolt(ctx, [[6, 29], [15, 25], [24, 31], [36, 26]]); bolt(ctx, [[37, 24], [41, 19], [48, 26]], '#ffe066');
    stand(ctx, buildChargerCanvas(1), 42, GROUND + 5, true); spark(ctx, 41, 25, 4, '#5ee0ff');
  }],
  door: ['기지', (ctx) => {
    stand(ctx, buildStoneWallBuiltCanvas(), 0, GROUND + 5); stand(ctx, buildStoneWallBuiltCanvas(), 44, GROUND + 5);
    box(ctx, 16, 11, 28, 26, '#131a24'); box(ctx, 18, 13, 24, 23, '#17384a'); box(ctx, 18, 13, 5, 23, '#8faac4'); box(ctx, 37, 13, 5, 23, '#8faac4'); box(ctx, 26, 8, 8, 3, '#8dffaa');
    person(ctx, 26, GROUND + 5);
  }],
  backup: ['기지', (ctx) => {
    box(ctx, 0, 0, 60, 31, '#060a1099'); core(ctx, 8, GROUND + 4, '#ffd659'); ring(ctx, 15, 24, 14, '#ffd65966');
    big(ctx, ItemId.BatteryItem, 36, 18, 1); bolt(ctx, [[36, 27], [30, 24], [23, 27]], '#ffe066'); for (const [x, y] of [[44, 4], [43, 7], [46, 9], [45, 12]] as const) box(ctx, x, y, 4, 3, '#ffe066');
  }],
  rearm: ['기지', (ctx) => {
    blast(ctx, 17, 20, 13); ctx.globalAlpha = 0.65; blast(ctx, 43, 20, 13); ctx.globalAlpha = 1; big(ctx, ItemId.ShockMine, 22, 22, 1);
    for (const [x, n] of [[16, 1], [42, 2]] as const) for (let i = 0; i < n; i++) { box(ctx, x + i * 4 - 1, 16, 4, 9, '#131a24'); box(ctx, x + i * 4, 17, 2, 7, '#ffffff'); }
  }],
  decoy: ['기지', (ctx) => {
    for (const r of [9, 14, 19]) ring(ctx, 30, 20, r, '#e08affaa');
    big(ctx, ItemId.DecoyBeaconItem, 22, 18, 1); stand(ctx, buildChargerCanvas(0), 1, GROUND + 5); stand(ctx, buildChargerCanvas(1), 44, GROUND + 5, true);
    box(ctx, 28, 9, 4, 3, '#ff6e90'); box(ctx, 27, 8, 2, 2, '#ff6e90'); box(ctx, 31, 8, 2, 2, '#ff6e90'); box(ctx, 29, 12, 2, 1, '#ff6e90');
  }],
  phoenix: ['개척자', (ctx) => {
    for (const s of [-1, 1]) for (let i = 0; i < 17; i++) { const h = 12 - Math.abs(i - 7); box(ctx, 30 + s * (5 + i) - (s < 0 ? 1 : 0), 24 - i, 2, Math.max(2, h), i % 3 ? '#ff7a3c' : '#ffd659'); }
    flame(ctx, 30, GROUND + 5, 31); person(ctx, 26, GROUND + 5, '#ffd659', '#ff7a3c');
  }],
  bombbag: ['개척자', (ctx) => {
    for (const [x, a] of [[14, '33'], [21, '66'], [28, 'aa']] as const) box(ctx, x, 20, 6, 14, `#5ecbff${a}`);
    person(ctx, 36, GROUND + 5); blast(ctx, 10, 25, 9); big(ctx, ItemId.FragGrenade, 20, 21, 1);
    for (const y of [16, 22, 28]) box(ctx, 47, y, 8, 1, '#ffffffaa');
  }],
  comrade: ['개척자', (ctx) => {
    ctx.fillStyle = '#5ecbff33'; ctx.beginPath(); ctx.arc(30, 24, 18, 0, Math.PI * 2); ctx.fill(); ring(ctx, 30, 24, 18, '#5ecbff');
    person(ctx, 20, GROUND + 5); person(ctx, 33, GROUND + 5, '#3f8fc9', '#ffd659'); box(ctx, 27, 28, 6, 2, '#f1ead8');
    for (const [x, y] of [[5, 13], [54, 16], [50, 6]] as const) spark(ctx, x, y, 2, '#ff6e66');
  }],
  rescue: ['개척자', (ctx) => {
    lying(ctx, 8, GROUND + 5); person(ctx, 26, GROUND + 5, '#3f8fc9', '#ffd659'); box(ctx, 20, 29, 7, 2, '#ffe0a8');
    box(ctx, 41, 9, 12, 12, '#131a24'); box(ctx, 42, 10, 10, 10, '#f1ead8'); box(ctx, 46, 11, 2, 8, '#ff5252'); box(ctx, 43, 14, 8, 2, '#ff5252'); plus(ctx, 12, 18); plus(ctx, 19, 12);
  }],
  commander: ['개척자', (ctx) => {
    stand(ctx, buildChargerCanvas(0), 39, GROUND + 5, true); person(ctx, 8, GROUND + 5); box(ctx, 15, 27, 7, 2, '#f1ead8');
    for (let x = 24; x < 38; x += 4) box(ctx, x, 27, 2, 1, '#ffd659'); ring(ctx, 47, 27, 11, '#ffd659'); for (let i = 0; i < 6; i++) box(ctx, 41 + i, 5 + i, 12 - i * 2, 1, '#ffd659');
    box(ctx, 7, 14, 9, 2, '#e07a3c'); box(ctx, 11, 11, 1, 3, '#ffd659');
  }],
  snack: ['개척자', (ctx) => {
    box(ctx, 0, 0, 60, 31, '#060a2077'); moon(ctx, 49, 9); person(ctx, 8, GROUND + 5); flame(ctx, 27, GROUND + 4, 9); box(ctx, 21, 34, 12, 2, '#6b4423');
    big(ctx, ItemId.Bread, 37, 20, 1); for (const [x, y] of [[41, 16], [45, 14], [49, 17]] as const) box(ctx, x, y, 1, 3, '#ffffffaa');
  }],
  molotov: ['개척자', (ctx) => {
    big(ctx, ItemId.Molotov, 4, 3, 2); for (const [x, h] of [[40, 15], [47, 22], [54, 13]] as const) flame(ctx, x, GROUND + 5, h);
    for (const [x, y] of [[33, 9], [37, 13], [40, 17]] as const) box(ctx, x, y, 2, 1, '#ffe9a8');
  }],
  laststand: ['개척자', (ctx) => {
    box(ctx, 0, 0, 60, 31, '#7a162266'); core(ctx, 23, GROUND + 4, '#ff5252'); bolt(ctx, [[27, 16], [30, 21], [26, 27]], '#131a24');
    person(ctx, 9, GROUND + 5); person(ctx, 43, GROUND + 5, '#3f8fc9', '#ffd659');
    for (const x of [12, 46]) for (let i = 0; i < 4; i++) box(ctx, x - i, 9 + i, i * 2 + 1, 1, '#ffd659'); for (const x of [12, 46]) box(ctx, x - 1, 13, 3, 4, '#ffd659'); ring(ctx, 30, 25, 13, '#ff6e66aa');
  }],
  blood: ['도박', (ctx) => {
    for (let r = 7; r <= 19; r += 6) ring(ctx, 30, 11, r, '#ff3b5caa'); box(ctx, 28, 9, 5, 5, '#ff3b5c'); box(ctx, 29, 14, 3, 21, '#131a24'); box(ctx, 30, 14, 1, 21, '#a9bfd4'); box(ctx, 29, 10, 2, 2, '#ffffff');
    for (const x of [1, 14]) stand(ctx, buildChargerCanvas(x & 1), x, GROUND + 5); for (const x of [33, 45]) stand(ctx, buildChargerCanvas(x & 1), x, GROUND + 5, true);
  }],
  glass: ['도박', (ctx) => {
    for (const x of [4, 41]) { box(ctx, x, 17, 15, 19, '#131a24'); ctx.globalAlpha = 0.65; box(ctx, x + 1, 18, 13, 17, '#9fe6ff'); ctx.globalAlpha = 1; for (let i = 0; i < 9; i++) box(ctx, x + 3 + i, 28 - i, 2, 1, '#ffffff'); }
    bolt(ctx, [[45, 18], [49, 24], [46, 29], [51, 35]], '#ffffff'); turret(ctx, 21, GROUND + 4, [-3, 2]); for (const x of [44, 52]) box(ctx, x, 13, 5, 1, '#ffe9a8');
  }],
  dim: ['도박', (ctx) => {
    box(ctx, 0, 0, 60, 40, '#04060daa'); big(ctx, ItemId.ElectricLampItem, 22, 19, 1); ring(ctx, 29, 23, 9, '#ffd65955');
    for (const [x, y] of [[6, 22], [47, 18], [52, 29], [10, 31]] as const) { box(ctx, x, y, 2, 1, '#ff6e66'); box(ctx, x + 4, y, 2, 1, '#ff6e66'); }
    for (const [x, y, s] of [[36, 13, 5], [42, 7, 4]] as const) { box(ctx, x, y, s, 1, '#c6d6d3'); for (let i = 1; i < s - 1; i++) box(ctx, x + s - 1 - i, y + i, 1, 1, '#c6d6d3'); box(ctx, x, y + s - 1, s, 1, '#c6d6d3'); }
  }],
  black: ['도박', (ctx) => {
    const boss = buildTankCanvas(0); ctx.globalAlpha = 0.6; ctx.drawImage(boss, 34, 36 - boss.height * 1.4, boss.width * 1.4, boss.height * 1.4); ctx.globalAlpha = 1;
    for (const [x, h, w] of [[8, 18, 6], [15, 29, 9], [25, 20, 6]] as const) for (let i = 0; i < h; i++) { const k = Math.max(1, Math.min(w, Math.round(i * 0.8))); box(ctx, x + Math.round((w - k) / 2), 36 - h + i, k, 1, i < 3 ? '#e08aff' : '#1a1026'); box(ctx, x + Math.round((w - k) / 2), 36 - h + i, 1, 1, '#a45ac9'); }
    spark(ctx, 19, 8, 4, '#e08aff'); spark(ctx, 28, 17, 2, '#e08aff');
  }],
  allin: ['도박', (ctx) => {
    for (const [x, y, c] of [[8, 14, '#3f5266'], [40, 14, '#3f5266'], [22, 5, '#ffd659']] as const) { box(ctx, x, y, 13, 19, '#131a24'); box(ctx, x + 1, y + 1, 11, 17, c); box(ctx, x + 3, y + 3, 7, 13, '#0d1722'); }
    spark(ctx, 28, 14, 4); for (let i = 0; i < 5; i++) { box(ctx, 17 + i * 6, 32 - (i % 2) * 2, 6, 3, '#8a5a12'); box(ctx, 17 + i * 6, 31 - (i % 2) * 2, 6, 2, '#ffd659'); }
  }],
  oneleg: ['도박', (ctx) => {
    turret(ctx, 23, GROUND + 5); box(ctx, 39, 25, 21, 3, '#ff9c54'); box(ctx, 39, 26, 21, 1, '#ffffff'); for (let i = 0; i < 7; i++) box(ctx, 43 + i, 8 + Math.abs(3 - i), 1, 7 - Math.abs(3 - i) * 2 || 1, '#ffd659');
    ctx.globalAlpha = 0.45; box(ctx, 5, 26, 14, 1, '#c6d6d3'); ctx.globalAlpha = 1; for (let i = 0; i < 4; i++) box(ctx, 9 + i, 13 + i, 7 - i * 2 > 0 ? 7 - i * 2 : 1, 1, '#8899aa'); box(ctx, 11, 8, 3, 5, '#8899aa');
    for (const x of [48]) { box(ctx, x, 14, 1, 1, '#ffffff'); spark(ctx, x + 6, 20, 3); }
  }],
  greed: ['도박', (ctx) => {
    moon(ctx, 51, 8); big(ctx, ItemId.IronPickaxe, 3, 3, 2);
    for (const [id, x, y] of [[ItemId.CopperOre, 28, 23], [ItemId.IronOre, 41, 23], [ItemId.RareOre, 35, 14]] as const) big(ctx, id, x, y, 1); spark(ctx, 36, 10, 2); spark(ctx, 55, 22, 2);
  }],
  silence: ['도박', (ctx) => {
    box(ctx, 0, 0, 60, 31, '#060a2088'); moon(ctx, 12, 9); core(ctx, 23, GROUND + 4, '#5c6f8a'); for (const r of [13, 17]) ring(ctx, 30, 26, r, '#8899aa44');
    for (let i = 0; i < 13; i++) { box(ctx, 43 + i, 5 + i, 2, 1, '#ff6e66'); } box(ctx, 45, 9, 3, 6, '#c6d6d3'); for (let i = 0; i < 5; i++) box(ctx, 48 + i, 8 - i + 1, 1, 6 + i * 2, '#c6d6d3');
  }],
  bowl: ['도박', (ctx) => {
    big(ctx, ItemId.PotItem, 14, 7, 2); box(ctx, 25, 2, 9, 2, '#ffd659'); box(ctx, 32, 3, 3, 5, '#ffd659'); box(ctx, 28, 8, 5, 2, '#ffd659'); box(ctx, 28, 9, 2, 4, '#ffd659'); box(ctx, 28, 15, 2, 2, '#ffd659');
    for (const [x, y, c] of [[9, 12, '#e08aff'], [50, 10, '#8dffaa'], [53, 22, '#ff9c54'], [6, 24, '#5ee0ff']] as const) spark(ctx, x, y, 2, c);
  }],
};

const cache = new Map<CardId, string>();
export function cardArtUrl(id: CardId): string {
  let url = cache.get(id);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = CARD_ART_W;
    canvas.height = CARD_ART_H;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    const [sky, draw] = SCENES[id];
    backdrop(ctx, sky, id.length * 7 + id.charCodeAt(0));
    coarseArt(() => draw(ctx));
    url = canvas.toDataURL('image/png');
    cache.set(id, url);
  }
  return url;
}
