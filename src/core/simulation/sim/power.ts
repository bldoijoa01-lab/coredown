import { openedByCore } from '../build';
import { COAL_FUEL_MULT, MINER_WATTS } from '../industry';
import { TRAY_WATTS } from '../farming';
import { weatherAt, type Weather } from '../weather';
import { BALANCE, CORE_LEVELS, getSolarEfficiency } from '../../config/balance';
import { FOCUSES, FOCUS_CHANGE_COST, FOCUS_KINDS, FOCUS_MAX, rankAt, type FocusKind } from '../focus';
import { CORE_MODULE_ITEMS, CORE_UPGRADE_COSTS } from '../../items/craftingSystem';
import { ItemId, getItemDefinition } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { type PowerComponentStats, type PowerNodeKind } from '../powerSystem';
import type { CoreModuleId, EnemyEntity } from '../entities';
import { PlayerState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { type ExplosionEvent, type CorePulseEvent } from './shared';
import { SimStorage } from './storage';

/** 연결기 그물과 전력, 코어 모듈. */
export abstract class SimPower extends SimStorage {
  // 뒤 묶음이 채우는 것
  protected abstract setCoreLevel(level: 1 | 2 | 3): void;
  protected abstract damageEnemy(enemy: EnemyEntity, rawDamage: number, kx: number, ky: number, pierce?: boolean, arcFrom?: { x: number; y: number }, hunter?: boolean): void;
  protected abstract guideOnce(flag: string, text: string, playerId?: string): void;
  public abstract get turretWatts(): number;

  protected addPowerNodeFor(coord: TileCoord, kind: PowerNodeKind, demandWatts: number): void {
    this.power.addNode({
      id: tileKey(coord),
      kind,
      x: coord.x + 0.5,
      y: coord.y + 0.5,
      demandWatts,
      supplyWatts: kind === 'core' ? BALANCE.POWER_CORE_AUX_WATTS_LV1 : 0,
    });
  }

  /** 고립된 설비 또는 가지를 코어망에 다시 연결한다. 기존 전선은 유지한다. */
  protected tryRelinkPowerNode(coord: TileCoord, p: PlayerState): 'unchanged' | 'restored' | 'out_of_range' {
    const id = tileKey(coord);
    if (!this.power.nodes.has(id)) return 'unchanged';
    if (this.coreCoord) {
      if (this.power.isConnected(tileKey(this.coreCoord), id)) return 'unchanged';
    } else if ([...this.power.links.values()].some((l) => l.a === id || l.b === id)) {
      return 'unchanged';
    }
    const withIron = false;
    const link = this.power.autoLink(id, withIron ? 'iron' : 'copper');
    if (link) {
      if (withIron) p.inventory.removeItem(ItemId.IronIngot, 2);
      this.emitToast(withIron ? '철선으로 다시 연결했어요.' : '다시 이었어요.', p.id);
      return 'restored';
    }
    this.emitToast(`코어 또는 코어에 이어진 연결기가 ${BALANCE.POWER_MAX_LINK_DISTANCE}타일 안에 없어요. F2로 영역을 확인해 연결기를 이어 지으세요.`, p.id);
    return 'out_of_range';
  }

  /** 전선이 하나도 없는 노드를 가능한 곳에 자동 연결한다 (중계기 → 나머지 순서). */
  protected relinkOrphanPowerNodes(): void {
    const hasLink = new Set<string>();
    for (const l of this.power.links.values()) {
      hasLink.add(l.a);
      hasLink.add(l.b);
    }
    const orphans = Array.from(this.power.nodes.values()).filter((n) => n.kind !== 'core' && !hasLink.has(n.id));
    orphans.sort((a, b) => (a.kind === 'relay' ? 0 : 1) - (b.kind === 'relay' ? 0 : 1));
    for (const n of orphans) {
      if (!this.power.nodes.has(n.id)) continue;
      this.power.autoLink(n.id);
    }
  }

  protected interactGeneratorFor(p: PlayerState, coord: TileCoord): void {
    const key = tileKey(coord);
    const gen = this.generators.get(key);
    if (!gen) return;
    this.tryRelinkPowerNode(coord, p);
    // 석탄을 손에 들었거나 나무가 없으면 석탄을 넣는다.
    const coal = p.inventory.countOf(ItemId.Coal) > 0 && (p.inventory.getSlot(p.selectedHotbarSlot).id === ItemId.Coal || p.inventory.countOf(ItemId.Wood) <= 0);
    const fuel = coal ? ItemId.Coal : ItemId.Wood;
    const seconds = BALANCE.POWER_GENERATOR_SECONDS_PER_WOOD * (coal ? COAL_FUEL_MULT : 1);
    const room = BALANCE.POWER_GENERATOR_MAX_FUEL_SECONDS - gen.fuelSeconds;
    if (room < seconds) {
      this.emitToast(`발전기 연료가 가득 찼습니다 (${Math.ceil(gen.fuelSeconds)}초).`, p.id);
      return;
    }
    if (p.inventory.countOf(fuel) <= 0) {
      this.emitToast(`발전기 연료 ${Math.ceil(gen.fuelSeconds)}초 남음 — 나무나 석탄을 들고 우클릭하면 투입합니다.`, p.id);
      return;
    }
    p.inventory.removeItem(fuel, 1);
    gen.fuelSeconds += seconds;
    this.emitToast(`발전기에 ${coal ? '석탄' : '나무'} 1개 투입 (연료 ${Math.ceil(gen.fuelSeconds)}초)`, p.id);
  }

  protected interactPowerNodeFor(p: PlayerState, coord: TileCoord): void {
    const id = tileKey(coord);
    if (this.tryRelinkPowerNode(coord, p) !== 'unchanged') return;
    // 전선 손보기(퓨즈·철선·고급선)는 전력을 켠 규칙에만 있다.
    const obj = this.world.getTile(coord).object;
    if (obj === TileObjectType.SolarPanel) {
      const solarW = this.solarOutputWatts();
      this.emitToast(`태양광 패널 출력: ${solarW}W / ${BALANCE.POWER_SOLAR_DAY_WATTS}W`, p.id);
      return;
    }
    if (obj === TileObjectType.GeothermalGenerator) {
      this.emitToast(`지열 발전기 상시 출력: ${BALANCE.POWER_GEOTHERMAL_WATTS}W`, p.id);
      return;
    }
    if (obj === TileObjectType.OxygenGenerator) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`산소 발생기 (${BALANCE.OXYGEN_GENERATOR_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    if (obj === TileObjectType.ElectricLamp) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`전기 조명 (반경 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    if (obj === TileObjectType.VibrationSensor) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`진동 센서 (감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}타일 / 노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    if (obj === TileObjectType.DecoyBeacon) {
      const sat = Math.round(this.power.satisfactionOf(id) * 100);
      this.emitToast(`미끼 설비 (유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일) — 전력 ${sat}%`, p.id);
      return;
    }
    const comp = this.power.componentOf(id);
    if (comp) {
      this.emitToast(`전력망 ${Math.round(comp.supplyWatts)}W 공급 / ${Math.round(comp.demandWatts)}W 사용`, p.id);
    }
  }

  public getModuleWatts(moduleId: CoreModuleId): number {
    if (moduleId === 'scanner') return BALANCE.POWER_MODULE_SCANNER_WATTS;
    if (moduleId === 'barrier') return BALANCE.POWER_MODULE_BARRIER_WATTS;
    return BALANCE.POWER_MODULE_REPAIR_DRONE_WATTS;
  }

  public hasPoweredModule(moduleId: CoreModuleId): boolean {
    if (!this.coreState || !this.coreCoord) return false;
    if (!this.coreState.modules.includes(moduleId)) return false;
    const coreId = tileKey(this.coreCoord);
    return this.power.satisfactionOf(coreId) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
  }

  protected syncCorePowerNode(): void {
    if (!this.coreState || !this.coreCoord) return;
    const coreId = tileKey(this.coreCoord);
    if (!this.power.nodes.has(coreId)) return;
    const cfg = CORE_LEVELS[this.coreState.level] ?? CORE_LEVELS[1];
    this.power.setSupply(coreId, cfg.auxWatts);
    const modDemand = this.coreState.modules.reduce((acc, m) => acc + this.getModuleWatts(m), 0);
    const attractedDrain = this.nodeDrainMap.get(coreId) ?? 0;
    this.power.setDemand(coreId, modDemand + attractedDrain);
  }

  /** 코어 곁에서 창고(모자라면 가방) 자원으로 등급을 올린다. */
  public tryUpgradeCore(playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    const at = this.coreCoord;
    if (!p?.isAlive || !core || !at) return { ok: false, reason: 'no_core' };
    if (core.level >= 3) return { ok: false, reason: 'max_level' };
    if (p.layer !== at.layer || Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 올릴 수 있어요.', playerId);
      return { ok: false, reason: 'too_far' };
    }
    const level = (core.level + 1) as 2 | 3;
    const cost = CORE_UPGRADE_COSTS[level];
    const short = cost.find(({ id, count }) => this.teamCount(id, playerId) < count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return { ok: false, reason: 'materials' };
    }
    this.spend(p, cost);
    this.setCoreLevel(level);
    this.emitToast(level === 2 ? `코어가 Lv.2가 됐어요! 새로 만들 수 있는 것: ${openedByCore(2).join('·')}` : `코어가 Lv.3이 됐어요! 새로 만들 수 있는 것: ${openedByCore(3).join('·')}`);
    if (this.focusLeft) this.emitToast('코어 특화를 하나 고를 수 있어요. 코어를 우클릭하세요.');
    for (const listener of this.milestoneListeners) listener();
    return { ok: true };
  }

  /** 코어 특화를 고른다. 빈 칸이면 그냥 고르고, 이미 고른 칸이면 값을 내고 바꾼다. */
  public tryFocus(kind: FocusKind, slot: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), n = this.nights, core = this.coreCoord, picks = this.focusPicks;
    if (!p?.isAlive || !n || !core || !this.coreState || !FOCUS_KINDS.includes(kind) || !Number.isInteger(slot) || slot < 0) return false;
    // 둘이 거의 함께 눌렀으면 먼저 고른 것이 남는다.
    if (slot > picks.length || slot >= this.focusSlots || picks[slot] === kind || rankAt(picks, slot, kind) >= FOCUS_MAX) return false;
    if (p.layer !== core.layer || Math.hypot(core.x + 0.5 - p.x, core.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('코어 곁에서 고를 수 있어요.', playerId);
      return false;
    }
    const swap = slot < picks.length, short = swap && FOCUS_CHANGE_COST.find(({ id, count }) => this.teamCount(id, playerId) < count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    if (swap) this.spend(p, FOCUS_CHANGE_COST);
    const rank = rankAt(picks, slot, kind), next = [...picks];
    next[slot] = kind;
    n.focus = next;
    this.emitToast(`${p.name}님이 코어 특화를 ${swap ? '바꿨어요' : '골랐어요'}: ${FOCUSES[kind].name} ${rank + 1}단계 · ${FOCUSES[kind].ranks[rank]}`);
    return true;
  }

  public tryInstallCoreModule(
    moduleId: CoreModuleId,
    playerId = this.localPlayerId,
  ): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    if (!p || !core) return { ok: false, reason: 'no_core' };
    if (core.modules.includes(moduleId)) {
      this.emitToast('이미 장착된 모듈입니다.', playerId);
      return { ok: false, reason: 'already_installed' };
    }
    const maxSlots = CORE_LEVELS[core.level].moduleSlots;
    if (core.modules.length >= maxSlots) {
      this.emitToast(`모듈 슬롯이 가득 찼습니다 (${core.modules.length}/${maxSlots}).`, playerId);
      return { ok: false, reason: 'slots_full' };
    }
    const itemId = CORE_MODULE_ITEMS[moduleId];
    if (!p.inventory.removeItem(itemId, 1)) {
      this.emitToast(`${getItemDefinition(itemId).displayName}이 필요합니다.`, playerId);
      return { ok: false, reason: 'missing_item' };
    }
    core.modules.push(moduleId);
    if (moduleId === 'barrier') {
      core.barrierMaxHp = BALANCE.BARRIER_MAX_SHIELD;
      core.barrierHp = BALANCE.BARRIER_MAX_SHIELD;
      core.barrierRegenDelayTimer = 0;
    } else if (moduleId === 'repair_drone') {
      const cx = this.coreCoord ? this.coreCoord.x + 0.5 : 0;
      const cy = this.coreCoord ? this.coreCoord.y + 0.5 : 0;
      core.repairDrones = Array.from({ length: BALANCE.REPAIR_DRONE_COUNT }, (_, i) => ({
        x: cx + Math.cos(i * Math.PI) * 1.4,
        y: cy + Math.sin(i * Math.PI) * 1.4,
        targetCoord: null,
      }));
    }
    this.syncCorePowerNode();
    this.emitToast(`${getItemDefinition(itemId).displayName} 장착 완료! (-${this.getModuleWatts(moduleId)}W)`, playerId);
    return { ok: true };
  }

  public tryUninstallCoreModule(
    moduleId: CoreModuleId,
    playerId = this.localPlayerId,
  ): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    if (!p || !core) return { ok: false, reason: 'no_core' };
    const idx = core.modules.indexOf(moduleId);
    if (idx === -1) return { ok: false, reason: 'not_installed' };
    const itemId = CORE_MODULE_ITEMS[moduleId];
    if (p.inventory.addItem(itemId, 1) > 0) {
      this.emitToast('인벤토리가 가득 차 모듈을 해제할 수 없습니다.', playerId);
      return { ok: false, reason: 'inventory_full' };
    }
    core.modules.splice(idx, 1);
    if (moduleId === 'barrier') {
      core.barrierHp = 0;
      core.barrierMaxHp = 0;
      core.barrierRegenDelayTimer = 0;
    } else if (moduleId === 'repair_drone') {
      core.repairDrones = [];
    }
    this.syncCorePowerNode();
    this.emitToast(`${getItemDefinition(itemId).displayName} 해제 완료`, playerId);
    return { ok: true };
  }

  public tryActivateEmergencyShield(playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    const core = this.coreState;
    if (!p || !core || !this.coreCoord) return { ok: false, reason: 'no_core' };
    const cx = this.coreCoord.x + 0.5;
    const cy = this.coreCoord.y + 0.5;
    const dxp = p.x - cx;
    const dyp = p.y - cy;
    if (dxp * dxp + dyp * dyp > 4.5 * 4.5) {
      this.emitToast('코어 가까이에서 비상 방어막을 발동할 수 있습니다.', playerId);
      return { ok: false, reason: 'too_far' };
    }
    if (core.emergencyShieldCooldown > 0) {
      this.emitToast(`비상 방어막 충전 중 (${Math.ceil(core.emergencyShieldCooldown)}초 남음)`, playerId);
      return { ok: false, reason: 'cooldown' };
    }
    core.emergencyShieldActiveTimer = BALANCE.CORE_EMERGENCY_SHIELD_DURATION;
    core.emergencyShieldCooldown = BALANCE.CORE_EMERGENCY_SHIELD_COOLDOWN;

    const r = BALANCE.CORE_EMERGENCY_SHIELD_RADIUS;
    const rSq = r * r;
    let hits = 0;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.layer !== this.coreCoord.layer) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (dx * dx + dy * dy <= rSq) {
        if (e.burrowed) e.burrowed = false;
        const dist = Math.max(0.01, Math.hypot(dx, dy));
        this.damageEnemy(
          e,
          BALANCE.CORE_EMERGENCY_SHIELD_DAMAGE,
          (dx / dist) * BALANCE.CORE_EMERGENCY_SHIELD_KNOCKBACK,
          (dy / dist) * BALANCE.CORE_EMERGENCY_SHIELD_KNOCKBACK,
          true,
        );
        hits += 1;
      }
    }
    const pulseEv: CorePulseEvent = { coord: this.coreCoord, radius: r };
    for (const l of this.corePulseListeners) l(pulseEv);
    const expEv: ExplosionEvent = { x: cx, y: cy, radius: r };
    for (const l of this.explosionListeners) l(expEv);
    this.emitToast(`비상 방어막 발동! (${BALANCE.CORE_EMERGENCY_SHIELD_DURATION}초 무적 · 적 ${hits}기 타격)`);
    return { ok: true };
  }

  /** 비상 발전: 밤에 코어 연결망이 모자라면 잠깐 전기를 보탠다. */
  protected runBackupPower(dt: number): void {
    const n = this.nights;
    const used = n?.backupUsed ?? 0;
    if (!n || !this.coreCoord || !this.isNight() || !this.hasCard('backup') || used >= CARD_FX.BACKUP_SECONDS) return;
    const grid = this.getCorePowerStats();
    const node = this.power.nodes.get(tileKey(this.coreCoord));
    if (!grid || !node || grid.demandWatts <= grid.supplyWatts - (this.backupOn ? CARD_FX.BACKUP_WATTS : 0)) { this.backupOn = false; return; }
    if (!this.backupOn) this.emitToast('비상 발전이 켜졌어요. 잠깐 전기를 보태요.');
    this.backupOn = true;
    this.power.setSupply(node.id, node.supplyWatts + CARD_FX.BACKUP_WATTS);
    n.backupUsed = used + dt;
  }

  protected tickPower(dt: number): void {
    for (const [key, gen] of this.generators) {
      if (gen.fuelSeconds > 0) gen.fuelSeconds = Math.max(0, gen.fuelSeconds - dt);
      this.power.setSupply(key, gen.fuelSeconds > 0 ? BALANCE.POWER_GENERATOR_WATTS : 0);
    }
    const solarWatts = this.solarOutputWatts();
    for (const key of this.solarPanels.keys()) {
      this.power.setSupply(key, solarWatts);
    }
    for (const key of this.geothermalGenerators.keys()) {
      this.power.setSupply(key, BALANCE.POWER_GEOTHERMAL_WATTS);
    }

    this.syncCorePowerNode();
    this.syncAttractedPowerDrain();
    this.runBackupPower(dt);

    const events = this.power.tick(dt);
    for (const ev of events) {
      if (ev.reason === 'overload') {
        this.guideOnce('first-overload', '처음 과부하로 전선이 끊어졌어요. F1로 끊긴 곳을 찾아 부하를 줄이거나 철선으로 복구하세요.');
        this.emitToast('⚡ 과부하 단선! 고립된 쪽 중계기나 설비에서 철 주괴 2개를 들고 우클릭해 철선으로 복구하세요.');
        for (const l of this.powerEventListeners) l({ kind: 'overload', linkId: ev.linkId });
      } else if (ev.reason === 'fuse') {
        this.guideOnce('first-fuse', '퓨즈가 먼저 끊어져 본선을 보호했어요. 부하를 줄인 뒤 연결을 복구하세요.');
        this.emitToast('⚡ 퓨즈 차단! 부하를 줄인 뒤 고립된 쪽 중계기나 설비를 우클릭해 다시 연결하세요.');
        for (const l of this.powerEventListeners) l({ kind: 'fuse', linkId: ev.linkId });
      }
    }

    const coreComp = this.getCorePowerStats();
    this.threat.gridDemandWatts = coreComp ? coreComp.demandWatts : 0;
    this.threat.coreLevel = this.coreState?.level ?? 1;
    this.threat.warningSeconds = this.hasPoweredModule('scanner')
      ? BALANCE.SCANNER_WAVE_WARNING_SECONDS
      : BALANCE.WAVE_WARNING_SECONDS;
  }

  protected syncAttractedPowerDrain(): void {
    // Apply delta-based energy drain from attached 'attracted' enemies (never clobbers synthetic node demands)
    const nextDrain = new Map<string, number>();
    for (const e of this.enemies) {
      if (e.kind === 'attracted' && e.drainingNodeId && this.power.nodes.has(e.drainingNodeId)) {
        nextDrain.set(e.drainingNodeId, (nextDrain.get(e.drainingNodeId) ?? 0) + BALANCE.ATTRACTED_DRAIN_WATTS);
      }
    }
    for (const [nodeId, prev] of this.nodeDrainMap) {
      if (!nextDrain.has(nodeId)) {
        const node = this.power.nodes.get(nodeId);
        if (node) this.power.setDemand(nodeId, Math.max(0, node.demandWatts - prev));
        this.nodeDrainMap.delete(nodeId);
      }
    }
    for (const [nodeId, cur] of nextDrain) {
      const prev = this.nodeDrainMap.get(nodeId) ?? 0;
      if (cur !== prev) {
        const node = this.power.nodes.get(nodeId);
        if (node) this.power.setDemand(nodeId, Math.max(0, node.demandWatts + (cur - prev)));
        this.nodeDrainMap.set(nodeId, cur);
      }
    }
  }

  /** 전력 정보가 없는 이전 세이브를 불러올 때, 월드에 있는 설비로 전력 노드를 다시 만든다. */
  public rebuildPowerNodesFromWorld(): void {
    if (this.coreCoord) this.addPowerNodeFor(this.coreCoord, 'core', 0);
    for (const t of this.turrets.values()) {
      this.addPowerNodeFor(t.coord, 'consumer', this.turretWatts);
    }
    for (const g of this.generators.values()) {
      this.addPowerNodeFor(g.coord, 'generator', 0);
    }
    for (const delta of this.world.getModifiedTiles()) {
      const obj = delta.newTile.object;
      const key = tileKey(delta.coord);
      if (obj === TileObjectType.SolarPanel) {
        this.solarPanels.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'generator', 0);
      } else if (obj === TileObjectType.GeothermalGenerator) {
        this.geothermalGenerators.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) {
          this.addPowerNodeFor(delta.coord, 'generator', 0);
          this.power.setSupply(key, BALANCE.POWER_GEOTHERMAL_WATTS);
        }
      } else if (obj === TileObjectType.OxygenGenerator) {
        this.oxygenGenerators.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_OXYGEN_GENERATOR_WATTS);
      } else if (obj === TileObjectType.Relay && !this.power.nodes.has(key)) {
        this.addPowerNodeFor(delta.coord, 'relay', BALANCE.POWER_RELAY_WATTS);
      } else if (obj === TileObjectType.Battery && !this.power.nodes.has(key)) {
        this.addPowerNodeFor(delta.coord, 'battery', 0);
      } else if (obj === TileObjectType.Assembler) {
        if (!this.assemblers.has(key)) {
          this.assemblers.set(key, {
            coord: { ...delta.coord },
            recipeId: null,
            progress: 0,
            craftSeconds: 3.0,
            outputId: ItemId.None,
            outputCount: 0,
            outputMaxStack: BALANCE.ASSEMBLER_OUTPUT_MAX,
            status: 'idle',
          });
        }
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_ASSEMBLER_WATTS);
      } else if (obj === TileObjectType.ResearchStation) {
        this.researchStations.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_RESEARCH_STATION_WATTS);
      } else if (obj === TileObjectType.AutoMiner || obj === TileObjectType.Gatherer) {
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', MINER_WATTS);
      } else if (obj === TileObjectType.GrowTray) {
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', TRAY_WATTS);
      } else if (obj === TileObjectType.ElectricLamp) {
        this.electricLamps.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_ELECTRIC_LAMP_WATTS);
      } else if (obj === TileObjectType.VibrationSensor) {
        this.vibrationSensors.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_VIBRATION_SENSOR_WATTS);
      } else if (obj === TileObjectType.DecoyBeacon) {
        this.decoyBeacons.set(key, { ...delta.coord });
        if (!this.power.nodes.has(key)) this.addPowerNodeFor(delta.coord, 'consumer', BALANCE.POWER_DECOY_BEACON_WATTS);
      }
    }
    this.syncCorePowerNode();
    this.relinkOrphanPowerNodes();
  }

  /** HUD용: 코어 전력망의 공급/사용/저장량. 코어가 없으면 null. */
  /** 태양광 패널 1개의 현재 출력(W). 비가 오면 줄어든다. */
  public solarOutputWatts(): number {
    const rain = this.weather === 'rain' ? BALANCE.WEATHER_RAIN_SOLAR_MULTIPLIER : 1;
    return Math.round(BALANCE.POWER_SOLAR_DAY_WATTS * getSolarEfficiency(this.timeOfDay) * rain);
  }

  public get weather(): Weather {
    return weatherAt(this.world.seed, this.day, this.timeOfDay);
  }

  public isNight(): boolean {
    return this.timeOfDay < 0.2 || this.timeOfDay >= 0.8;
  }

  public getCorePowerStats(): PowerComponentStats | null {
    if (!this.coreCoord) return null;
    return this.power.componentOf(tileKey(this.coreCoord));
  }

  /** 손에 든 수리 재료를 필요한 만큼 넣는다. 다 모이면 true. */
  protected contributeToModule(p: PlayerState, name: string, cost: readonly { id: ItemId; need: number }[], given: Map<ItemId, number>): boolean {
    const count = (id: ItemId): number => given.get(id) ?? 0;
    const progress = (): string => cost.map(({ id, need }) => `${getItemDefinition(id).displayName} ${count(id)}/${need}`).join(' · ');
    // 창고가 있는 규칙에서는 손에 들지 않아도 창고 재료를 차례로 넣는다.
    const wanted = cost.find(({ id, need: total }) => count(id) < total && this.teamCount(id, p.id) > 0);
    const amount = wanted ? Math.min(wanted.need - count(wanted.id), this.teamCount(wanted.id, p.id) - (0)) : 0;
    if (!wanted || amount <= 0 || !this.takeMaterial(p, wanted.id, amount)) {
      this.emitToast(`${name} ${progress()} (${'창고에 재료를 모아 우클릭'})`, p.id);
      return false;
    }
    given.set(wanted.id, count(wanted.id) + amount);
    if (cost.every(({ id, need }) => count(id) >= need)) return true;
    this.emitToast(`${p.name}님이 ${name}에 재료를 넣었어요. ${progress()}`);
    return false;
  }
}
