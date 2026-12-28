import { NameTag } from '../nameTag';
import { Sprite } from 'pixi.js';
import { CABIN, CABIN_THINGS, DODAM, type GameSimulation } from '../../../core';
import { PlayerMotion } from '../motion';
import { HeldEquipment } from '../heldEquipment';
import type { PlayerState } from '../../../core/simulation/playerState';
import { TILE_PX } from '../pixelSprites';
import { cast, castOf } from '../../three/cast';
import { personOf, standPerson } from './bodies';
import { ArrivalShip } from '../arrivalShip';
import { RIDE_LIFT, UPRIGHT, airOf, type VisibleLight } from './shared';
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
      // 처음 온 사람은 구조선에서 떨어져 합류하므로 수송선이 오지 않는다.
      if (p.layer > 0) this.arrivalQueue.delete(p.id);
      if (this.holdArrivals || p.layer > 0 || sim.needsTraining(p.id) || !this.arrivalQueue.delete(p.id) || p.layer !== sim.player.layer) continue;
      this.arrivals.get(p.id)?.destroy();
      this.arrivals.set(p.id, new ArrivalShip(this.actors, this.stage.shuttle(),
        { x: p.x * TILE_PX, y: (p.y + 0.15) * TILE_PX }, (walker) => personOf(walker, p)));
    }
    for (const [id, ship] of this.arrivals) {
      ship.update(dt);
      if (!ship.done && this.knownPlayers.has(id)) continue;
      ship.destroy();
      this.arrivals.delete(id);
    }
  }

  private readonly crew = new Map<string, Sprite>();
  /** 구조선에 함께 탄 사람들. 가까이 가면 이쪽을 보고, 배가 떨어지면 웅크린다. */
  protected syncCrew(inside: boolean, sim: GameSimulation, dt: number): void {
    if (!inside) { for (const sprite of this.crew.values()) sprite.destroy(); this.crew.clear(); return; }
    const { player } = sim, afraid = sim.cabinFalling();
    for (const { id, x, dy, person } of CABIN_THINGS) {
      if (!person) continue;
      let sprite = this.crew.get(id);
      if (!sprite) { sprite = new Sprite(); this.actors.addChild(sprite); this.crew.set(id, sprite); }
      const at = { x: x + 0.5, y: CABIN.y + dy + 0.5 }, s = personOf(sprite, { id, color: person.shirt, visorColor: person.hair, outfit: [0, 0, 0, 0, 0] });
      const near = Math.hypot(player.x - at.x, player.y - at.y) < 3.4, want = near && !person.sits ? Math.atan2(player.y - at.y, player.x - at.x) : person.faces ?? 1.57;
      s.heading += Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading)) * (1 - Math.exp(-6 * dt));
      s.time = this.animTime; s.ride = !!person.sits; s.down += ((afraid && !person.sits ? 0.4 : 0) - s.down) * (1 - Math.exp(-3 * dt));
      const off = this.flight.tear === undefined ? null : this.stage.swept(at.x, at.y); if (off) { at.x += off.x; at.y += off.y; }
      sprite.position.set(at.x * TILE_PX, (at.y + 0.12) * TILE_PX); sprite.zIndex = (at.y + 0.12) * 100;
    }
  }

  private dodam: Sprite | null = null;
  /** 관제실 안이나 기지에 있는 도담. 따라올 때는 걷고, 서 있을 때는 가까운 사람을 본다. */
  protected syncDodam(sim: GameSimulation, dt: number): void {
    const body = sim.player.layer === 0 ? sim.nights?.dodam?.body : undefined;
    if (!body) { this.dodam?.destroy(); this.dodam = null; return; }
    const fresh = !this.dodam, sprite = this.dodam ??= this.actors.addChild(new Sprite());
    const was = { x: sprite.x / TILE_PX, y: sprite.y / TILE_PX - 0.12 }, jump = fresh || Math.hypot(body.x - was.x, body.y - was.y) > 6, k = jump ? 1 : 1 - Math.exp(-10 * dt);
    const x = was.x + (body.x - was.x) * k, y = was.y + (body.y - was.y) * k, speed = jump ? 0 : Math.hypot(x - was.x, y - was.y) / Math.max(dt, 0.001);
    const s = personOf(sprite, { id: 'dodam', color: '#e08347', visorColor: '#5a3324', outfit: [0, 0, 0, 0, 0] }), walking = speed > 0.4;
    s.time = this.animTime; s.moving += ((walking ? 1 : 0) - s.moving) * (1 - Math.exp(-10 * dt)); if (walking) s.walk += dt * 12;
    const near = Math.hypot(sim.player.x - x, sim.player.y - y) < 5, want = walking ? Math.atan2(y - was.y, x - was.x) : near ? Math.atan2(sim.player.y - y, sim.player.x - x) : 1.57;
    s.heading += Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading)) * (1 - Math.exp(-8 * dt));
    sprite.position.set(x * TILE_PX, (y + 0.12) * TILE_PX); sprite.zIndex = (y + 0.12) * 100;
  }
  /** 관제실의 바닥과 살림. */
  protected dodamRoom(sim: GameSimulation): { id: string; kind: string; x: number; y: number }[] {
    const d = sim.nights?.dodam;
    return d && d.step >= DODAM.TRACES ? [{ id: 'dodam-office', kind: 'office', x: d.x + 0.5, y: d.y + 0.5 }] : [];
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

    this.playerSprite.visible = sim.player.lifeState !== 'respawning' && !this.hiddenBeforeLanding && !this.landingRequest && !this.isArriving(sim.localPlayerId);
    this.playerMotion.update(sim.player, dt);
    standPerson(this.playerSprite, sim.player, this.heldEquipment, this.playerMotion, this.animTime, this.walkAnimTime, sim.player.x - this.playerSprite.x / TILE_PX, sim.player.y + 0.15 - this.playerSprite.zIndex / 100, dt, this.workers.get(sim.player.id)?.angle);
    // 떨어지는 객실에서는 바닥에 납작 엎드려 버틴다.
    if (sim.inCabin() && (this.flight.phase === 'fall' || this.flight.phase === 'break')) personOf(this.playerSprite, sim.player).down = 0.5;
    // 떨어진 뒤에는 쓰러져 있다가 천천히 일어난다.
    else if (sim.player.layer === 0 && this.aftermath.down > 0) personOf(this.playerSprite, sim.player).down = this.aftermath.down;
    this.playerSprite.x = sim.player.x * TILE_PX;
    this.playerSprite.y = (sim.player.y + 0.15) * TILE_PX;
    this.playerSprite.zIndex = (sim.player.y + 0.15) * 100;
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
  }

  protected findWorkers(sim: GameSimulation): void {
    this.workers.clear();
    // 손으로 만드는 사람은 제작대를 보고, 제작대가 없으면 보던 쪽 앞에서 두드린다.
    for (const p of sim.getConnectedPlayers()) {
      const order = sim.making(p.id);
      if (!order) continue;
      const [x, y] = order.at?.split(',').map(Number) ?? [], bench = x !== undefined && y !== undefined ? sim.buildingCenter({ x, y, layer: p.layer }) : null;
      const angle = bench && Math.hypot(bench.x - p.x, bench.y - p.y) < 5 ? Math.atan2(bench.y - p.y, bench.x - p.x) : p.aimAngleRad;
      this.workers.set(p.id, { angle, x: p.x + Math.cos(angle) * 1.4, y: p.y + Math.sin(angle) * 1.4 });
    }
    for (const job of sim.workJobs()) {
      const { x, y } = sim.buildingCenter(job.at);
      for (const p of job.helpers) {
        // 움직이거나 싸우거나 캐거나 먹는 동안에는 하던 일을 그대로 보여 준다.
        if (p.isMoving || p.isDashing || p.gather || p.eatTimer > 0 || p.attackCooldownTimer > 0 || p.swingCooldownTimer > 0 || this.workers.has(p.id)) continue;
        this.workers.set(p.id, { angle: Math.atan2(y - p.y, x - p.x), x, y });
      }
    }
  }

  protected work(p: PlayerState, held: HeldEquipment, dt: number): void {
    const job = this.workers.get(p.id);
    if (!held.update(p.heldItemId, p, dt, !!job) || !job) return;
    // 튀는 불꽃은 망치 끝이 닿은 자리에서.
    if (this.atmosphere.effectsEnabled) this.miningFx.burst((p.x + (job.x - p.x) * 0.55) * TILE_PX, (p.y + (job.y - p.y) * 0.55 - 0.3) * TILE_PX, p.x * TILE_PX, p.y * TILE_PX, 0xffc65c, 5, 0.7);
    this.onHammer?.(p.id === this.sim?.localPlayerId, { x: job.x, y: job.y });
  }

  protected spawnAfterimage(body: Sprite, dt: number): void {
    this.ghostTimer -= dt;
    if (this.ghostTimer > 0 || !body.visible || !this.atmosphere.effectsEnabled) return;
    this.ghostTimer = 0.05;
    const from = castOf(body);
    if (!from) return;
    const ghost = new Sprite();
    cast(ghost, { ...from, stance: { ...from.stance }, ghost: true });
    ghost.position.copyFrom(body.position);
    ghost.tint = 0x3f7f90;
    ghost.zIndex = body.zIndex - 0.5;
    this.actors.addChild(ghost);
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
        const sp = new Sprite();
        sp.anchor.set(0.5, 0.88);
        const label = new NameTag();
        this.actors.addChild(sp);
        this.crispWorld.addChild(label);
        const held = new HeldEquipment();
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
      vis.motion.update(p, dt);
      standPerson(vis.sprite, p, vis.held, vis.motion, this.animTime, vis.walk, vis.x - vis.sprite.x / TILE_PX, vis.y + 0.15 - vis.sprite.zIndex / 100, dt, this.workers.get(p.id)?.angle);
      vis.label.visible = visible;
      // 함께 탄 일행도 떨어질 때 납작 엎드리고, 뜯겨 나가는 객실을 따라 흔들린다.
      if (sim.inCabin(p.id) && (this.flight.phase === 'fall' || this.flight.phase === 'break')) personOf(vis.sprite, p).down = 0.5;
      else if (this.aftermath.with(sim, p.id)) personOf(vis.sprite, p).down = this.aftermath.down;
      const off = this.flight.tear !== undefined && sim.inCabin(p.id) ? this.stage.swept(vis.x, vis.y) : null, at = { x: vis.x + (off?.x ?? 0), y: vis.y + (off?.y ?? 0) };
      vis.sprite.x = at.x * TILE_PX;
      vis.sprite.y = (at.y + 0.15) * TILE_PX;
      vis.sprite.zIndex = (at.y + 0.15) * 100;
      vis.sprite.y -= airOf(p);
      vis.sprite.tint =
        p.hurtFlashTimer > 0
          ? 0xff7070
          : p.lifeState === 'downed'
            ? 0x999999
            : 0xffffff;
      this.work(p, vis.held, dt);

      vis.label.set(sim.nights ? `Lv.${sim.playerLevel(p.id)} ${p.name}` : p.name, p.visorColor ?? p.color, p.lifeState === 'downed', this.worldContainer.scale.x);
      vis.label.x = at.x * TILE_PX;
      vis.label.y = at.y * TILE_PX - this.rise(vis.x, vis.y) - (21 + (p.riding ? RIDE_LIFT : 0)) * UPRIGHT;
    }

    for (const [id, vis] of this.remotePlayerVisuals) {
      if (!seen.has(id)) {
        this.actors.removeChild(vis.sprite);
        vis.sprite.destroy();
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
