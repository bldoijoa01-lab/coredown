import { Sprite, Texture } from 'pixi.js';
import { ItemId } from '../../core/items/itemTypes';
import type { PlayerState } from '../../core/simulation/playerState';

// All four sprites face east. Column 3, row 3 is the center of the glove.
const art: ReadonlyMap<ItemId, readonly string[]> = new Map([
  [ItemId.StonePickaxe, [
    '.........ooo..',
    '.......oohao..',
    'oogg..ohaoao..',
    'owgGwwwaooo..',
    'oogg..oao.....',
    '......oao.....',
    '.......oo.....',
  ]],
  [ItemId.BronzePickaxe, [
    '.........ooo..',
    '.......oohao..',
    'oogg..ohaoao..',
    'owgGwwwaooo..',
    'oogg..oao.....',
    '......oao.....',
    '.......oo.....',
  ]],
  [ItemId.ResonantPickaxe, [
    '.......oooo...',
    '......ohhao...',
    'oogg..oaaoao..',
    'owgGwwwaaoao..',
    'oogg..oaaoo...',
    '.....oaao.....',
    '......oo......',
  ]],
  [ItemId.FrostBlade, [
    '....oo...........',
    '...oao..oooooo...',
    'oogaaoooahhhhhoo.',
    'owgGahaaaaaaahhho',
    'oogaaoooaaaaaaoo.',
    '...oao..oooooo...',
    '....oo...........',
  ]],
  [ItemId.StormSpear, [
    '..............oo...',
    '.............ohao..',
    'oogg.......ooaahoo.',
    'owgGwwwwwwwaahhhhho',
    'oogg.......ooaahoo.',
    '.............ohao..',
    '..............oo...',
  ]],
  [ItemId.BurstRifle, [
    '......ooo.........',
    '.ooo.ohhho........',
    'oaaoohaaaaoooooo..',
    'owgGaaahtttaaahhao',
    '.oggooooaaaooooo..',
    '........oaao......',
    '.........oo.......',
  ]],
  [ItemId.StoneAxe, [
    '........ooo...',
    '.......ohhao..',
    'oogg..ohaaao..',
    'owgGwwaaaaao..',
    'oogg..oaaaao..',
    '......ooooo...',
    '..............',
  ]],
  [ItemId.WoodSpear, [
    '...................',
    '.............oo....',
    'oogg........oahoo..',
    'owgGwwwwwwwwaahhho.',
    'oogg........oaaoo..',
    '.............oo....',
    '...................',
  ]],
  [ItemId.BoltRifle, [
    '.......oo.........',
    '.ooo..oho.........',
    'oaaooohaaaoooooo..',
    'owgGaaahtahaaaaao.',
    '.ogg.ooooooaoooo..',
    '.........oao......',
    '.........oo.......',
  ]],
]);
const colors: Record<string, string> = {
  o: '#15232e', w: '#b1764a', a: '#718f99', h: '#c9dce0', t: '#78e3d1', g: '#547e85', G: '#c9eee4',
};
/** 전설 무기는 같은 실루엣에 제 색을 입혀 멀리서도 알아본다. */
const tints: ReadonlyMap<ItemId, Record<string, string>> = new Map<ItemId, Record<string, string>>([
  [ItemId.StormSpear, { w: '#7a66b0', a: '#5fb8ff', h: '#f2fbff' }],
  [ItemId.FrostBlade, { w: '#3d5a78', a: '#8fe4ff', h: '#ffffff' }],
  [ItemId.BurstRifle, { w: '#6b2f2a', a: '#c0603f', h: '#ffd08a', t: '#ffe066' }],
  [ItemId.ResonantPickaxe, { w: '#4a3a63', a: '#b06cff', h: '#f3e2ff' }],
]);

export function hasHeldEquipmentArt(id: ItemId): boolean { return art.has(id); }

export class HeldEquipment {
  public readonly sprite = new Sprite();
  private readonly textures = new Map<ItemId, Texture>();
  private selected = ItemId.None;
  private attackTimer = 0;
  private recoil = 0;

  constructor() {
    for (const [id, rows] of art) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(...rows.map(row => row.length));
      canvas.height = rows.length;
      const ctx = canvas.getContext('2d')!;
      rows.forEach((row, y) => [...row].forEach((ch, x) => {
        const color = tints.get(id)?.[ch] ?? colors[ch];
        if (color) { ctx.fillStyle = color; ctx.fillRect(x, y, 1, 1); }
      }));
      const texture = Texture.from(canvas);
      texture.source.scaleMode = 'nearest';
      this.textures.set(id, texture);
    }
    this.reset();
  }

  public reset(): void {
    this.sprite.visible = false;
    this.selected = ItemId.None;
    this.recoil = 0;
    this.attackTimer = 0;
  }

  public update(id: ItemId, player: PlayerState, body: Sprite, dt: number): void {
    const texture = player.isAlive && body.visible ? this.textures.get(id) : undefined;
    if (!texture) { this.reset(); return; }
    if (this.selected !== id) {
      this.sprite.texture = texture;
      this.sprite.anchor.set(3.5 / texture.width, 3.5 / texture.height);
      this.selected = id;
      this.recoil = 0;
      this.attackTimer = player.attackCooldownTimer;
    }
    const aim = player.aimAngleRad;
    let angle = aim;
    let extension = 0;
    if (id === ItemId.BoltRifle || id === ItemId.BurstRifle) {
      // The full weapon cooldown also fires on an empty chamber; only the shot event kicks back.
      this.recoil = Math.max(0, this.recoil - dt);
      extension = -2.1 * this.recoil / 0.12;
    } else if (id === ItemId.WoodSpear || id === ItemId.StormSpear) {
      if (player.attackCooldownTimer > this.attackTimer + 0.001) this.recoil = 0.19;
      this.recoil = Math.max(0, this.recoil - dt);
      extension = 4 * Math.sin(Math.PI * this.recoil / 0.19);
    } else if (player.swingCooldownTimer > 0) {
      const phase = Math.min(1, (player.swingInterval - player.swingCooldownTimer) / 0.23);
      angle += (Math.cos(aim) < 0 ? -1 : 1) * Math.sin(phase * Math.PI * 2) * 0.85;
    }
    this.attackTimer = player.attackCooldownTimer;

    const dx = Math.cos(aim), dy = Math.sin(aim);
    const sprite = this.sprite;
    sprite.visible = true;
    sprite.position.set(body.x + dx * 5 + Math.cos(angle) * extension, body.y - 5.1 + dy * 2.8 + Math.sin(angle) * extension);
    sprite.rotation = angle;
    sprite.scale.y = dx < 0 ? -1 : 1;
    sprite.zIndex = body.zIndex + (dy < -0.2 ? -0.15 : 0.15);
    sprite.alpha = body.alpha;
    sprite.tint = body.tint;
  }

  public kickRifle(): void { if (this.selected === ItemId.BoltRifle || this.selected === ItemId.BurstRifle) this.recoil = 0.12; }

  public dispose(): void {
    this.sprite.destroy();
    for (const texture of this.textures.values()) texture.destroy(true);
  }
}
