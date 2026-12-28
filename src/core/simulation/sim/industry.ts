import { NO_BOOK, bookKey, perkOf } from '../skillBook';
import { CAT_XP } from '../skillCats';
import { ABILITY_FX } from '../abilities';
import { RESEARCH_EFFECT } from '../research';
import { OUTPOST, type Outpost } from '../outposts';
import { AMMO, AMMO_FACTORY, roundCount, levelScale, ASSEMBLY, PLATE_ASSEMBLY, SMELTING } from '../build';
import { FOCUS_FX } from '../focus';
import { isRich, RICH } from '../riches';
import { automaticOre, COAL_FUEL_MULT, GATHER_REACH, GATHER_SOURCES, MINER_SECONDS, VEIN_ORES, type MinerState } from '../industry';
import {
  BUFF_TOASTS,
  CROPS,
  FARM,
  HARVEST_YIELD,
  POT_FULLNESS,
  POT_SERVINGS,
  REST_CALM_SECONDS,
  REST_REGEN_PER_SECOND,
  SATIETY,
  SOUP_CALM_SECONDS,
  SOUP_REGEN_PER_SECOND,
  TRAY_SPEED,
  PLOT, MEAL_FX, isPlot,
} from '../farming';
import { foodFor } from '../../combat/forge';
import { BALANCE } from '../../config/balance';
import { getAssemblerRecipe } from '../../items/craftingSystem';
import { Inventory } from '../../items/inventory';
import { ItemId, getItemDefinition } from '../../items/itemTypes';
import { getTechDefinition, type TechId } from '../../items/researchCatalog';
import { offsetTile, tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { createTileWithObject } from '../../world/worldGenerator';
import { PlayerState, type PlayerInputState } from '../playerState';
import { CARD_FX } from '../dawnCards';
import { CHEST_INVENTORY_SLOTS } from './shared';
import { SimTurrets } from './turrets';

/** 채굴기·채집기·텃밭·용광로·조립기·탄약 공장. */
export abstract class SimIndustry extends SimTurrets {
  protected usePlanter(p: PlayerState, coord: TileCoord): void {
    const key = tileKey(coord);
    const planter = this.planters.get(key) ?? { coord: { ...coord }, crop: ItemId.None, progress: 0 };
    const growing = CROPS[planter.crop];
    const object = this.world.getTile(coord).object;
    if (this.nights && isPlot(object)) {
      const held = p.inventory.getSlot(p.selectedHotbarSlot);
      if (held.id === ItemId.Fiber && this.hasUnlock('farm', PLOT.RICH_AT, p.id)) {
        if (planter.rich) { this.emitToast(`거름이 아직 남았어요 (${planter.rich}번).`, p.id); return; }
        if (held.count < PLOT.RICH_FIBER) { this.emitToast(`거름에는 풀 ${PLOT.RICH_FIBER}개가 필요해요.`, p.id); return; }
        p.inventory.removeAt(p.selectedHotbarSlot, PLOT.RICH_FIBER);
        this.planters.set(key, { ...planter, rich: PLOT.RICH_HARVESTS });
        this.emitToast(`거름을 줬어요. ${PLOT.RICH_HARVESTS}번 더 많이 거둬요.`, p.id);
        return;
      }
      if (object === TileObjectType.MushroomBed) { this.emitToast(`버섯 ${Math.floor(planter.progress * 100)}% 자랐어요.`, p.id); return; }
      // 우클릭하면 곡물 → 버섯 → (약초를 배웠으면) 약초로 바꾼다.
      const crops = [ItemId.GrainSeed, ItemId.Spore, ...(this.hasUnlock('farm', PLOT.HERB_AT, p.id) ? [ItemId.Herb] : [])];
      const next = crops[(crops.indexOf(planter.crop) + 1) % crops.length]!;
      this.planters.set(key, { coord: { ...coord }, crop: next, progress: 0, by: p.name, ...(planter.rich ? { rich: planter.rich } : {}) });
      // 처음 심을 때만 오른다. 거듭 바꿔서는 오르지 않는다.
      if (!planter.by) this.train(p, 'farm', CAT_XP.PLANT);
      this.emitToast(`이제 ${CROPS[next]!.name}을(를) 키워요.`, p.id);
      return;
    }
    if (growing) {
      if (planter.progress < 1) {
        const rest = growing.dayOnly && this.isNight() ? ' · 낮에만 자라요' : '';
        this.emitToast(`${growing.name} ${Math.floor(planter.progress * 100)}% 자랐어요${rest}`, p.id);
        return;
      }
      // 수확물과 씨앗이 모두 들어갈 때만 거둔다.
      const slots = p.inventory.getSlotsSnapshot().map((slot) => ({ ...slot }));
      if (p.inventory.addItem(growing.yield, HARVEST_YIELD) > 0 || p.inventory.addItem(planter.crop, 1) > 0) {
        p.inventory.replaceAllSlots(slots);
        this.emitToast('가방이 가득 차 거둘 수 없어요.', p.id);
        return;
      }
      this.train(p, 'farm', CAT_XP.HARVEST);
      this.emitToast(`${growing.name} 수확! ${HARVEST_YIELD}개와 씨앗 1개`, p.id);
      planter.crop = ItemId.None; planter.progress = 0;
      return;
    }
    const held = p.inventory.getSlot(p.selectedHotbarSlot);
    const crop = CROPS[held.id];
    if (!crop) { this.emitToast('곡물 씨앗이나 버섯 포자를 손에 들고 심으세요.', p.id); return; }
    planter.crop = held.id; planter.progress = 0; planter.by = p.name;
    this.train(p, 'farm', CAT_XP.PLANT);
    p.inventory.removeAt(p.selectedHotbarSlot, 1);
    this.planters.set(key, planter);
    this.emitToast(`${crop.name}을(를) 심었어요.`, p.id);
  }

  /** 채굴기에 붙어 있거나 파이프로 이어진 상자들. */
  public minerChests(coord: TileCoord): Inventory[] {
    const out: Inventory[] = [];
    const seen = new Set([tileKey(coord)]);
    const queue = [coord];
    for (let i = 0; i < queue.length && i < 256; i++) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const next = offsetTile(queue[i]!, dx, dy);
        const key = tileKey(next);
        if (seen.has(key)) continue;
        seen.add(key);
        const object = this.world.getTile(next).object;
        if (object === TileObjectType.Pipe) queue.push(next);
        else if (object === TileObjectType.Chest) {
          let chest = this.chests.get(key);
          if (!chest) this.chests.set(key, chest = new Inventory(CHEST_INVENTORY_SLOTS));
          out.push(chest);
        }
      }
    }
    return out;
  }

  /** 넣을 곳이 가득 차 멈춘 채굴기·채집기. */
  public minerFull(miner: MinerState): boolean {
    const ore = automaticOre(miner.vein);
    const ores = miner.vein === TileObjectType.None ? this.gatherSources(miner.coord) : ore === undefined ? [] : [ore];
    const post = this.outpostAt(miner.coord);
    const full = (id: ItemId) => (post && !post.link ? (post.store[id] ?? 0) >= OUTPOST.STORE_MAX : (this.stock.get(id) ?? 0) >= this.stockCap);
    return ores.length > 0 && ores.every(full);
  }

  protected veinBeside(at: TileCoord, want?: TileObjectType): TileObjectType | undefined {
    let found: TileObjectType | undefined;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const object = this.world.getTile({ x: at.x + dx, y: at.y + dy, layer: at.layer }).object;
      if (automaticOre(object) === undefined || (want !== undefined && object !== want)) continue;
      // 보통 광맥과 함께 닿으면 풍부한 쪽에 붙는다.
      if (found === undefined || isRich(object)) found = object;
    }
    return found;
  }

  protected tickMiners(dt: number): void {
    if (!this.coreCoord) return;
    // 본진 창고가 가득 차 전송하지 못한 것은 빈자리가 생기면 마저 보낸다.
    for (const post of this.outposts) if (post.link) for (const [key, count] of Object.entries(post.store)) {
      const id = Number(key) as ItemId;
      if (count) post.store[id] = count - this.addStock(id, count);
    }
    if (!this.miners.size) return;
    const hubs = this.connectorHubs();
    const put = (id: ItemId, count: number, post?: Outpost): number => {
      if (!post || post.link) return this.addStock(id, count, 1);
      const have = post.store[id] ?? 0;
      const added = Math.max(0, Math.min(count, OUTPOST.STORE_MAX - have));
      post.store[id] = have + added;
      return added;
    };
    for (const miner of this.miners.values()) {
      if (!this.isLinked(miner.coord, hubs)) continue;
      const post = this.outpostAt(miner.coord);
      const ore = automaticOre(miner.vein);
      if (ore !== undefined && miner.stored > 0) miner.stored -= put(ore, miner.stored, post);
      const ores = miner.vein === TileObjectType.None ? this.gatherSources(miner.coord)
        : ore !== undefined && this.veinBeside(miner.coord, miner.vein) !== undefined ? [ore] : [];
      if (!ores.some((id) => post && !post.link ? (post.store[id] ?? 0) < OUTPOST.STORE_MAX : (this.stock.get(id) ?? 0) < this.stockCap)) continue;
      miner.progress += dt * (isRich(miner.vein) ? RICH.YIELD : 1) * levelScale(this.buildingMod(miner.coord)?.level) * (this.researched('better_miner') ? RESEARCH_EFFECT.MINER : 1) * (this.focusRank('industry') ? FOCUS_FX.MINER : 1) * this.outpostYield(miner.coord) / MINER_SECONDS;
      if (miner.progress < 1) continue;
      miner.progress -= 1;
      for (const id of ores) put(id, 1, post);
    }
  }

  /** 채집기가 닿는 곳에서 모을 수 있는 것. */
  protected gatherSources(at: TileCoord): ItemId[] {
    const near = new Set<TileObjectType>();
    for (let dy = -GATHER_REACH; dy <= GATHER_REACH; dy++) for (let dx = -GATHER_REACH; dx <= GATHER_REACH; dx++) near.add(this.world.getTile({ x: at.x + dx, y: at.y + dy, layer: at.layer }).object);
    return GATHER_SOURCES.filter((source) => source.objects.some((object) => near.has(object))).map((source) => source.id);
  }

  protected useMiner(p: PlayerState, coord: TileCoord): void {
    const miner = this.miners.get(tileKey(coord));
    const ore = miner ? VEIN_ORES[miner.vein] : undefined;
    this.tryRelinkPowerNode(coord, p);
    if (miner?.vein === TileObjectType.None) {
      const names = this.gatherSources(coord).map((id) => getItemDefinition(id).displayName).join('·');
      this.emitToast(!this.isLinked(coord) ? '연결기가 닿지 않아 멈춰 있어요.' : names ? `채집기 · ${names}을(를) 모으는 중` : '곁에 나무나 바위가 없어 쉬고 있어요.', p.id);
      return;
    }
    if (!miner || ore === undefined) return;
    const name = getItemDefinition(ore).displayName;
    const post = this.outpostAt(coord);
    const stored = post && !post.link ? post.store[ore] : this.stock.get(ore);
    this.emitToast(!this.isLinked(coord) ? '연결기가 닿지 않아 멈춰 있어요.' : automaticOre(miner.vein) === undefined ? '이 광물은 직접 캐야 해요.' : `${isRich(miner.vein) ? '풍부한 ' : ''}${name} 채굴기 · ${post && !post.link ? '전초기지' : '팀 창고'}에 ${stored ?? 0}개`, p.id);
return;
  }

  protected tickPlanters(dt: number, night: boolean): void {
    for (const [key, planter] of this.planters) {
      const crop = CROPS[planter.crop];
      if (!crop) continue;
      const tray = this.world.getTile(planter.coord).object === TileObjectType.GrowTray;
      if (tray) {
        if (this.power.satisfactionOf(key) <= 0 || (night && crop.dayOnly && !this.hasGrowLight(planter.coord))) continue;
      } else if ((night && crop.dayOnly) || (this.nights && !this.isLinked(planter.coord))) continue;
      const farming = planter.by ? this.nights?.books?.[bookKey(planter.by)] ?? NO_BOOK : NO_BOOK;
      const object = this.world.getTile(planter.coord).object, bed = object === TileObjectType.MushroomBed;
      planter.progress = Math.min(1, planter.progress + (dt * (tray ? TRAY_SPEED : bed ? PLOT.BED_SPEED : 1) * (1 + perkOf(farming, 'farm', 0))) / crop.seconds);
      // 다 자라면 창고에 넣고 다시 자란다. 창고가 가득하면 기다린다.
      // 약초는 귀해서 절반만 나온다.
      const most = FARM.YIELD * (1 + perkOf(farming, 'farm', 1)) * (bed ? PLOT.BED_YIELD : object === TileObjectType.BigGarden ? PLOT.BIG_YIELD : 1)
        * (planter.rich ? PLOT.RICH_YIELD : 1) * (planter.crop === ItemId.Herb ? PLOT.HERB_SHARE : 1);
      if (this.nights && !tray && planter.progress >= 1 && this.addStock(crop.yield, Math.floor(most) + (this.nestRand(++this.gatherRolls + 5179, this.day) < most % 1 ? 1 : 0)) > 0) {
        planter.progress = 0;
        if (planter.rich) planter.rich--;
        const farmer = this.getConnectedPlayers().find((o) => o.name === planter.by);
        if (farmer) this.train(farmer, 'farm', CAT_XP.HARVEST);
      }
    }
  }

  /** 자리를 비운 시간만큼 전력·조명이 유지된 재배판을 1회분까지 키운다. 다 자란 칸 수를 돌려준다. */
  public settleCrops(seconds: number): number {
    let ripened = 0;
    const sources = [...(this.coreCoord ? [tileKey(this.coreCoord)] : []), ...this.geothermalGenerators.keys()];
    for (const [key, planter] of this.planters) {
      const crop = CROPS[planter.crop];
      if (!crop || planter.progress >= 1 || this.world.getTile(planter.coord).object !== TileObjectType.GrowTray) continue;
      if (!sources.some((source) => this.power.isConnected(source, key)) || (crop.dayOnly && !this.hasGrowLight(planter.coord))) continue;
      planter.progress = Math.min(1, planter.progress + (seconds * TRAY_SPEED) / crop.seconds);
      if (planter.progress >= 1) ripened++;
    }
    return ripened;
  }

  /** 발광수나 전력이 들어온 전기 조명이 곁에 있으면 밤에도 곡물이 자란다. */
  public hasGrowLight(coord: TileCoord): boolean {
    for (const [key, lamp] of this.electricLamps) {
      if (lamp.layer === coord.layer && this.power.satisfactionOf(key) > 0 && Math.hypot(lamp.x - coord.x, lamp.y - coord.y) <= BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS * (this.hasCard('dim') ? CARD_FX.DIM_LIGHT : 1)) return true;
    }
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      if (this.world.getTile({ x: coord.x + dx, y: coord.y + dy, layer: coord.layer }).object === TileObjectType.GlowTree) return true;
    }
    return false;
  }

  protected usePot(p: PlayerState, coord: TileCoord): void {
    const key = tileKey(coord);
    const pot = this.pots.get(key) ?? { coord: { ...coord }, eaters: [] };
    if (pot.eaters.includes(p.id)) { this.emitToast('이 냄비에서는 이미 먹었어요.', p.id); return; }
    pot.eaters.push(p.id);
    this.pots.set(key, pot);
    p.hp = Math.min(p.maxHp, p.hp + POT_FULLNESS);
    p.foodBuff = 'pot'; p.foodBuffTimer = SATIETY.BUFF_SECONDS;
    this.emitToast(`든든해요! ${BUFF_TOASTS.pot} (${pot.eaters.length}/${POT_SERVINGS}그릇)`, p.id);
    if (pot.eaters.length < POT_SERVINGS) return;
    const tile = this.world.getTile(coord);
    this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.None));
    this.pots.delete(key);
  }

  protected tickFood(p: PlayerState, dt: number, input: PlayerInputState | undefined): void {
    if (!p.isAlive) { p.eatTimer = 0; return; }
    p.calmSeconds += dt;
    p.heartCooldown = Math.max(0, p.heartCooldown - dt);
    p.recallCooldown = Math.max(0, p.recallCooldown - dt);
    if (p.calmSeconds >= REST_CALM_SECONDS) p.hp = Math.min(p.maxHp, p.hp + (REST_REGEN_PER_SECOND + this.wornStats(p).rest) * (this.nightMeal('mushroom') ? FARM.REST : 1) * (1 + ABILITY_FX.STA_REST * this.ability('sta', p.id)) * dt);
    if ((p.foodBuff === 'soup' || p.foodBuff === 'feast') && p.calmSeconds >= SOUP_CALM_SECONDS) p.hp = Math.min(p.maxHp, p.hp + SOUP_REGEN_PER_SECOND * dt);
    if (p.foodBuffTimer > 0) {
      p.foodBuffTimer = Math.max(0, p.foodBuffTimer - dt);
      if (p.foodBuffTimer === 0) p.foodBuff = null;
    }
    if (p.eatTimer <= 0) return;
    // 손에 든 것을 바꾸면 먹기를 그만둔다.
    if (p.inventory.getSlot(p.selectedHotbarSlot).id !== p.eatItem || input?.dashPressed) { p.eatTimer = 0; return; }
    p.eatTimer = Math.max(0, p.eatTimer - dt);
    const food = foodFor(p.inventory.getSlot(p.selectedHotbarSlot));
    if (p.eatTimer > 0 || !food) return;
    const shared = p.eatItem === ItemId.TeamPot;
    p.inventory.removeAt(p.selectedHotbarSlot, 1);
    p.hp = Math.min(p.maxHp, p.hp + food.fullness);
    if (shared) for (const o of this.getConnectedPlayers()) {
      if (o.id === p.id || !o.isAlive || o.layer !== p.layer || Math.hypot(o.x - p.x, o.y - p.y) > MEAL_FX.SHARE_RADIUS) continue;
      o.hp = Math.min(o.maxHp, o.hp + food.fullness);
      if (food.buff) { o.foodBuff = food.buff; o.foodBuffTimer = food.seconds; }
      this.emitToast(`${p.name}의 팀 냄비를 함께 먹었어요!`, o.id);
    }
    if (food.buff) { p.foodBuff = food.buff; p.foodBuffTimer = food.seconds; }
    this.emitToast(food.buff ? `든든해요! ${BUFF_TOASTS[food.buff].replace('5분', `${Math.round(food.seconds / 60)}분`)}` : `냠! 체력이 ${food.fullness} 회복됐어요.`, p.id);
  }

  public trySetAssemblerRecipe(recipeId: string | null, playerId = this.localPlayerId): boolean {
    const a = this.getOpenAssemblerState(playerId);
    if (!a) return false;
    if (recipeId === null) {
      a.recipeId = null;
      a.progress = 0;
      a.status = 'idle';
      this.emitToast('조립기 생산을 중지했습니다.', playerId);
      return true;
    }
    const spec = getAssemblerRecipe(recipeId);
    if (!spec) return false;
    if (spec.requiredTech && !this.unlockedTechs.has(spec.requiredTech)) {
      const tech = getTechDefinition(spec.requiredTech);
      this.emitToast(`연구 필요: ${tech?.displayName ?? spec.requiredTech}`, playerId);
      return false;
    }
    if (a.recipeId !== recipeId) {
      a.recipeId = recipeId;
      a.progress = 0;
      a.craftSeconds = spec.craftSeconds;
      a.status = 'waiting_input';
    }
    this.emitToast(`조립기 레시피 설정: ${spec.displayName} ×${spec.outputCount}`, playerId);
    return true;
  }

  public tryCollectAssemblerOutput(playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    const a = this.getOpenAssemblerState(playerId);
    if (!p || !a || a.outputId === ItemId.None || a.outputCount <= 0) {
      return 0;
    }
    const left = p.inventory.addItem(a.outputId, a.outputCount);
    const taken = a.outputCount - left;
    if (taken > 0) {
      this.emitToast(`${getItemDefinition(a.outputId).displayName} ×${taken} 수령!`, playerId);
    }
    a.outputCount = left;
    if (a.outputCount <= 0) {
      a.outputId = ItemId.None;
    }
    return taken;
  }

  public tryUnlockTech(techId: TechId, playerId = this.localPlayerId): { ok: boolean; reason?: string } {
    const p = this.players.get(playerId);
    if (!p) return { ok: false, reason: 'no_player' };
    const tech = getTechDefinition(techId);
    if (!tech) return { ok: false, reason: 'unknown_tech' };
    if (this.unlockedTechs.has(techId)) {
      return { ok: false, reason: 'already_unlocked' };
    }
    let stationCoord: TileCoord | null = this.getOpenResearchCoord(playerId);
    if (!stationCoord) {
      for (const rc of this.researchStations.values()) {
        if (rc.layer !== p.layer) continue;
        if (Math.hypot(rc.x + 0.5 - p.x, rc.y + 0.5 - p.y) <= 4.0) {
          stationCoord = rc;
          break;
        }
      }
    }
    if (!stationCoord) {
      this.emitToast('연구대 근처에서만 연구할 수 있습니다.', playerId);
      return { ok: false, reason: 'no_station' };
    }
    if (!this.isResearchStationPowered(stationCoord)) {
      this.emitToast('⚡ 연구대에 전력이 공급되어야 연구할 수 있습니다 (25W).', playerId);
      return { ok: false, reason: 'no_power' };
    }
    for (const c of tech.cost) {
      if (this.teamCount(c.id, playerId) < c.count) {
        this.emitToast('연구 재료가 부족합니다.', playerId);
        return { ok: false, reason: 'missing_ingredients' };
      }
    }
    this.spend(p, tech.cost);
    this.unlockedTechs.add(techId);
    this.recentResearch.set(tileKey(stationCoord), 20);
    this.threat.addActivity(2.0);
    this.emitToast(`🔬 연구 완료: ${tech.displayName} 해금!`);
    return { ok: true };
  }

  protected getAdjacentChests(coord: TileCoord, radius: number): Inventory[] {
    const out: Inventory[] = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const chest = this.chests.get(tileKey(offsetTile(coord, dx, dy)));
        if (chest) out.push(chest);
      }
    }
    return out;
  }

  /** 용광로 연료. 석탄 한 개는 목재의 세 배를 제련한다. */
  public tryLoadFurnaceFuel(count = 1, playerId = this.localPlayerId, coal = false): boolean {
    const p = this.players.get(playerId);
    const f = this.getOpenFurnaceState(playerId);
    if (!Number.isInteger(count) || count <= 0) return false;
    const name = coal ? '석탄' : '목재';
    if (!p || !f || !this.takeMaterial(p, coal ? ItemId.Coal : ItemId.Wood, count)) {
      this.emitToast(`연료로 넣을 ${name}${coal ? '이' : '가'} 부족합니다.`, playerId);
      return false;
    }
    const smelts = count * BALANCE.FURNACE_WOOD_FUEL_SMELTS * (coal ? COAL_FUEL_MULT : 1);
    f.fuel += smelts;
    this.emitToast(`용광로에 ${name} 투입 (+${smelts}회 제련)`, playerId);
    return true;
  }

  public tryLoadFurnaceOre(oreId: ItemId, count = 1, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const f = this.getOpenFurnaceState(playerId);
    if (!p || !f || !Number.isInteger(count)) return false;
    if (oreId !== ItemId.IronOre && oreId !== ItemId.RareOre) return false;
    const expectedOut =
      oreId === ItemId.IronOre
          ? ItemId.IronIngot
          : ItemId.RareIngot;
    if (
      (f.inputOre !== ItemId.None && f.inputOre !== oreId && f.inputCount > 0) ||
      (f.outputIngot !== ItemId.None && f.outputIngot !== expectedOut && f.outputCount > 0)
    ) {
      this.emitToast('다른 광석을 제련하려면 먼저 기존 광석/주괴를 회수하세요.', playerId);
      return false;
    }
    const available = Math.min(count, this.teamCount(oreId, playerId));
    if (available <= 0) {
      this.emitToast(`${getItemDefinition(oreId).displayName}이 부족합니다.`, playerId);
      return false;
    }
    this.takeMaterial(p, oreId, available);
    f.inputOre = oreId;
    f.inputCount += available;
    return true;
  }

  public tryCollectFurnaceOutput(playerId = this.localPlayerId): number {
    const p = this.players.get(playerId);
    const f = this.getOpenFurnaceState(playerId);
    if (!p || !f || f.outputIngot === ItemId.None || f.outputCount <= 0) {
      return 0;
    }
    const left = p.inventory.addItem(f.outputIngot, f.outputCount);
    const taken = f.outputCount - left;
    if (taken > 0) {
      this.emitToast(`${getItemDefinition(f.outputIngot).displayName} ×${taken} 수령!`, playerId);
    }
    f.outputCount = left;
    if (f.outputCount <= 0) {
      f.outputIngot = ItemId.None;
    }
    return taken;
  }

  /** 생산 특화 3단계: 용광로와 조립기의 빠르기. */
  protected get factoryPace(): number { return this.focusRank('industry') > 2 ? FOCUS_FX.FACTORY : 1; }

  /** 산물이 가장 적게 쌓인 것부터 굽는다. */
  protected tickAutoFurnaces(dt: number): void {
    const hubs = this.connectorHubs();
    const count = (id: ItemId): number => this.stock.get(id) ?? 0;
    for (const [key, f] of this.furnaces) {
      const next = SMELTING.RECIPES.filter(([ore, made]) => count(ore) > 0 && count(made) < this.stockCap).sort((a, b) => count(a[1]) - count(b[1]))[0];
      if (!next || !this.isLinked(f.coord, hubs)) { this.workSeconds.delete(key); continue; }
      const time = (this.workSeconds.get(key) ?? 0) + dt * levelScale(this.buildingMod(f.coord)?.level) * this.factoryPace;
      if (time < SMELTING.SECONDS) { this.workSeconds.set(key, time); continue; }
      this.workSeconds.set(key, 0);
      const [lot] = this.stock.take(next[0], 1);
      this.addStock(next[1], 1, lot?.[1]);
    }
  }

  protected tickAutoAssemblers(dt: number): void {
    const hubs = this.connectorHubs();
    const count = (id: ItemId): number => this.stock.get(id) ?? 0;
    let supply: Map<string, { at: TileCoord; hubs: ReturnType<SimIndustry['ammoHubs']> }> | undefined;
    for (const [key, a] of this.assemblers) {
      const mod = this.buildingMod(a.coord);
      if (mod?.kind === 'magazine') continue;
      if (mod?.kind === 'ammo') {
        supply ??= new Map(this.ammoDepots().map((at) => [this.ammoArea(at), { at, hubs: this.ammoHubs(at) }]));
        const depot = supply.get(this.ammoArea(a.coord));
        const magazine = depot && this.buildingMod(depot.at);
        const room = AMMO.CAP - roundCount(magazine);
        if (!depot || !magazine || a.coord.layer !== depot.at.layer || !depot.hubs.length || !this.isLinked(a.coord, depot.hubs)
          || !this.isLinked(depot.at, depot.hubs) || room <= 0 || count(AMMO_FACTORY.MATERIAL) < 1) {
          this.workSeconds.delete(key);
          continue;
        }
        const time = (this.workSeconds.get(key) ?? 0) + dt * levelScale(mod.level);
        if (time < AMMO_FACTORY.SECONDS) { this.workSeconds.set(key, time); continue; }
        this.workSeconds.set(key, time - AMMO_FACTORY.SECONDS);
        this.stock.take(AMMO_FACTORY.MATERIAL, 1);
        (magazine.rounds ??= {}).basic = (magazine.rounds.basic ?? 0) + Math.min(room, AMMO_FACTORY.SHOTS);
        continue;
      }
      const outputs = [{ id: ItemId.MechanicalPart, parts: ASSEMBLY.PARTS as readonly { id: ItemId; count: number }[] },
        ...(this.era >= PLATE_ASSEMBLY.ERA ? [{ id: ItemId.AlloyPlate, parts: PLATE_ASSEMBLY.PARTS }] : [])];
      const next = outputs.filter((o) => count(o.id) < this.stockCap && o.parts.every((part) => count(part.id) >= part.count))
        .sort((x, y) => count(x.id) - count(y.id))[0];
      if (!next || !this.isLinked(a.coord, hubs)) { this.workSeconds.delete(key); continue; }
      const time = (this.workSeconds.get(key) ?? 0) + dt * levelScale(mod?.level) * this.factoryPace;
      if (time < ASSEMBLY.SECONDS) { this.workSeconds.set(key, time); continue; }
      this.workSeconds.set(key, 0);
      // 넣은 재료 가운데 가장 낮은 레벨을 따른다.
      const lots = next.parts.flatMap((part) => this.stock.take(part.id, part.count));
      this.addStock(next.id, 1, Math.min(...lots.map((l) => l[1])));
    }
  }

  protected tickFurnaces(dt: number): void {
    this.tickAutoFurnaces(dt);
return;
  }

  protected tickAssemblers(dt: number): void {
    this.tickAutoAssemblers(dt);
return;
  }
}
