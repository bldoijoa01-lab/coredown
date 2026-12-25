import { Graphics } from 'pixi.js';
import {
  tileKey,
  type CorePulseEvent,
  type EnemyDamagedEvent,
  type ExplosionEvent,
  type MeleeSwingEvent,
  type PlayerDamagedEvent,
  type PlayerRevivedEvent,
  type ShotEvent,
  type StructureRepairedEvent,
} from '../../../core';
import { HIT_SEC, easeOutCubic } from '../motion';
import { TILE_PX } from '../pixelSprites';
import { SceneEffects } from './effects';

/** 때리기·쏘기·폭발 같은 사건을 받아 보여 주기. */
export abstract class SceneFightEvents extends SceneEffects {
  protected handleMeleeSwing(ev: MeleeSwingEvent): void {
    if (ev.skill === 'slam' || ev.skill === 'parry' || ev.skill === 'star') { this.slamWave(ev); return; }
    if (ev.skill === 'steam') { this.steamCone(ev); return; }
    const g = new Graphics();
    const col = parseInt(ev.color.slice(1), 16);
    const cx = ev.x * TILE_PX;
    const cy = ev.y * TILE_PX;
    const r = ev.range * TILE_PX;
    this.fxContainer.addChild(g);

    if (ev.kind === 'thrust') {
      const ux = Math.cos(ev.angleRad), uy = Math.sin(ev.angleRad);
      this.clips.play(g, 0.18, (t) => {
        const tip = r * (0.45 + 0.55 * easeOutCubic(Math.min(1, t * 2.2)));
        const tail = r * (0.2 + 0.7 * t);
        const w = 2.6 * (1 - t);
        g.clear()
          .poly([cx + ux * tail, cy + uy * tail, cx + ux * (tip - 5) - uy * w, cy + uy * (tip - 5) + ux * w, cx + ux * tip, cy + uy * tip, cx + ux * (tip - 5) + uy * w, cy + uy * (tip - 5) - ux * w])
          .fill({ color: col, alpha: 0.95 * (1 - t * t) })
          .moveTo(cx + ux * tail, cy + uy * tail).lineTo(cx + ux * tip, cy + uy * tip).stroke({ width: 1.2 * (1 - t), color: 0xffffff, alpha: 0.9 * (1 - t) });
      });
      return;
    }
    // 손에 든 날과 같은 쪽으로 휘두른 자국이 따라간다. 꼬리로 갈수록 가늘다.
    const side = Math.cos(ev.angleRad) < 0 ? -1 : 1;
    const from = ev.angleRad - side * ev.arcRad * 0.5;
    this.clips.play(g, 0.22, (t) => {
      const head = easeOutCubic(Math.min(1, t * 1.7));
      const tail = Math.max(0, (t - 0.25) / 0.75) ** 1.4;
      const outer: number[] = [], inner: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const k = i / 12;
        const a = from + side * ev.arcRad * (tail + (head - tail) * k);
        const thick = r * 0.34 * Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.5) * (1 - t * 0.6);
        outer.push(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96);
        inner.unshift(cx + Math.cos(a) * (r * 0.96 - thick), cy + Math.sin(a) * (r * 0.96 - thick));
      }
      g.clear();
      if (head - tail < 0.02) return;
      g.poly([...outer, ...inner]).fill({ color: col, alpha: 0.6 * (1 - t * t) });
      g.moveTo(outer[0]!, outer[1]!);
      for (let i = 2; i < outer.length; i += 2) g.lineTo(outer[i]!, outer[i + 1]!);
      g.stroke({ width: 1.4, color: 0xffffff, alpha: 0.9 * (1 - t) });
    });
  }

  /** 내려찍기: 땅이 둥글게 울리고 흙먼지가 밀려난다. */
  /** 증기 포탑이 앞으로 뿜는 김. */
  protected steamCone(ev: MeleeSwingEvent): void {
    const x = ev.x * TILE_PX, y = ev.y * TILE_PX - 10, reach = ev.range * TILE_PX, g = new Graphics();
    this.fxContainer.addChild(g);
    const puffs = Array.from({ length: this.atmosphere.effectsEnabled ? 22 : 9 }, (_, i) => ({ a: ev.angleRad + (((i * 7) % 22) / 21 - 0.5) * ev.arcRad, far: 0.45 + ((i * 5) % 11) / 20, size: 2.5 + (i % 4) }));
    this.clips.play(g, 0.5, (t) => {
      g.clear();
      const out = easeOutCubic(t);
      for (const p of puffs) {
        const s = Math.round(p.size * (0.6 + out)), px = Math.round(x + Math.cos(p.a) * reach * p.far * out * 1.05), py = Math.round(y + (Math.sin(p.a) * reach * p.far * out + 10 * out) - t * 5);
        g.rect(px - s, py - s, s * 2, s * 2).fill({ color: p.size > 4 ? 0xffffff : 0xd6e4ea, alpha: 0.6 * (1 - t) });
      }
    });
  }

  protected slamWave(ev: MeleeSwingEvent): void {
    this.stage.flash(ev.x, ev.y, ev.color, ev.range + 3, ev.skill === 'star' ? 1 : 0.6, 0.4);
    const x = ev.x * TILE_PX, y = (ev.y + 0.2) * TILE_PX, reach = ev.range * TILE_PX, color = parseInt(ev.color.slice(1), 16);
    const player = this.sim?.player;
    if (player && Math.hypot(ev.x - player.x, ev.y - player.y) < 8) this.shakeIntensity = Math.max(this.shakeIntensity, ev.skill === 'star' ? 8 : 4);
    const g = new Graphics();
    this.fxContainer.addChild(g);
    const puffs = this.atmosphere.effectsEnabled ? Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2 + (i % 3) * 0.12, far: 0.72 + (i % 4) * 0.09, size: 1.6 + (i % 3) * 0.7 })) : [];
    this.clips.play(g, 0.42, (t) => {
      const r = reach * easeOutCubic(t), fade = 1 - t;
      g.clear().ellipse(x, y, r, r).fill({ color: 0xffe2a0, alpha: 0.2 * fade * fade })
        .ellipse(x, y, r, r).stroke({ width: 1 + 4 * fade, color, alpha: 0.85 * fade })
        .ellipse(x, y, r * 0.8, r * 0.8).stroke({ width: 1 + fade, color: 0xffffff, alpha: 0.7 * fade });
      for (const p of puffs) {
        const px = Math.round(x + Math.cos(p.a) * r * p.far), py = Math.round(y + Math.sin(p.a) * r * p.far * 0.82 - Math.sin(t * Math.PI) * 5);
        g.rect(px - p.size, py - p.size, p.size * 2, p.size * 2).fill({ color: 0xcdb48c, alpha: 0.8 * fade });
      }
    });
  }

  protected handleShot(ev: ShotEvent): void {
    const player = this.sim?.player;
    if (ev.source === 'player' && player) {
      if (Math.hypot(ev.x - player.x, ev.y - player.y) < 0.01) this.heldEquipment.kick();
      else for (const vis of this.remotePlayerVisuals.values()) if (Math.hypot(ev.x - vis.x, ev.y - vis.y) < 0.8) { vis.held.kick(); break; }
    }
    if (ev.source === 'turret' && ev.turretCoord) {
      this.turretRecoilTimers.set(tileKey(ev.turretCoord), 0.12);
    }
    // 활은 섬광 없이 손만 움직인다.
    if (ev.weaponId === 'bow' || ev.weaponId === 'crossbow' || ev.weaponId === 'burst_rifle') return;
    this.shakeIntensity = Math.max(
      this.shakeIntensity,
      ev.source === 'turret' ? 0.5 : 0.9,
    );
    this.stage.flash(ev.x + Math.cos(ev.angleRad) * 0.9, ev.y + Math.sin(ev.angleRad) * 0.9, ev.source === 'turret' ? '#ffc060' : '#8fe3ff', 3.4, 0.8, 0.13);
    const mx = (ev.x + Math.cos(ev.angleRad) * 0.45) * TILE_PX;
    const my = (ev.y + Math.sin(ev.angleRad) * 0.45) * TILE_PX;
    const flash = new Graphics();
    const big = ev.source === 'turret' ? 0.9 : 1;
    flash.poly([0, -2.2, 3, -1.4, 6, -4.2, 6.5, -1.2, 12, 0, 6.5, 1.2, 6, 4.2, 3, 1.4, 0, 2.2]).fill({ color: ev.source === 'turret' ? 0xffc94d : 0x7fe3ff, alpha: 0.9 });
    flash.poly([0, -1.2, 4, -0.9, 8, 0, 4, 0.9, 0, 1.2]).fill({ color: 0xffffff });
    flash.position.set((ev.x + Math.cos(ev.angleRad) * 0.8) * TILE_PX, (ev.y + Math.sin(ev.angleRad) * 0.8) * TILE_PX - 2.5);
    flash.rotation = ev.angleRad;
    this.fxContainer.addChild(flash);
    this.clips.play(flash, 0.08, (t) => { flash.scale.set(big * (0.8 + t * 0.5), big * (1 - t * 0.7)); flash.alpha = 1 - t * 0.6; });
    const count = 4;
    const spread = 0.8;
    const pColor = ev.source === 'turret' ? 0xffe37a : 0x9ef0ff;
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      g.rect(-1.2, -1.2, 2.4, 2.4).fill({ color: pColor });
      g.x = mx;
      g.y = my;
      this.fxContainer.addChild(g);
      const ang = ev.angleRad + (Math.random() - 0.5) * spread;
      const spd = 24 + Math.random() * 28;
      this.particles.push({
        graphic: g,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.14,
        maxLife: 0.14,
        gravity: 0,
      });
    }
  }

  protected handleEnemyDamaged(ev: EnemyDamagedEvent): void {
    this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 12, ev.blocked ? `막힘 -${ev.damage}` : `-${ev.damage}`, ev.blocked ? '#c3cad2' : '#ffb366', 0.65);
    const hitVis = this.enemyVisuals.get(ev.enemyId);
    if (hitVis) hitVis.motion.hit = HIT_SEC;
    if (this.isNearPlayer({ x: Math.floor(ev.x), y: Math.floor(ev.y), layer: this.sim!.player.layer })) {
      this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(4, 1 + ev.damage / 18) + (ev.killed ? 1.2 : 0));
    }
    if (ev.killed) this.dying.add(ev.enemyId);
    const spark = new Graphics();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.25 + i * 0.5), c = Math.cos(a), n = Math.sin(a);
      spark.poly([c * 7, n * 7, -n * 1.3, c * 1.3, n * 1.3, -c * 1.3]);
    }
    spark.fill({ color: ev.blocked ? 0xc9d6e4 : 0xfff3c0 });
    spark.position.set(ev.x * TILE_PX + (Math.random() - 0.5) * 5, ev.y * TILE_PX - 5 + (Math.random() - 0.5) * 4);
    spark.rotation = Math.random() * Math.PI;
    this.fxContainer.addChild(spark);
    this.clips.play(spark, 0.13, (t) => { spark.scale.set(ev.killed ? 1.5 - t : 1 - t * 0.7); spark.alpha = 1 - t * t; });
    if (ev.arcFrom) {
      const g = new Graphics();
      const x0 = ev.arcFrom.x * TILE_PX, y0 = ev.arcFrom.y * TILE_PX - 6;
      const x1 = ev.x * TILE_PX, y1 = ev.y * TILE_PX - 6;
      g.moveTo(x0, y0);
      for (let i = 1; i < 4; i++) g.lineTo(x0 + (x1 - x0) * i / 4 + (Math.random() - 0.5) * 9, y0 + (y1 - y0) * i / 4 + (Math.random() - 0.5) * 9);
      g.lineTo(x1, y1).stroke({ width: 2, color: 0x9ad8ff, alpha: 0.95 });
      this.fxContainer.addChild(g);
      this.meleeVfx.push({ graphic: g, life: 0.2, maxLife: 0.2 });
    }
    if (ev.killed) {
      this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 21, '처치!', '#ffe066', 0.85);
      for (let i = 0; i < 10; i++) {
        const g = new Graphics();
        g.rect(-1.5, -1.5, 3, 3).fill({ color: i % 2 === 0 ? 0xff4d6d : 0x9d4edd });
        g.x = ev.x * TILE_PX;
        g.y = ev.y * TILE_PX;
        this.fxContainer.addChild(g);
        const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
        const spd = 22 + Math.random() * 34;
        this.particles.push({
          graphic: g,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 6,
          life: 0.38,
          maxLife: 0.38,
          gravity: 55,
        });
      }
    }
  }

  protected handlePlayerDamaged(ev: PlayerDamagedEvent): void {
    if (this.sim && ev.playerId === this.sim.localPlayerId) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 2.8);
    }
    this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 16, `-${ev.damage}`, '#ff5c5c', 0.8);
  }

  protected handleStructureRepaired(ev: StructureRepairedEvent): void {
    const cx = (ev.coord.x + 0.5) * TILE_PX;
    const cy = (ev.coord.y + 0.3) * TILE_PX;
    this.spawnFloatingText(cx, cy - 8, `+${ev.amount}`, '#62f58a', 0.85);
    for (let i = 0; i < 6; i++) {
      const g = new Graphics();
      g.rect(-1.2, -1.2, 2.4, 2.4).fill({ color: 0x62f58a });
      g.x = cx + (Math.random() - 0.5) * 8;
      g.y = cy;
      this.fxContainer.addChild(g);
      this.particles.push({
        graphic: g,
        vx: (Math.random() - 0.5) * 14,
        vy: -16 - Math.random() * 14,
        life: 0.35,
        maxLife: 0.35,
        gravity: 0,
      });
    }
  }

  protected handlePlayerRevived(ev: PlayerRevivedEvent): void {
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: 2.5 * TILE_PX,
      color: 0x62f58a,
      life: 0.45,
      maxLife: 0.45,
    });
    this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 18, '구조 완료!', '#62f58a', 1.1);
  }

  protected handleExplosion(ev: ExplosionEvent): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, 6.2);
    this.stage.flash(ev.x, ev.y, '#ffa656', ev.radius * 2 + 4.5, 1, 0.6);
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: ev.radius * TILE_PX,
      color: 0xff7838,
      life: 0.42,
      maxLife: 0.42,
    });

    const ex = ev.x * TILE_PX, ey = ev.y * TILE_PX, blast = ev.radius * TILE_PX;
    const flash = new Graphics().circle(0, 0, blast * 0.62).fill({ color: 0xfff2c2 });
    flash.position.set(ex, ey);
    this.fxContainer.addChild(flash);
    this.clips.play(flash, 0.12, (t) => { flash.scale.set(0.6 + easeOutCubic(t) * 0.5); flash.alpha = 0.9 * (1 - t); });
    // 불덩이가 부풀며 연기로 식는다.
    for (let i = 0; i < 9; i++) {
      const puff = new Graphics().circle(0, 0, 5).fill({ color: 0xffffff });
      const a = (Math.PI * 2 * i) / 9 + Math.random() * 0.5, reach = blast * (0.25 + Math.random() * 0.45), size = 0.7 + Math.random() * 0.6;
      this.fxContainer.addChild(puff);
      this.clips.play(puff, 0.5 + Math.random() * 0.3, (t) => {
        const k = easeOutCubic(t);
        puff.position.set(ex + Math.cos(a) * reach * k, ey + Math.sin(a) * reach * k * 0.8 - t * 9);
        puff.scale.set(size * (0.6 + k * 0.9));
        puff.tint = t < 0.16 ? 0xffe27a : t < 0.32 ? 0xff8a3a : t < 0.5 ? 0x9a5240 : 0x4d4a50;
        puff.alpha = t < 0.3 ? 0.95 : 0.8 * (1 - t) / 0.7;
      });
    }

    for (let i = 0; i < 16; i++) {
      const p = new Graphics();
      p.rect(-1.8, -1.8, 3.6, 3.6).fill({ color: i % 2 === 0 ? 0xffdd59 : 0xff6233 });
      p.x = ev.x * TILE_PX;
      p.y = ev.y * TILE_PX;
      this.fxContainer.addChild(p);
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 28 + Math.random() * 48;
      this.particles.push({
        graphic: p,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        life: 0.42,
        maxLife: 0.42,
        gravity: 40,
      });
    }
  }

  protected handleCorePulse(ev: CorePulseEvent): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, 3.8);
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: (ev.coord.x + 0.5) * TILE_PX,
      y: (ev.coord.y + 0.5) * TILE_PX,
      maxRadius: ev.radius * TILE_PX,
      color: 0x45e8ff,
      life: 0.45,
      maxLife: 0.45,
    });
  }
}
