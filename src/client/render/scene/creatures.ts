import { ANIMALS, crackAngles, WILD, isAnimal, wildAct } from '../../../core/simulation/wildlife';
import { wardenName } from '../../../core/simulation/underground';
import { BOSS } from '../../../core/simulation/bosses';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { NEST_ARCHETYPES, type GameSimulation, type EnemyEntity } from '../../../core';
import type { EnemyKind } from '../../../core/simulation/entities';
import type { Stance } from '../../three/cast';
import { GAIT, HIT_SEC, LUNGE_SEC, easeOutCubic, popScale, turnToward, type EnemyMotion } from '../motion';
import { beastOf } from './bodies';
import { TILE_PX } from '../pixelSprites';
import { type EnemyVisual, HITSTOP_SEC, UPRIGHT, type PetVisual } from './shared';
import { SceneFightEvents } from './fightEvents';

const TAG_NEAR = 3.5, TAG_FAR = 7;

/** 적과 야생 동물, 길들인 동물, 둥지. */
export abstract class SceneCreatures extends SceneFightEvents {
  /** 보스의 큰 공격이 닿을 곳을 바닥에 빨갛게 미리 보여 준다. */
  protected drawBossWarnings(sim: GameSimulation): void {
    const g = this.bossGraphics;
    g.clear();
    const pulse = 0.42 + 0.2 * Math.sin(this.animTime * 14);
    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer || e.burrowed) continue;
      this.drawEnemyMark(g, e);
      // 큰 놈은 때리기 직전에 발밑이 붉어진다.
      if (!e.boss && (e.leader || e.den || e.kind === 'tank' || (e.kind === 'rockback' && e.angrySeconds)) && e.attackTimer > 0 && e.attackTimer < 0.45) {
        const r = (e.radius + 0.7) * TILE_PX;
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r).fill({ color: 0xff3b30, alpha: pulse * 0.7 }).stroke({ width: 2, color: 0xfff2c2, alpha: 0.95 });
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r * (e.attackTimer / 0.45)).stroke({ width: 1.5, color: 0xff3b30, alpha: 1 });
      }
      const act = wildAct(e);
      if (act === 'pound' && e.prowl === 'aim') {
        // 굴곰이 내려찍을 자리. 원이 다 차면 찍는다.
        const r = WILD.POUND_RANGE * (e.warden ? 1.35 : 1) * TILE_PX, full = 1 - Math.max(0, Math.min(1, (e.prowlLeft ?? 0) / WILD.REAR_SECONDS));
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r).fill({ color: 0xff3b30, alpha: pulse * 0.45 }).stroke({ width: 2, color: 0xfff2c2, alpha: 0.9 });
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r * full).fill({ color: 0xff3b30, alpha: 0.28 });
      } else if (act === 'burst') {
        // 불기둥이 솟을 자리. 원이 다 차면 터진다.
        const aim = e.prowl === 'aim', left = Math.max(0, e.prowlLeft ?? 0), full = 1 - Math.min(1, left / WILD.BURST_AIM), fade = aim ? 0 : Math.max(0, 1 - (WILD.BURST_REST * (e.warden && e.hp < e.maxHp / 2 ? WILD.KEEPER_HURRY : 1) - left) / 0.45), r = WILD.BURST_RADIUS * TILE_PX;
        if (e.prowl === 'aim' || (e.prowl === 'rest' && fade > 0)) for (const s of e.spots ?? []) {
          const x = s.x * TILE_PX, y = s.y * TILE_PX;
          if (aim) {
            g.circle(x, y, r).fill({ color: 0xff3b30, alpha: pulse * 0.5 }).stroke({ width: 1.5, color: 0xfff2c2, alpha: 0.9 });
            g.circle(x, y, r * full).fill({ color: 0xff7a2a, alpha: 0.4 });
          } else {
            g.circle(x, y, r).fill({ color: 0xff5a1e, alpha: 0.4 * fade });
            for (const [dx, w, h] of [[-9, 6, 25], [6, 7, 33], [-3, 9, 47]] as const) {
              const top = Math.round(h * Math.min(1, fade * 1.6));
              g.rect(Math.round(x + dx), Math.round(y - top), w, top + 4).fill({ color: 0xff7a2a, alpha: 0.9 }).rect(Math.round(x + dx + 2), Math.round(y - top * 0.8), w - 4, top * 0.8 + 3).fill({ color: 0xffe08a, alpha: 0.95 });
            }
          }
        }
      } else if (act === 'crack' && e.heading !== undefined && (e.prowl === 'aim' || e.prowl === 'rest')) {
        // 얼음이 갈라질 줄. 노리는 동안 차오르고, 터지면 얼음 가시가 솟았다 스러진다.
        const aim = e.prowl === 'aim', left = Math.max(0, e.prowlLeft ?? 0), full = aim ? 1 - Math.min(1, left / WILD.CRACK_AIM) : 1, burst = aim ? 0 : Math.max(0, 1 - (WILD.CRACK_REST - left) / 0.55);
        if (aim || burst > 0) for (const angle of crackAngles(e.heading, !!e.warden)) {
          const x = e.x * TILE_PX, y = e.y * TILE_PX, far = (this.sim?.crackReach(e, angle) ?? WILD.CRACK_LENGTH) * TILE_PX, ux = Math.cos(angle), uy = Math.sin(angle);
          if (aim) {
            g.moveTo(x, y).lineTo(x + ux * far, y + uy * far).stroke({ width: WILD.CRACK_WIDTH * 2 * TILE_PX, color: 0xff3b30, alpha: pulse * 0.45 });
            g.moveTo(x, y).lineTo(x + ux * far * full, y + uy * far * full).stroke({ width: WILD.CRACK_WIDTH * 1.2 * TILE_PX, color: 0xff3b30, alpha: 0.32 });
          } else for (let d = 10; d < far; d += 9) {
            const side = ((d / 9) & 1 ? 1 : -1) * 3, px = Math.round(x + ux * d - uy * side), py = Math.round(y + uy * d + ux * side), h = (10 + (d % 5)) * Math.min(1, burst * 2.2);
            g.poly([px - 3.5, py + 2, px, py - h, px + 3.5, py + 2]).fill({ color: 0x8fe4ff, alpha: 0.9 }).poly([px - 3.5, py + 2, px, py - h, px, py + 2]).fill({ color: 0xf0fdff, alpha: 0.95 });
          }
        }
      } else if (e.prowl === 'aim' && e.heading !== undefined) {
        // 불갈기가 달려갈 길.
        const x = e.x * TILE_PX, y = e.y * TILE_PX, length = WILD.DASH_SPEED * WILD.DASH_SECONDS * TILE_PX;
        g.moveTo(x, y).lineTo(x + Math.cos(e.heading) * length, y + Math.sin(e.heading) * length).stroke({ width: 1.1 * TILE_PX, color: 0xff3b30, alpha: pulse * 0.8 });
      }
      if (!e.boss) continue;
      const x = e.x * TILE_PX, y = e.y * TILE_PX;
      if (e.bossPhase === 'aim' && (e.bossPattern === 'storm' || e.bossPattern === 'colossus')) {
        const radius = (e.bossPattern === 'storm' ? BOSS.GUST_RADIUS : BOSS.SLAM_RADIUS) * TILE_PX;
        g.circle(x, y, radius).fill({ color: 0xff3b30, alpha: pulse }).stroke({ width: 4, color: 0xff3b30, alpha: 1 });
        g.circle(x, y, radius - 3).stroke({ width: 1.5, color: 0xfff2c2, alpha: 0.95 });
      } else if (e.bossPhase === 'aim') {
        const length = BOSS.CHARGE_DISTANCE * TILE_PX;
        g.moveTo(x, y).lineTo(x + (e.bossX ?? 0) * length, y + (e.bossY ?? 0) * length)
          .stroke({ width: BOSS.CHARGE_HIT * 1.6 * TILE_PX, color: 0xff3b30, alpha: pulse });
      } else if (e.bossPhase === 'dig') {
        g.circle((e.bossX ?? e.x) * TILE_PX, (e.bossY ?? e.y) * TILE_PX, BOSS.QUEEN_HIT * TILE_PX)
          .fill({ color: 0xff3b30, alpha: pulse }).stroke({ width: 4, color: 0xfff2c2, alpha: 0.95 });
      }
    }
  }

  /** 멀리서 모양이 헷갈리는 적은 머리 위 표식으로 가른다. 돌격형·비행형은 모양으로 알 수 있어 없다. */
  protected drawEnemyMark(g: Graphics, e: EnemyEntity): void {
    if (e.rare) {
      // 빛나는 개체는 머리 위에서 별이 깜빡인다.
      const x = e.x * TILE_PX, y = e.y * TILE_PX - this.rise(e.x, e.y) - 20 * UPRIGHT, r = 3 + Math.sin(this.animTime * 6 + e.id) * 1.5;
      g.poly([x, y - r * 1.6, x + r * 0.45, y - r * 0.45, x + r * 1.6, y, x + r * 0.45, y + r * 0.45, x, y + r * 1.6, x - r * 0.45, y + r * 0.45, x - r * 1.6, y, x - r * 0.45, y - r * 0.45]).fill({ color: 0xfff3a0 }).stroke({ width: 1, color: 0x6a4a00, alpha: 0.8 });
      return;
    }
    if (e.lesson && e.lesson === this.sim?.player.id) {
      // 배우기의 연습 상대: 노란 화살표가 까딱인다.
      const x = e.x * TILE_PX, y = e.y * TILE_PX - this.rise(e.x, e.y) - 19 * UPRIGHT + Math.sin(this.animTime * 5) * 1.5;
      g.poly([x - 5, y - 6, x + 5, y - 6, x, y + 1]).fill({ color: 0xffd76a }).stroke({ width: 1.2, color: 0x10131a, alpha: 0.95 });
      return;
    }
    if (e.boss || e.wild) return;
    const x = e.x * TILE_PX, y = e.y * TILE_PX - this.rise(e.x, e.y) - 17 * UPRIGHT * (e.leader || e.den ? 1.6 : 1);
    const outline = { width: 1.2, color: 0x10131a, alpha: 0.95 };
    if (e.kind === 'burrower') g.poly([x - 3.5, y - 3, x + 3.5, y - 3, x, y + 3.5]).fill({ color: 0xd9984a }).stroke(outline);
    else if (e.kind === 'attracted') g.poly([x, y - 4.5, x + 3.5, y, x, y + 4.5, x - 3.5, y]).fill({ color: 0xffe14d }).stroke(outline);
    else if (e.kind === 'spore') g.circle(x, y, 3.4).fill({ color: 0x74e05a }).stroke(outline);
    else if (e.kind === 'tank') g.rect(x - 3.5, y - 3.5, 7, 7).fill({ color: 0xd7dee8 }).stroke(outline);
  }

  protected syncEnemies(sim: GameSimulation, dt: number): void {
    const seen = new Set<number>();
    const lerp = 1 - Math.exp(-16 * dt);

    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer) continue;
      seen.add(e.id);
      let vis = this.enemyVisuals.get(e.id);
      if (!vis) {
        const sp = new Sprite();
        this.actors.addChild(sp);
        vis = { sprite: sp, x: e.x, y: e.y, wasBurrowed: Boolean(e.burrowed), motion: { speed: 0, velX: 0, lunge: 0, hit: 0, age: 0, lastAttack: e.attackTimer } };
        this.enemyVisuals.set(e.id, vis);
      }
      const m = vis.motion;
      const fromX = vis.x, fromY = vis.y;
      // 맞은 직후 아주 잠깐 제자리에 멈춰 손맛을 준다.
      const frozen = m.hit > HIT_SEC - HITSTOP_SEC;
      if (frozen) { /* 그대로 둔다 */ } else if (Math.hypot(e.x - vis.x, e.y - vis.y) > 4) {
        vis.x = e.x;
        vis.y = e.y;
      } else {
        vis.x += (e.x - vis.x) * lerp;
        vis.y += (e.y - vis.y) * lerp;
      }
      if (dt > 0) {
        const smooth = 1 - Math.exp(-10 * dt);
        m.speed += (Math.min(8, Math.hypot(vis.x - fromX, vis.y - fromY) / dt) - m.speed) * smooth;
        m.velX += (Math.max(-8, Math.min(8, (vis.x - fromX) / dt)) - m.velX) * smooth;
      }
      if (e.attackTimer > m.lastAttack + 0.05) m.lunge = LUNGE_SEC;
      m.lastAttack = e.attackTimer;
      m.lunge = Math.max(0, m.lunge - dt);
      m.hit = Math.max(0, m.hit - dt);
      m.age += dt;
      if (vis.wasBurrowed && !e.burrowed) {
        m.age = 0;
        this.spawnFootstepDust(vis.x, vis.y, true);
        this.spawnFootstepDust(vis.x + 0.2, vis.y - 0.1, true);
      }
      vis.wasBurrowed = Boolean(e.burrowed);

      const facing = e.facingX >= 0 ? 1 : -1, stance = beastOf(vis.sprite, e.burrowed ? 'mound' : e.kind, e.id, !!(e.boss || e.leader || e.den || e.warden) && !e.burrowed);
      this.moveBody(stance, m, vis.x - fromX, vis.y - fromY, frozen ? 0 : dt, e.kind);
      if (m.lunge > 0 || m.age <= dt || e.prowl === 'aim') stance.heading = e.heading ?? this.toward(sim, e, facing);
      stance.angry = !e.wild || !!e.angrySeconds; stance.ready = e.prowl === 'aim' ? Math.min(1, stance.ready + dt * 3) : Math.max(0, stance.ready - dt * 6);
      if (e.kind === 'tank' && e.heading !== undefined) stance.heading = e.heading;
      const push = (Math.sin(Math.PI * m.lunge / LUNGE_SEC) * 5 - m.hit / HIT_SEC * 2.6) / TILE_PX, px = vis.x + Math.cos(stance.heading) * push, py = vis.y + 0.18 + Math.sin(stance.heading) * push;
      vis.sprite.x = px * TILE_PX;
      // 비행형은 땅에서 떠 있고 쪼을 때 내려온다.
      const lift = e.kind === 'flyer' ? 9 + Math.sin(this.animTime * 4 + e.id) * 2 - Math.max(0, e.attackTimer - e.attackCooldown + 0.3) * 24 : 0;
      vis.sprite.y = py * TILE_PX - lift;
      // 공성 대장은 크고 붉게 보인다.
      const size = e.hive ? 3.6 : e.den ? 2.2 : e.warden ? 1.7 : e.boss === 'mother' ? 3.2 : e.boss ? 2.4 : e.leader ? 1.7 : e.rare ? 1.35 : 1;
      const pop = popScale(m.age), dent = m.hit / HIT_SEC * 0.16;
      vis.sprite.scale.set(facing * size * (pop.x + dent), size * (pop.y - dent));
      if (e.lv && isAnimal(e.kind) && !vis.tag) { vis.tag = this.animalTag(e.warden ? wardenName(e.kind) : `${e.rare ? '빛나는 ' : ''}${ANIMALS[e.kind].name}`, e.lv); this.crispWorld.addChild(vis.tag); }
      if (vis.tag) {
        this.placeAnimalTag(vis.tag, sim, vis.x, vis.y, (e.kind === 'rockback' ? 11 : 6) + (e.rare ? 2 : 0));
      }
      vis.sprite.zIndex = py * 100;
      vis.sprite.tint = frozen ? 0xff6a6a : e.hurtFlashTimer > 0 ? 0xffb3b3 : e.burnSeconds ? 0xffb070 : e.chillSeconds ? 0x9fd8ff : e.bossPhase === 'stun' || e.bossPhase === 'land' ? 0xfff08a : e.boss === 'queen' ? 0xc99bff : e.boss === 'storm' ? 0x8fd8ff : e.boss === 'colossus' ? 0xb8c4d0 : e.boss === 'mother' ? 0xff6ad5 : e.boss ? 0xff7a5c : e.leader ? 0xff9d7a : e.rare ? 0xffe27a : 0xffffff;
    }

    for (const [id, vis] of this.enemyVisuals) {
      if (!seen.has(id)) {
        this.enemyVisuals.delete(id);
        vis.tag?.destroy({ children: true });
        if (this.dying.has(id)) this.playEnemyDeath(vis);
        else vis.sprite.destroy();
      }
    }
    this.dying.clear();
  }

  /** 화면에서 움직인 만큼 다리를 놀리고 가는 쪽을 본다. */
  private moveBody(s: Stance, m: EnemyMotion, dx: number, dy: number, dt: number, kind: EnemyKind): void {
    s.time += dt; s.moving = Math.min(1, m.speed / 0.8); s.walk += dt * GAIT[kind] * Math.max(0.5, Math.min(1.6, m.speed / 1.6));
    if (dt > 0 && Math.hypot(dx, dy) / dt > 0.35 && Math.hypot(dx, dy) < 1) s.heading = turnToward(s.heading, Math.atan2(dy, dx), 0.35);
    s.lunge = Math.sin(Math.PI * m.lunge / LUNGE_SEC); s.hit = m.hit / HIT_SEC;
  }
  /** 달려들 때 보는 쪽: 가까운 사람, 없으면 좌우만 안다. */
  private toward(sim: GameSimulation, e: EnemyEntity, facing: number): number {
    const near = sim.getConnectedPlayers().filter((p) => p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) < 3).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
    return near ? Math.atan2(near.y - e.y, near.x - e.x) : facing > 0 ? 0 : Math.PI;
  }

  /** 길들인 동물. 이름 앞에 하트를 붙여 야생과 가른다. */
  protected syncPets(sim: GameSimulation, dt: number): void {
    const lerp = 1 - Math.exp(-14 * dt);
    for (const pet of sim.pets) {
      if (pet.layer !== sim.player.layer) continue;
      let vis = this.petVisuals.get(pet.id);
      if (!vis) {
        const sprite = new Sprite();
        this.actors.addChild(sprite);
        const tag = this.animalTag(`♥ ${ANIMALS[pet.kind].name}`, pet.lv);
        this.crispWorld.addChild(tag);
        vis = { sprite, tag, x: pet.x, y: pet.y, motion: { speed: 0, velX: 0, lunge: 0, hit: 0, age: 1, lastAttack: 0 } };
        this.petVisuals.set(pet.id, vis);
      }
      const m = vis.motion, fromX = vis.x, fromY = vis.y;
      if (Math.hypot(pet.x - vis.x, pet.y - vis.y) > 4) { vis.x = pet.x; vis.y = pet.y; } else { vis.x += (pet.x - vis.x) * lerp; vis.y += (pet.y - vis.y) * lerp; }
      // 타고 있으면 주인의 그림과 꼭 붙어 움직인다.
      const rider = sim.getPlayer(pet.owner), ridden = !!rider?.riding, seat = !ridden ? undefined : pet.owner === sim.localPlayerId ? rider : this.remotePlayerVisuals.get(pet.owner);
      if (seat) { vis.x = seat.x; vis.y = seat.y; }
      if (dt > 0) { m.speed += (Math.min(8, Math.hypot(vis.x - fromX, vis.y - fromY) / dt) - m.speed) * (1 - Math.exp(-10 * dt)); m.velX = 0; }
      if (pet.attackTimer > m.lastAttack + 0.05) m.lunge = LUNGE_SEC;
      m.lastAttack = pet.attackTimer;
      m.lunge = Math.max(0, m.lunge - dt);
      m.age += dt;
      const facing = pet.facingX >= 0 ? 1 : -1, stance = beastOf(vis.sprite, pet.kind, pet.id), size = ridden ? 1.1 : 0.8;
      this.moveBody(stance, m, vis.x - fromX, vis.y - fromY, dt, pet.kind);
      if (m.lunge > 0) stance.heading = facing > 0 ? 0 : Math.PI;
      if (ridden && rider) stance.heading = rider.aimAngleRad;
      vis.sprite.position.set(vis.x * TILE_PX, (vis.y + (ridden ? 0.14 : 0.18)) * TILE_PX);
      vis.sprite.scale.set(facing * size, size);
      vis.sprite.zIndex = (vis.y + (ridden ? 0.14 : 0.18)) * 100;
      if (ridden) vis.tag.visible = false;
      else this.placeAnimalTag(vis.tag, sim, vis.x, vis.y, pet.kind === 'rockback' ? 11 : 6);
    }
    for (const [id, vis] of this.petVisuals) if (!sim.pets.some((o) => o.id === id && o.layer === sim.player.layer)) this.dropPet(id, vis);
  }

  protected dropPet(id: number, vis: PetVisual): void {
    vis.sprite.destroy();
    vis.tag.destroy({ children: true });
    this.petVisuals.delete(id);
  }

  /** 발밑에 작은 글자만 남기고 멀어지면 지형에 묻히듯 사라진다. */
  private placeAnimalTag(tag: Container, sim: GameSimulation, x: number, y: number, offset: number): void {
    const distance = Math.hypot(x - sim.player.x, y - sim.player.y);
    tag.visible = distance < TAG_FAR;
    if (!tag.visible) return;
    tag.alpha = .94 * Math.min(1, (TAG_FAR - distance) / (TAG_FAR - TAG_NEAR));
    // 확대해도 이름표가 화면에서 동물만큼 커지지 않는다.
    const zoom = this.crispWorld.scale.x;
    const scale = Math.max(2.85, Math.min(3.25, zoom)) / zoom;
    tag.scale.set(scale, scale * UPRIGHT);
    tag.position.set(x * TILE_PX, y * TILE_PX - this.rise(x, y) + offset);
  }

  protected animalTag(name: string, lv: number): Container {
    const tag = new Container();
    const word = (text: string, fill: string): Text => new Text({
      text,
      style: { fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif', fontSize: 3.25, fontWeight: '600', fill, stroke: { color: 0x171914, width: 0.65, join: 'round' } },
      resolution: this.app.renderer.resolution * 4,
      roundPixels: true,
    });
    const label = word(name, '#eee8d7'), level = word(`Lv${lv}`, '#d1ba8a'), gap = 1.1;
    const left = -(label.width + gap + level.width) / 2;
    label.position.x = left;
    level.position.x = left + label.width + gap;
    tag.addChild(label, level);
    return tag;
  }

  /** 뒤로 튕겨 넘어진 뒤 가라앉으며 사라진다. */
  protected playEnemyDeath(vis: EnemyVisual): void {
    const sp = vis.sprite;
    const side = sp.scale.x < 0 ? -1 : 1;
    const size = Math.abs(sp.scale.y);
    const x = sp.x, y = sp.y;
    const ground = (vis.y + 0.18) * TILE_PX;
    const startRot = sp.rotation;
    sp.zIndex = (vis.y + 0.18) * 100;
    let landed = false;
    this.clips.play(sp, size > 1.4 ? 0.85 : 0.6, (t) => {
      const fly = Math.min(1, t / 0.45);
      sp.x = x - side * easeOutCubic(fly) * 11;
      sp.y = y + (ground - y) * fly * fly - Math.sin(fly * Math.PI) * 7;
      sp.rotation = startRot - side * easeOutCubic(fly) * 1.5;
      sp.tint = t < 0.12 ? 0xff8a7a : 0xa79aa6;
      const sink = Math.max(0, (t - 0.55) / 0.45);
      sp.scale.set(side * size * (1 + sink * 0.12), size * (1 - sink * 0.4));
      sp.alpha = 1 - sink;
      if (fly >= 1 && !landed) {
        landed = true;
        if (this.atmosphere.effectsEnabled) this.puffs(sp.x, ground, size > 1.4 ? 8 : 4, 6 * size, 0xb9a9b8, 0.32);
      }
    });
  }

  protected syncNests(sim: GameSimulation): void {
    const seen = new Set<number>();
    for (const n of sim.nests) {
      if (n.layer !== sim.player.layer) continue;
      seen.add(n.id);
            let sp = this.nestSprites.get(n.id);
      if (!sp) {
        sp = new Sprite();
        this.actors.addChild(sp);
        this.nestSprites.set(n.id, sp);
      }
      beastOf(sp, `nest_${n.sizeTier}`, n.id).time = this.animTime;
      sp.x = n.x * TILE_PX;
      sp.y = (n.y + 0.2) * TILE_PX;
      sp.zIndex = (n.y + 0.2) * 100;
      const archTint = parseInt(NEST_ARCHETYPES[n.archetypeId].accentColor.slice(1), 16);
      sp.tint = n.hurtFlashTimer > 0 ? 0xffb3b3 : n.archetypeId === 'plains_nest' ? 0xffffff : archTint;
      sp.alpha = n.modifiers.includes('cloaked') ? 0.5 : 1.0;
      // 살아 있는 것처럼 천천히 부풀고, 맞으면 움찔한다.
      const swell = n.hurtFlashTimer > 0 ? 0.07 : Math.sin(this.animTime * 1.7 + n.id) * 0.022;
      sp.scale.set(1 + swell, 1 - swell);
    }
    for (const [id, sp] of this.nestSprites) {
      if (!seen.has(id)) {
        this.nestSprites.delete(id);
        if (sim.nests.some((n) => n.id === id)) sp.destroy();
        else this.crumble(sp, 0.7);
      }
    }
  }
}
