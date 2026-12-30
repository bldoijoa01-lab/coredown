import { sameKind } from '../../items/materialLevel';
import { GUARD_FX } from '../skills';
import { CAT_XP } from '../skillCats';
import { FAST_FORWARD_STEPS, ARMOR } from '../build';
import { FARM, POT_DAMAGE_MULT, MEAL_FX } from '../farming';
import { guardMultiplier, trimSlots, wornSlot, wornTotal } from '../../combat/forge';
import { BALANCE } from '../../config/balance';
import { ItemId, getItemDefinition, isPreservedOnDeath, isStackEmpty, type ItemStack } from '../../items/itemTypes';
import { offsetTile } from '../../world/coords';
import { FIRST_DAY, isFirstDay } from '../firstDay';
import { withParticle } from '../bosses';
import type { PlayerDamagedEvent, PlayerRevivedEvent } from '../entities';
import { PLAYER_COLORS, PlayerState, type PlayerInputState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { HEART_COOLDOWN_SECONDS, HEART_HP_RATIO } from '../relics';
import { SimMovement } from './movement';

/** 사람의 접속·쓰러짐·받는 피해. */
export abstract class SimPlayers extends SimMovement {
  // 뒤 묶음이 채우는 것
  public abstract get fastForward(): boolean;
  protected abstract stepWorld(dt: number, inputs: ReadonlyMap<string, PlayerInputState>, isNight?: boolean): void;
  protected abstract loseCore(): void;

  public addOrReconnectPlayer(id: string, name?: string): PlayerState {
    const existing = this.players.get(id);
    if (existing) {
      existing.connected = true;
      if (name && name.trim()) this.renamePlayer(existing, name);
      this.revealFogAround(existing.x, existing.y, existing.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
      this.threat.setScaling(this.surfaceCrew().length, this.difficulty);
      this.emitToast(`${existing.name} 재참가! (${this.getConnectedPlayers().length}명 접속 중)`);
      return existing;
    }

    const idx = this.players.size + 1;
    let anyHasCoreKit = false;
    for (const p of this.players.values()) {
      if (p.inventory.countOf(ItemId.CoreKit) > 0) {
        anyHasCoreKit = true;
        break;
      }
    }
    const giveCoreKit = this.coreCoord === null && !anyHasCoreKit && !this.hasShipBase;
    const displayName = this.freeName(name && name.trim() ? name.trim().slice(0, 20) : `개척자 ${idx}`);
    const color = PLAYER_COLORS[(idx - 1) % PLAYER_COLORS.length];
    const p = new PlayerState(id, displayName, color, giveCoreKit);

    if (this.coreCoord) {
      const spawn = offsetTile(this.coreCoord, 0, 1);
      p.x = spawn.x + 0.5;
      p.y = spawn.y + 0.5;
      p.layer = spawn.layer;
      p.respawnCoord = spawn;
    } else {
      const offset = (this.players.size % 9) * 0.7;
      p.x = 0.5 + Math.cos(offset) * 1.1;
      p.y = 0.5 + Math.sin(offset) * 1.1;
    }

    this.players.set(id, p);
    this.world.ensureChunksAround(p.currentTileCoord, 1);
    this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.threat.setScaling(this.surfaceCrew().length, this.difficulty);
    this.emitToast(`${p.name} 합류! (${this.getConnectedPlayers().length}명 접속 중)`);
    return p;
  }

  public disconnectPlayer(id: string): void {
    const p = this.players.get(id);
    if (!p || !p.connected) return;
    p.connected = false;
    p.isMoving = false;
    p.openChestCoord = null;
    p.openFurnaceCoord = null;
    p.openCoreConsole = false;
    p.openRocketConsole = false;
    p.openAssemblerCoord = null;
    p.openResearchCoord = null;
    p.reviveProgress = 0;
    if (this.rocketState) {
      this.rocketState.boardedPlayerIds = this.rocketState.boardedPlayerIds.filter((bid) => bid !== id);
    }

    const remaining = this.surfaceCrew();
    this.threat.setScaling(Math.max(1, remaining.length), this.difficulty);

    if (this.coreProposal) {
      this.coreProposal.approvals = this.coreProposal.approvals.filter((aid) => aid !== id);
      if (this.coreProposal.proposerId === id && remaining.length === 0) {
        this.coreProposal = null;
      } else if (
        this.coreProposal.proposerId !== id &&
        remaining.length > 0 &&
        remaining.every((r) => this.coreProposal!.approvals.includes(r.id))
      ) {
        this.commitCorePlacement(this.coreProposal.coord);
      } else if (this.coreProposal.proposerId === id) {
        this.coreProposal = null;
      }
    }

    this.emitToast(`${p.name} 퇴장 (캐릭터·소지품 보존)`);
  }

  public revealFogAround(worldX: number, worldY: number, layer: number, radiusTiles: number): void {
    const cellSize = BALANCE.FOG_CELL_SIZE;
    const minCx = Math.floor((worldX - radiusTiles) / cellSize);
    const maxCx = Math.floor((worldX + radiusTiles) / cellSize);
    const minCy = Math.floor((worldY - radiusTiles) / cellSize);
    const maxCy = Math.floor((worldY + radiusTiles) / cellSize);
    const rSq = radiusTiles * radiusTiles;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const centerX = (cx + 0.5) * cellSize;
        const centerY = (cy + 0.5) * cellSize;
        const dx = centerX - worldX;
        const dy = centerY - worldY;
        if (dx * dx + dy * dy <= rSq) {
          const key = `${cx},${cy},${layer}`;
          if (!this.exploredCells.has(key)) {
            this.exploredCells.add(key);
            this.pendingExploredCells.push(key);
          }
        }
      }
    }
  }

  public tickMultiplayer(
    dt: number,
    inputs: ReadonlyMap<string, PlayerInputState>,
    isNight = false,
  ): void {
    const steps = this.fastForward ? FAST_FORWARD_STEPS : 1;
    for (let i = 0; i < steps; i++) {
      if (steps > 1 && this.nights?.started) this.nights.wiped = true;
      const wasNight = this.isNight();
      this.stepWorld(dt, inputs, isNight);
      if (this.coreFell) this.loseCore();
      else if (wasNight && !this.isNight()) this.wakeDowned();
      if (steps > 1 && !this.fastForward) break;
    }
  }

  protected wakeDowned(): void {
    for (const p of this.players.values()) if (!p.isAlive) this.respawnPlayerAtCore(p, '아침이 밝았어요. 기지에서 일어났어요.');
  }
  /** 쓰러진 팀원을 일으키는 데 걸리는 초. */
  public get reviveSeconds(): number { return this.hasCard('rescue') ? CARD_FX.RESCUE_SECONDS : BALANCE.REVIVE_HOLD_SECONDS; }
  /** 최후의 저항이 켜진 상태. */
  public get lastStand(): boolean {
    const core = this.coreState;
    return !!core && core.hp > 0 && core.hp < core.maxHp * CARD_FX.LAST_STAND_BELOW && this.hasCard('laststand');
  }

  protected updatePlayerLifecycleFor(
    p: PlayerState,
    dt: number,
    input: PlayerInputState,
    reviver?: PlayerState,
  ): void {
    if (p.lifeState === 'downed') {
      if (reviver) {
        p.reviveProgress += dt;
        if (p.reviveProgress >= this.reviveSeconds) {
          p.lifeState = 'alive';
          p.hp = Math.max(1, Math.round(p.maxHp * BALANCE.REVIVE_HP_RATIO));
          p.oxygen = p.maxOxygen;
          p.oxygenDamageTimer = 0;
          p.inLowOxygenZone = false;
          p.downedTimer = 0;
          p.reviveProgress = 0;
          p.invulnTimer = 1.5;
          this.emitToast(`${reviver.name}님이 ${p.name}님을 구조했습니다!`);
          const ev: PlayerRevivedEvent = {
            targetId: p.id,
            reviverId: reviver.id,
            x: p.x,
            y: p.y,
          };
          for (const l of this.playerRevivedListeners) l(ev);
        }
        return;
      }

      p.reviveProgress = Math.max(0, p.reviveProgress - dt * 2);
      if (this.coreCoord && this.nights) {
        if (isFirstDay(this.guideFlags)) {
          p.downedTimer = Math.min(p.downedTimer, FIRST_DAY.WAKE_SECONDS) - dt;
          if (p.downedTimer <= 0) this.respawnPlayerAtCore(p);
          return;
        }
        // 남은 시간은 아침까지다. 일어나는 것은 wakeDowned가 한다.
        p.downedTimer = ((0.2 - this.timeOfDay + 1) % 1) * BALANCE.DAY_CYCLE_SECONDS;
        return;
      }
      p.downedTimer -= dt;
      if (p.downedTimer <= 0 || input.skipBleedoutPressed) {
        this.dropPartialInventoryFor(p);
        p.lifeState = 'respawning';
        p.respawnTimer = BALANCE.RESPAWN_WAIT_SECONDS;
        p.reviveProgress = 0;
        this.emitToast('쓰러짐 만료 — 소지품 일부를 떨어뜨렸습니다. 코어에서 부활 대기 중...', p.id);
      }
    } else if (p.lifeState === 'respawning') {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        this.respawnPlayerAtCore(p);
      }
    }
  }

  protected dropPartialInventoryFor(p: PlayerState): void {
    const dropped: ItemStack[] = [], owed: { stack: ItemStack; part: number }[] = [];
    for (let i = 0; i < p.inventory.slotCount; i++) {
      const s = p.inventory.getSlot(i);
      if (isStackEmpty(s) || isPreservedOnDeath(s.id)) {
        continue;
      }
      // 한 칸에 하나씩 들어 있으므로 같은 것끼리 모아서 센다.
      let kind = owed.find((o) => sameKind(o.stack, s));
      if (!kind) owed.push(kind = { stack: s, part: 0 });
      kind.part += s.count * BALANCE.DEATH_RESOURCE_DROP_RATIO;
      const dropCount = Math.min(s.count, Math.floor(kind.part));
      kind.part -= dropCount;
      if (dropCount > 0) {
        p.inventory.removeAt(i, dropCount);
        const same = dropped.find((o) => sameKind(o, s));
        if (same) same.count += dropCount;
        else dropped.push({ ...s, count: dropCount });
      }
    }
    if (dropped.length > 0) {
      this.dropBags.push({
        id: this.nextEntityId++,
        x: p.x,
        y: p.y,
        layer: p.layer,
        items: dropped,
      });
    }
  }

  public skipBleedout(playerId = this.localPlayerId): void {
    const p = this.players.get(playerId);
    if (!p || (this.coreCoord && this.nights)) return;
    if (p.lifeState === 'downed') {
      this.dropPartialInventoryFor(p);
      p.lifeState = 'respawning';
      p.respawnTimer = BALANCE.RESPAWN_WAIT_SECONDS;
      p.reviveProgress = 0;
      this.emitToast('코어 부활 대기 시작 (15초)...', p.id);
    } else if (p.lifeState === 'respawning') {
      this.respawnPlayerAtCore(p);
    }
  }

  protected respawnPlayerAtCore(p: PlayerState, message = '코어에서 부활했습니다! 떨어진 가방을 회수하세요.'): void {
    const r = p.respawnCoord;
    p.x = r.x + 0.5;
    p.y = r.y + 0.5;
    p.moveEpoch++;
    p.layer = r.layer;
    p.hp = p.maxHp;
    p.oxygen = p.maxOxygen;
    p.oxygenDamageTimer = 0;
    p.inLowOxygenZone = false;
    p.lifeState = 'alive';
    p.downedTimer = 0;
    p.respawnTimer = 0;
    p.reviveProgress = 0;
    p.invulnTimer = 1.5;
    this.emitToast(message, p.id);
  }

  protected tryPickupDropBagsFor(p: PlayerState): void {
    for (let i = this.dropBags.length - 1; i >= 0; i--) {
      const bag = this.dropBags[i];
      if (bag.layer !== p.layer) continue;
      const dx = bag.x - p.x;
      const dy = bag.y - p.y;
      if (dx * dx + dy * dy <= 1.2 * 1.2) {
        const remaining: ItemStack[] = [];
        let recovered = 0;
        for (const item of bag.items) {
          const left = p.inventory.addStack(item);
          recovered += item.count - left;
          if (left > 0) {
            remaining.push({ ...item, count: left });
          }
        }
        if (remaining.length === 0) {
          this.dropBags.splice(i, 1);
          this.emitToast('떨어진 소지품을 모두 회수했습니다!', p.id);
        } else {
          bag.items = remaining;
          if (recovered > 0) {
            this.emitToast('인벤토리가 부족해 일부 소지품만 회수했습니다.', p.id);
          }
        }
      }
    }
  }

  public damagePlayer(amount: number, playerId = this.localPlayerId, bypassInvuln = false): void {
    const p = this.players.get(playerId);
    if (p && !bypassInvuln && p.invulnTimer > 0 && amount > 0) this.dodged(p);
    else if (p?.isAlive && !bypassInvuln && p.parryTimer > 0 && amount > 0) { this.train(p, 'defense', CAT_XP.PARRY); this.parried(p); return; }
    if (!p || !p.isAlive || (!bypassInvuln && p.invulnTimer > 0) || amount <= 0) {
      return;
    }
    // 감싸기: 곁의 동료가 대신 맞는다. 감싼 사람의 피해는 다시 넘기지 않는다.
    if (!bypassInvuln && !this.covering) {
      const cover = this.getConnectedPlayers().find((o) => o.id !== p.id && o.isAlive && o.layer === p.layer && o.hp > o.maxHp * GUARD_FX.MIN_HP && o.invulnTimer <= 0
        && Math.hypot(o.x - p.x, o.y - p.y) <= GUARD_FX.RADIUS && this.hasUnlock('defense', GUARD_FX.COVER_AT, o.id));
      if (cover) {
        this.covering = true;
        this.damagePlayer(amount, cover.id);
        this.covering = false;
        return;
      }
    }
    if (p.foodBuff === 'pot' && !bypassInvuln) amount *= POT_DAMAGE_MULT;
    if (p.foodBuff === 'feast' && !bypassInvuln) amount *= MEAL_FX.FEAST_GUARD;
    if (this.nightMeal('grain') && !bypassInvuln) amount *= FARM.GUARD;
    if (!bypassInvuln) {
      if (this.lastStand) amount *= CARD_FX.LAST_STAND_HURT;
      if (this.hasCard('comrade') && this.getConnectedPlayers().some((o) => o.id !== p.id && o.isAlive && o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= CARD_FX.COMRADE_RADIUS)) {
        amount *= CARD_FX.COMRADE_DAMAGE;
      }
    }
    if (!bypassInvuln) amount *= 1 - this.perk('defense', 1, p.id);
    if (!bypassInvuln) amount *= guardMultiplier(p.inventory.getSlot(p.selectedHotbarSlot), p.hp <= p.maxHp * 0.3);
    const coreArmor = p.inventory.countOf(ItemId.CoreArmor) > 0;
    if (!bypassInvuln) {
      const slots = p.inventory.getSlotsSnapshot(), total = wornTotal(slots, p.climate);
      amount *= 1 - total.cut;
      // 독처럼 조금씩 다치는 것에는 닳지 않는다.
      if (amount >= 2) for (const slot of [wornSlot(slots, p.climate), ...trimSlots(slots)]) {
        if (slot >= 0) this.wearDown(p, slot, slots[slot]!, `${withParticle(getItemDefinition(slots[slot]!.id).displayName, '이', '가')} 다 해졌어요. 힘이 절반이에요. 제작소에서 고치세요.`);
      }
    }
    // 독처럼 조금씩 다치는 것으로는 방어가 오르지 않는다.
    if (!bypassInvuln) this.train(p, 'defense', Math.min(amount, p.hp) * CAT_XP.HURT);
    p.calmSeconds = 0;
    if (!bypassInvuln && this.stopMaking(p.id)) this.emitToast('맞아서 만들던 것을 멈췄어요. 재료는 돌려받았어요.', p.id);
    if (p.riding && !bypassInvuln) { p.riding = false; this.emitToast('맞아서 내렸어요!', p.id); }
    // 핵 갑옷: 하룻밤(하루)에 한 번은 쓰러지지 않는다.
    if (amount >= p.hp && coreArmor && this.nights && this.nights.armorUsed?.[p.id] !== this.nights.night) {
      (this.nights.armorUsed ??= {})[p.id] = this.nights.night;
      p.hp = Math.round(p.maxHp * ARMOR.SAVE_HP);
      p.invulnTimer = 2;
      p.hurtFlashTimer = 0.2;
      this.emitToast('핵 갑옷이 버텨 줬어요! 오늘은 한 번뿐이에요.', p.id);
      return;
    }
    if (amount >= p.hp && p.heartCooldown <= 0 && p.inventory.countOf(ItemId.GuardianHeart) > 0) {
      p.heartCooldown = HEART_COOLDOWN_SECONDS;
      p.hp = Math.round(p.maxHp * HEART_HP_RATIO);
      p.invulnTimer = 2;
      p.hurtFlashTimer = 0.2;
      this.emitToast('수호자의 심장이 크게 뛰었어요! 한 번 버텼어요.', p.id);
      return;
    }
    if (amount >= p.hp && this.hasCard('phoenix') && !this.nights!.phoenix?.includes(p.id)) {
      (this.nights!.phoenix ??= []).push(p.id);
      p.hp = Math.round(p.maxHp * CARD_FX.PHOENIX_HP);
      p.invulnTimer = 2;
      p.hurtFlashTimer = 0.2;
      this.emitToast('불사조! 쓰러지지 않고 다시 일어섰어요.', p.id);
      return;
    }
    p.hp = Math.max(0, p.hp - amount);
    p.hurtFlashTimer = 0.2;
    if (!bypassInvuln) {
      p.invulnTimer = BALANCE.PLAYER_HURT_INVULN_DURATION;
    }

    const dmgEvent: PlayerDamagedEvent = {
      playerId: p.id,
      x: p.x,
      y: p.y,
      damage: amount,
    };
    for (const l of this.playerDamagedListeners) l(dmgEvent);

    p.eatTimer = 0;

    if (p.hp <= 0) {
      p.lifeState = 'downed';
      p.downedTimer = BALANCE.DOWNED_BLEEDOUT_SECONDS;
      p.reviveProgress = 0;
      const others = this.getConnectedPlayers().filter((o) => o.id !== p.id).length;
      if (others > 0) {
        this.emitToast(`${p.name}님이 쓰러졌습니다! 근처에서 상호작용(우클릭)을 ${this.reviveSeconds}초간 눌러 구조하세요.`);
      } else {
        this.emitToast(this.coreCoord && this.nights ? '쓰러졌습니다!' : '쓰러졌습니다! (구조 제한 30초 · 솔로는 R키로 코어 부활)', p.id);
      }
    }
  }
}
