import { ItemId, type CardId } from '../../core';
import {
  buildChargerCanvas, buildRepairDroneCanvas, buildStoneWallBuiltCanvas, buildTankCanvas, buildTurretBarrelCanvas, buildTurretBaseCanvas,
  buildWoodWallCanvas, smoothNoise,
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
    big(ctx, ItemId.ShockMine, 19, 14, 1); big(ctx, ItemId.ShockMine, 34, 14, 1); big(ctx, ItemId.ShockMine, 49, 14, 1);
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
    big(ctx, ItemId.BoltRifle, 0, 25, 1);
  }],
  overcharge: ['도박', (ctx) => {
    big(ctx, ItemId.BatteryItem, 14, 3, 2);
    for (const [x, y, d] of [[8, 6, 1], [50, 4, -1], [54, 20, -1]] as const) for (let i = 0; i < 9; i++) {
      box(ctx, x + (i % 4 < 2 ? i % 4 : 4 - i % 4) * d, y + i, 2, 1, i % 2 ? '#ffffff' : '#ffe066');
    }
    spark(ctx, 30, 3, 4, '#ffe066'); spark(ctx, 13, 24, 2, '#e08aff'); spark(ctx, 47, 27, 3, '#e08aff');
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
    draw(ctx);
    url = canvas.toDataURL('image/png');
    cache.set(id, url);
  }
  return url;
}
