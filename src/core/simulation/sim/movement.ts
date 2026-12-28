import { FOCUS_FX } from '../focus';
import { CLIMATE } from '../climate';
import { ABILITY_FX } from '../abilities';
import { LUNCH_DASH_MULT, SATIETY, satietyMultiplier, MEAL_FX } from '../farming';
import { CLAIM_BLOCKED_SECONDS, CLAIM_BUDGET } from '../../net/movementPrediction';
import { weaponFor } from '../../combat/forge';
import { type WeaponDefinition } from '../../combat/weaponCatalog';
import { BALANCE } from '../../config/balance';
import { ItemId, isStackEmpty } from '../../items/itemTypes';
import { TileObjectType, TRUNK, isTrunk } from '../../world/types';
import { PET } from '../pets';
import { withParticle } from '../bosses';
import { COMBAT_FX, SKILLS, SKILL_IDS, type SkillId } from '../skills';
import { PlayerState, type PlayerInputState, stillInput } from '../playerState';
import { DASH_BOOTS_MULT } from '../relics';
import { TOOL_GEAR_FX } from '../tools';
import { type MeleeSwingEvent, angleDiff, CLAIM_LAG, WALLS } from './shared';
import { SimBosses } from './bosses';

/** 이동·구르기와 전투 기술. */
export abstract class SimMovement extends SimBosses {
  protected updateMovementAndDashFor(p: PlayerState, dt: number, input: PlayerInputState): void {
    if (this.making(p.id)) input = stillInput(input);
    if (p.dashCooldownTimer > 0) {
      p.dashCooldownTimer = Math.max(0, p.dashCooldownTimer - dt);
    }
    p.slamCooldown = Math.max(0, p.slamCooldown - dt);
    p.rushCooldown = Math.max(0, p.rushCooldown - dt);
    p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.whirlCooldown = Math.max(0, p.whirlCooldown - dt);
    p.starCooldown = Math.max(0, p.starCooldown - dt);

    let mx = input.moveX;
    let my = input.moveY;
    const lenSq = mx * mx + my * my;
    if (lenSq > 0.0001) {
      const len = Math.sqrt(lenSq);
      mx /= len;
      my /= len;
      p.isMoving = true;
    } else {
      mx = 0;
      my = 0;
      p.isMoving = false;
    }

    if (input.skillPressed === 'rush' && !this.skillBlock(p, 'rush')) {
      p.dashTimer = 0;
      p.dashDirX = Math.cos(p.aimAngleRad);
      p.dashDirY = Math.sin(p.aimAngleRad);
      p.rushTimer = SKILLS.rush.seconds;
      p.rushCooldown = SKILLS.rush.cooldown * this.moveWait(p.id) * (1 - ABILITY_FX.AGI_DASH * this.ability('agi', p.id));
      p.rush = { left: SKILLS.rush.seconds + (p.claimAge === null ? 0 : CLAIM_LAG), x: p.x, y: p.y, layer: p.layer, hits: new Set(), weapon: null };
      p.invulnTimer = Math.max(p.invulnTimer, SKILLS.rush.seconds);
    }
    if (input.dashPressed && !p.isDashing && p.rushTimer <= 0 && p.dashCooldownTimer <= 0) {
      p.riding = false;
      if (mx === 0 && my === 0) {
        p.dashDirX = Math.cos(p.aimAngleRad);
        p.dashDirY = Math.sin(p.aimAngleRad);
      } else {
        p.dashDirX = mx;
        p.dashDirY = my;
      }
      p.dashTimer = p.dashDuration * (p.inventory.countOf(ItemId.JetBoots) > 0 ? DASH_BOOTS_MULT : 1) * (p.tools.includes(ItemId.RocketBoots) ? TOOL_GEAR_FX.BOOTS_DASH : 1);
      p.dashCooldownTimer = this.dashWait(p);
      p.invulnTimer = Math.max(p.invulnTimer, BALANCE.PLAYER_DASH_INVULN_DURATION);
    }

    let vx: number;
    let vy: number;
    if (p.rushTimer > 0) {
      // 마지막 조각은 남은 시간만큼만 움직여야 화면이 느려도 같은 거리를 간다.
      const speed = SKILLS.rush.speed * (dt > 0 ? Math.min(1, p.rushTimer / dt) : 1);
      vx = p.dashDirX * speed;
      vy = p.dashDirY * speed;
      p.rushTimer = Math.max(0, p.rushTimer - dt);
      p.isMoving = true;
    } else if (p.isDashing) {
      vx = p.dashDirX * p.dashSpeed;
      vy = p.dashDirY * p.dashSpeed;
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.isMoving = true;
    } else {
      const speedMult = (p.oxygen <= 0 ? BALANCE.OXYGEN_ZERO_SPEED_MULT : 1) * satietyMultiplier(p.satiety, SATIETY.FULL_MOVE_MULT) * (p.tools.includes(ItemId.RocketBoots) ? TOOL_GEAR_FX.BOOTS_SPEED : 1) * this.wornStats(p).move * (p.riding ? PET.RIDE_SPEED : 1) * (p.foodBuff === 'travel' ? MEAL_FX.TRAVEL_SPEED : 1) * (1 + ABILITY_FX.AGI_SPEED * this.ability('agi', p.id)) * (this.isAwayFromBase(p) ? 1 + this.perk('survival', 0, p.id) + (this.focusRank('explore') ? FOCUS_FX.AWAY_SPEED : 0) : 1);
      vx = mx * p.moveSpeed * speedMult;
      vy = my * p.moveSpeed * speedMult;
    }

    // 위치를 직접 보내는 참가자는 서버가 앞질러 옮기지 않는다. 회선이 밀렸을 때 앞뒤로 튀는 원인이 된다.
    if (p.claimAge !== null) {
      if (p.claimAge > 0.3) p.isMoving = false;
      return;
    }
    this.movePlayerWithCollision(p, vx * dt, vy * dt);
  }

  /** 코어에서 떨어져 있거나 지상이 아닌 곳. ‘기지 밖 이동’이 듣는다. */
  protected isAwayFromBase(p: PlayerState): boolean {
    return p.layer < 0 || (p.layer === 0 && (!this.coreCoord || Math.hypot(p.x - this.coreCoord.x, p.y - this.coreCoord.y) > CLIMATE.CORE_SAFE));
  }

  /** 한 번 구른 뒤 다시 구를 때까지의 시간. */
  public dashWait(p = this.player): number {
    return p.dashCooldown * (p.foodBuff === 'lunch' || p.foodBuff === 'feast' ? LUNCH_DASH_MULT : 1) * (this.hasUnlock('defense', COMBAT_FX.DASH_AT, p.id) ? COMBAT_FX.DASH : 1);
  }

  /** 배운 전투 기술. */
  public skillsOf(playerId = this.localPlayerId): SkillId[] {
    return this.nights ? SKILL_IDS.filter((id) => this.hasUnlock(SKILLS[id].cat, SKILLS[id].at, playerId)) : [];
  }

  /** 기술을 못 쓰는 까닭. 쓸 수 있으면 null. */
  protected skillBlock(p: PlayerState, id: SkillId): 'locked' | 'wait' | 'weapon' | null {
    if (!p.isAlive || !this.skillsOf(p.id).includes(id)) return 'locked';
    // 참가자 화면에서는 이미 뛰었으므로, 회선 때문에 조금 일찍 닿은 것은 받아 준다.
    const wait = p[`${id}Cooldown`];
    if (p.rushTimer > 0 || p.whirlTimer > 0 || p.starTimer > 0 || wait > (id === 'rush' && p.claimAge !== null ? CLAIM_LAG : 0)) return 'wait';
    return this.meleeInHand(p) ? null : 'weapon';
  }

  /** 손에 든 것이 지금 쓸 수 있는 근접 무기면 그 무기. */
  protected meleeInHand(p: PlayerState): WeaponDefinition | null {
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const weapon = isStackEmpty(held) || this.useNeed(held, p.id) ? undefined : weaponFor(held);
    return weapon && weapon.kind !== 'ranged' ? weapon : null;
  }

  /** 막아냈다: 다치지 않고 둘레의 적을 세게 되받아친다. */
  protected parried(p: PlayerState): void {
    p.parryTimer = 0;
    p.invulnTimer = Math.max(p.invulnTimer, 0.35);
    p.parryCooldown *= SKILLS.parry.refund;
    const held = this.meleeInHand(p), { radius, push, slow, damage } = SKILLS.parry;
    this.emitToast('막아냈어요! 되받아쳐요', p.id);
    if (!held) return;
    const base = this.sharpened(p, held);
    const weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.max(push, base.knockback), slowSeconds: Math.max(slow, base.slowSeconds ?? 0) };
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'parry' });
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius)) this.wearHeld(p, weapon);
  }

  /** 내려찍기는 여기서 바로, 돌진 베기는 이어지는 이동에서 시작한다. */
  protected trySkill(p: PlayerState, id: SkillId): void {
    if (!SKILL_IDS.includes(id)) return;
    const block = this.skillBlock(p, id);
    if (block) {
      if (block === 'weapon') this.emitToast(`${withParticle(SKILLS[id].name, '은', '는')} 창·도끼·검 같은 근접 무기를 들고 써요.`, p.id);
      return;
    }
    p.gather = null;
    p.eatTimer = 0;
    p.riding = false;
    if (id === 'star') {
      p.starTimer = SKILLS.star.seconds;
      p.starCooldown = SKILLS.star.cooldown * this.moveWait(p.id);
      p.invulnTimer = Math.max(p.invulnTimer, SKILLS.star.seconds + 0.15);
      p.attackCooldownTimer = Math.max(p.attackCooldownTimer, SKILLS.star.seconds + 0.3);
      return;
    }
    if (id === 'parry') {
      // 참가자가 누른 것은 늦게 닿으므로 그만큼 더 막는다.
      p.parryTimer = SKILLS.parry.seconds + (p.claimAge !== null ? CLAIM_LAG / 2 : 0);
      p.parryCooldown = SKILLS.parry.cooldown * this.moveWait(p.id);
      return;
    }
    if (id === 'whirl') {
      p.whirlTimer = SKILLS.whirl.seconds;
      p.whirlNext = 0;
      p.whirlWorn = false;
      p.whirlCooldown = SKILLS.whirl.cooldown * this.moveWait(p.id);
      p.attackCooldownTimer = Math.max(p.attackCooldownTimer, SKILLS.whirl.seconds);
      return;
    }
    if (id !== 'slam') return;
    const { radius, push, slow, damage, cooldown } = SKILLS.slam, base = this.sharpened(p, this.meleeInHand(p)!);
    const weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.max(push, base.knockback), slowSeconds: Math.max(slow, base.slowSeconds ?? 0) };
    p.slamCooldown = cooldown * this.moveWait(p.id);
    p.attackCooldownTimer = Math.max(p.attackCooldownTimer, 0.45);
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'slam' });
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius)) this.wearHeld(p, weapon);
  }

  /** 회오리: 걸으면서 도는 동안 둘레를 되풀이해 벤다. 무기를 바꾸면 멈춘다. */
  protected tickWhirl(p: PlayerState, dt: number): void {
    if (p.whirlTimer <= 0) return;
    const held = this.meleeInHand(p), { radius, damage, every } = SKILLS.whirl;
    if (!held) { p.whirlTimer = 0; return; }
    p.whirlTimer = Math.max(0, p.whirlTimer - dt);
    const due = p.whirlNext <= 1e-6;
    p.whirlNext += (due ? every : 0) - dt;
    if (!due) return;
    const base = this.sharpened(p, held), weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.min(1.5, base.knockback) };
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'whirl' }, p.whirlTimer * 14);
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius) && !p.whirlWorn) { p.whirlWorn = true; this.wearHeld(p, weapon); }
  }

  /** 별 떨구기: 뛰어오른 뒤 떨어진 자리의 둘레를 한꺼번에 내리친다. 떠 있는 동안 걸어서 자리를 고를 수 있다. */
  protected tickStar(p: PlayerState, dt: number): void {
    if (p.starTimer <= 0) return;
    p.starTimer = Math.max(0, p.starTimer - dt);
    if (p.starTimer > 0) return;
    const held = this.meleeInHand(p), { radius, damage, push, slow } = SKILLS.star;
    if (!held) return;
    const base = this.sharpened(p, held), weapon = { ...base, damage: Math.round(base.damage * damage), knockback: Math.max(push, base.knockback), slowSeconds: Math.max(slow, base.slowSeconds ?? 0), armorPierce: true };
    this.emitSwing(p, { range: radius, arcRad: Math.PI * 2, kind: 'arc', color: weapon.color, skill: 'star' });
    if (this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= radius + o.radius)) this.wearHeld(p, weapon);
  }

  /** 돌진하며 지나간 자리의 적을 한 번씩 벤다. 멈추면 앞을 크게 휘두른다. */
  protected tickRush(p: PlayerState, dt: number): void {
    const run = p.rush;
    if (!run) return;
    const step = Math.hypot(p.x - run.x, p.y - run.y), reach = SKILLS.rush.radius;
    // 도중에 다른 곳으로 옮겨졌으면 그만둔다.
    if (run.layer !== p.layer || step > SKILLS.rush.speed * SKILLS.rush.seconds + 1.5) { p.rush = null; return; }
    const fresh = !run.weapon;
    if (!run.weapon) {
      const held = this.meleeInHand(p);
      if (!held) { p.rush = null; return; }
      const base = this.sharpened(p, held);
      run.weapon = { ...base, damage: Math.round(base.damage * SKILLS.rush.damage) };
      p.attackCooldownTimer = Math.max(p.attackCooldownTimer, SKILLS.rush.seconds);
      this.emitSwing(p, { range: base.range, arcRad: 2.4, kind: 'arc', color: base.color, skill: 'rush' });
    }
    const weapon = run.weapon, fromX = run.x, fromY = run.y, dx = p.x - fromX, dy = p.y - fromY;
    const onPath = (o: { x: number; y: number; radius: number }): boolean => {
      const t = step > 0 ? Math.max(0, Math.min(1, ((o.x - fromX) * dx + (o.y - fromY) * dy) / (step * step))) : 0;
      return Math.hypot(o.x - fromX - dx * t, o.y - fromY - dy * t) <= reach + o.radius;
    };
    const none = !run.hits.size;
    this.meleeHit(p, weapon, onPath, run.hits);
    run.x = p.x; run.y = p.y;
    run.left -= dt;
    if (!fresh && run.left <= 1e-6) {
      const angle = Math.atan2(p.dashDirY, p.dashDirX);
      this.emitSwing(p, { range: weapon.range, arcRad: 2.4, kind: 'arc', color: weapon.color }, angle);
      this.meleeHit(p, weapon, (o) => Math.hypot(o.x - p.x, o.y - p.y) <= weapon.range + o.radius && Math.abs(angleDiff(Math.atan2(o.y - p.y, o.x - p.x), angle)) <= 1.2, run.hits);
      p.rush = null;
    }
    if (none && run.hits.size) this.wearHeld(p, weapon);
  }

  protected emitSwing(p: PlayerState, swing: Omit<MeleeSwingEvent, 'x' | 'y' | 'angleRad'>, angleRad = p.aimAngleRad): void {
    for (const listener of this.meleeSwingListeners) listener({ x: p.x, y: p.y, angleRad, ...swing });
  }

  /** 참가자 화면용: 내 캐릭터의 이동·구르기·돌진만 먼저 계산한다. */
  public predictMovement(input: PlayerInputState, dt: number): void {
    const p = this.player;
    p.aimAngleRad = Math.atan2(input.aimWorldY - p.y, input.aimWorldX - p.x);
    this.updateMovementAndDashFor(p, Math.min(0.05, dt), input);
  }

  protected acceptClaimedPosition(p: PlayerState, input: PlayerInputState, dt: number): void {
    const { claimX: x, claimY: y } = input;
    if (p.claimAge !== null) p.claimAge += dt;
    p.claimBudget = Math.min(CLAIM_BUDGET.MAX, p.claimBudget + CLAIM_BUDGET.SPEED * dt);
    if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return;
    p.claimAge ??= 0;
    // 강제로 옮기기 전에 보낸 위치가 늦게 도착한 것은 버린다.
    if ((input.claimEpoch ?? p.moveEpoch) !== p.moveEpoch) return;
    const moved = Math.hypot(x - p.x, y - p.y);
    if (moved > p.claimBudget) {
      p.moveEpoch++;
      return;
    }
    if (this.overlapsSolid(x, y, p.radius, p.layer, this.hasCard('door'), true)) {
      // 벽 소식이 늦게 닿는 동안은 기다리고, 계속 겹쳐 있으면 서버 위치로 되돌린다.
      p.claimBlocked += dt;
      if (p.claimBlocked > CLAIM_BLOCKED_SECONDS) { p.claimBlocked = 0; p.moveEpoch++; }
      return;
    }
    p.claimBudget -= moved;
    p.claimBlocked = 0;
    p.claimAge = 0;
    p.x = x;
    p.y = y;
  }

  protected movePlayerWithCollision(p: PlayerState, dx: number, dy: number): void {
    const fromX = p.x, fromY = p.y;
    if (dx !== 0) {
      const nextX = p.x + dx;
      if (!this.overlapsSolid(nextX, p.y, p.radius, p.layer, this.hasCard('door'), true)) {
        p.x = nextX;
      }
    }
    if (dy !== 0) {
      const nextY = p.y + dy;
      if (!this.overlapsSolid(p.x, nextY, p.radius, p.layer, this.hasCard('door'), true)) {
        p.y = nextY;
      }
    }
    if (p.x === fromX && p.y === fromY && (dx !== 0 || dy !== 0)) this.slipAround(p, dx, dy);
  }

  /** 밑동이나 모서리에 걸려 멈추면 가까운 빈 쪽으로 비켜 돌아간다. */
  private slipAround(p: PlayerState, dx: number, dy: number): void {
    const ahead = Math.abs(dx) >= Math.abs(dy), step = ahead ? dx : dy, way = Math.sign(step);
    const at = { x: Math.floor(p.x + (ahead ? way * 0.5 : 0)), y: Math.floor(p.y + (ahead ? 0 : way * 0.5)), layer: p.layer };
    const far = this.world.isInBounds(at) && isTrunk(this.world.getTile(at).object) ? 0.5 : 0.3;
    const clear = (x: number, y: number): boolean => !this.overlapsSolid(x, y, p.radius, p.layer, this.hasCard('door'), true);
    for (let off = 0.05; off <= far + 0.001; off += 0.05) for (const side of [off, -off]) {
      if (!clear(ahead ? p.x + step : p.x + side, ahead ? p.y + side : p.y + step)) continue;
      const slide = Math.sign(side) * Math.min(Math.abs(step), off), x = p.x + (ahead ? 0 : slide), y = p.y + (ahead ? slide : 0);
      if (clear(x, y)) { p.x = x; p.y = y; return; }
    }
  }

  /** throughWalls: 자동문 카드가 있는 팀은 직접 지은 벽을 지나간다. */
  protected overlapsSolid(centerX: number, centerY: number, radius: number, layer: number, throughWalls = false, friendly = false): boolean {
    const eps = 0.001;
    const minX = Math.floor(centerX - radius + eps);
    const maxX = Math.floor(centerX + radius - eps);
    const minY = Math.floor(centerY - radius + eps);
    const maxY = Math.floor(centerY + radius - eps);

    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const at = { x: tx, y: ty, layer };
        if (friendly && this.world.getTile(at).object === TileObjectType.Gate) continue;
        // 나무는 밑동만 막는다. 나란히 선 나무 사이로도 지나갈 수 있다.
        if (this.world.isInBounds(at) && isTrunk(this.world.getTile(at).object)) {
          if (Math.hypot(centerX - tx - 0.5, centerY - ty - 0.5) < TRUNK.RADIUS + Math.min(radius, TRUNK.BODY)) return true;
          continue;
        }
        if (this.world.isSolid(at) && !(throughWalls && WALLS.has(this.world.getTile(at).object))) {
          return true;
        }
      }
    }
    return false;
  }
}
