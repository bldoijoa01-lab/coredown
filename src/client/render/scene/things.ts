import { isAnimal } from '../../../core/simulation/wildlife';
import { SKILLS } from '../../../core/simulation/skills';
import { Sprite } from 'pixi.js';
import { BALANCE, TileObjectType, type GameSimulation, type TileCoord, buildingFor } from '../../../core';
import { turnToward } from '../motion';
import { TILE_PX } from '../pixelSprites';
import { ScenePeople } from './people';

/** 코어·포탑·사체·떨어진 가방·날아가는 것. */
export abstract class SceneThings extends ScenePeople {
  protected syncCoreModulesAndShieldVfx(sim: GameSimulation): void {
    const core = sim.coreState;
    const coreCoord = sim.coreCoord;
    const drones = core?.repairDrones ?? [];
    while (this.repairDroneSprites.length < drones.length) {
      const sp = new Sprite(this.atlas.repairDroneTexture);
      sp.anchor.set(0.5, 0.5);
      this.objectLayer.container.addChild(sp);
      this.repairDroneSprites.push(sp);
    }
    while (this.repairDroneSprites.length > drones.length) {
      const sp = this.repairDroneSprites.pop()!;
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }

    if (!core || !coreCoord) return;
    const cx = (coreCoord.x + 0.5) * TILE_PX;
    const cy = (coreCoord.y + 0.5) * TILE_PX;

    if (sim.hasPoweredModule('barrier') && core.barrierHp > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 2.5);
      this.entityFxGraphics
        .circle(cx, cy, BALANCE.BARRIER_MODULE_RADIUS * TILE_PX)
        .fill({ color: 0x45caff, alpha: 0.04 + pulse * 0.025 })
        .stroke({ width: 1.8, color: 0x68d4ff, alpha: 0.45 + pulse * 0.25 });
    }

    if (core.emergencyShieldActiveTimer > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 10);
      this.entityFxGraphics
        .circle(cx, cy, BALANCE.CORE_EMERGENCY_SHIELD_RADIUS * TILE_PX)
        .fill({ color: 0xffe066, alpha: 0.1 + pulse * 0.06 })
        .stroke({ width: 2.6, color: pulse > 0.5 ? 0xffe875 : 0x5ef2ff, alpha: 0.92 });
    }

    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      const sp = this.repairDroneSprites[i];
      const bob = Math.sin(this.animTime * 5 + i * 2) * 1.6;
      sp.x = d.x * TILE_PX;
      sp.y = d.y * TILE_PX - 6 + bob;
      sp.zIndex = (d.y + 1.2) * 100;
      if (d.targetCoord) {
        this.entityFxGraphics
          .moveTo(sp.x, sp.y)
          .lineTo((d.targetCoord.x + 0.5) * TILE_PX, (d.targetCoord.y + 0.5) * TILE_PX)
          .stroke({ width: 1.4, color: 0x6ef59a, alpha: 0.85 });
      }
    }

    if (sim.rocketState && sim.rocketState.coord.layer === sim.player.layer) {
      const r = sim.rocketState;
      const rx = (r.coord.x + 0.5) * TILE_PX;
      const ry = (r.coord.y + 0.5) * TILE_PX;
      if (r.status === 'charging') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 6);
        this.entityFxGraphics
          .circle(rx, ry, (r.powerPaused ? 1.4 : 2.1 + pulse * 0.35) * TILE_PX)
          .fill({ color: r.powerPaused ? 0xff9f43 : 0x4be8ff, alpha: r.powerPaused ? 0.04 : 0.06 + pulse * 0.04 })
          .stroke({ width: 1.6, color: r.powerPaused ? 0xff9f43 : 0x6ef0ff, alpha: 0.5 + pulse * 0.35 });
      } else if (r.status === 'ready_to_launch') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4);
        this.entityFxGraphics
          .circle(rx, ry, 2.2 * TILE_PX)
          .stroke({ width: 1.4, color: 0xffe066, alpha: 0.35 + pulse * 0.3 });
      } else if (r.status === 'launching' || r.status === 'launched') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 18);
        this.entityFxGraphics
          .circle(rx, ry + 4, (2.2 + pulse * 0.65) * TILE_PX)
          .fill({ color: 0xff8b24, alpha: 0.14 + pulse * 0.08 })
          .stroke({ width: 2.2, color: 0xffd447, alpha: 0.8 });
        if (r.status === 'launching') {
          this.shakeIntensity = Math.max(this.shakeIntensity, r.launchCountdown <= 5 ? 2.4 : 1.1);
        }
      }
    }
  }

  /** 건물이 차지하는 땅(픽셀). */
  protected boxOf(sim: GameSimulation, coord: TileCoord): { x: number; y: number; w: number; h: number } {
    const size = sim.world.getTile(coord).size;
    const w = size?.w ?? 1, h = size?.h ?? 1, mid = sim.buildingCenter(coord);
    return { x: (mid.x - w / 2) * TILE_PX, y: (mid.y - h / 2) * TILE_PX, w: w * TILE_PX, h: h * TILE_PX };
  }

  protected syncTurretBarrels(sim: GameSimulation, dt: number): void {
    const seen = new Set<string>();
    for (const [key, t] of sim.turrets) {
      seen.add(key);
      let sp = this.turretBarrelSprites.get(key);
      if (!sp) {
        sp = new Sprite(this.atlas.turretBarrelTexture);
        sp.anchor.set(0.32, 0.5);
        this.objectLayer.container.addChild(sp);
        this.turretBarrelSprites.set(key, sp);
      }
      const recoil = Math.max(0, (this.turretRecoilTimers.get(key) ?? 0) - dt);
      if (recoil > 0) this.turretRecoilTimers.set(key, recoil);
      else this.turretRecoilTimers.delete(key);

      // 포신은 부드럽게 돌고, 쏘는 순간에는 쏜 쪽을 정확히 본다.
      const angle = recoil > 0 ? t.aimAngleRad : turnToward(this.turretAngles.get(key) ?? t.aimAngleRad, t.aimAngleRad, 1 - Math.exp(-16 * dt));
      this.turretAngles.set(key, angle);
      const kickPx = (recoil / 0.12) * 2.5;
      // 큰 포탑은 포신도 크고, 저격 탑은 꼭대기에 단다.
      const size = sim.world.getTile(t.coord).size;
      const mid = sim.buildingCenter(t.coord), lift = size ? (size.w > 1 ? (size.h > size.w ? 1.4 : 0.2) : 1.8) : 0.08;
      sp.x = mid.x * TILE_PX - Math.cos(angle) * kickPx;
      sp.y = (mid.y - lift) * TILE_PX - Math.sin(angle) * kickPx;
      sp.rotation = angle;
      const mod = sim.buildingMod(t.coord);
      sp.tint = (mod?.kind && buildingFor(TileObjectType.Turret, mod.kind)?.tint) || 0xffffff;
      const grow = this.objectLayer.popScaleAt(t.coord.x, t.coord.y) * (1 + .08 * ((mod?.level ?? 1) - 1));
      if (size && size.w === 1) sp.scale.set(grow * 1.6, grow); else sp.scale.set(grow * (size ? 1.7 : 1));
      sp.zIndex = (t.coord.y + 0.96) * 100;
    }

    for (const [key, sp] of this.turretBarrelSprites) {
      if (!seen.has(key)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.turretBarrelSprites.delete(key);
        this.turretRecoilTimers.delete(key);
        this.turretAngles.delete(key);
      }
    }
  }

  /** 사체: 적의 그림을 눕혀 어둡게 그린다. */
  protected syncCarcasses(sim: GameSimulation): void {
    const seen = new Set<number>();
    for (const c of sim.carcasses) {
      if (c.layer !== sim.player.layer) continue;
      seen.add(c.id);
      let sp = this.carcassSprites.get(c.id);
      if (!sp) {
        const frames = c.kind === 'burrower' ? this.atlas.burrowerTextures : c.kind === 'attracted' ? this.atlas.attractedTextures
          : c.kind === 'flyer' ? this.atlas.flyerTextures : c.kind === 'tank' ? this.atlas.tankTextures
            : c.kind === 'spore' ? this.atlas.sporeTextures : isAnimal(c.kind) ? this.atlas.animalTextures[c.kind] : this.atlas.chargerTextures;
        sp = new Sprite(frames[0]);
        sp.anchor.set(0.5, 0.5);
        sp.rotation = Math.PI / 2;
        sp.tint = 0x8a8a9a;
        if (c.leader) sp.scale.set(1.6);
        this.objectLayer.container.addChild(sp);
        this.carcassSprites.set(c.id, sp);
      }
      sp.x = c.x * TILE_PX;
      sp.y = c.y * TILE_PX;
      sp.zIndex = c.y * 100 - 40;
      sp.alpha = Math.min(1, c.left / 15);
    }
    for (const [id, sp] of this.carcassSprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.carcassSprites.delete(id);
      }
    }
  }

  protected syncDropBags(sim: GameSimulation): void {
    const seen = new Set<number>();
    const bob = Math.sin(this.animTime * 4) * 1.4;
    for (const bag of sim.dropBags) {
      if (bag.layer !== sim.player.layer) continue;
      seen.add(bag.id);
      let sp = this.dropBagSprites.get(bag.id);
      if (!sp) {
        sp = new Sprite(this.atlas.dropBagTexture);
        sp.anchor.set(0.5, 0.78);
        this.objectLayer.container.addChild(sp);
        this.dropBagSprites.set(bag.id, sp);
      }
      sp.x = bag.x * TILE_PX;
      sp.y = bag.y * TILE_PX + bob;
      sp.zIndex = bag.y * 100;
    }
    for (const [id, sp] of this.dropBagSprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.dropBagSprites.delete(id);
      }
    }
  }

  protected drawProjectilesAndGrenades(sim: GameSimulation): void {
    this.entityFxGraphics.clear();

    for (const bag of sim.dropBags) {
      if (bag.layer !== sim.player.layer) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 5);
      this.entityFxGraphics
        .circle(bag.x * TILE_PX, bag.y * TILE_PX, 7 + pulse * 3)
        .stroke({ width: 1, color: 0xffe066, alpha: 0.75 });
    }

    for (const p of sim.projectiles) {
      if (p.layer !== sim.player.layer) continue;
      const col = parseInt(p.color.slice(1), 16);
      const px = p.x * TILE_PX;
      const py = p.y * TILE_PX;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 0) {
        const ux = p.vx / speed, uy = p.vy / speed;
        this.entityFxGraphics
          .poly([px - uy * 1.7, py + ux * 1.7, px + uy * 1.7, py - ux * 1.7, px - ux * 15, py - uy * 15]).fill({ color: col, alpha: 0.4 })
          .poly([px - uy * 0.9, py + ux * 0.9, px + uy * 0.9, py - ux * 0.9, px - ux * 8, py - uy * 8]).fill({ color: 0xffffff, alpha: 0.6 });
      }
      this.entityFxGraphics.circle(px, py, 2.8).fill({ color: col, alpha: 0.35 });
      this.entityFxGraphics.circle(px, py, 1.4).fill({ color: 0xffffff, alpha: 1 });
    }

    for (const g of sim.grenades) {
      const t = 1 - Math.max(0, g.fuseTimer / g.maxFuse);
      const arcH = Math.sin(t * Math.PI) * 18;
      const blink = Math.floor(this.animTime * 14) & 1;

      this.entityFxGraphics
        .circle(g.targetX * TILE_PX, g.targetY * TILE_PX, g.blastRadius * TILE_PX)
        .stroke({ width: 1, color: 0xff6e54, alpha: blink ? 0.55 : 0.25 });

      this.entityFxGraphics.circle(g.x * TILE_PX, g.y * TILE_PX, 2.5).fill({ color: 0x000000, alpha: 0.3 });
      this.entityFxGraphics.circle(g.x * TILE_PX, g.y * TILE_PX - arcH, 2.8).fill({ color: 0x3b424d });
      this.entityFxGraphics
        .circle(g.x * TILE_PX, g.y * TILE_PX - arcH, 1.4)
        .fill({ color: blink ? 0xffe066 : 0xff5240 });
    }

    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer) continue;
      const vis = this.enemyVisuals.get(e.id);
      const ex = (vis?.x ?? e.x) * TILE_PX;
      const ey = (vis?.y ?? e.y) * TILE_PX;
      if (e.burnSeconds && !e.burrowed) {
        for (let k = 0; k < 3; k++) {
          const t = (this.animTime * 1.8 + k / 3 + e.id * 0.17) % 1;
          this.entityFxGraphics.rect(ex - 5 + k * 4, ey - 11 - t * 9, 2, 3).fill({ color: k % 2 ? 0xffe066 : 0xff7a3c, alpha: 1 - t });
        }
      }
      if (e.markSeconds) this.entityFxGraphics.poly([ex - 4, ey - 22, ex + 4, ey - 22, ex, ey - 16]).fill({ color: 0xffd659, alpha: 0.95 });
      if (e.kind === 'flyer') this.entityFxGraphics.ellipse(ex, ey + 3, 5.5, 2).fill({ color: 0x000000, alpha: 0.3 });
      // 앞판이 막는 쪽을 보여 준다.
      if ((e.kind === 'tank' || (e.kind === 'rockback' && e.angrySeconds)) && e.heading !== undefined) {
        const r = 15;
        this.entityFxGraphics.moveTo(ex + Math.cos(e.heading - 0.95) * r, ey - 4 + Math.sin(e.heading - 0.95) * r)
          .arc(ex, ey - 4, r, e.heading - 0.95, e.heading + 0.95).stroke({ width: 2, color: 0xdbe3ea, alpha: 0.5 });
      }
    }

    // 별 떨구기가 떨어질 자리.
    for (const p of sim.getConnectedPlayers()) {
      if (p.starTimer <= 0 || p.layer !== sim.player.layer) continue;
      const px = p.x * TILE_PX, py = (p.y + 0.2) * TILE_PX, full = 1 - p.starTimer / SKILLS.star.seconds, r = SKILLS.star.radius * TILE_PX;
      this.entityFxGraphics.ellipse(px, py, r, r * 0.82).fill({ color: 0xffd06a, alpha: 0.1 }).stroke({ width: 1.5, color: 0xfff2c2, alpha: 0.8 });
      this.entityFxGraphics.ellipse(px, py, r * full, r * 0.82 * full).fill({ color: 0xffb03c, alpha: 0.2 });
    }

    // 막아내는 동안 둘레에 둥근 막이 선다.
    for (const p of sim.getConnectedPlayers()) {
      if (p.parryTimer <= 0 || p.layer !== sim.player.layer) continue;
      const px = p.x * TILE_PX, py = p.y * TILE_PX - 6, turn = this.animTime * 9;
      this.entityFxGraphics.circle(px, py, 15).fill({ color: 0xffd06a, alpha: 0.16 }).stroke({ width: 1.2, color: 0xfff2c2, alpha: 0.75 });
      for (const a of [0, Math.PI]) this.entityFxGraphics.moveTo(px + Math.cos(turn + a) * 15, py + Math.sin(turn + a) * 15).arc(px, py, 15, turn + a, turn + a + 1.1).stroke({ width: 2.4, color: 0xffffff, alpha: 0.95 });
    }

    for (const c of sim.sporeClouds) {
      if (c.layer !== sim.player.layer) continue;
      const cx = c.x * TILE_PX;
      const cy = c.y * TILE_PX;
      const r = BALANCE.SPORE_CLOUD_RADIUS * TILE_PX;
      if (c.fly > 0) {
        const t = 1 - c.fly / BALANCE.SPORE_FLY_SECONDS;
        this.entityFxGraphics.circle(cx, cy, r).fill({ color: 0xb8e35a, alpha: 0.1 }).stroke({ width: 1.2, color: 0xd8f07a, alpha: 0.85 });
        this.entityFxGraphics.circle((c.fromX + (c.x - c.fromX) * t) * TILE_PX, (c.fromY + (c.y - c.fromY) * t) * TILE_PX - Math.sin(t * Math.PI) * 24, 3.4)
          .fill({ color: 0xb8e35a }).stroke({ width: 1, color: 0x3d4c2a });
        continue;
      }
      const fade = Math.min(1, c.life / 1.2);
      this.entityFxGraphics.circle(cx, cy, r).fill({ color: 0x7f9c2c, alpha: 0.22 * fade });
      for (let i = 0; i < 6; i++) {
        const a = this.animTime * 0.5 + i * 1.05 + c.id;
        const d = r * (0.45 + 0.2 * Math.sin(this.animTime + i * 2));
        this.entityFxGraphics.circle(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, r * 0.38).fill({ color: i % 2 ? 0xa9c94a : 0x8aa838, alpha: 0.26 * fade });
      }
    }

    // Stage 7: Shock Mines
    for (const m of sim.mines) {
      if (m.layer !== sim.player.layer) continue;
      const mx = m.x * TILE_PX;
      const my = m.y * TILE_PX;
      const blink = Math.floor(this.animTime * (m.armed ? 6 : 12)) & 1;
      if (m.armed) {
        this.entityFxGraphics
          .circle(mx, my, m.triggerRadius * TILE_PX)
          .stroke({ width: 0.9, color: 0xff804d, alpha: 0.25 + blink * 0.15 });
      }
      this.entityFxGraphics.circle(mx, my, 3.6).fill({ color: 0x2b3440 }).stroke({ width: 1, color: 0x0b0e14 });
      this.entityFxGraphics.circle(mx, my, 1.5).fill({ color: m.armed ? (blink ? 0xff4d3d : 0x802020) : 0xffe066 });
    }

    // Stage 7: Powered Vibration Sensor seismic pulse & detected burrower brackets
    for (const [key, sc] of sim.vibrationSensors) {
      if (sc.layer !== sim.player.layer) continue;
      if (sim.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const phase = (this.animTime * 0.7 + (sc.x * 0.13 + sc.y * 0.17)) % 1;
      const r = (1.0 + phase * (BALANCE.VIBRATION_SENSOR_RADIUS - 1.0)) * TILE_PX;
      this.entityFxGraphics
        .circle((sc.x + 0.5) * TILE_PX, (sc.y + 0.5) * TILE_PX, r)
        .stroke({ width: 1.2, color: 0xffd54a, alpha: (1 - phase) * 0.34 });
    }
    for (const e of sim.enemies) {
      if (!e.detectedBySensor || e.layer !== sim.player.layer) continue;
      const ex = e.x * TILE_PX;
      const ey = e.y * TILE_PX;
      const d = 6;
      const b = 2.5;
      this.entityFxGraphics
        .moveTo(ex - d, ey - d + b).lineTo(ex - d, ey - d).lineTo(ex - d + b, ey - d)
        .moveTo(ex + d - b, ey - d).lineTo(ex + d, ey - d).lineTo(ex + d, ey - d + b)
        .moveTo(ex - d, ey + d - b).lineTo(ex - d, ey + d).lineTo(ex - d + b, ey + d)
        .moveTo(ex + d - b, ey + d).lineTo(ex + d, ey + d).lineTo(ex + d, ey + d - b)
        .stroke({ width: 1.2, color: 0xffd54a, alpha: 0.92 });
    }

    // Stage 7: Powered Decoy Beacon lure wave
    for (const [key, dc] of sim.decoyBeacons) {
      if (dc.layer !== sim.player.layer) continue;
      if (sim.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const phase = (this.animTime * 0.85 + (dc.x * 0.19 + dc.y * 0.11)) % 1;
      const r = (1.2 + phase * 4.5) * TILE_PX;
      this.entityFxGraphics
        .circle((dc.x + 0.5) * TILE_PX, (dc.y + 0.5) * TILE_PX, r)
        .stroke({ width: 1.3, color: 0xe066ff, alpha: (1 - phase) * 0.42 });
    }
  }
}
