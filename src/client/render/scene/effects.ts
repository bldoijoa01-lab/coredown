import { Graphics, Sprite, Text } from 'pixi.js';
import {
  ItemId,
  TileObjectType,
  getItemDefinition,
  getObjectDefinition,
  type GameSimulation,
  type PingEvent,
  type TileBrokenEvent,
  type TileCoord,
  type TileDamagedEvent,
} from '../../../core';
import { easeOutBack, easeOutCubic } from '../motion';
import { TILE_PX } from '../pixelSprites';
import { SceneState } from './state';

/** 잠깐 나왔다 사라지는 것: 파편·글자·먼지. */
export abstract class SceneEffects extends SceneState {
  protected spawnFurnaceParticles(sim: GameSimulation, dt: number): void {
    this.furnaceParticleTimer -= dt;
    if (this.furnaceParticleTimer > 0) return;
    this.furnaceParticleTimer = 0.22;

    for (const f of sim.furnaces.values()) {
      if (f.fuel > 0 && f.inputCount > 0) {
        const g = new Graphics();
        const isEmber = Math.random() < 0.55;
        const sz = isEmber ? 1.4 : 2.2;
        g.rect(-sz * 0.5, -sz * 0.5, sz, sz).fill({
          color: isEmber ? 0xffa63d : 0xc8d0da,
          alpha: isEmber ? 0.9 : 0.42,
        });
        g.x = (f.coord.x + 0.5 + (Math.random() - 0.5) * 0.35) * TILE_PX;
        g.y = (f.coord.y + 0.15) * TILE_PX;
        this.fxContainer.addChild(g);
        this.particles.push({
          graphic: g,
          vx: (Math.random() - 0.5) * 6,
          vy: isEmber ? -16 - Math.random() * 10 : -11 - Math.random() * 6,
          life: isEmber ? 0.48 : 0.72,
          maxLife: isEmber ? 0.48 : 0.72,
          gravity: -4,
        });
      }
    }
  }

  /** 바닥에서 옆으로 퍼지며 커지는 먼지. */
  protected puffs(x: number, y: number, count: number, spread: number, color: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const g = new Graphics().circle(0, 0, 2).fill({ color });
      const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const reach = spread * (0.8 + Math.random() * 0.5), rise = 1 + Math.random() * 4, big = 0.8 + Math.random() * 0.7;
      this.fxContainer.addChild(g);
      this.clips.play(g, life * (0.8 + Math.random() * 0.4), (t) => {
        const k = easeOutCubic(t);
        g.position.set(x + side * reach * (0.5 + k * 0.7), y - rise * k);
        g.scale.set(big * (0.5 + k));
        g.alpha = 0.55 * (1 - t);
      });
    }
  }

  /** 제자리에서 주저앉으며 무너진다. */
  protected crumble(sp: Sprite, life: number): void {
    const x = sp.x;
    if (this.atmosphere.effectsEnabled) this.puffs(x, sp.y - 2, life > 0.5 ? 10 : 5, life > 0.5 ? 15 : 8, 0xbdb4a4, 0.42);
    this.clips.play(sp, life, (t) => {
      sp.x = x + Math.sin(t * 40) * (1 - t) * 1.4;
      sp.scale.set(1 + t * 0.22, 1 - t * t * 0.85);
      sp.alpha = 1 - t * t;
    });
  }

  /** 캐던 사람 반대쪽으로 나무가 쓰러진다. */
  protected topple(sp: Sprite, away: number): void {
    const lean = sp.skew.x;
    let landed = false;
    this.clips.play(sp, 0.95, (t) => {
      const fall = Math.min(1, t / 0.6);
      sp.skew.x = lean * (1 - fall);
      sp.rotation = away * 1.48 * (fall ** 2.6 - (fall >= 1 ? Math.sin((t - 0.6) * 16) * 0.05 * (1 - t) : 0));
      sp.alpha = t < 0.72 ? 1 : (1 - t) / 0.28;
      if (fall >= 1 && !landed) {
        landed = true;
        if (this.atmosphere.effectsEnabled) this.puffs(sp.x + away * 14, sp.y, 7, 13, 0xcfd8bb, 0.45);
      }
    });
  }

  /** 로켓 부품 하나가 끝나면 불꽃이 연달아 터진다. */
  protected fireworks(at: TileCoord): void {
    const colors = [0xffd76a, 0xff6ad5, 0x6fd6ff, 0x62f58a, 0xff8a5a];
    for (let i = 0; i < 14; i++) {
      const g = new Graphics();
      this.fxContainer.addChild(g);
      this.ringWaves.push({ graphic: g, x: (at.x + 0.5 + (Math.random() - 0.5) * 7) * TILE_PX, y: (at.y - 1.5 + (Math.random() - 0.5) * 5) * TILE_PX,
        maxRadius: (0.8 + Math.random() * 1.6) * TILE_PX, color: colors[i % colors.length]!, life: 0.5 + i * 0.09, maxLife: 0.5 + i * 0.09 });
    }
    this.shakeIntensity = Math.max(this.shakeIntensity, 3);
  }

  protected handlePing(ev: PingEvent): void {
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: 2.4 * TILE_PX,
      color: parseInt(ev.color.slice(1), 16),
      life: 0.8,
      maxLife: 0.8,
    });
    if (ev.kind === 'help') this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 14, '도와줘!', '#ff8a6a', 3);
  }

  protected spawnFloatingText(x: number, y: number, label: string, color: string, duration = 0.85): void {
    const t = new Text({
      text: label,
      style: {
        fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif',
        fontSize: 8,
        fontWeight: 'bold',
        fill: color,
        stroke: { color: 0x0b1018, width: 2 },
      },
      // 카메라가 확대하는 만큼 미리 크게 그려 두어야 글자가 뭉개지지 않는다.
      resolution: this.app.renderer.resolution * Math.max(1, this.zoom, this.targetZoom),
      roundPixels: true,
    });
    t.anchor.set(0.5);
    t.x = x;
    t.y = y;
    this.crispWorld.addChild(t);
    t.scale.set(0.4);
    this.popups.push({ text: t, life: duration, maxLife: duration });
  }

  protected spawnFootstepDust(worldX: number, worldY: number, isDashing: boolean): void {
    const g = new Graphics();
    const color = isDashing ? 0x99f0ff : 0xd9e8c8;
    const sz = isDashing ? 2.4 : 1.7;
    g.rect(-sz * 0.5, -sz * 0.5, sz, sz).fill({ color, alpha: isDashing ? 0.72 : 0.48 });
    g.x = worldX * TILE_PX + (Math.random() - 0.5) * 4;
    g.y = (worldY + 0.16) * TILE_PX + (Math.random() - 0.5) * 2;
    this.fxContainer.addChild(g);
    this.particles.push({
      graphic: g,
      vx: (Math.random() - 0.5) * 10,
      vy: -6 - Math.random() * 8,
      life: isDashing ? 0.28 : 0.22,
      maxLife: isDashing ? 0.28 : 0.22,
      gravity: 0,
    });
  }

  protected handleTileDamaged(ev: TileDamagedEvent): void {
    if (ev.hp <= 0 || ev.maxHp <= 0) {
      this.damagedTimer = 0;
      this.damagedTile = null;
      return;
    }
    this.damagedTile = ev.coord;
    this.damagedHp = ev.hp;
    this.damagedMaxHp = ev.maxHp;
    this.damagedTimer = 1.6;

    const sim = this.sim;
    if (!sim || ev.coord.layer !== sim.player.layer) return;
    const def = getObjectDefinition(sim.world.getTile(ev.coord).object);
    this.objectLayer.jolt(ev.coord.x, ev.coord.y);
    this.miningFx.burst((ev.coord.x + 0.5) * TILE_PX, (ev.coord.y + 0.45) * TILE_PX,
      sim.player.x * TILE_PX, sim.player.y * TILE_PX, this.dropColor(def.primaryDrop), 5, 1.2);
    if (this.isNearPlayer(ev.coord)) this.shakeIntensity = Math.max(this.shakeIntensity, 0.9);
  }

  protected handleTileBroken(ev: TileBrokenEvent): void {
    const sim = this.sim;
    if (!sim || ev.coord.layer !== sim.player.layer) return;
    const cx = (ev.coord.x + 0.5) * TILE_PX;
    const cy = (ev.coord.y + 0.5) * TILE_PX;
    const def = getObjectDefinition(ev.objectType);
    this.miningFx.burst(cx, cy, sim.player.x * TILE_PX, sim.player.y * TILE_PX, this.dropColor(def.primaryDrop), 18, 2.2);
    if (this.damagedTile && this.damagedTile.x === ev.coord.x && this.damagedTile.y === ev.coord.y) this.damagedTimer = 0;
    const fallen = ev.partial ? null : this.objectLayer.takeSprite(ev.coord.x, ev.coord.y, ev.objectType);
    if (fallen) {
      const tree = ev.objectType === TileObjectType.AlienTree || ev.objectType === TileObjectType.GlowTree || ev.objectType === TileObjectType.CrystalTree;
      if (tree) this.topple(fallen, cx < sim.player.x * TILE_PX ? -1 : 1);
      else this.crumble(fallen, 0.24);
    }
    const mine = this.isNearPlayer(ev.coord);
    const jackpot = ev.objectType === TileObjectType.GlitterRock;
    if (jackpot) for (const color of [0xffd23f, 0xfffbe0, 0xff4d72]) this.miningFx.burst(cx, cy, cx, cy + 1, color, 24, 3.4);
    if (mine) this.shakeIntensity = Math.max(this.shakeIntensity, jackpot ? 6 : 2.6);

    ev.drops.forEach((drop, idx) => {
      const itemDef = getItemDefinition(drop.id);
      // 빨려 오는 연출은 곁에서 캔 사람에게만 보인다.
      if (mine) this.miningFx.drop(drop.id, drop.count, cx, cy);
      this.spawnFloatingText(cx, cy - 8 - idx * 9, `+${drop.count} ${itemDef.displayName}`, itemDef.color, 1.1);
    });
  }

  protected dropColor(id: ItemId): number {
    return id === ItemId.None ? 0xf0c954 : parseInt(getItemDefinition(id).color.slice(1), 16);
  }

  protected updateFx(dt: number): void {
    this.clips.update(dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxContainer.removeChild(p.graphic);
        p.graphic.destroy();
        this.particles.splice(i, 1);
      } else {
        p.graphic.x += p.vx * dt;
        p.graphic.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.graphic.alpha = p.life / p.maxLife;
      }
    }

    for (let i = this.meleeVfx.length - 1; i >= 0; i--) {
      const m = this.meleeVfx[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.fxContainer.removeChild(m.graphic);
        m.graphic.destroy();
        this.meleeVfx.splice(i, 1);
      } else {
        m.graphic.alpha = m.life / m.maxLife;
      }
    }

    for (let i = this.ringWaves.length - 1; i >= 0; i--) {
      const rw = this.ringWaves[i];
      rw.life -= dt;
      if (rw.life <= 0) {
        this.fxContainer.removeChild(rw.graphic);
        rw.graphic.destroy();
        this.ringWaves.splice(i, 1);
      } else {
        const progress = 1 - rw.life / rw.maxLife;
        rw.graphic.clear();
        rw.graphic
          .circle(rw.x, rw.y, Math.max(2, rw.maxRadius * progress))
          .fill({ color: rw.color, alpha: (1 - progress) * 0.16 })
          .stroke({ width: 2.5, color: rw.color, alpha: (1 - progress) * 0.9 });
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.crispWorld.removeChild(pop.text);
        pop.text.destroy();
        this.popups.splice(i, 1);
      } else {
        // 톡 커졌다가 제자리를 찾고, 갈수록 느리게 떠오른다.
        const age = pop.maxLife - pop.life;
        pop.text.y -= (8 + 34 * Math.exp(-age * 7)) * dt;
        pop.text.scale.set(age < 0.16 ? 0.4 + 0.6 * easeOutBack(age / 0.16) : 1);
        pop.text.alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      }
    }
  }
}
