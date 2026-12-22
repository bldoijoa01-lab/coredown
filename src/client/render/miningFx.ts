import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { ItemId } from '../../core/items/itemTypes';
import { getItemIconUrl } from '../ui/pixelUiSprites';

/** 캐는 손맛: 파편, 금, 흔들림, 튀어나와 몸으로 빨려 오는 자원. 화면 연출만 하고 규칙은 건드리지 않는다. */

interface Chip { g: Graphics; vx: number; vy: number; life: number; max: number; floor: number }
interface Loot { sprite: Sprite; x: number; y: number; vx: number; vy: number; age: number; wait: number }

const CRACKS = [[[8, 8, 5, 4], [8, 8, 12, 11]], [[5, 4, 2, 5], [12, 11, 14, 8], [8, 8, 6, 13]], [[6, 13, 3, 14], [8, 8, 13, 3], [5, 4, 6, 1], [12, 11, 13, 15]]] as const;

export class MiningFx {
  public readonly container = new Container();
  private readonly cracks = new Graphics();
  private readonly chips: Chip[] = [];
  private readonly loot: Loot[] = [];
  private readonly icons = new Map<ItemId, Texture>();

  public constructor() {
    this.container.addChild(this.cracks);
  }

  /** 때린 자리에서 캐는 사람 쪽으로 파편이 튄다. */
  public burst(x: number, y: number, towardX: number, towardY: number, color: number, count: number, force: number): void {
    const aim = Math.atan2(towardY - y, towardX - x);
    for (let i = 0; i < count; i++) {
      const size = 1.4 + Math.random() * force;
      const g = new Graphics().rect(-size / 2, -size / 2, size, size).fill({ color: i % 4 === 0 ? 0xffffff : color });
      const angle = aim + (Math.random() - 0.5) * (count > 8 ? Math.PI * 2 : 1.8);
      const speed = (22 + Math.random() * 34) * (0.6 + force * 0.3);
      g.position.set(x, y);
      this.container.addChild(g);
      const life = 0.3 + Math.random() * 0.25;
      this.chips.push({ g, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 26, life, max: life, floor: y + 6 + Math.random() * 4 });
    }
  }

  /** 얻은 자원이 튀어 올랐다가 잠깐 뒤에 몸으로 빨려 온다. */
  public drop(id: ItemId, count: number, x: number, y: number): void {
    const texture = this.icon(id);
    for (let i = 0; i < Math.min(count, 6); i++) {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      sprite.position.set(x, y);
      this.container.addChild(sprite);
      this.loot.push({ sprite, x, y, vx: (Math.random() - 0.5) * 70, vy: -55 - Math.random() * 35, age: 0, wait: 0.34 + i * 0.07 });
    }
  }

  public drawCracks(tileX: number, tileY: number, ratio: number): void {
    const stage = ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
    this.cracks.clear();
    for (let s = 0; s <= stage; s++) {
      for (const [ax, ay, bx, by] of CRACKS[s]!) this.cracks.moveTo(tileX + ax, tileY + ay).lineTo(tileX + bx, tileY + by);
    }
    this.cracks.stroke({ width: 1, color: 0x10131b, alpha: 0.75 });
  }

  public clearCracks(): void {
    this.cracks.clear();
  }

  /** 도착한 자원의 수를 돌려준다(줍는 소리용). */
  public update(dt: number, targetX: number, targetY: number): number {
    for (let i = this.chips.length - 1; i >= 0; i--) {
      const c = this.chips[i]!;
      c.life -= dt;
      if (c.life <= 0) { c.g.destroy(); this.chips.splice(i, 1); continue; }
      c.vy += 190 * dt;
      c.g.x += c.vx * dt;
      c.g.y += c.vy * dt;
      if (c.g.y > c.floor) { c.g.y = c.floor; c.vy *= -0.35; c.vx *= 0.6; }
      c.g.alpha = Math.min(1, (c.life / c.max) * 2);
    }
    let arrived = 0;
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const l = this.loot[i]!;
      l.age += dt;
      if (l.age < l.wait) {
        l.vy += 260 * dt;
        l.x += l.vx * dt;
        l.y += l.vy * dt;
      } else {
        const dx = targetX - l.x, dy = targetY - l.y, dist = Math.hypot(dx, dy);
        const step = (60 + (l.age - l.wait) * 620) * dt;
        if (dist <= step + 3 || l.age > 2) { l.sprite.destroy(); this.loot.splice(i, 1); arrived++; continue; }
        l.x += (dx / dist) * step;
        l.y += (dy / dist) * step;
      }
      l.sprite.position.set(l.x, l.y);
      l.sprite.width = l.sprite.height = 9;
    }
    return arrived;
  }

  public clear(): void {
    for (const c of this.chips) c.g.destroy();
    for (const l of this.loot) l.sprite.destroy();
    this.chips.length = this.loot.length = 0;
    this.cracks.clear();
  }

  private icon(id: ItemId): Texture {
    const known = this.icons.get(id);
    if (known) return known;
    const image = new Image();
    image.src = getItemIconUrl(id);
    this.icons.set(id, Texture.EMPTY);
    image.onload = () => {
      const texture = Texture.from(image);
      texture.source.scaleMode = 'nearest';
      this.icons.set(id, texture);
      for (const l of this.loot) if (l.sprite.texture === Texture.EMPTY) l.sprite.texture = texture;
    };
    return Texture.EMPTY;
  }
}
