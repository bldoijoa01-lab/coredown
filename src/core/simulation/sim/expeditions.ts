import { hasRich, RICH, RICH_NAMES, richKind, richSpot } from '../riches';
import { FOCUS_FX } from '../focus';
import { SURVIVAL_FX } from '../skills';
import { findResearch } from '../research';
import { BUG_SPEED, DAY_EVENTS, EVENT_MAX, ROBOT_SPEED, merchantOffers, type DayEvent, type DayEventKind } from '../dayEvents';
import { buildingFor, isStockItem, ROUND_ITEMS } from '../build';
import { CAVE_ROOMS, caveRoomTiles } from '../underground';
import { SIEGE_LEADER } from '../namedRaids';
import { SURFACE_TOP } from '../../items/materialLevel';
import { BALANCE } from '../../config/balance';
import { Inventory } from '../../items/inventory';
import { ItemId, getItemDefinition, type ItemStack } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { BiomeType, GroundType, TileObjectType } from '../../world/types';
import {
  CAVE,
  DEN,
  HIVE,
  HIVE_NAME,
  SITE_NAMES,
  WRECK,
  caveLayout,
  hiveLayout,
  hiveReward,
  hiveStage,
  denLayout,
  denReward,
  siteStage,
  wreckLayout,
  type ExpeditionSite,
  type SiteKind,
  type SiteMark,
  ROAD,
  TRAP,
  trapSpots,
} from '../expeditions';
import { hash01, createTileWithObject, getFieldCargoCrates, getFieldCargoSite } from '../../world/worldGenerator';
import type { EnemyKind } from '../entities';
import { PlayerState } from '../playerState';
import { directionLabel } from '../threatSystem';
import { type NightState } from '../nightRaids';
import { evaluateAdvancements } from '../advancements';
import { DODAM, dodamPhase, dodamRoom, type DodamState } from '../dodam';
import { evaluateLore } from '../lore';
import { RELICS, RELIC_FALLBACK, pickRelic, relicFlag, relicFoundFlag, type RelicSource } from '../relics';
import { SEEN_ALL, seenFlag } from '../../items/recipeReveal';
import { CHEST_INVENTORY_SLOTS, isPlayerBuiltStructure, crateFlag, RECIPE_MATERIALS, DEN_SOFT } from './shared';
import { SimRocket } from './rocket';

/** 원정지와 낮 사건. */
export abstract class SimExpeditions extends SimRocket {
  protected guideOnce(flag: string, text: string, playerId?: string): void {
    if (this.guideFlags.has(flag)) return;
    this.guideFlags.add(flag);
    this.emitToast(`함선 AI · ${text}`, playerId);
  }

  protected tickSurvey(dt: number): void {
    this.nextSurvey -= dt;
    if (this.nextSurvey > 0) return;
    this.nextSurvey = 1;
    // 비운 화물 상자는 기록해 둔다. 참가자 화면은 자기가 연 상자만 받고, 비운 상자는 보관에 다시 쓰이기 때문이다.
    this.ensureElevator();
    for (const c of this.uncheckedCrates()) if (this.chests.get(tileKey(c))?.isEmpty) this.guideFlags.add(crateFlag(c));
    if (this.isNight() && this.coreCoord) this.guideFlags.add('night');
    if ([...this.generators.values()].some((g) => g.fuelSeconds > 0)) this.guideFlags.add('generator-running');
    if ([...this.turrets.values()].some((t) => this.getAdjacentChests(t.coord, BALANCE.TURRET_SUPPLY_RADIUS).length > 0)) this.guideFlags.add('turret-supply');
    if (this.coreCoord && [...this.power.nodes.values()].some((n) => n.kind === 'relay' && this.power.isConnected(n.id, tileKey(this.coreCoord!)))) this.guideFlags.add('relay-linked');
    for (const site of this.landmarkSites) {
      if (this.guideFlags.has(`found:${site.kind}`)) continue;
      const near = this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - site.x - .5, p.y - site.y - .5) <= 5);
      if (near) this.guideOnce(`found:${site.kind}`, `${site.label} 발견. ${site.kind === 'wreck' && this.hasShipBase ? '함선을 우클릭해 기지 자리를 골라요.' : site.kind === 'cargo' ? '안으로 들어가 상자를 우클릭해 보세요.' : site.kind === 'wreck' || site.kind === 'ruins' ? '가까이에서 우클릭해 조사하세요.' : '지도에 위치를 기록했어요.'}`);
    }
    if (!this.guideFlags.has('nest-signal') && this.nests.some((n) => (n.agitation ?? 0) > 0)) {
      this.guideOnce('nest-signal', '둥지가 활동 신호에 반응해요. F4에서 신호 반경을 확인하세요.');
    }
    this.tickSiteGuards();
    this.tickExpeditions();
    this.noteFinds();
    evaluateAdvancements(this.whole);
    evaluateLore(this.whole);
  }

  /** 처음 만난 재료(제작 목록이 열린다)와 전설 장비를 월드에 적어 둔다. */
  protected noteFinds(): void {
    const trackAll = !this.guideFlags.has(SEEN_ALL);
    // 채굴기·용광로가 창고로 바로 넣은 재료도 만난 것이다.
    if (trackAll) for (const [id, count] of this.stock) if (count > 0 && RECIPE_MATERIALS.has(id)) this.guideFlags.add(seenFlag(id));
    for (const p of this.getConnectedPlayers()) {
      for (let i = 0; i < p.inventory.slotCount; i++) {
        const { id } = p.inventory.getSlot(i);
        if (id === ItemId.None) continue;
        if (trackAll && RECIPE_MATERIALS.has(id)) this.guideFlags.add(seenFlag(id));
        const relic = RELICS.find((r) => r.id === id);
        if (!relic || this.guideFlags.has(relicFoundFlag(id))) continue;
        this.guideFlags.add(relicFoundFlag(id));
        this.guideFlags.add(relicFlag(id));
        this.emitToast(`★ ${p.name}님이 전설 장비를 찾았어요: ${getItemDefinition(id).displayName}`);
        for (const listener of this.milestoneListeners) listener();
      }
    }
  }

  /** 이 장소에서 나올 전설 장비 하나. 다 나온 월드에서는 티타늄 주괴를 준다. */
  protected takeRelic(source: RelicSource, x: number, y: number): ItemStack {
    const relic = pickRelic(source, this.guideFlags, this.nestRand(x + this.world.seed, y));
    if (!relic) return { ...RELIC_FALLBACK };
    this.guideFlags.add(relicFlag(relic.id));
    return { id: relic.id, count: 1 };
  }

  public get expeditions(): readonly ExpeditionSite[] {
    return this.nights?.sites ?? [];
  }

  /** 괴수 굴과 추락선: 생기고, 다가가면 깨어나고, 비우면 며칠 뒤 다시 생긴다. */
  protected tickExpeditions(): void {
    const n = this.nights;
    if (!n || !this.coreCoord) return;
    this.tickDen(n);
    this.tickWreck(n);
    this.tickCrystalCave(n);
    this.tickHive(n);
    this.tickSiteExtras(n);
    this.tickRiches(n);
    this.tickCaveRooms();
    this.tickDodam(n);
  }

  /** 다가가면 풍부한 광맥이 자리를 잡고 신호가 잡힌다. 지키는 적은 더 가까이 가면 깨어난다. */
  protected tickRiches(n: NightState): void {
    const { CELL, SENSE } = RICH, players = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === 0);
    for (const p of players) for (const dx of [-SENSE, 0, SENSE]) for (const dy of [-SENSE, 0, SENSE]) this.foundRich(n, Math.floor((p.x + dx) / CELL), Math.floor((p.y + dy) / CELL), players);
    for (const rich of n.riches ?? []) {
      if (rich.quiet) continue;
      const key = `rich:${rich.cell}`;
      if (this.enemies.some((e) => e.guardAt?.key === key)) continue;
      if (this.wokenSites.has(key)) {
        rich.quiet = true;
        this.emitToast(`${RICH_NAMES[rich.object]} 광맥을 차지했어요! 직접 캐거나, 곁에 채굴기를 놓고 이어요.`);
      } else if (players.some((p) => Math.hypot(p.x - rich.x, p.y - rich.y) <= RICH.WAKE)) {
        this.spawnGuards({ x: rich.x + 0.5, y: rich.y + 1.5, key }, RICH.GUARDS + Math.max(0, players.length - 1), 2.5);
        this.wokenSites.add(key);
        this.emitToast(`⚠ ${RICH_NAMES[rich.object]} 광맥을 지키던 놈들이 깨어났어요!`);
      }
    }
  }

  protected foundRich(n: NightState, cx: number, cy: number, players: readonly { x: number; y: number }[]): void {
    const cell = `${cx},${cy}`, seed = this.world.seed, core = this.coreCoord!;
    if (this.barrenCells.has(cell) || n.riches?.some((r) => r.cell === cell)) return;
    if (!hasRich(cx, cy, seed)) { this.barrenCells.add(cell); return; }
    const taken = [...this.expeditions, ...this.landmarkSites, ...this.nests, ...this.outposts, ...(n.dodam ? [n.dodam] : [])];
    for (let i = 0; i < RICH.TRIES; i++) {
      const { x, y } = richSpot(cx, cy, seed, i), far = (p: { x: number; y: number }): number => Math.hypot(p.x - x, p.y - y);
      if (Math.hypot(x, y) < RICH.FAR || far(core) < RICH.FAR || taken.some((o) => far(o) < 18)) continue;
      const near = Math.min(...players.map(far));
      // 아직 멀거나 화면에 보일 만큼 가까우면 다음에 다시 본다.
      if (near > RICH.SENSE || near < RICH.HIDE) return;
      if (this.solidShare(x, y, 6, 6) > 0.4 || !this.softGround(x, y, RICH.CLEAR)) continue;
      const biome = this.world.getTile({ x, y, layer: 0 }).biome, object = richKind(biome, hash01(cx, cy, 0, seed + 8147));
      for (let dy = -RICH.CLEAR; dy <= RICH.CLEAR; dy++) for (let dx = -RICH.CLEAR; dx <= RICH.CLEAR; dx++) {
        const at = { x: x + dx, y: y + dy, layer: 0 }, tile = this.world.getTile(at), vein = RICH.VEINS.some(([vx, vy]) => vx === dx && vy === dy);
        if (vein || (tile.object !== TileObjectType.None && Math.hypot(dx, dy) <= RICH.CLEAR)) this.world.setTile(at, createTileWithObject(vein ? GroundType.RockFloor : tile.ground, tile.biome, vein ? object : TileObjectType.None));
      }
      (n.riches ??= []).push({ x, y, object, cell });
      this.emitToast(`함선 AI · ${this.sideOf({ x, y, layer: 0 })}에서 강한 광물 반응이 잡혔습니다. ${RICH_NAMES[object]} 광맥입니다. 지도(M)를 보세요.`);
      return;
    }
    this.barrenCells.add(cell);
  }

  /** 지은 것도, 마르지 않는 광맥도, 용암도 없는 땅인가. */
  protected softGround(x: number, y: number, reach: number): boolean {
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      const at = { x: x + dx, y: y + dy, layer: 0 }, { object, ground } = this.world.getTile(at);
      if (ground === GroundType.Lava || (this.world.isSolid(at) && !DEN_SOFT.has(object))) return false;
    }
    return true;
  }

  /** 가는 길의 짐과 그것을 지키는 놈들, 다시 생긴 원정지의 함정. */
  protected tickSiteExtras(n: NightState): void {
    const core = this.coreCoord!;
    const players = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === 0);
    for (const site of n.sites ?? []) {
      if (site.cleared !== undefined) continue;
      site.road ??= this.roadSpot(core, site);
      const road = site.road;
      if (!site.stash && !site.roadQuiet) {
        const key = `road:${site.kind}:${site.visit}`;
        if (!this.enemies.some((e) => e.guardAt?.key === key)) {
          if (this.wokenSites.has(key)) {
            site.roadQuiet = true;
            this.emitToast('길목의 놈들을 쓰러뜨렸어요. 버려진 짐을 우클릭하세요.');
          } else if (players.some((p) => Math.hypot(p.x - road.x, p.y - road.y) <= ROAD.WAKE)) {
            this.spawnGuards({ x: road.x, y: road.y, key }, ROAD.GUARDS + Math.max(0, players.length - 1), 2);
            this.wokenSites.add(key);
            this.emitToast('⚠ 가는 길에 버려진 짐을 놈들이 뒤지고 있어요!');
          }
        }
      }
      trapSpots(site, this.siteRoll(site)).forEach((spot, index) => {
        if ((site.sprung ?? 0) & (1 << index)) return;
        const x = site.x + spot.dx + 0.5, y = site.y + spot.dy + 0.5;
        const victim = players.find((p) => Math.hypot(p.x - x, p.y - y) <= TRAP.REACH && !this.hasUnlock('survival', SURVIVAL_FX.TRAP_AT, p.id));
        if (!victim) return;
        site.sprung = (site.sprung ?? 0) | (1 << index);
        this.damagePlayer(TRAP.DAMAGE, victim.id);
        this.emitToast('💥 함정을 밟았어요! 바닥의 가시를 살펴요.', victim.id);
        for (const l of this.explosionListeners) l({ x, y, radius: 1.2 });
      });
    }
  }

  protected spawnGuards(at: { x: number; y: number; key: string }, count: number, spread: number, layer = 0): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * spread, y = at.y + Math.sin(angle) * spread;
      const open = !this.overlapsSolid(x, y, 0.42, layer);
      this.spawnEnemy(i % 4 === 3 ? 'spore' : 'charger', open ? x : at.x, open ? y : at.y, layer, { isNestGuard: true }).guardAt = at;
    }
  }

  /** 코어와 원정지 사이의 빈 땅. 저장해 두고 다시 고르지 않는다. */
  protected roadSpot(core: TileCoord, site: ExpeditionSite): { x: number; y: number } {
    const x = Math.floor(core.x + (site.x - core.x) * ROAD.AT), y = Math.floor(core.y + (site.y - core.y) * ROAD.AT);
    for (let r = 0; r <= 8; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const at = { x: x + dx, y: y + dy, layer: 0 };
        if (Math.max(Math.abs(dx), Math.abs(dy)) === r && this.world.isInBounds(at) && this.world.getTile(at).object === TileObjectType.None) return { x: at.x + 0.5, y: at.y + 0.5 };
      }
    }
    return { x: x + 0.5, y: y + 0.5 };
  }

  /** 지하의 잠긴 방 둘. 승강기를 고친 월드에 한 번 만들고, 다가가면 지키는 놈이 깨어난다. */
  protected tickCaveRooms(): void {
    const elevator = this.elevator;
    if (!elevator?.open) return;
    if (!this.guideFlags.has('cave_rooms')) {
      this.guideFlags.add('cave_rooms');
      CAVE_ROOMS.forEach((room) => {
        for (const t of caveRoomTiles(elevator, room)) {
          const at = { x: t.x, y: t.y, layer: -1 };
          const tile = this.world.getTile(at);
          if (!isPlayerBuiltStructure(tile.object) && tile.object !== TileObjectType.Bedrock) this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, t.object));
        }
        const chest = new Inventory(CHEST_INVENTORY_SLOTS);
        for (const { id, count } of room.loot) chest.addItem(id, count, isStockItem(id) ? SURFACE_TOP - 1 : 1);
        this.chests.set(tileKey({ x: elevator.x + room.x, y: elevator.y + room.y, layer: -1 }), chest);
      });
    }
    this.ensureShafts();
    CAVE_ROOMS.forEach((room, i) => {
      if (this.guideFlags.has(`cave_room:${i}`)) return;
      const x = elevator.x + room.x + 0.5, y = elevator.y + room.y + 0.5;
      if (!this.getConnectedPlayers().some((p) => p.isAlive && p.layer === -1 && Math.hypot(p.x - x, p.y - y) <= 7)) return;
      this.guideFlags.add(`cave_room:${i}`);
      this.spawnGuards({ x, y, key: `cave_room:${i}` }, 3, 1.5, -1);
      this.emitToast('⚠ 잠겨 있던 방에서 뭔가 깨어났어요!');
    });
  }

  /** 원정지가 다시 생기기까지의 날. 탐험 특화 3단계면 하루 이르다. */
  protected siteDays(days: number): number { return Math.max(1, days - (this.focusRank('explore') > 2 ? FOCUS_FX.SITE_DAYS : 0)); }
  /** 원정지에서 더 얻는 희귀 재료(탐험 특화 4단계). */
  protected get siteMore(): number { return this.focusRank('explore') > 3 ? FOCUS_FX.SITE_MORE : 0; }

  protected tickDen(n: NightState): void {
    if (this.day < DEN.DAY) return;
    const site = n.sites?.find((s) => s.kind === 'den');
    if (!site) { this.foundSite('den'); return; }
    if (site.cleared !== undefined) {
      if (this.day < site.cleared + this.siteDays(DEN.RESPAWN_DAYS)) return;
      this.reopenSite(site, '괴수 굴에 새 주인이 들었');
      return;
    }
    if (this.enemies.some((e) => e.den)) return;
    if (this.someoneNear(site, DEN.WAKE)) this.wakeDen(site);
  }

  protected tickWreck(n: NightState): void {
    if (this.day < WRECK.DAY) return;
    const site = n.sites?.find((s) => s.kind === 'wreck');
    if (!site) { this.foundSite('wreck'); return; }
    if (site.cleared !== undefined) {
      if (this.day < site.cleared + this.siteDays(WRECK.RESPAWN_DAYS)) return;
      this.reopenSite(site, '새 추락선이 떨어졌');
      return;
    }
    const near = this.someoneNear(site, WRECK.WAKE);
    for (let room = 0; room <= (site.opened ?? 0); room++) {
      if ((site.quiet ?? 0) & (1 << room)) continue;
      const key = `wreck:${site.visit}:${room}`;
      if (this.enemies.some((e) => e.guardAt?.key === key)) continue;
      if (this.wokenSites.has(key)) {
        site.quiet = (site.quiet ?? 0) | (1 << room);
        this.emitToast('방의 파수꾼을 모두 쓰러뜨렸어요. 상자와 문이 열려요.');
      } else if (near) this.wakeRoom(site, room, key);
    }
  }

  protected tickCrystalCave(n: NightState): void {
    if (this.era < CAVE.ERA) return;
    const site = n.sites?.find((s) => s.kind === 'cave');
    if (!site) { this.foundSite('cave'); return; }
    if (site.cleared !== undefined && this.day >= site.cleared + this.siteDays(CAVE.RESPAWN_DAYS)) this.reopenSite(site, '결정 동굴에 결정이 다시 자랐');
  }

  protected tickHive(n: NightState): void {
    if (this.era < HIVE.ERA) return;
    const site = n.sites?.find((s) => s.kind === 'hive');
    if (!site) { this.foundSite('hive'); return; }
    if (site.cleared !== undefined) {
      if (this.day >= site.cleared + this.siteDays(HIVE.RESPAWN_DAYS)) this.reopenSite(site, '거대 둥지에 새 여왕이 들었');
      return;
    }
    if (!this.enemies.some((e) => e.hive) && this.someoneNear(site, HIVE.WAKE)) this.wakeHive(site);
  }

  protected wakeHive(site: ExpeditionSite): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const stage = hiveStage(site, this.day);
    const at = { x: site.x + 0.5, y: site.y + 0.5, key: `hive:${site.visit}` };
    const queen = this.spawnEnemy('charger', at.x, at.y, 0, { isNestGuard: true });
    // 대장의 능력치에서 시작하고, 인원 몫은 보스가 될 때 곱해진다.
    queen.hp = queen.maxHp = Math.round(queen.maxHp * SIEGE_LEADER.HP * HIVE.BOSS_HP * (1 + stage * HIVE.BOSS_HP_PER_STAGE));
    queen.attackDamage = Math.round(queen.attackDamage * SIEGE_LEADER.DAMAGE);
    queen.speed *= SIEGE_LEADER.SPEED;
    this.crownBoss(queen, 'mother', false, HIVE_NAME);
    queen.hive = true;
    queen.guardAt = at;
    const roll = this.siteRoll(site);
    for (let i = 0; i < HIVE.GUARDS + team - 1; i++) {
      const angle = (i / (HIVE.GUARDS + team - 1)) * Math.PI * 2 + roll(400);
      const x = at.x + Math.cos(angle) * 4.5, y = at.y + Math.sin(angle) * 4.5;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      this.spawnEnemy((i + site.visit) % 3 === 0 ? 'spore' : 'charger', open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true }).guardAt = at;
    }
  }

  protected clearHive(): void {
    const site = this.nights?.sites?.find((s) => s.kind === 'hive');
    const core = this.coreCoord;
    if (!site || !core || site.cleared !== undefined) return;
    const hearts = hiveReward(Math.hypot(site.x - core.x, site.y - core.y), hiveStage(site, this.day)) + this.siteMore;
    this.addStock(ItemId.BossHeart, hearts, this.levelAt(site.x, site.y));
    site.cleared = this.day;
    this.emitToast(`${HIVE_NAME}을 쓰러뜨렸어요! 보스의 심장 ${hearts}개가 창고로 갔어요. ${this.siteDays(HIVE.RESPAWN_DAYS)}일 뒤 새 여왕이 들어와요.`);
    this.news(`거대 둥지에서 보스의 심장 ${hearts}개를 얻었어`);
  }

  /** 동굴 안은 낮에도 어둡다. */
  public inDarkCave(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const site = this.nights?.sites?.find((s) => s.kind === 'cave');
    return !!p && !!site && p.layer === 0 && Math.hypot(p.x - site.x - 0.5, p.y - site.y - 0.5) <= CAVE.RADIUS - 0.5;
  }

  /** 광맥을 한 번 친다. 칠 때마다 무언가 몰려온다. */
  protected digCaveVein(p: PlayerState, site: ExpeditionSite, mark: SiteMark): void {
    const core = this.coreCoord;
    if (!core || p.attackCooldownTimer > 0) return;
    p.attackCooldownTimer = CAVE.HIT_SECONDS;
    const mined = [...(site.mined ?? [0, 0, 0, 0])];
    mined[mark.index] = (mined[mark.index] ?? 0) + 1;
    site.mined = mined;
    this.wakeSwarm(site, mark.index * CAVE.HITS + mined[mark.index]!);
    if (mined[mark.index]! < CAVE.HITS) return;
    const done = mined.filter((hits) => hits >= CAVE.HITS).length;
    const bonus = done === CAVE.VEINS ? (Math.hypot(site.x - core.x, site.y - core.y) >= CAVE.FAR_BONUS_AT ? 1 : 0) + this.siteMore : 0;
    this.addStock(ItemId.Crystal, 1 + bonus, this.levelAt(site.x, site.y));
    this.emitToast(`결정 ${1 + bonus}개가 창고로 갔어요.`);
    if (done === CAVE.VEINS) {
      site.cleared = this.day;
      this.emitToast(`동굴의 결정을 다 캤어요. ${this.siteDays(CAVE.RESPAWN_DAYS)}일 뒤 다시 자라요.`);
      this.news('결정 동굴을 다 캤어');
    }
  }

  protected wakeSwarm(site: ExpeditionSite, salt: number): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const key = `cave:${site.visit}`;
    const alive = this.enemies.filter((e) => e.guardAt?.key === key).length;
    const count = Math.min(CAVE.SWARM + team - 1, CAVE.SWARM_MAX - alive);
    const at = { x: site.x + 0.5, y: site.y + 0.5, key };
    const roll = this.siteRoll(site);
    for (let i = 0; i < count; i++) {
      const angle = roll(300 + salt * 7 + i) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * 3.8, y = at.y + Math.sin(angle) * 3.8;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      this.spawnEnemy((salt + i) % 4 === 0 ? 'spore' : 'charger', open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true }).guardAt = at;
    }
    if (count > 0) this.emitToast('⚠ 곡괭이 소리를 듣고 무언가 몰려와요!');
  }

  protected someoneNear(site: ExpeditionSite, reach: number): boolean {
    return this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - site.x - 0.5, p.y - site.y - 0.5) <= reach);
  }

  protected reopenSite(site: ExpeditionSite, what: string): void {
    delete site.cleared;
    site.born = this.day;
    site.visit += 1;
    if (site.kind === 'wreck') Object.assign(site, { opened: 0, quiet: 0, taken: 0 });
    if (site.kind === 'cave') delete site.mined;
    Object.assign(site, { stash: false, roadQuiet: false, sprung: 0, cache: false });
    this.shapeSite(site);
    this.emitToast(`함선 AI · ${this.sideOf({ ...site, layer: 0 })}에 ${what}습니다. 지도(M)를 보세요.`);
    this.news(`${what}어`);
  }

  protected foundSite(kind: SiteKind): void {
    const n = this.nights!;
    const cfg = { den: DEN, wreck: WRECK, cave: CAVE, hive: HIVE }[kind];
    const halfW = { den: DEN.RADIUS, wreck: WRECK.HALF_W, cave: CAVE.RADIUS, hive: HIVE.RADIUS }[kind];
    const halfH = { den: DEN.RADIUS, wreck: WRECK.HALF_H, cave: CAVE.RADIUS, hive: HIVE.RADIUS }[kind];
    const roll = (i: number): number => this.nestRand(i + { den: 4211, wreck: 5323, cave: 6421, hive: 7529 }[kind], 7);
    const spot = this.openSpot(cfg.NEAR, cfg.FAR, halfW, halfH, roll);
    if (!spot) return;
    const { x, y } = spot;
    const site: ExpeditionSite = { kind, x, y, born: this.day, visit: 0 };
    (n.sites ??= []).push(site);
    this.shapeSite(site);
    const where = this.sideOf({ x, y, layer: 0 });
    this.emitToast({
      den: `함선 AI · ${where}에서 괴수 굴을 찾았습니다. 주인을 잡으면 괴수 핵이 나옵니다. 지도(M)를 보세요.`,
      wreck: `함선 AI · ${where}에 추락선이 있습니다. 방마다 고대 칩이 든 상자와 파수꾼이 있습니다.`,
      cave: `함선 AI · ${where}에서 결정 동굴을 찾았습니다. 캐는 소리에 무언가 몰려올 수 있습니다.`,
      hive: `함선 AI · ${where}에 거대 둥지가 있습니다. 여왕이 보스의 심장을 품고 있습니다. 혼자 가지 마세요.`,
    }[kind]);
    this.news(`${SITE_NAMES[kind]}을 찾았어`);
  }

  /** 코어에서 그만큼 떨어진, 원정지 하나가 앉을 빈 터. */
  protected openSpot(near: number, reach: number, halfW: number, halfH: number, roll: (i: number) => number): { x: number; y: number } | null {
    const core = this.coreCoord!;
    // 바위산 속이면 들어갈 길이 없으므로 탁 트인 곳을 먼저 찾고, 없으면 조건을 늦춘다.
    for (let i = 0; i < 800; i++) {
      const angle = roll(i) * Math.PI * 2, far = near + roll(i + 500) * (reach - near);
      const x = Math.floor(core.x + Math.cos(angle) * far), y = Math.floor(core.y + Math.sin(angle) * far);
      if (!this.world.isInBounds({ x: x - halfW - 1, y: y - halfH - 1, layer: 0 }) || !this.world.isInBounds({ x: x + halfW + 1, y: y + halfH + 1, layer: 0 })) continue;
      if (this.nests.some((nest) => Math.hypot(nest.x - x, nest.y - y) < 14) || this.outposts.some((o) => Math.hypot(o.x - x, o.y - y) < 24)) continue;
      if (this.landmarkSites.some((mark) => Math.hypot(mark.x - x, mark.y - y) < 16) || [...this.expeditions, ...(this.nights?.dodam ? [this.nights.dodam] : [])].some((o) => Math.hypot(o.x - x, o.y - y) < 24)) continue;
      let open = true;
      for (let dy = -halfH; open && dy <= halfH; dy++) for (let dx = -halfW; open && dx <= halfW; dx++) {
        const at = { x: x + dx, y: y + dy, layer: 0 };
        const object = this.world.getTile(at).object;
        // 광맥이나 지은 것 위에는 앉지 않는다. 끝내 자리가 없으면 광맥은 남겨 둔 채 그 둘레에 앉는다.
        open = !isPlayerBuiltStructure(object) && (i >= 400 || !this.world.isSolid(at) || DEN_SOFT.has(object));
      }
      if (!open || this.solidShare(x, y, halfW + 3, halfH + 3) > (i < 250 ? 0.2 : i < 600 ? 0.45 : 0.65)) continue;
      return { x, y };
    }
    return null;
  }

  /** 둘레에서 막힌 칸의 비율. */
  protected solidShare(x: number, y: number, halfW: number, halfH: number): number {
    let solid = 0, all = 0;
    for (let dy = -halfH; dy <= halfH; dy++) for (let dx = -halfW; dx <= halfW; dx++, all++) {
      if (this.world.isSolid({ x: x + dx, y: y + dy, layer: 0 })) solid++;
    }
    return solid / all;
  }

  protected siteRoll(site: ExpeditionSite): (i: number) => number {
    return (i) => this.nestRand(i + 977 * (site.visit + 1), { den: 11, wreck: 13, cave: 17, hive: 19 }[site.kind]);
  }

  /** 추락선의 아직 안 연 문과 상자, 동굴의 남은 광맥. */
  public get siteMarks(): readonly SiteMark[] {
    const marks: SiteMark[] = [];
    for (const site of this.nights?.sites ?? []) {
      if (site.cleared !== undefined) continue;
      const at = (o: { dx: number; dy: number }) => ({ x: site.x + o.dx + 0.5, y: site.y + o.dy + 0.5 });
      if (site.kind === 'wreck') {
        const layout = wreckLayout(this.siteRoll(site));
        const locked = (index: number): boolean => !((site.quiet ?? 0) & (1 << index));
        layout.hatches.forEach((o, index) => { if (index >= (site.opened ?? 0)) marks.push({ kind: 'hatch', index, ...at(o), locked: locked(index) }); });
        layout.crates.forEach((o, index) => { if (!((site.taken ?? 0) & (1 << index))) marks.push({ kind: 'crate', index, ...at(o), locked: locked(index) }); });
      } else if (site.kind === 'cave') {
        caveLayout(this.siteRoll(site)).veins.forEach((o, index) => {
          const left = CAVE.HITS - (site.mined?.[index] ?? 0);
          if (left > 0) marks.push({ kind: 'vein', index, ...at(o), locked: false, left });
        });
      }
      if (site.road && !site.stash) marks.push({ kind: 'stash', index: 0, x: site.road.x, y: site.road.y, locked: !site.roadQuiet });
      if (site.visit > 0 && !site.cache) marks.push({ kind: 'stash', index: 1, ...at(site.kind === 'wreck' ? { dx: 0, dy: 0 } : { dx: 0, dy: -2 }), locked: false });
      trapSpots(site, this.siteRoll(site)).forEach((o, index) => { if (!((site.sprung ?? 0) & (1 << index))) marks.push({ kind: 'trap', index: index + { den: 0, wreck: 10, cave: 20, hive: 30 }[site.kind], ...at(o), locked: false }); });
    }
    const d = this.nights?.dodam;
    if (d) {
      const phase = dodamPhase(d);
      if (phase === 'trace') marks.push({ kind: 'trace', index: 40 + d.step, x: d.x + 0.5, y: d.y + 0.5, locked: !d.quiet });
      else if (d.body) marks.push({ kind: 'dodam', index: 50, ...d.body, locked: false });
      else marks.push({ kind: 'door', index: 51, x: d.x + 0.5, y: d.y + DODAM.HALF_H + 0.5, locked: phase === 'siege' });
    }
    return marks;
  }

  protected useSiteMark(p: PlayerState, mark: SiteMark): void {
    if (mark.kind === 'stash') { this.takeStash(p, mark); return; }
    if (mark.kind === 'trace' || mark.kind === 'door' || mark.kind === 'dodam') { this.useDodamMark(p, mark); return; }
    const site = this.nights?.sites?.find((s) => s.kind === (mark.kind === 'vein' ? 'cave' : 'wreck'));
    const core = this.coreCoord;
    if (!site || !core) return;
    if (mark.kind === 'vein') { this.digCaveVein(p, site, mark); return; }
    if (mark.locked) { this.emitToast('파수꾼을 먼저 쓰러뜨려야 해요.', p.id); return; }
    if (mark.kind === 'hatch') {
      const at = { x: Math.floor(mark.x), y: Math.floor(mark.y), layer: 0 };
      const tile = this.world.getTile(at);
      this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
      site.opened = mark.index + 1;
      this.emitToast('⚠ 격벽이 열렸어요. 안쪽에서 무언가 움직여요.');
      return;
    }
    site.taken = (site.taken ?? 0) | (1 << mark.index);
    if (mark.index === 0) {
      this.addStock(ItemId.IronIngot, 8, this.levelAt(site.x, site.y));
      this.addStock(ItemId.MechanicalPart, 4, this.levelAt(site.x, site.y));
      this.emitToast('상자에서 철 주괴 8개와 기계 부품 4개를 챙겼어요.');
    } else {
      const far = Math.hypot(site.x - core.x, site.y - core.y) >= WRECK.FAR_BONUS_AT;
      this.addChips(1 + (mark.index === 2 ? (far ? 1 : 0) + this.siteMore : 0));
    }
    if (site.taken === (1 << WRECK.ROOMS) - 1) {
      site.cleared = this.day;
      this.emitToast(`추락선을 다 뒤졌어요. ${this.siteDays(WRECK.RESPAWN_DAYS)}일 뒤 새 배가 떨어져요.`);
      this.news('추락선을 다 뒤졌어');
    }
  }

  protected takeStash(p: PlayerState, mark: SiteMark): void {
    const site = this.nights?.sites?.find((s) => s.cleared === undefined && (mark.index === 0
      ? !s.stash && s.road && s.road.x === mark.x && s.road.y === mark.y
      : !s.cache && Math.hypot(s.x + 0.5 - mark.x, s.y + 0.5 - mark.y) <= 2.5));
    if (!site) return;
    if (mark.locked) { this.emitToast('지키는 놈들을 먼저 쓰러뜨려야 해요.', p.id); return; }
    if (mark.index === 0) site.stash = true;
    else site.cache = true;
    const lv = this.levelAt(mark.x, mark.y);
    this.addStock(ItemId.Wood, 40, lv);
    this.addStock(ItemId.Stone, 40, lv);
    this.addStock(ItemId.IronIngot, 6, lv);
    this.addStock(ItemId.MechanicalPart, mark.index === 0 ? 3 : 6, lv);
    this.emitToast(`${mark.index === 0 ? '버려진 짐' : '숨겨진 짐'}에서 목재 40·돌 40·철 주괴 6·기계 부품 ${mark.index === 0 ? 3 : 6}개를 챙겼어요.`);
  }

  protected wakeRoom(site: ExpeditionSite, room: number, key: string): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const middle = wreckLayout(this.siteRoll(site)).rooms[room]!;
    const at = { x: site.x + middle.dx + 0.5, y: site.y + middle.dy + 0.5, key };
    const odd: EnemyKind = site.visit % 2 ? 'spore' : 'charger';
    const kinds: EnemyKind[] = [['charger', odd], ['charger', 'spore', odd], ['tank', 'spore']][room] as EnemyKind[];
    for (let i = 1; i < team; i++) kinds.push('charger');
    kinds.forEach((kind, i) => {
      const x = at.x + (i % 2 ? 1 : -1) * 0.8 * (room === 2 ? 0.5 : 1), y = at.y + (i - (kinds.length - 1) / 2) * 0.9;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      const guard = this.spawnEnemy(kind, open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true });
      guard.guardAt = at;
      guard.hp = guard.maxHp = Math.round(guard.maxHp * (kind === 'tank' ? WRECK.KEEPER_HP : 1) * (1 + (team - 1) * WRECK.HP_PER_PLAYER));
    });
    this.wokenSites.add(key);
    this.emitToast('⚠ 배를 지키는 파수꾼이 깨어났어요!');
  }

  /** 굴의 바위나 배의 선체를 다시 쌓는다. 광맥과 사람이 지은 것은 건드리지 않는다. */
  protected shapeSite(site: ExpeditionSite): void {
    const roll = this.siteRoll(site);
    const tiles = site.kind === 'den' ? denLayout(roll) : site.kind === 'hive' ? hiveLayout(roll) : site.kind === 'cave' ? caveLayout(roll).tiles : wreckLayout(roll).tiles;
    const hull = site.kind === 'wreck' ? TileObjectType.CargoBulkhead : TileObjectType.StoneWall;
    for (const { dx, dy, wall } of tiles) {
      const at = { x: site.x + dx, y: site.y + dy, layer: 0 };
      const tile = this.world.getTile(at);
      if (isPlayerBuiltStructure(tile.object) || (this.world.isSolid(at) && !DEN_SOFT.has(tile.object) && tile.object !== TileObjectType.CargoBulkhead)) continue;
      const object = wall ? hull : TileObjectType.None;
      if (object !== tile.object) this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, object));
    }
  }

  protected wakeDen(site: ExpeditionSite): void {
    const team = Math.max(1, this.surfaceCrew().length);
    const stage = siteStage(site, this.day);
    const at = { x: site.x + 0.5, y: site.y + 0.5, key: `den:${site.x},${site.y}` };
    const boss = this.spawnEnemy('tank', at.x, at.y, 0, { isNestGuard: true });
    boss.den = true;
    boss.guardAt = at;
    boss.radius = 0.7;
    boss.hp = boss.maxHp = Math.round(boss.maxHp * DEN.BOSS_HP * (1 + stage * DEN.BOSS_HP_PER_STAGE) * (1 + (team - 1) * DEN.HP_PER_PLAYER));
    boss.attackDamage = Math.round(boss.attackDamage * DEN.BOSS_DAMAGE);
    const kinds: EnemyKind[] = ['charger', 'spore', 'flyer', 'charger'];
    const count = DEN.GUARDS + stage + team - 1;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const x = at.x + Math.cos(angle) * 2, y = at.y + Math.sin(angle) * 2;
      const open = !this.overlapsSolid(x, y, 0.42, 0);
      this.spawnEnemy(kinds[(i + site.visit) % kinds.length]!, open ? x : at.x, open ? y : at.y, 0, { isNestGuard: true }).guardAt = at;
    }
    this.emitToast('⚠ 굴의 주인이 깨어났어요!');
  }

  protected clearDen(): void {
    const site = this.nights?.sites?.find((s) => s.kind === 'den');
    const core = this.coreCoord;
    if (!site || !core || site.cleared !== undefined) return;
    const cores = denReward(site, this.day, Math.hypot(site.x - core.x, site.y - core.y)) + this.siteMore;
    site.cleared = this.day;
    this.addStock(ItemId.NestCrystal, cores, this.levelAt(site.x, site.y));
    this.emitToast(`괴수 굴을 비웠어요! 괴수 핵 ${cores}개가 창고로 갔어요. ${this.siteDays(DEN.RESPAWN_DAYS)}일 뒤 다시 생겨요.`);
    this.news('괴수 굴을 비웠어');
  }

  /** 도담 찾기: 신호가 잡히고, 흔적을 지키는 놈들이 깨어나고, 문을 두드리면 셋·하나·셋이 온다. */
  protected tickDodam(n: NightState): void {
    const d = n.dodam;
    if (!d) {
      if (n.night >= DODAM.NIGHT && !this.isNight() && this.nextDodam(n, 0)) this.emitToast('함선 AI · 규칙적인 신호를 잡았습니다. 셋, 하나, 셋. 지도(M)에 표시합니다.');
      return;
    }
    const phase = dodamPhase(d);
    if (phase === 'home') { this.settleDodam(d); return; }
    if (phase === 'meet' || phase === 'walk') return;
    const near = (reach: number): boolean => this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - d.x - 0.5, p.y - d.y - 0.5) <= reach);
    const team = Math.max(0, this.surfaceCrew().length - 1);
    if (phase === 'trace') {
      const key = `dodam:${d.step}`;
      if (d.quiet || this.enemies.some((e) => e.guardAt?.key === key)) return;
      if (this.wokenSites.has(key)) { d.quiet = true; this.emitToast('조용해졌어요. 낡은 교신기를 우클릭해 들어 보세요.'); return; }
      if (!near(DODAM.WAKE)) return;
      this.wokenSites.add(key);
      this.spawnGuards({ x: d.x + 0.5, y: d.y + 0.5, key }, DODAM.GUARDS + d.step + team, 2);
      this.emitToast('⚠ 신호 둘레를 놈들이 맴돌고 있어요!');
      return;
    }
    if (!d.seen && near(DODAM.WAKE)) d.seen = true;
    if (phase !== 'siege') return;
    const wave = d.knock!, key = `dodam:room:${wave}`;
    if (this.enemies.some((e) => e.guardAt?.key === key)) return;
    if (!this.wokenSites.has(key)) {
      if (!near(DODAM.WAKE + 4)) return;
      this.wokenSites.add(key);
      const at = { x: d.x + 0.5, y: d.y + DODAM.HALF_H + 2.5, key }, count = DODAM.WAVES[wave]!;
      if (count > 1) this.spawnGuards(at, count + team, 5);
      else {
        const lone = this.spawnEnemy('tank', at.x, at.y + (this.overlapsSolid(at.x, at.y + 4, 0.5, 0) ? 0 : 4), 0, { isNestGuard: true });
        lone.guardAt = at;
        lone.hp = lone.maxHp = Math.round(lone.maxHp * DODAM.LONE_HP * (1 + team * DEN.HP_PER_PLAYER));
      }
      this.emitToast(count > 1 ? '……셋.' : '……하나.');
      return;
    }
    d.knock = wave + 1;
    if (d.knock < DODAM.WAVES.length) return;
    this.setSoft({ x: d.x, y: d.y + DODAM.HALF_H, layer: 0 }, TileObjectType.None);
    d.body = { x: d.x + 0.5, y: d.y + 0.5 };
    this.emitToast('관제실 문이 열렸어요.');
  }

  /** 다음 흔적이나 관제실의 자리를 정한다. 자리가 없으면 다음에 다시 찾는다. */
  protected nextDodam(n: NightState, step: number): boolean {
    const room = step >= DODAM.TRACES, [halfW, halfH] = room ? [DODAM.HALF_W, DODAM.HALF_H + 1] : [1, 1];
    // 치울 수 없는 것(광맥·사람이 지은 것)이 끼면 방이나 문이 막히므로 다른 자리를 고른다.
    const clear = (at: { x: number; y: number }): boolean => {
      for (let dy = -halfH; dy <= halfH; dy++) for (let dx = -halfW; dx <= halfW; dx++) if (!this.isSoft({ x: at.x + dx, y: at.y + dy, layer: 0 })) return false;
      return true;
    };
    let spot: { x: number; y: number } | null = null;
    for (let go = 0; go < 30 && !spot; go++) {
      const at = this.openSpot(DODAM.NEAR[step]!, DODAM.FAR[step]!, halfW, halfH, (i) => this.nestRand(i + 8123 + step * 1709 + go * 7919, 23));
      if (at && clear(at)) spot = at;
    }
    if (!spot) return false;
    n.dodam = { step, ...spot };
    if (room) for (const { dx, dy, wall } of dodamRoom()) this.setSoft({ x: spot.x + dx, y: spot.y + dy, layer: 0 }, wall ? TileObjectType.CargoBulkhead : TileObjectType.None, GroundType.RockFloor);
    else this.setSoft({ ...spot, layer: 0 }, TileObjectType.None);
    // 문 앞은 늘 비워 둔다.
    if (room) for (const dx of [-1, 0, 1]) this.setSoft({ x: spot.x + dx, y: spot.y + halfH, layer: 0 }, TileObjectType.None);
    return true;
  }

  /** 치우고 다른 것을 놓아도 되는 칸(풀·나무·바위·선체). */
  protected isSoft(at: TileCoord): boolean {
    const { object } = this.world.getTile(at);
    return !isPlayerBuiltStructure(object) && (!this.world.isSolid(at) || DEN_SOFT.has(object) || object === TileObjectType.CargoBulkhead);
  }

  /** 풀·나무·바위와 선체만 바꾼다. 광맥과 사람이 지은 것은 건드리지 않는다. */
  protected setSoft(at: TileCoord, object: TileObjectType, ground = this.world.getTile(at).ground): void {
    const tile = this.world.getTile(at);
    if ((tile.object === object && tile.ground === ground) || !this.isSoft(at)) return;
    this.world.setTile(at, createTileWithObject(ground, tile.biome, object));
  }

  protected useDodamMark(p: PlayerState, mark: SiteMark): void {
    const n = this.nights, d = n?.dodam;
    if (!n || !d) return;
    if (mark.kind === 'dodam') {
      if (d.home !== undefined || d.follow === p.id) return;
      d.follow = p.id;
      this.emitToast('도담이 따라와요. 기지까지 함께 가 주세요.', p.id);
      return;
    }
    if (mark.locked) { this.emitToast('둘레의 놈들을 먼저 쓰러뜨려야 해요.', p.id); return; }
    if (mark.kind === 'door') { d.knock = 0; return; }
    if (!this.nextDodam(n, d.step + 1)) { this.emitToast('잡음이 심해요. 잠시 뒤 다시 들어 보세요.', p.id); return; }
    this.emitToast(`함선 AI · 신호가 ${this.sideOf({ x: n.dodam!.x, y: n.dodam!.y, layer: 0 })}으로 이어집니다. 지도(M)를 보세요.`);
  }

  /** 따라오는 도담. 적은 도담을 건드리지 않는다. */
  protected moveDodam(dt: number): void {
    const d = this.nights?.dodam, core = this.coreCoord!, body = d?.body;
    if (!d || !body || d.home !== undefined || !d.follow) return;
    const crew = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === 0);
    const lead = crew.find((p) => p.id === d.follow) ?? crew.find((p) => Math.hypot(p.x - body.x, p.y - body.y) < DODAM.LOST_AT);
    if (!lead) return;
    const gap = Math.hypot(lead.x - body.x, lead.y - body.y);
    if (gap > 1.6) {
      const was = { ...body };
      this.moveEvent(body, (lead.x - body.x) / gap, (lead.y - body.y) / gap, Math.min(gap, DODAM.SPEED * dt));
      this.dodamStuck = Math.hypot(body.x - was.x, body.y - was.y) < DODAM.SPEED * dt * 0.3 ? this.dodamStuck + dt : 0;
      if (gap > DODAM.LOST_AT || this.dodamStuck > DODAM.STUCK_SEC) { this.dodamStuck = 0; body.x = lead.x; body.y = lead.y; }
    }
    if (Math.hypot(core.x + 0.5 - body.x, core.y + 0.5 - body.y) >= DODAM.HOME) return;
    d.home = this.day;
    delete d.follow;
    this.addChips(DODAM.CHIPS);
    this.emitToast('도담이 기지에 왔어요! 이제 낮마다 다친 건물을 조금씩 고쳐 줘요.');
    this.news('사라졌던 도담을 데려왔어');
  }

  /** 기지에 온 도담: 코어 곁 빈자리에 서 있고, 낮에는 다친 건물을 고친다. */
  protected settleDodam(d: DodamState): void {
    const core = this.coreCoord!, body = d.body ??= { x: core.x + 0.5, y: core.y + 0.5 };
    const free = (x: number, y: number): boolean => this.world.getTile({ x, y, layer: 0 }).object === TileObjectType.None;
    const far = Math.hypot(body.x - core.x - 0.5, body.y - core.y - 0.5);
    if (far < 1.9 || far > DODAM.HOME || !free(Math.floor(body.x), Math.floor(body.y))) {
      let best = Infinity;
      const from = { ...body };
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const r = Math.hypot(dx, dy), x = core.x + dx, y = core.y + dy, d2 = Math.hypot(x + 0.5 - from.x, y + 0.5 - from.y);
        if (r >= 2 && r <= 4.3 && d2 < best && free(x, y)) { best = d2; body.x = x + 0.5; body.y = y + 0.5; }
      }
    }
    if (this.isNight() || (this.dodamRepair -= 1) > 0) return;
    this.dodamRepair = DODAM.REPAIR_SEC;
    const hurt = this.world.getModifiedTiles().filter(({ coord, newTile }) => coord.layer === 0 && newTile.objectHp < newTile.objectMaxHp && Math.hypot(coord.x - core.x, coord.y - core.y) <= DODAM.REPAIR_REACH && !!buildingFor(newTile.object, this.buildingMod(coord)?.kind))
      .sort((a, b) => a.newTile.objectHp / a.newTile.objectMaxHp - b.newTile.objectHp / b.newTile.objectMaxHp)[0];
    if (hurt) this.world.setTile(hurt.coord, { ...hurt.newTile, objectHp: Math.min(hurt.newTile.objectMaxHp, hurt.newTile.objectHp + DODAM.REPAIR) });
  }

  /** 아직 다 비우지 않은 화물칸 원정지에 다가가면 파수꾼이 깨어난다. */
  protected tickSiteGuards(): void {
    if (!this.coreCoord) return;
    const field = getFieldCargoSite(this.world.seed, this.world.generator.layout);
    for (const site of field ? [field] : []) {
      const key = `guards:${site.x},${site.y}`;
      if (this.guideFlags.has(key) || this.enemies.some((e) => e.guardAt?.key === key)) continue;
      if (this.wokenSites.has(key)) {
        this.guideFlags.add(key);
        this.emitToast('원정지의 파수꾼을 모두 쓰러뜨렸어요. 이제 상자를 살펴보세요.');
        continue;
      }
      const near = this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - site.x, p.y - site.y) <= BALANCE.SITE_GUARD_WAKE_RADIUS);
      if (!near || getFieldCargoCrates(this.world.seed, this.world.generator.layout).every((c) => this.chests.get(tileKey({ ...c, layer: 0 }))?.isEmpty)) continue;
      const kinds: EnemyKind[] = (this.coreState?.level ?? 1) >= 2 ? ['flyer', 'flyer', 'flyer'] : ['flyer', 'flyer'];
      const at = { x: site.x + 0.5, y: site.y + 4.5, key };
      kinds.forEach((kind, i) => {
        const x = at.x + (i - (kinds.length - 1) / 2) * 1.8;
        const y = this.overlapsSolid(x, at.y, 0.42, 0) ? at.y + 1.5 : at.y;
        this.spawnEnemy(kind, x, y, 0, { isNestGuard: true }).guardAt = at;
      });
      this.wokenSites.add(key);
      this.emitToast('⚠ 원정지를 지키는 파수꾼이 있어요!');
    }
  }

  protected tickNightRoamers(dt: number, night: boolean): void {
    if (!night || !this.coreCoord) {
      for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i].nightRoamer) this.enemies.splice(i, 1);
      this.nightRoamerTimer = BALANCE.NIGHT_ROAMER_INTERVAL;
      return;
    }
    this.nightRoamerTimer -= dt;
    if (this.nightRoamerTimer > 0) return;
    this.nightRoamerTimer = BALANCE.NIGHT_ROAMER_INTERVAL;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.nightRoamer && !this.getConnectedPlayers().some((p) => p.isAlive && p.layer === e.layer && Math.hypot(p.x - e.x, p.y - e.y) < 25)) this.enemies.splice(i, 1);
    }
    const explorers = this.getConnectedPlayers().filter((p) => p.isAlive && this.world.getTile(p.currentTileCoord).biome !== BiomeType.LandingPlains);
    for (const p of explorers) {
      if (p.layer !== 0 || this.enemies.filter((e) => e.nightRoamer).length >= 4 || this.enemies.some((e) => e.nightRoamer && e.layer === p.layer && Math.hypot(e.x - p.x, e.y - p.y) < 13)) continue;
      const angle = this.nestRand(Math.floor(p.x + p.y), Math.floor(this.threat.elapsedActiveTime)) * Math.PI * 2;
      for (let i = 0; i < 8; i++) {
        const x = p.x + Math.cos(angle + i * Math.PI / 4) * 8;
        const y = p.y + Math.sin(angle + i * Math.PI / 4) * 8;
        const tile = { x: Math.floor(x), y: Math.floor(y), layer: p.layer };
        if (!this.world.isInBounds(tile) || this.world.getTile(tile).biome === BiomeType.LandingPlains || this.overlapsSolid(x, y, .4, p.layer) || this.isInBuildArea(tile)) continue;
        this.spawnEnemy(this.roamerKind(tile), x, y, p.layer).nightRoamer = true;
        this.guideOnce('roamer', '야행성 개체가 나타났어요. 착륙 평원은 배회 개체가 들어오지 않아요.');
        break;
      }
    }
  }

  /** 코어 Lv2부터는 지형에 맞는 다른 종도 돌아다닌다. */
  protected roamerKind(tile: TileCoord): EnemyKind {
    if ((this.coreState?.level ?? 1) < 2) return 'charger';
    const { biome } = this.world.getTile(tile);
    const roll = this.nestRand(tile.x, tile.y + this.day);
    if (roll < 0.4) return 'charger';
    return biome === BiomeType.DeepRocks ? 'tank' : biome === BiomeType.GlowingForest ? 'spore' : 'flyer';
  }

  /** 코어에서 연결기를 타고 닿는 자리들. 코어가 맨 앞이다. */
  public get dayEvents(): readonly DayEvent[] {
    return this.nights?.events ?? [];
  }

  /** 낮 사건 하나를 코어 둘레의 빈 땅에 만든다. */
  public spawnDayEvent(kind: DayEventKind, salt = 0): DayEvent | null {
    const n = this.nights, core = this.coreCoord;
    if (!n || !core) return null;
    const cfg = DAY_EVENTS[kind];
    const roll = (i: number): number => this.nestRand(salt * 97 + i + kind.length * 31 + kind.charCodeAt(0), this.day * 13 + i);
    for (let i = 0; i < 40; i++) {
      const angle = roll(i) * Math.PI * 2, far = cfg.near + roll(i + 50) * (cfg.far - cfg.near);
      const at = { x: Math.floor(core.x + Math.cos(angle) * far), y: Math.floor(core.y + Math.sin(angle) * far), layer: 0 };
      if (!this.world.isInBounds(at) || this.world.isSolid(at)) continue;
      const event: DayEvent = { id: this.nextEntityId++, kind, x: at.x + 0.5, y: at.y + 0.5, hp: cfg.hp };
      if (kind === 'merchant') event.offers = merchantOffers((k) => roll(200 + k));
      (n.events ??= []).push(event);
      return event;
    }
    return null;
  }

  /** 낮마다 굴리고, 해가 지면 치운다. */
  protected tickDayEvents(dt: number): void {
    const n = this.nights;
    if (!n || !this.coreCoord) return;
    this.moveDodam(dt);
    if (this.isNight()) {
      if (n.events?.length) n.events = [];
      return;
    }
    if (n.eventDay !== this.day) {
      n.eventDay = this.day;
      n.events = [];
      // 첫날은 조용하다.
      if (this.day < 2) return;
      (Object.keys(DAY_EVENTS) as DayEventKind[]).forEach((kind, i) => {
        if (this.dayEvents.length >= EVENT_MAX || this.nestRand(i + 1201, this.day) >= DAY_EVENTS[kind].chance) return;
        if (this.spawnDayEvent(kind, i)) this.emitToast(kind === 'merchant' ? '상인의 우주선이 기지 근처에 추락했어요. 해가 지기 전까지 거래할 수 있어요.' : `${DAY_EVENTS[kind].name} 발견! 지도(M)에서 확인하세요.`);
      });
      // 탐험 특화: 아직 없는 사건 하나가 꼭 더 온다.
      if (this.focusRank('explore')) {
        const kinds = (Object.keys(DAY_EVENTS) as DayEventKind[]).filter((kind) => !this.dayEvents.some((e) => e.kind === kind));
        const kind = kinds[Math.floor(this.nestRand(1301, this.day) * kinds.length)];
        if (kind && this.spawnDayEvent(kind, 7)) this.emitToast(`탐험 특화: ${DAY_EVENTS[kind].name}의 신호를 잡았어요! 지도(M)에서 위치를 확인하세요.`);
      }
      return;
    }
    const alive = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === 0);
    for (const e of [...(n.events ?? [])]) {
      // 화물은 가까이 가면 지키는 놈이, 로봇은 데려가기 시작하면 덮치는 놈이 나온다.
      if (!e.woke && ((e.kind === 'cargo' && alive.some((p) => Math.hypot(p.x - e.x, p.y - e.y) <= 7)) || (e.kind === 'robot' && e.follow))) {
        e.woke = true;
        this.spawnGuards({ x: e.x, y: e.y, key: `event:${e.id}` }, 3, e.kind === 'robot' ? 4 : 1.8);
        this.emitToast(e.kind === 'cargo' ? '⚠ 화물을 지키는 놈들이 있어요!' : '⚠ 로봇 신호를 듣고 놈들이 덮쳐요!');
      }
      if (e.kind === 'bug') {
        const near = alive.map((p) => ({ p, d: Math.hypot(p.x - e.x, p.y - e.y) })).sort((a, b) => a.d - b.d)[0];
        if (near && near.d < 6 && near.d > 0.05) this.moveEvent(e, (e.x - near.p.x) / near.d, (e.y - near.p.y) / near.d, BUG_SPEED * dt);
      } else if (e.kind === 'robot' && e.follow) {
        const core = this.coreCoord;
        if (Math.hypot(core.x + 0.5 - e.x, core.y + 0.5 - e.y) < 6) { this.robotRepairs(e); continue; }
        const lead = alive.find((p) => p.id === e.follow);
        if (!lead) continue;
        const d = Math.hypot(lead.x - e.x, lead.y - e.y);
        // 순간이동처럼 멀어지면 곁으로 온다.
        if (d > 14) { e.x = lead.x; e.y = lead.y; } else if (d > 1.5) this.moveEvent(e, (lead.x - e.x) / d, (lead.y - e.y) / d, ROBOT_SPEED * dt);
      }
    }
  }

  protected moveEvent(e: { x: number; y: number }, dx: number, dy: number, step: number): void {
    const free = (x: number, y: number): boolean => !this.world.isSolid({ x: Math.floor(x), y: Math.floor(y), layer: 0 });
    if (free(e.x + dx * step, e.y)) e.x += dx * step;
    if (free(e.x, e.y + dy * step)) e.y += dy * step;
  }

  protected removeEvent(e: DayEvent): void {
    if (this.nights?.events) this.nights.events = this.nights.events.filter((other) => other.id !== e.id);
  }

  protected sideOf(coord: TileCoord): string {
    return directionLabel(Math.atan2(coord.y - this.coreCoord!.y, coord.x - this.coreCoord!.x));
  }

  protected robotRepairs(e: DayEvent): void {
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (newTile.objectHp < newTile.objectMaxHp && buildingFor(newTile.object, this.buildingMod(coord)?.kind)) this.world.setTile(coord, { ...newTile, objectHp: newTile.objectMaxHp });
    }
    if (this.coreState) this.coreState.hp = this.coreState.maxHp;
    this.removeEvent(e);
    this.emitToast('로봇이 기지의 건물을 모두 고쳐 줬어요!');
    this.addChips(1);
  }

  /** 가진 것을 가방에 넣고 넘치면 창고에 넣는다. */
  protected gift(p: PlayerState, id: ItemId, count: number, lv = 1): void {
    const left = isStockItem(id) ? count - this.addStock(id, count, lv) : count;
    if (left > 0) p.inventory.addItem(id, left, isStockItem(id) ? lv : 1);
  }

  protected useDayEvent(p: PlayerState, e: DayEvent): void {
    if (e.kind === 'merchant') return;
    if (e.kind === 'robot') {
      e.follow = p.id;
      this.emitToast('로봇이 따라와요. 코어까지 데려가 주세요.', p.id);
      return;
    }
    if (e.kind === 'cargo' && this.enemies.some((other) => other.guardAt?.key === `event:${e.id}`)) {
      this.emitToast('지키는 놈들을 먼저 쓰러뜨려야 해요.', p.id);
      return;
    }
    e.hp -= 1;
    // 씨앗과 운석은 칠 때마다 시끄러워 한 마리씩 튀어나온다.
    if ((e.kind === 'seed' || e.kind === 'meteor') && e.hp > 0) this.spawnGuards({ x: e.x, y: e.y, key: `event:${e.id}` }, 1, 2.5);
    if (e.hp > 0) return;
    this.removeEvent(e);
    const roll = this.nestRand(e.id + 1301, this.day), lv = this.levelAt(e.x, e.y);
    if (e.kind === 'seed') {
      const core = this.coreCoord!;
      this.nights!.calm = Math.atan2(e.y - core.y - 0.5, e.x - core.x - 0.5);
      this.emitToast('둥지 씨앗을 없앴어요. 오늘 밤 그 방향의 적이 줄어요.');
      return;
    }
    if (e.kind === 'meteor') {
      this.gift(p, ItemId.RareOre, this.withBackpack(p, 6), lv);
      this.gift(p, ItemId.Quartz, this.withBackpack(p, 8), lv);
      this.emitToast('운석에서 티타늄 광석 6개와 석영 8개를 캤어요.');
    } else {
      this.gift(p, ItemId.Wood, this.withBackpack(p, 60), lv);
      this.gift(p, ItemId.Stone, this.withBackpack(p, 60), lv);
      if (e.kind === 'cargo') {
        this.gift(p, ItemId.IronIngot, this.withBackpack(p, 8), lv);
        this.addChips(1);
      }
      else this.gift(p, ItemId.CopperOre, this.withBackpack(p, 8), lv);
      if (e.kind === 'cargo' && roll < 0.1) {
        const relic = this.takeRelic('hold', Math.floor(e.x), Math.floor(e.y));
        this.gift(p, relic.id, relic.count);
      }
      this.emitToast(`${DAY_EVENTS[e.kind].name}에서 자원 한 뭉치를 얻었어요.`);
    }
  }

  /** 상인과 거래한다. 값은 창고에서 먼저 낸다. */
  public trade(eventId: number, index: number, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), n = this.nights;
    const e = this.dayEvents.find((other) => other.id === eventId);
    const offer = e?.offers?.[index];
    if (!p?.isAlive || !n || !e || !offer || offer.sold || Math.hypot(e.x - p.x, e.y - p.y) > 5) return false;
    const short = offer.cost.find((c) => this.teamCount(c.id, playerId) < c.count);
    if (short) {
      this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId);
      return false;
    }
    const gain = offer.gain;
    const tech = n.tech;
    const spec = gain.kind === 'blueprint' && tech?.current ? findResearch(tech.current) : undefined;
    if (gain.kind === 'blueprint' && !spec) {
      this.emitToast('연구소에서 연구를 먼저 골라 주세요.', playerId);
      return false;
    }
    this.spend(p, offer.cost);
    if (!offer.repeat) offer.sold = true;
    if (gain.kind === 'chip') this.addChips(1);
    else if (gain.kind === 'item') this.gift(p, gain.id, gain.count);
    else if (gain.kind === 'ammo') this.gift(p, ROUND_ITEMS[gain.ammo], gain.shots);
    else if (gain.kind === 'relic') {
      const relic = this.takeRelic('hold', Math.floor(e.x), Math.floor(e.y));
      this.gift(p, relic.id, relic.count);
    } else {
      // 남은 자원의 절반을 채운다. 연구는 연구소가 이어서 마친다.
      const paid = (tech!.paid[spec!.id] ??= {});
      for (const need of spec!.cost) paid[need.id] = (paid[need.id] ?? 0) + Math.ceil((need.count - (paid[need.id] ?? 0)) / 2);
    }
    this.emitToast(`상인에게서 ${offer.name}을(를) 샀어요.`, playerId);
    return true;
  }
}
