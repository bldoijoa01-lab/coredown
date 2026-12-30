import type { WorkOrder } from '../nightRaids';
import { isStockItem } from '../build';
import {
  FLOORS,
  floorName,
  type Floor,
  CAVE_BURROWERS,
  CAVE_NOISE_LIMIT,
  ELEVATOR_COST,
  ELEVATOR_TIER,
  OLD_CHEST_LOOT,
  OLD_CHEST_OFFSET,
  caveTiles,
} from '../underground';
import { MINER_STORE_MAX } from '../industry';
import { SURFACE_TOP } from '../../items/materialLevel';
import { type OnHit } from '../../combat/weaponCatalog';
import { BALANCE } from '../../config/balance';
import { Inventory } from '../../items/inventory';
import { getItemDefinition } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { ANIMALS, WILD } from '../wildlife';
import { PET, TAMABLE, petFood, petFoodName, petKey, type PetEntity, type PetRecord } from '../pets';
import { BOSS, withParticle } from '../bosses';
import { GATHER_FX, STAT_XP } from '../skills';
import { unlockName } from '../skillBook';
import { createTileWithObject } from '../../world/worldGenerator';
import type { EnemyEntity, WildKind } from '../entities';
import { PlayerState } from '../playerState';
import { CHEST_INVENTORY_SLOTS, isPlayerBuiltStructure, RARE_MATERIALS, toward, layerTop } from './shared';
import { SimOutposts } from './outposts';

/** 지하의 층과 갱도, 주인, 길들인 동물. */
export abstract class SimUnderground extends SimOutposts {
  // 뒤 묶음이 채우는 것
  protected abstract applyOnHit(p: PlayerState | undefined, e: EnemyEntity, onHit: OnHit): void;
  public abstract making(playerId?: string): WorkOrder | null;

  /** 대습격을 두 번 이기면 기지 근처에 고장 난 승강기가 나타난다. 자리가 막히면 빌 때까지 기다린다. */
  protected ensureElevator(): void {
    if (!this.elevator) {
      if (!this.coreCoord || (this.nights?.tier ?? 0) < ELEVATOR_TIER) return;
      const spot = this.findElevatorSpot(this.coreCoord);
      if (!spot) return;
      this.elevator = { ...spot, open: false };
      this.emitToast('함선 AI · 기지 근처에서 고장 난 승강기를 찾았어요! 철 주괴와 기계 부품을 모아 우클릭해 고치세요.');
    }
    const coord = { x: this.elevator.x, y: this.elevator.y, layer: 0 };
    const tile = this.world.getTile(coord);
    if (!this.elevator.open && tile.object === TileObjectType.None) this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.ElevatorBroken));
  }

  /** 코어에서 가까운 빈 땅 가운데, 내려설 자리까지 비어 있는 곳. */
  protected findElevatorSpot(core: TileCoord): { x: number; y: number } | null {
    for (let r = 6; r <= 20; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const clear = [[0, 0], [0, 1], [-1, 1], [1, 1]].every(([ox, oy]) => {
          const at = { x: core.x + dx + ox!, y: core.y + dy + oy!, layer: 0 };
          return this.world.getTile(at).object === TileObjectType.None && !this.overlapsSolid(at.x + 0.5, at.y + 0.5, 0.4, 0);
        });
        if (clear) return { x: core.x + dx, y: core.y + dy };
      }
    }
    return null;
  }

  protected repairElevator(p: PlayerState, coord: TileCoord): void {
    if (coord.layer !== 0) return;
    const elevator = this.elevator ?? (this.elevator = { x: coord.x, y: coord.y, open: false });
    if (elevator.x !== coord.x || elevator.y !== coord.y || elevator.open) return;
    if (!this.contributeToModule(p, '승강기', ELEVATOR_COST, this.elevatorContributions)) return;
    elevator.open = true;
    const tile = this.world.getTile(coord);
    this.world.setTile(coord, createTileWithObject(tile.ground, tile.biome, TileObjectType.Elevator));
    for (const t of caveTiles(elevator, this.world.seed)) this.world.setTile({ x: t.x, y: t.y, layer: -1 }, createTileWithObject(t.ground, t.biome, t.object));
    const chest = new Inventory(CHEST_INVENTORY_SLOTS);
    for (const { id, count } of OLD_CHEST_LOOT) chest.addItem(id, count, isStockItem(id) ? SURFACE_TOP - 1 : 1);
    const relic = this.takeRelic('old_chest', elevator.x, elevator.y);
    chest.addItem(relic.id, relic.count);
    this.chests.set(tileKey({ x: elevator.x + OLD_CHEST_OFFSET.x, y: elevator.y + OLD_CHEST_OFFSET.y, layer: -1 }), chest);
    // 도관: 지상 전력망이 닿으면 지하까지 흐른다.
    this.addPowerNodeFor(coord, 'relay', 0);
    this.addPowerNodeFor({ ...coord, layer: -1 }, 'relay', 0);
    this.power.addLink(tileKey(coord), tileKey({ ...coord, layer: -1 }), 'iron', false, true);
    this.power.autoLink(tileKey(coord));
    this.emitToast(`함선 AI · 승강기가 움직여요! 우클릭해 내려가세요. 지하는 어둡고 ${'위험해요'}.`);
    for (const listener of this.milestoneListeners) listener();
  }

  protected rideElevator(p: PlayerState): void {
    const elevator = this.elevator;
    if (!elevator?.open) return;
    const layer = p.layer < 0 ? 0 : -1;
    const spot = ([[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1]] as const)
      .find(([dx, dy]) => !this.overlapsSolid(elevator.x + dx + 0.5, elevator.y + dy + 0.5, p.radius, layer));
    if (!spot) { this.emitToast('승강기 앞이 막혀 있어요.', p.id); return; }
    p.layer = layer;
    p.moveEpoch++;
    p.x = elevator.x + spot[0] + 0.5; p.y = elevator.y + spot[1] + 0.5;
    this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.emitToast(layer < 0 ? '지하로 내려왔어요.' : '지상으로 올라왔어요.', p.id);
  }

  /** 그 층으로 내려가는 갱도의 자리. 위아래 층의 좌표는 같다. */
  public shaftOf(floor: Floor): { x: number; y: number } | null {
    if (!this.elevator?.open) return null;
    const at = { x: this.elevator.x, y: this.elevator.y };
    for (const f of FLOORS) { at.x += f.at.SHAFT.x; at.y += f.at.SHAFT.y; if (f === floor) break; }
    return at;
  }
  /** 깊은 갱도(지하 2층)와 얼음 갱도(지하 3층)의 자리. */
  public shaftAt(): { x: number; y: number } | null { return this.shaftOf(FLOORS[0]!); }
  public iceShaftAt(): { x: number; y: number } | null { return this.shaftOf(FLOORS[1]!); }

  /** 그 갱도가 어느 층의 것인지. up이면 그 층에서 올라가는 쪽이다. */
  public shaftFloor(at: TileCoord): { floor: Floor; up: boolean } | null {
    const down = FLOORS.find((f) => f.at.LAYER === at.layer - 1), up = FLOORS.find((f) => f.at.LAYER === at.layer);
    const shaft = down && this.shaftOf(down);
    if (down && shaft && shaft.x === at.x && shaft.y === at.y) return { floor: down, up: false };
    return up ? { floor: up, up: true } : null;
  }

  /** 앞 층이 열린 월드에 갱도를 한 번 만든다. 사람이나 지은 것이 있으면 비킬 때까지 기다린다. */
  protected ensureShafts(): void {
    FLOORS.forEach((f, i) => {
      const shaft = this.shaftOf(f), layer = f.at.LAYER + 1;
      if (!shaft || this.guideFlags.has(f.flag) || (i > 0 && !this.elevator![FLOORS[i - 1]!.open])) return;
      const spots = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: shaft.x + dx, y: shaft.y + dy, layer })));
      if (spots.some((at) => isPlayerBuiltStructure(this.world.getTile(at).object)) || this.getConnectedPlayers().some((p) => p.layer === layer && Math.hypot(p.x - shaft.x - 0.5, p.y - shaft.y - 0.5) < 3)) return;
      this.guideFlags.add(f.flag);
      for (const at of spots) {
        const tile = this.world.getTile(at);
        this.world.setTile(at, createTileWithObject(tile.ground, tile.biome, at.x === shaft.x && at.y === shaft.y ? TileObjectType.DeepShaft : TileObjectType.None));
      }
    });
  }

  /** 그 갱도가 닫혀 있으면 아직 못 여는 까닭. 열려 있거나 열 수 있으면 null. */
  public shaftLock(at: TileCoord, playerId = this.localPlayerId): string | null {
    const e = this.elevator, way = this.shaftFloor(at);
    if (!e || !way || way.up || e[way.floor.open]) return null;
    const { floor } = way, above = FLOORS[FLOORS.indexOf(floor) - 1];
    if (above && e[above.slain] === undefined) return `${floor.sealed} ${withParticle(above.boss, '을', '를')} 한 번 쓰러뜨려야 열려요.`;
    return this.canOpenFloor(floor, playerId) ? null : `${floor.weak} 채집·근접전·원거리 가운데 하나가 ${floor.at.OPEN_AT}인 사람이 길을 열 수 있어요.`;
  }
  /** 갱도를 열 만큼 자란 사람인가. */
  public canOpenFloor(floor: Floor, playerId = this.localPlayerId): boolean {
    return Math.max(this.catLevel('gather', playerId), this.catLevel('melee', playerId), this.catLevel('ranged', playerId)) >= floor.at.OPEN_AT;
  }

  protected rideShaft(p: PlayerState, at: TileCoord): void {
    const way = this.shaftFloor(at), elevator = this.elevator, shaft = way && this.shaftOf(way.floor);
    if (!way || !shaft || !elevator || p.layer >= 0) return;
    const lock = this.shaftLock(at, p.id), { floor, up } = way;
    if (lock) { this.emitToast(lock, p.id); return; }
    if (!elevator[floor.open]) {
      elevator[floor.open] = true;
      // 새로 만든 층에는 다음 갱도도 이미 있다.
      const next = FLOORS[FLOORS.indexOf(floor) + 1];
      if (next) this.guideFlags.add(next.flag);
      const layer = floor.at.LAYER;
      for (const t of floor.tiles(shaft, this.world.seed)) this.world.setTile({ x: t.x, y: t.y, layer }, createTileWithObject(t.ground, t.biome, t.object));
      const chest = new Inventory(CHEST_INVENTORY_SLOTS);
      for (const { id, count } of floor.chest) chest.addItem(id, count, isStockItem(id) ? layerTop(layer) - 1 : 1);
      this.chests.set(tileKey({ x: shaft.x + floor.at.CHEST.x, y: shaft.y + floor.at.CHEST.y, layer }), chest);
      this.emitToast(`지하 ${-layer}층 ‘${floor.name}’${toward(floor.name)} 가는 길이 열렸어요! 이제 모두 내려갈 수 있어요.`);
      this.news(`${floor.name} 가는 길을 열었어`);
    }
    const layer = floor.at.LAYER + (up ? 1 : 0);
    const spot = ([[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0], [0, -1]] as const).find(([dx, dy]) => !this.overlapsSolid(shaft.x + dx + 0.5, shaft.y + dy + 0.5, p.radius, layer));
    if (!spot) { this.emitToast('갱도 앞이 막혀 있어요.', p.id); return; }
    p.layer = layer;
    p.moveEpoch++;
    p.x = shaft.x + spot[0] + 0.5; p.y = shaft.y + spot[1] + 0.5;
    this.revealFogAround(p.x, p.y, p.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.emitToast(!up ? floor.arrive : `${floorName(layer) ?? '지하 1층'}${toward(floorName(layer) ?? '지하 1층')} 올라왔어요.`, p.id);
  }

  /** 지하 2~4층의 짐승을 채우고 주인을 자리에 둔다. 아무도 없는 층은 치운다. */
  protected tickDeep(dt: number): void {
    const elevator = this.elevator;
    if (!elevator?.open || !elevator.deep) return;
    this.deepTimer -= dt;
    if (this.deepTimer > 0) return;
    this.deepTimer = WILD.SPAWN_SECONDS / 2;
    for (const f of FLOORS) if (elevator[f.open]) this.tickFloor(f, this.shaftOf(f)!, elevator[f.slain]);
  }

  protected tickFloor(f: Floor, shaft: { x: number; y: number }, slain: number | undefined): void {
    const floor = f.at, kinds = f.kinds;
    const layer = floor.LAYER, players = this.getConnectedPlayers().filter((p) => p.isAlive && p.layer === layer);
    if (!players.length) {
      for (let i = this.enemies.length - 1; i >= 0; i--) if (this.enemies[i]!.layer === layer) this.enemies.splice(i, 1);
      return;
    }
    const lair = { x: shaft.x + floor.LAIR.x + 0.5, y: shaft.y + floor.LAIR.y + 0.5 };
    if ((slain === undefined || this.day >= slain + floor.RESPAWN_DAYS) && !this.enemies.some((e) => e.warden && e.layer === layer) && players.some((p) => Math.hypot(p.x - lair.x, p.y - lair.y) <= floor.WAKE)) this.wakeWarden(f, lair.x, lair.y, players.length);
    const roll = (): number => this.nestRand(++this.wildRolls + 6131, this.day);
    for (const p of players) {
      if (this.enemies.filter((e) => e.layer === layer && !e.warden && Math.hypot(p.x - e.x, p.y - e.y) <= WILD.FAR).length >= floor.BEASTS) continue;
      for (let tries = 0; tries < 8; tries++) {
        const angle = roll() * Math.PI * 2, r = WILD.NEAR - 1 + roll() * 7, x = p.x + Math.cos(angle) * r, y = p.y + Math.sin(angle) * r;
        const home = Math.hypot(x - shaft.x - 0.5, y - shaft.y - 0.5);
        if (home < floor.CLEAR || home > floor.RADIUS - 1.5 || Math.hypot(x - lair.x, y - lair.y) < 6 || this.overlapsSolid(x, y, 0.7, layer)) continue;
        const kind = roll();
        let at = 0;
        while (typeof kinds[at + 1] === 'number' && kind >= (kinds[at + 1] as number)) at += 2;
        this.spawnAnimal(kinds[at] as WildKind, x, y, this.levelAt(x, y, layer), layer);
        break;
      }
    }
  }

  protected wakeWarden({ kind, at, hp, damage, wake }: Floor, x: number, y: number, players: number): void {
    const boss = this.spawnAnimal(kind, x, y, layerTop(at.LAYER), at.LAYER);
    boss.warden = true;
    boss.radius *= 1.4;
    boss.hp = boss.maxHp = Math.round(boss.maxHp * hp * (1 + (players - 1) * BOSS.HP_PER_PLAYER));
    boss.attackDamage = Math.round(boss.attackDamage * damage);
    this.emitToast(wake);
  }

  /** 지하의 주인을 쓰러뜨렸다: 귀한 재료가 창고로 가고 며칠 뒤 다시 온다. */
  protected clearWarden(e: EnemyEntity): void {
    const f = FLOORS.find((o) => o.at.LAYER === e.layer);
    if (!f) return;
    const first = f === FLOORS[FLOORS.length - 1] && this.elevator?.[f.slain] === undefined, name = withParticle(f.boss, '을', '를');
    if (this.elevator) this.elevator[f.slain] = this.day;
    for (const { id, count } of f.loot) this.addStock(id, count, RARE_MATERIALS.has(id) ? 1 : layerTop(e.layer));
    this.emitToast(`${name} 쓰러뜨렸어요! ${f.loot.map(({ id, count }) => `${getItemDefinition(id).displayName} ${count}`).join('·')}이(가) 창고로 갔어요. ${f.at.RESPAWN_DAYS}일 뒤 다시 나타나요.`);
    if (first) this.emitToast('✦ 행성의 가장 깊은 곳까지 정복했어요!');
    this.news(`${name} 쓰러뜨렸어`);
  }

  /** 그 이름으로 길들인 동물. */
  public petOf(playerId = this.localPlayerId): PetRecord | null {
    return this.nights?.pets?.[petKey(this.players.get(playerId)?.name ?? '')] ?? null;
  }

  /** 길들일 수 있는 동물을 겨눴는지. 안내와 규칙이 같이 쓴다. */
  public tameTarget(p: PlayerState, aimX: number, aimY: number): EnemyEntity | null {
    if (!this.nights || !this.hasUnlock('survival', GATHER_FX.TAME_AT, p.id)) return null;
    return this.enemies.find((e) => e.wild && !e.lesson && !e.warden && TAMABLE.has(e.kind) && e.layer === p.layer
      && Math.hypot(e.x - aimX, e.y - aimY) <= e.radius + 0.6 && Math.hypot(e.x - p.x, e.y - p.y) <= PET.REACH) ?? null;
  }

  /** 손이 닿는 곳의 힘 빠진 동물. 마우스 없이 상호작용할 때 이것부터 겨눈다. */
  public weakBeastNear(p = this.player): EnemyEntity | null {
    return this.enemies.find((e) => e.wild && e.hp <= e.maxHp * PET.WEAK && this.tameTarget(p, e.x, e.y) === e) ?? null;
  }

  /** 힘 빠진 동물에게 가방의 먹이를 준다. 전에 길들인 동물은 자연으로 돌아간다. */
  protected tryTame(p: PlayerState, aimX: number, aimY: number): boolean {
    const e = this.tameTarget(p, aimX, aimY);
    if (!e || !this.nights) return false;
    const kind = e.kind as WildKind, name = ANIMALS[kind].name, foods = petFood(kind);
    if (e.hp > e.maxHp * PET.WEAK) { this.emitToast(`${withParticle(name, '은', '는')} 아직 힘이 넘쳐요. 체력을 ${Math.round(PET.WEAK * 100)}% 아래로 줄이면 먹이를 받아먹어요.`, p.id); return true; }
    if (foods.reduce((sum, id) => sum + p.inventory.countOf(id), 0) < PET.FOOD) { this.emitToast(`${petFoodName(kind)} ${PET.FOOD}개가 있어야 길들여요.`, p.id); return true; }
    let left = PET.FOOD;
    for (const id of foods) { const use = Math.min(left, p.inventory.countOf(id)); if (use) p.inventory.removeItem(id, use); left -= use; }
    this.enemies.splice(this.enemies.indexOf(e), 1);
    const old = this.petOf(p.id);
    (this.nights.pets ??= {})[petKey(p.name)] = { kind, lv: e.lv ?? 1 };
    this.dropPet(p.id);
    this.pets.push(this.petBody(p, { kind, lv: e.lv ?? 1 }, e.x, e.y));
    this.train(p, 'survival', STAT_XP.KILL_BIG);
    this.emitToast(`${withParticle(name, '을', '를')} 길들였어요! 이제 따라다니며 도와요.${old ? ` ${withParticle(ANIMALS[old.kind].name, '은', '는')} 자연으로 돌아갔어요.` : ''}`, p.id);
    return true;
  }

  /** 탈 수 있는 내 동물이 곁에 있는지. 버튼과 안내가 같이 쓴다. */
  public canRide(p = this.player): boolean {
    return p.isAlive && !!this.nights && this.hasUnlock('survival', GATHER_FX.RIDE_AT, p.id)
      && this.pets.some((o) => o.owner === p.id && o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= PET.RIDE_REACH);
  }

  /** 길들인 동물에 타거나 내린다. 맞거나 공격하거나 구르면 저절로 내린다. */
  public tryRide(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p?.isAlive || this.making(p.id)) return false;
    if (p.riding) { p.riding = false; return true; }
    if (!this.canRide(p)) {
      if (!this.petOf(p.id)) this.emitToast('길들인 동물이 있어야 탈 수 있어요.', p.id);
      else if (!this.hasUnlock('survival', GATHER_FX.RIDE_AT, p.id)) this.emitToast(`스킬 창에서 생존 ‘${unlockName('survival', GATHER_FX.RIDE_AT)}’을(를) 배우면 탈 수 있어요.`, p.id);
      return false;
    }
    p.riding = true;
    p.gather = null;
    return true;
  }

  protected dropPet(owner: string): void {
    const at = this.pets.findIndex((o) => o.owner === owner);
    if (at >= 0) this.pets.splice(at, 1);
  }

  protected petBody(p: PlayerState, pet: PetRecord, x: number, y: number): PetEntity {
    return { id: this.nextEntityId++, owner: p.id, kind: pet.kind, lv: pet.lv, x, y, layer: p.layer, facingX: 1, radius: 0.32, attackTimer: 0 };
  }

  /** 길들인 동물: 주인을 따라다니다 가까운 적에게 덤빈다. 풀뜯이는 싸우지 않는다. */
  protected tickPets(dt: number): void {
    const owners = this.nights?.pets ? this.getConnectedPlayers().filter((p) => p.layer <= 0 && this.petOf(p.id)) : [];
    for (let i = this.pets.length - 1; i >= 0; i--) if (!owners.some((p) => p.id === this.pets[i]!.owner)) this.pets.splice(i, 1);
    for (const p of this.players.values()) if (p.riding && !owners.includes(p)) p.riding = false;
    for (const p of owners) {
      const record = this.petOf(p.id)!;
      let pet = this.pets.find((o) => o.owner === p.id);
      if (pet && (pet.kind !== record.kind || pet.lv !== record.lv)) { this.dropPet(p.id); pet = undefined; }
      if (!pet) this.pets.push(pet = this.petBody(p, record, p.x, p.y));
      if (pet.layer !== p.layer || Math.hypot(p.x - pet.x, p.y - pet.y) > PET.LOST) { pet.x = p.x; pet.y = p.y; pet.layer = p.layer; }
      pet.attackTimer = Math.max(0, pet.attackTimer - dt);
      if (p.riding) {
        if (Math.abs(p.x - pet.x) > 0.01) pet.facingX = p.x > pet.x ? 1 : -1;
        pet.x = p.x; pet.y = p.y;
        continue;
      }
      let foe: EnemyEntity | null = null, near: number = PET.SEE;
      if (pet.kind !== 'grazer' && p.isAlive) for (const e of this.enemies) {
        // 사람을 노리지 않는 야생 동물은 건드리지 않는다.
        if (e.layer !== p.layer || e.burrowed || e.lesson || (e.wild && !e.prowl && !e.warden && (e.angrySeconds ?? 0) <= 0) || (e.bossPattern === 'storm' && e.bossPhase !== 'land')) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d < near) { near = d; foe = e; }
      }
      if (foe) {
        const angle = Math.atan2(foe.y - pet.y, foe.x - pet.x), gap = Math.hypot(foe.x - pet.x, foe.y - pet.y) - foe.radius;
        if (gap > (pet.kind === 'spitter' ? 4 : PET.BITE_RANGE)) { this.walkAnimal(pet, angle, PET.SPEED, dt); continue; }
        pet.facingX = foe.x >= pet.x ? 1 : -1;
        if (pet.attackTimer > 0) continue;
        const spec = ANIMALS[pet.kind], damage = Math.round(spec.damage * WILD.DAMAGE[pet.lv - 1]! * PET.DAMAGE), push = pet.kind === 'rockback' ? 6 : 1;
        pet.attackTimer = spec.cooldown;
        foe.lastBy = p.id;
        foe.how = 'melee';
        this.damageEnemy(foe, damage, Math.cos(angle) * push, Math.sin(angle) * push, false, undefined, true);
        if (pet.kind === 'spitter') this.applyOnHit(undefined, foe, { poison: Math.round(damage / 2) });
        if (pet.kind === 'firemane') this.applyOnHit(undefined, foe, { burn: 2 });
      } else if (Math.hypot(p.x - pet.x, p.y - pet.y) > PET.FOLLOW) this.walkAnimal(pet, Math.atan2(p.y - pet.y, p.x - pet.x), PET.SPEED, dt);
    }
  }

  /** 채굴기 소음이 쌓이면 땅굴 좀비가 나오고, 옛 광부의 상자를 찾으면 설계도를 얻는다. */
  protected tickCave(dt: number): void {
    const elevator = this.elevator;
    if (!elevator?.open) return;
    const chestX = elevator.x + OLD_CHEST_OFFSET.x, chestY = elevator.y + OLD_CHEST_OFFSET.y;
    if (!this.guideFlags.has('old-blueprint') && this.getConnectedPlayers().some((p) => p.layer < 0 && Math.hypot(p.x - chestX - .5, p.y - chestY - .5) <= 3)) {
      this.guideFlags.add('old-blueprint');
      this.unlockedTechs.add('industrial_tools');
    }
    const running = [...this.miners].filter(([key, m]) => m.coord.layer < 0 && this.power.satisfactionOf(key) > 0 && m.stored < MINER_STORE_MAX);
    this.caveNoise += running.length * dt;
    if (this.caveNoise < CAVE_NOISE_LIMIT) return;
    this.caveNoise = 0;
    const miner = running[0]![1].coord;
    let spawned = 0;
    for (let i = 0; i < 12 && spawned < CAVE_BURROWERS; i++) {
      const angle = i * 2.4;
      const x = miner.x + 0.5 + Math.cos(angle) * 6, y = miner.y + 0.5 + Math.sin(angle) * 6;
      if (Math.hypot(x - elevator.x, y - elevator.y) > 20) continue;
      this.spawnEnemy('burrower', x, y, -1);
      spawned++;
    }
    if (spawned) this.emitToast('⚠ 채굴기 소음을 듣고 지하에서 뭔가 파고 와요!');
  }
}
