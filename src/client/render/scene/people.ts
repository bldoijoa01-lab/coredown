import { NameTag } from '../nameTag';
import { Sprite } from 'pixi.js';
import { type GameSimulation } from '../../../core';
import { PlayerMotion } from '../motion';
import { HeldEquipment } from '../heldEquipment';
import { type VisibleLight } from '../objectLayer';
import type { PlayerState } from '../../../core/simulation/playerState';
import { TILE_PX, facingOf } from '../pixelSprites';
import { ArrivalShip } from '../arrivalShip';
import { RIDE_LIFT, airOf } from './shared';
import { SceneAim } from './aim';

/** 사람과 일하는 모습, 합류 연출. */
export abstract class ScenePeople extends SceneAim {
  /** 방금 합류한 내 캐릭터처럼, 목록 비교로는 알 수 없는 도착을 직접 연다. */
  public playArrival(playerId: string): void { this.arrivalQueue.add(playerId); }

  public isArriving(playerId: string): boolean {
    return this.arrivalQueue.has(playerId) || !!this.arrivals.get(playerId)?.riding;
  }

  protected clearArrivals(): void {
    for (const ship of this.arrivals.values()) ship.destroy();
    this.arrivals.clear();
    this.arrivalQueue.clear();
    this.knownPlayers.clear();
    this.watchedFor = 0;
  }

  protected syncArrivals(sim: GameSimulation, dt: number): void {
    const online = sim.getConnectedPlayers();
    this.watchedFor += dt;
    const now = performance.now();
    for (const p of online) {
      const back = now - (this.lastOnline.get(p.id) ?? -Infinity) < 60_000;
      this.lastOnline.set(p.id, now);
      // 방 상태가 다 도착하기 전부터 있던 사람은 새로 온 것이 아니다.
      if (this.watchedFor > 1.5 && !back && !this.knownPlayers.has(p.id) && p.id !== sim.localPlayerId) this.arrivalQueue.add(p.id);
    }
    this.knownPlayers = new Set(online.map((p) => p.id));
    for (const p of online) {
      // 훈련장에 있는 사람은 직업을 고르고 내려올 때 수송선을 보여 준다.
      if (this.holdArrivals || p.layer > 0 || sim.needsTraining(p.id) || !this.arrivalQueue.delete(p.id) || p.layer !== sim.player.layer) continue;
      this.arrivals.get(p.id)?.destroy();
      this.arrivals.set(p.id, new ArrivalShip(this.objectLayer.container,
        { x: p.x * TILE_PX, y: (p.y + 0.15) * TILE_PX }, this.atlas.getPlayerTexture(p.color, p.visorColor)));
    }
    for (const [id, ship] of this.arrivals) {
      ship.update(dt);
      if (!ship.done && this.knownPlayers.has(id)) continue;
      ship.destroy();
      this.arrivals.delete(id);
    }
  }

  protected syncPlayerVisual(sim: GameSimulation, dt: number): void {
    if (sim.player.isMoving) {
      this.walkAnimTime += dt * (sim.player.isDashing ? 22 : 12);
      if (this.atmosphere.effectsEnabled) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.spawnFootstepDust(sim.player.x, sim.player.y, sim.player.isDashing);
          this.footstepTimer = sim.player.isDashing ? 0.045 : 0.16;
        }
      }
    } else {
      this.walkAnimTime = 0;
      this.footstepTimer = 0.05;
    }

    const bob = sim.player.isMoving ? -Math.abs(Math.sin(this.walkAnimTime)) * 1.1 : 0;
    this.playerSprite.visible = sim.player.lifeState !== 'respawning' && !this.hiddenBeforeLanding && !this.landingRequest && !this.isArriving(sim.localPlayerId);
    this.dressPlayer(this.playerSprite, sim.player, this.walkAnimTime);
    this.playerSprite.x = sim.player.x * TILE_PX;
    this.playerSprite.y = (sim.player.y + 0.15) * TILE_PX + bob;
    this.playerSprite.zIndex = (sim.player.y + 0.15) * 100;
    this.playerMotion.apply(this.playerSprite, sim.player, this.animTime, this.walkAnimTime, dt);
    this.playerSprite.y -= airOf(sim.player);
    if (sim.player.isDashing || sim.player.rushTimer > 0) this.spawnAfterimage(this.playerSprite, dt);

    if (sim.player.hurtFlashTimer > 0) {
      this.playerSprite.tint = 0xff7070;
    } else if (sim.player.isDashing) {
      this.playerSprite.tint = 0x8cf2ff;
    } else if (sim.player.lifeState === 'downed') {
      this.playerSprite.tint = 0x999999;
    } else {
      this.playerSprite.tint = 0xffffff;
    }
    this.playerSprite.alpha = sim.player.isDashing ? 0.8 : 1.0;
  }

  /** 조준하는 쪽을 보고, 걸을 때는 발을 번갈아 내딛는다. */
  protected dressPlayer(sprite: Sprite, p: PlayerState, walk: number): void {
    const aim = this.workers.get(p.id)?.angle ?? p.aimAngleRad;
    const facing = p.lifeState === 'downed' ? 'down' : facingOf(aim);
    const step = p.isMoving ? 1 + (Math.floor(walk / Math.PI) & 1) : 0;
    sprite.texture = this.atlas.getPlayerTexture(p.color, p.visorColor, facing, step, p.outfit);
    sprite.scale.x = facing === 'side' && Math.cos(aim) < 0 ? -1 : 1;
  }

  protected findWorkers(sim: GameSimulation): void {
    this.workers.clear();
    for (const job of sim.workJobs()) {
      const { x, y } = sim.buildingCenter(job.at);
      for (const p of job.helpers) {
        // 움직이거나 싸우거나 캐거나 먹는 동안에는 하던 일을 그대로 보여 준다.
        if (p.isMoving || p.isDashing || p.gather || p.eatTimer > 0 || p.attackCooldownTimer > 0 || p.swingCooldownTimer > 0 || this.workers.has(p.id)) continue;
        this.workers.set(p.id, { angle: Math.atan2(y - p.y, x - p.x), x, y });
      }
    }
  }

  protected work(p: PlayerState, held: HeldEquipment, body: Sprite, dt: number): void {
    const job = this.workers.get(p.id);
    if (!held.update(p.heldItemId, p, body, dt, job?.angle) || !job) return;
    // 튀는 불꽃은 망치 끝이 닿은 자리에서.
    if (this.atmosphere.effectsEnabled) this.miningFx.burst((p.x + (job.x - p.x) * 0.55) * TILE_PX, (p.y + (job.y - p.y) * 0.55 - 0.3) * TILE_PX, p.x * TILE_PX, p.y * TILE_PX, 0xffc65c, 5, 0.7);
    this.onHammer?.(p.id === this.sim?.localPlayerId, { x: job.x, y: job.y });
  }

  protected spawnAfterimage(body: Sprite, dt: number): void {
    this.ghostTimer -= dt;
    if (this.ghostTimer > 0 || !body.visible || !this.atmosphere.effectsEnabled) return;
    this.ghostTimer = 0.035;
    const ghost = new Sprite(body.texture);
    ghost.anchor.copyFrom(body.anchor);
    ghost.position.copyFrom(body.position);
    ghost.scale.copyFrom(body.scale);
    ghost.rotation = body.rotation;
    ghost.tint = 0x6fe9ff;
    ghost.zIndex = body.zIndex - 0.5;
    this.objectLayer.container.addChild(ghost);
    this.clips.play(ghost, 0.24, (t) => { ghost.alpha = 0.42 * (1 - t); });
  }

  protected syncRemotePlayers(sim: GameSimulation, dt: number): void {
    const seen = new Set<string>();
    const lerp = 1 - Math.exp(-14 * dt);

    for (const p of sim.getConnectedPlayers()) {
      if (p.id === sim.localPlayerId || p.layer !== sim.player.layer) continue;
      seen.add(p.id);
      let vis = this.remotePlayerVisuals.get(p.id);
      if (!vis) {
        const sp = new Sprite(this.atlas.playerTexture);
        sp.anchor.set(0.5, 0.88);
        const label = new NameTag();
        this.objectLayer.container.addChild(sp);
        this.objectLayer.container.addChild(label);
        const held = new HeldEquipment();
        this.objectLayer.container.addChild(held.sprite);
        vis = { sprite: sp, label, held, motion: new PlayerMotion(), walk: 0, x: p.x, y: p.y };
        this.remotePlayerVisuals.set(p.id, vis);
      }

      if (Math.hypot(p.x - vis.x, p.y - vis.y) > 4) {
        vis.x = p.x;
        vis.y = p.y;
      } else {
        vis.x += (p.x - vis.x) * lerp;
        vis.y += (p.y - vis.y) * lerp;
      }

      const visible = p.lifeState !== 'respawning' && !this.isArriving(p.id);
      vis.sprite.visible = visible;
      vis.walk = p.isMoving ? vis.walk + dt * (p.isDashing ? 22 : 12) : 0;
      this.dressPlayer(vis.sprite, p, vis.walk);
      vis.label.visible = visible;
      vis.sprite.x = vis.x * TILE_PX;
      vis.sprite.y = (vis.y + 0.15) * TILE_PX - (p.isMoving ? Math.abs(Math.sin(vis.walk)) * 1.1 : 0);
      vis.sprite.zIndex = (vis.y + 0.15) * 100;
      vis.motion.apply(vis.sprite, p, this.animTime, vis.walk, dt);
      vis.sprite.y -= airOf(p);
      vis.sprite.tint =
        p.hurtFlashTimer > 0
          ? 0xff7070
          : p.lifeState === 'downed'
            ? 0x999999
            : p.visorColor ? 0xffffff : parseInt(p.color.slice(1), 16);
      vis.sprite.alpha = p.isDashing || p.rushTimer > 0 ? 0.78 : 1.0;
      this.work(p, vis.held, vis.sprite, dt);
      vis.held.sprite.y -= airOf(p);
      if (vis.motion.rolling) vis.held.sprite.visible = false;

      vis.label.set(sim.nights ? `Lv.${sim.playerLevel(p.id)} ${p.name}` : p.name, p.visorColor ?? p.color, p.lifeState === 'downed', this.worldContainer.scale.x);
      vis.label.x = vis.x * TILE_PX;
      vis.label.y = vis.y * TILE_PX - 21 - (p.riding ? RIDE_LIFT : 0);
      vis.label.zIndex = (vis.y + 0.5) * 100 + 20;
    }

    for (const [id, vis] of this.remotePlayerVisuals) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(vis.sprite);
        this.objectLayer.container.removeChild(vis.label);
        vis.sprite.destroy();
        vis.held.dispose();
        vis.label.destroy({ children: true });
        this.remotePlayerVisuals.delete(id);
      }
    }
  }

  /** 용암아귀와 달아오른 자리는 스스로 빛나, 어두운 지하에서도 예고가 보인다. */
  protected emberLights(sim: GameSimulation): VisibleLight[] {
    const glow = (x: number, y: number, radiusTiles: number, seed: number): VisibleLight => ({ worldX: x, worldY: y, radiusTiles, colorHex: '#ff9a5a', bloomHex: 0xff5a2c, intensity: 0.8, flickerSeed: seed });
    return sim.enemies.flatMap((e) => e.kind !== 'magmaw' || e.layer !== sim.player.layer || Math.hypot(e.x - sim.player.x, e.y - sim.player.y) > 24 ? []
      : [glow(e.x, e.y - 0.3, e.warden ? 7 : 3.6, e.id), ...(e.prowl === 'aim' ? e.spots ?? [] : []).map((s, i) => glow(s.x, s.y, 2.4, e.id + i))]);
  }
}
