import { FEATURES } from '../core/config/features';
import { BALANCE, GamePhase, GroundType, type GameSimulation, type TileBrokenEvent, type TileCoord, tileKey, TileObjectType } from '../core';
import { MINING_CONTRACT, OUTPOST_RADIUS, OUTPOST_STEPS, RUIN_EXPEDITION, SUPPLY_ITEMS, SUPPLY_ORDER_LIMIT, SUPPLY_ORDER_MAX, type ExpeditionView, type OutpostStep,
  type RoomBoardCommand, type RoomBoardView, type SupplyOrder } from '../core/net/roomBoard';
import type { JournalChange } from '../core/net/roomJournal';

interface RecordOutpost { site: TileCoord; earned: OutpostStep[] }
interface RecordMining { quantity: number; claimed: boolean }
const CHEST_REACH = 3.5;
type ExpeditionStage = Extract<ExpeditionView['stage'], 'active' | 'ready' | 'claimed'>;
export interface SavedRoomBoard {
  outpost: RecordOutpost | null; orders: SupplyOrder[]; nextId: number; mining?: RecordMining | null;
  expedition?: ExpeditionStage;
}

export class RoomBoard {
  private outpost: RecordOutpost | null;
  private orders: SupplyOrder[];
  private nextId: number;
  private mining: RecordMining | null;
  private expedition?: ExpeditionStage;

  constructor(saved?: SavedRoomBoard) {
    this.outpost = saved?.outpost ?? null;
    this.orders = saved?.orders.slice(0, SUPPLY_ORDER_LIMIT) ?? [];
    this.nextId = saved?.nextId ?? 1;
    this.mining = saved?.mining ? { ...saved.mining } : null;
    this.expedition = saved?.expedition;
  }

  public save(): SavedRoomBoard {
    return { outpost: this.outpost, orders: this.orders, nextId: this.nextId, mining: this.mining, expedition: this.expedition };
  }

  private ruinSite(sim: GameSimulation): TileCoord {
    const { x, y } = sim.landmarkSites.find(site => site.kind === 'ruins')!;
    return { x, y, layer: 0 };
  }

  public useExpeditionTerminal(sim: GameSimulation, coord: TileCoord, playerId: string,
    log: (change: JournalChange) => void): 'completed' | 'need_partner' | undefined {
    if (this.expedition !== 'active' || sim.phase === GamePhase.GameOver ||
      tileKey(coord) !== tileKey(this.ruinSite(sim)) || sim.world.getTile(coord).object !== TileObjectType.SurveyedTerminal) return;
    const party = [...sim.players.values()].filter(p => p.connected && p.lifeState === 'alive' && sim.isWithinReach(coord, p.id));
    if (!party.some(p => p.id === playerId)) return;
    if (party.length < RUIN_EXPEDITION.partySize) return 'need_partner';
    this.expedition = 'ready';
    log({ kind: 'expedition_completed', coord });
    return 'completed';
  }

  /** Only iron received from breaking a real vein counts, not transfers or stockpiles. */
  public recordMining(event: TileBrokenEvent, log: (change: JournalChange) => void): boolean {
    if (!this.mining || this.mining.claimed || this.mining.quantity >= MINING_CONTRACT.target ||
      event.objectType !== TileObjectType.IronOreWall) return false;
    const gained = event.drops.find(drop => drop.id === MINING_CONTRACT.item)?.count ?? 0;
    if (gained <= 0) return false;
    this.mining.quantity = Math.min(this.mining.quantity + gained, MINING_CONTRACT.target);
    if (this.mining.quantity === MINING_CONTRACT.target) log({ kind: 'mining_completed' });
    return true;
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
    const mining = this.mining;
    const ruins = this.ruinSite(sim);
    const site = this.expedition || sim.world.getTile(ruins).object === TileObjectType.SurveyedTerminal ? ruins : null;
    const outpostReady = current.length === OUTPOST_STEPS.length;
    return { outpost: project && { site: project.site, earned: project.earned.slice(), current },
      expedition: { site, outpostReady, stage: this.expedition ?? (site && outpostReady ? 'available' : 'locked') },
      mining: { quantity: mining?.quantity ?? 0, stage: !mining ? 'available' : mining.claimed ? 'claimed'
        : mining.quantity >= MINING_CONTRACT.target ? 'ready' : 'active' },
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
      case 'start_expedition': {
        if (this.expedition) return '이미 선택한 원정이에요.';
        const coord = this.ruinSite(sim);
        if (sim.world.getTile(coord).object !== TileObjectType.SurveyedTerminal) return '먼저 고대 유적 단말기를 조사해 주세요.';
        if (!this.outpost || this.outpostProgress(sim, this.outpost.site).length !== OUTPOST_STEPS.length) {
          return '정찰 전초기지를 가동한 뒤 원정을 수락해 주세요.';
        }
        this.expedition = 'active';
        log({ kind: 'expedition_started', coord });
        return;
      }
      case 'claim_expedition':
        if (this.expedition === 'claimed') return '팀에서 이미 원정 보상을 받았어요.';
        if (this.expedition !== 'ready') return '유적 합동 원정을 먼저 완료해 주세요.';
        if (!player.inventory.canFit(RUIN_EXPEDITION.reward, RUIN_EXPEDITION.rewardCount)) return '가방을 비운 뒤 보상을 받아 주세요.';
        player.inventory.addItem(RUIN_EXPEDITION.reward, RUIN_EXPEDITION.rewardCount);
        this.expedition = 'claimed';
        log({ kind: 'expedition_claimed', coord: this.ruinSite(sim) });
        return;
      case 'start_mining':
        if (this.mining) return '이미 수락한 의뢰예요.';
        this.mining = { quantity: 0, claimed: false };
        return;
      case 'claim_mining':
        if (this.mining?.claimed) return '팀에서 이미 보상을 받았어요.';
        if (!this.mining || this.mining.quantity < MINING_CONTRACT.target) return '채굴 의뢰를 먼저 완료해 주세요.';
        if (!player.inventory.canFit(MINING_CONTRACT.reward, MINING_CONTRACT.rewardCount)) return '가방을 비운 뒤 보상을 받아 주세요.';
        player.inventory.addItem(MINING_CONTRACT.reward, MINING_CONTRACT.rewardCount);
        this.mining.claimed = true;
        log({ kind: 'mining_claimed' });
        return;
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
    const powered = (key: string) => !FEATURES.power || (!!coreNetwork?.nodeIds.includes(key) &&
      sim.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION);
    let turret = false, turretPowered = false, stocked = false, lit = false;
    for (let dx = -OUTPOST_RADIUS; dx <= OUTPOST_RADIUS; dx++) for (let dy = -OUTPOST_RADIUS; dy <= OUTPOST_RADIUS; dy++) {
      if (dx * dx + dy * dy > OUTPOST_RADIUS * OUTPOST_RADIUS) continue;
      const coord = { ...site, x: site.x + dx, y: site.y + dy };
      const key = tileKey(coord);
      const gun = sim.turrets.get(key);
      if (gun) {
        turret = true;
        if (powered(key)) { turretPowered = true; stocked ||= !FEATURES.turretAmmo || gun.ammo > 0; }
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
    return result.filter((id) => OUTPOST_STEPS.some((step) => step.id === id));
  }
}
