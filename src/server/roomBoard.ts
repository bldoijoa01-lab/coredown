import { BALANCE, GamePhase, GroundType, type GameSimulation, type TileCoord, tileKey, TileObjectType } from '../core';
import { OUTPOST_RADIUS, SUPPLY_ITEMS, SUPPLY_ORDER_LIMIT, SUPPLY_ORDER_MAX, type OutpostStep,
  type RoomBoardCommand, type RoomBoardView, type SupplyOrder } from '../core/net/roomBoard';
import type { JournalChange } from '../core/net/roomJournal';

interface RecordOutpost { site: TileCoord; earned: OutpostStep[] }
const CHEST_REACH = 3.5;
export interface SavedRoomBoard { outpost: RecordOutpost | null; orders: SupplyOrder[]; nextId: number }

export class RoomBoard {
  private outpost: RecordOutpost | null;
  private orders: SupplyOrder[];
  private nextId: number;

  constructor(saved?: SavedRoomBoard) {
    this.outpost = saved?.outpost ?? null;
    this.orders = saved?.orders.slice(0, SUPPLY_ORDER_LIMIT) ?? [];
    this.nextId = saved?.nextId ?? 1;
  }

  public save(): SavedRoomBoard {
    return { outpost: this.outpost, orders: this.orders, nextId: this.nextId };
  }

  public evaluate(sim: GameSimulation, log: (change: JournalChange) => void): RoomBoardView {
    const project = this.outpost;
    const current = project ? this.outpostProgress(sim, project.site) : [];
    if (project) {
      for (const step of current) {
        if (project.earned.includes(step)) continue;
        project.earned.push(step);
        log({ kind: 'outpost_step', coord: project.site, step });
      }
    }
    return { outpost: project && { site: project.site, earned: project.earned.slice(), current },
      orders: this.orders.map(order => {
        const chest = sim.chests.get(tileKey(order.chest));
        return { ...order, quantity: chest?.countOf(order.item) ?? 0, chestPresent: !!chest };
      }) };
  }

  public apply(sim: GameSimulation, playerId: string, cmd: RoomBoardCommand,
    log: (change: JournalChange) => void): string | undefined {
    const player = sim.players.get(playerId);
    if (!player?.connected || player.lifeState !== 'alive' || sim.phase === GamePhase.GameOver) return '지금은 협동 보드를 수정할 수 없어요.';
    if (!cmd || typeof cmd !== 'object') return '요청을 다시 시도해 주세요.';
    const here = player.currentTileCoord;
    switch (cmd.kind) {
      case 'start_outpost': {
        if (this.outpost) return '정찰 전초기지 위치가 이미 정해졌어요.';
        if (!sim.coreCoord) return '코어를 먼저 설치해 주세요.';
        const { object, ground } = sim.world.getTile(here);
        if (!sim.world.isInBounds(here) || !sim.isInBuildArea(here) || !sim.isWorldExplored(here.x, here.y, here.layer) ||
          ground === GroundType.Lava || (object !== TileObjectType.None && object !== TileObjectType.AlienGrass &&
          object !== TileObjectType.Relay)) return '건설 범위 안의 빈 타일에 서서 위치를 지정해 주세요.';
        this.outpost = { site: here, earned: [] };
        log({ kind: 'outpost_started', coord: here });
        return;
      }
      case 'request_supply': {
        if (!SUPPLY_ITEMS.some(item => item === cmd.item) || !Number.isInteger(cmd.target) ||
          cmd.target < 1 || cmd.target > SUPPLY_ORDER_MAX) return '품목과 1~99 사이의 수량을 확인해 주세요.';
        if (this.orders.length >= SUPPLY_ORDER_LIMIT) return '열려 있는 요청을 먼저 마감하거나 취소해 주세요.';
        const opened = player.openChestCoord;
        const inReach = ({ x, y, layer }: TileCoord) => layer === here.layer && Math.hypot(x + .5 - player.x, y + .5 - player.y) <= CHEST_REACH;
        let chest = opened && inReach(opened) && sim.chests.has(tileKey(opened)) ? opened : null;
        if (!chest) {
          let distance = Infinity;
          const radius = Math.ceil(CHEST_REACH);
          for (let x = here.x - radius; x <= here.x + radius; x++) for (let y = here.y - radius; y <= here.y + radius; y++) {
            const coord = { x, y, layer: here.layer };
            const d = Math.hypot(x + .5 - player.x, y + .5 - player.y);
            if (d >= distance || !inReach(coord) || !sim.chests.has(tileKey(coord))) continue;
            distance = d;
            chest = coord;
          }
        }
        if (!chest) return '보급에 사용할 상자 곁에서 요청해 주세요.';
        const key = tileKey(chest);
        if (this.orders.some(order => tileKey(order.chest) === key && order.item === cmd.item)) return '같은 상자에 이 품목을 요청 중이에요.';
        if ((sim.chests.get(key)?.countOf(cmd.item) ?? 0) >= cmd.target) return '이 상자에는 이미 목표 수량만큼 있어요.';
        this.orders.push({ id: this.nextId++, chest, item: cmd.item, target: cmd.target });
        return;
      }
      case 'cancel_order':
      case 'close_order': {
        const index = this.orders.findIndex(order => order.id === cmd.id);
        if (index < 0) return '이미 닫힌 요청이에요.';
        const order = this.orders[index]!;
        if (cmd.kind === 'close_order') {
          const quantity = sim.chests.get(tileKey(order.chest))?.countOf(order.item) ?? 0;
          if (quantity < order.target) return '상자에 목표 수량을 채운 뒤 마감해 주세요.';
          log({ kind: 'supply_closed', coord: order.chest, item: order.item, quantity: order.target });
        }
        this.orders.splice(index, 1);
        return;
      }
      default:
        return '지원하지 않는 요청이에요.';
    }
  }

  private outpostProgress(sim: GameSimulation, site: TileCoord): OutpostStep[] {
    const relay = sim.world.getTile(site).object === TileObjectType.Relay;
    const relayKey = tileKey(site);
    const coreNetwork = sim.coreCoord ? sim.power.componentOf(tileKey(sim.coreCoord)) : null;
    const powered = (key: string) => !!coreNetwork?.nodeIds.includes(key) &&
      sim.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
    let turret = false, turretPowered = false, stocked = false, lit = false;
    for (let dx = -OUTPOST_RADIUS; dx <= OUTPOST_RADIUS; dx++) for (let dy = -OUTPOST_RADIUS; dy <= OUTPOST_RADIUS; dy++) {
      if (dx * dx + dy * dy > OUTPOST_RADIUS * OUTPOST_RADIUS) continue;
      const coord = { ...site, x: site.x + dx, y: site.y + dy };
      const key = tileKey(coord);
      const gun = sim.turrets.get(key);
      if (gun) {
        turret = true;
        if (powered(key)) { turretPowered = true; stocked ||= gun.ammo > 0; }
      }
      if (!lit) {
        const object = sim.world.getTile(coord).object;
        lit = object === TileObjectType.Torch || (object === TileObjectType.ElectricLamp && powered(key));
      }
    }
    const result: OutpostStep[] = [];
    if (relay && turret) result.push('built');
    if (relay && powered(relayKey) && turretPowered) result.push('wired');
    if (lit) result.push('lit');
    if (stocked) result.push('stocked');
    return result;
  }
}
