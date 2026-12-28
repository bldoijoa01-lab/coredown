import {
  ERA_NAMES,
  LAB_PER_SECOND,
  RESEARCH_EFFECT,
  createTech,
  currentEra,
  findResearch,
  researchFor,
  type ResearchId,
} from '../research';
import { connectorNetwork, overloadedKeys, type Hub } from '../connectors';
import { FOCUS_FX } from '../focus';
import { LINE_CAPACITY, type BuildingMod, findBuilding, CONNECT_RADIUS, CORE_LEVEL_LOCKS, ERA_LOCKS, openedByEra, roundCount } from '../build';
import type { CraftStation } from '../../items/craftingSystem';
import { offsetTile, tileDistanceSq, tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { unlockName } from '../skillBook';
import { SimGrowth } from './growth';
import type { Outpost } from '../outposts';

/** 연구와 시대, 연결기가 닿는 범위, 제작대. */
export abstract class SimResearch extends SimGrowth {
  // 뒤 묶음이 채우는 것
  public abstract buildingMod(coord: TileCoord): BuildingMod | undefined;
  public abstract outpostAt(coord: TileCoord): Outpost | undefined;

  public researched(id: ResearchId): boolean {
    return this.nights?.tech?.done.includes(id) ?? false;
  }

  public get era(): number {
    return currentEra(this.nights?.tech?.done ?? [], this.nights?.tier ?? 0, this.nights?.data ?? 0);
  }

  public get connectRadius(): number {
    return this.researched('long_link') ? RESEARCH_EFFECT.LONG_LINK : CONNECT_RADIUS;
  }

  /** 아직 연구하지 않아 지을 수 없으면 그 연구 이름. */
  public lockedBy(buildingId: string, playerId = this.localPlayerId): string | null {
    const stat = this.nights ? findBuilding(buildingId)?.need : undefined;
    if (stat && !this.hasUnlock('build', stat, playerId)) return `건설 ‘${unlockName('build', stat)}’ 칸`;
    const farm = this.nights ? findBuilding(buildingId)?.farm : undefined;
    if (farm && !this.hasUnlock('farm', farm, playerId)) return `농사 ‘${unlockName('farm', farm)}’ 칸`;
    const need = this.nights ? researchFor(buildingId) : undefined;
    // 구조도: 대포·돌 벽·탄약 공장·연구소는 첫 업그레이드, 화살 포탑은 두 번째 업그레이드 뒤에 열린다.
    const core = this.nights ? CORE_LEVEL_LOCKS[buildingId] : undefined;
    if (core && (this.coreState?.level ?? 1) < core) return `코어 Lv.${core}`;
    if (buildingId === 'rocket') return this.nights && this.era < ERA_NAMES.length ? '우주 시대' : null;
    const era = this.nights ? ERA_LOCKS[buildingId] : undefined;
    if (era && this.era < era) return `${ERA_NAMES[era - 1]} 시대`;
    return need && !this.researched(need.id) ? need.name : null;
  }

  /** 잠긴 까닭을 할 일로 풀어 쓴다. */
  protected unlockHint(locked: string, verb: string): string {
    if (locked.endsWith('칸')) return `스킬 창에서 ${locked.slice(0, -2)}을(를) 배우면 ${verb} 수 있어요.`;
    if (locked.startsWith('코어')) return `코어를 우클릭해 ${locked.slice(3)}로 올리면 ${verb} 수 있어요.`;
    if (locked.endsWith(' 시대')) return `‘${locked}’가 되면 ${verb} 수 있어요. 다음 시대 조건은 연구소에서 볼 수 있어요.`;
    return `연구소에서 '${locked}'을(를) 먼저 연구해 주세요.`;
  }

  /** 팀이 연구를 고른다. null이면 멈춘다. */
  public pickResearch(id: ResearchId | null): boolean {
    const n = this.nights;
    if (!n) return false;
    const tech = (n.tech ??= createTech());
    if (id !== null) {
      const spec = findResearch(id);
      if (!spec || tech.done.includes(id) || spec.era > this.era) return false;
    }
    tech.current = id;
    return true;
  }

  /** 이어진 연구소마다 창고에서 자원을 가져다 쓴다. */
  protected tickResearch(dt: number): void {
    const tech = this.nights?.tech;
    const spec = tech?.current ? findResearch(tech.current) : undefined;
    if (!tech || !spec) return;
    const hubs = this.connectorHubs();
    const labs = [...this.researchStations.values()].filter((at) => this.isLinked(at, hubs)).length;
    if (!labs) return;
    const time = (this.workSeconds.get('research') ?? 0) + dt * (this.focusRank('industry') > 3 ? FOCUS_FX.RESEARCH : 1);
    if (time < 1) { this.workSeconds.set('research', time); return; }
    this.workSeconds.set('research', time - 1);
    const paid = (tech.paid[spec.id] ??= {});
    for (const need of spec.cost) {
      const have = this.stock.get(need.id) ?? 0;
      const take = Math.min(have, need.count - (paid[need.id] ?? 0), LAB_PER_SECOND * labs);
      if (take <= 0) continue;
      this.stock.set(need.id, have - take);
      paid[need.id] = (paid[need.id] ?? 0) + take;
    }
    if (spec.cost.some((need) => (paid[need.id] ?? 0) < need.count)) return;
    const before = this.era;
    this.news(`연구를 마쳤어: ${spec.name}`);
    tech.done.push(spec.id);
    tech.current = null;
    delete tech.paid[spec.id];
    this.emitToast(`연구 완료: ${spec.name}! 연구소에서 다음 연구를 골라 주세요.`);
    this.announceEra(before);
  }

  protected announceEra(before: number): void {
    if (this.era > before) this.emitToast(`${ERA_NAMES[this.era - 1]} 시대가 열렸어요! 새로 만들 수 있는 것: ${openedByEra(this.era).join('·')}`);
  }

  public connectorHubs(without?: string): Hub[] {
    const core = this.coreCoord;
    if (!core) return [];
    const relays = [...this.power.nodes.values()].filter((n) => n.kind === 'relay' && n.id !== without).map((n) => ({ key: n.id, x: n.x, y: n.y }));
    const hubs = connectorNetwork({ x: core.x + 0.5, y: core.y + 0.5 }, relays, this.connectRadius);
    // 전초기지도 저마다 뿌리가 된다.
    for (const o of this.outposts) {
      const root = { x: o.x + 0.5, y: o.y + 0.5 };
      const [own, ...rest] = connectorNetwork(root, relays, this.connectRadius);
      hubs.push({ ...own!, key: `outpost:${o.x},${o.y}` }, ...rest);
    }
    return hubs;
  }

  public ammoArea(at: TileCoord): string {
    const post = this.outpostAt(at);
    return post ? `${post.x},${post.y}` : 'core';
  }

  public ammoDepots(): TileCoord[] {
    return [...this.assemblers.values()].map((a) => a.coord).filter((at) => this.buildingMod(at)?.kind === 'magazine');
  }

  public get ammoRemaining(): number {
    return this.ammoDepots().reduce((sum, at) => sum + roundCount(this.buildingMod(at)), 0);
  }

  /** 탄약고와 포탑은 같은 기지의 연결기 그물에 닿아야 한다. */
  protected ammoHubs(at: TileCoord): Hub[] {
    const root = this.outpostAt(at) ?? this.coreCoord;
    if (!root || at.layer !== this.coreCoord?.layer) return [];
    const relays = [...this.power.nodes.values()].filter((n) => n.kind === 'relay' && Number(n.id.split(',')[2]) === at.layer)
      .map((n) => ({ key: n.id, x: n.x, y: n.y }));
    return connectorNetwork({ x: root.x + .5, y: root.y + .5 }, relays, this.connectRadius);
  }

  /** 줄이 꽉 차서 멈춘 포탑. */
  public overloadedTurrets(hubs = this.connectorHubs()): Set<string> {
    const users = [...this.turrets].filter(([, t]) => t.coord.layer === this.coreCoord?.layer)
      .map(([key, t]) => ({ key, x: t.coord.x + 0.5, y: t.coord.y + 0.5 }))
      // 코어와 마찬가지로 전초기지 코어에 바로 닿는 포탑은 세지 않는다.
      .filter((u) => !this.outposts.some((o) => Math.hypot(o.x + 0.5 - u.x, o.y + 0.5 - u.y) <= this.connectRadius));
    return overloadedKeys(hubs, users, this.connectRadius, LINE_CAPACITY + (this.focusRank('defense') > 2 ? FOCUS_FX.LINE_MORE : 0));
  }

  /** 이 연결기가 끊기면 멈추는 건물. */
  public dependentsOf(relay: TileCoord): TileCoord[] {
    const before = this.connectorHubs();
    const after = this.connectorHubs(tileKey(relay));
    const full = this.overloadedTurrets(before);
    const fullAfter = this.overloadedTurrets(after);
    return [...this.turrets.values(), ...this.miners.values(), ...this.furnaces.values(), ...this.assemblers.values()].map((m) => m.coord)
      .filter((at) => this.isLinked(at, before) && !full.has(tileKey(at)) && (!this.isLinked(at, after) || fullAfter.has(tileKey(at))));
  }

  /** 설비가 작동하려면 코어나 이어진 연결기 둘레에 있어야 한다. 지하는 예외다. */
  public isLinked(coord: TileCoord, hubs: readonly { x: number; y: number }[] = this.connectorHubs()): boolean {
    if (!this.coreCoord || coord.layer !== this.coreCoord.layer) return true;
    return hubs.some((h) => Math.hypot(h.x - (coord.x + 0.5), h.y - (coord.y + 0.5)) <= this.connectRadius);
  }

  public isInBuildArea(target: TileCoord): boolean {
    if (!this.coreCoord) {
      return true;
    }
    // 지하는 동굴 안이 전부다. 전력이 닿기 전에도 횃불을 놓을 수 있어야 한다.
    if (target.layer < 0) return true;
    if (target.layer !== this.coreCoord.layer) {
      return false;
    }
    if (tileDistanceSq(this.coreCoord, target) <= this.coreBuildRadius * this.coreBuildRadius) {
      return true;
    }
    // 코어 전력망에 연결된 중계기는 건설 가능 영역을 넓힌다 (v0.5 §6-3)
    return this.isLinked(target);
  }

  /** 곁에 있는 제작 설비들. */
  public nearStations(playerId = this.localPlayerId): Set<CraftStation> {
    const found = new Set<CraftStation>();
    const p = this.players.get(playerId);
    if (!p) return found;
    const x = Math.floor(p.x), y = Math.floor(p.y);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const object = this.world.getTile(this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer })).object;
      if (object === TileObjectType.CookTable) found.add('cook');
      else if (object === TileObjectType.AlloyFurnace) found.add('alloy');
      else if (object === TileObjectType.Furnace) found.add('furnace');
      else if (object === TileObjectType.Workbench) {
        // 위 단계 제작대는 아래 단계 일도 한다.
        const tier = this.benchTierAt(this.world.anchorOf({ x: x + dx, y: y + dy, layer: p.layer }));
        found.add('workshop');
        if (tier >= 2) found.add('advanced');
        if (tier >= 3) found.add('elite');
      }
    }
    return found;
  }

  protected benchTierAt(coord: TileCoord): number {
    const kind = this.buildingMod(coord)?.kind;
    return kind === 'elite' ? 3 : kind === 'advanced' ? 2 : 1;
  }

  /** 곁에 있는 가장 높은 제작대 단계. 없으면 0. */
  public benchTier(playerId = this.localPlayerId): number {
    const near = this.nearStations(playerId);
    return near.has('elite') ? 3 : near.has('advanced') ? 2 : near.has('workshop') ? 1 : 0;
  }

  /** 아직 안 쓴 고대 칩. */
  public get chips(): number {
    return (this.nights?.data ?? 0) - (this.nights?.chipsSpent ?? 0);
  }

  protected spendChips(count: number): void {
    if (this.nights && count) this.nights.chipsSpent = Math.max(0, (this.nights.chipsSpent ?? 0) + count);
  }

  public isNearWorkbench(radius = 3.5, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p) return false;
    const r = Math.ceil(radius);
    const center = p.currentTileCoord;
    const rSq = radius * radius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const tc = offsetTile(center, dx, dy);
        if (this.world.getTile(this.world.anchorOf(tc)).object === TileObjectType.Workbench) {
          const ddx = tc.x + 0.5 - p.x;
          const ddy = tc.y + 0.5 - p.y;
          if (ddx * ddx + ddy * ddy <= rSq) {
            return true;
          }
        }
      }
    }
    return false;
  }
}
