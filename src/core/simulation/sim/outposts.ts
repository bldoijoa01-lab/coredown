import { OUTPOST, REGIONS, isMine, outpostTargets, regionOf, type Outpost } from '../outposts';
import { CORE_LOSS, buildingFor } from '../build';
import { ItemId, getItemDefinition } from '../../items/itemTypes';
import { tileKey, type TileCoord } from '../../world/coords';
import { GroundType } from '../../world/types';
import { BUILD_FX, STAT_XP } from '../skills';
import { createTileWithObject } from '../../world/worldGenerator';
import type { EnemyKind, NestEntity } from '../entities';
import { type NestArchetypeId, type NestModifierId, type NestSizeTier } from '../nestCatalog';
import { PlayerState } from '../playerState';
import { nightStrength, strengthCap, type NightState } from '../nightRaids';
import { isPlayerBuiltStructure } from './shared';
import { SimWildlife } from './wildlife';

/** 전초기지와 순간이동. */
export abstract class SimOutposts extends SimWildlife {
  // 뒤 묶음이 채우는 것
  protected abstract destroyTileObject(target: TileCoord, byPlayer: PlayerState | null): void;
  public abstract spawnNest(archetypeId: NestArchetypeId, sizeTier: NestSizeTier, coord: TileCoord, modifiers?: readonly NestModifierId[]): NestEntity;

  public get outposts(): readonly Outpost[] {
    return this.nights?.outposts ?? [];
  }

  /** 이 자리를 맡은 전초기지. */
  public outpostAt(at: TileCoord): Outpost | undefined {
    return at.layer !== 0 ? undefined : this.outposts.find((o) => Math.hypot(o.x - at.x, o.y - at.y) <= OUTPOST.RADIUS);
  }

  public outpostRegion(o: Outpost): (typeof REGIONS)[keyof typeof REGIONS] | null {
    return regionOf(this.world.getTile({ x: o.x, y: o.y, layer: 0 }).biome);
  }

  /** 멀수록, 오래 지킬수록 많이 캔다. */
  public outpostYield(at: TileCoord): number {
    const o = this.outpostAt(at), core = this.coreCoord;
    if (!o || !core) return 1;
    const far = Math.min(0.5, Math.max(0, Math.hypot(o.x - core.x, o.y - core.y) - OUTPOST.FROM_CORE) / 100);
    const old = Math.min(0.5, Math.max(0, this.day - o.born) * 0.1);
    const region = this.outpostRegion(o)?.id;
    const second = this.outposts.indexOf(o) > this.outposts.findIndex((other) => this.outpostRegion(other)?.id === region);
    return (1 + far + old) * (isMine(o) ? OUTPOST.MINE_BONUS : 1) * (second ? OUTPOST.SECOND_IN_REGION : 1);
  }

  protected outpostProblem(at: TileCoord): string | null {
    const core = this.coreCoord;
    if (!core || at.layer !== core.layer) return '코어를 켠 뒤 땅 위에 세울 수 있어요.';
    if (this.outposts.length >= OUTPOST.MAX) return `전초기지는 ${OUTPOST.MAX}곳까지예요.`;
    if (Math.hypot(at.x - core.x, at.y - core.y) < OUTPOST.FROM_CORE) return `코어에서 ${OUTPOST.FROM_CORE}칸 넘게 떨어져야 해요.`;
    if (this.outposts.some((o) => Math.hypot(at.x - o.x, at.y - o.y) < OUTPOST.APART)) return '다른 전초기지와 너무 가까워요.';
    if (!regionOf(this.world.getTile(at).biome)) return '암석 지대·발광 숲·화산 지대에 세워 주세요.';
    return null;
  }

  protected foundOutpost(at: TileCoord): void {
    const n = this.nights!;
    (n.outposts ??= []).push({ x: at.x, y: at.y, born: this.day, store: {} });
    const region = regionOf(this.world.getTile(at).biome)!;
    // 둘레의 빈 땅에 그 지역의 광맥이 드러난다.
    let made = 0;
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 2], [-3, -2], [2, -3], [-2, 3], [4, 0], [0, 4]]) {
      if (made >= OUTPOST.VEINS) break;
      const spot = { x: at.x + dx!, y: at.y + dy!, layer: at.layer };
      const tile = this.world.getTile(spot);
      if (tile.ground === GroundType.Lava || isPlayerBuiltStructure(tile.object) || this.nests.some((nest) => nest.coord.x === spot.x && nest.coord.y === spot.y)) continue;
      this.world.setTile(spot, createTileWithObject(tile.ground, tile.biome, region.vein));
      made += 1;
    }
    this.emitToast(`${region.name} 전초기지를 세웠어요! 일반 광맥에는 채굴기를 붙이고, 좋은 재료는 직접 캐세요.`);
  }

  protected dropOutpost(at: TileCoord): Outpost | undefined {
    const list = this.nights?.outposts;
    const i = list?.findIndex((o) => o.x === at.x && o.y === at.y) ?? -1;
    return i < 0 ? undefined : list!.splice(i, 1)[0];
  }

  /** 전초기지가 무너지면 건물과 쌓인 광물을 잃고, 그 자리에 둥지가 생긴다. */
  protected loseOutpost(at: TileCoord): void {
    const post = this.dropOutpost(at);
    if (!post) return;
    const name = this.outpostRegion(post)?.name ?? '';
    const near = this.world.getModifiedTiles().filter(({ coord, newTile }) => coord.layer === at.layer &&
      Math.hypot(coord.x - at.x, coord.y - at.y) <= OUTPOST.RADIUS && buildingFor(newTile.object, this.buildingMod(coord)?.kind));
    for (const { coord } of near) this.destroyTileObject(coord, null);
    this.news(`${name} 전초기지를 뺏겼어`);
    this.enemies.splice(0, this.enemies.length, ...this.enemies.filter((e) => !(e.raidTarget?.x === at.x && e.raidTarget.y === at.y)));
    this.spawnNest('plains_nest', 'small', at).born = this.day;
    if (this.nights?.raidOn) {
      this.nights.raidOn = this.nights.raidOn.filter((k) => k !== tileKey(at));
      this.nights.held = this.nights.held?.filter((k) => k !== tileKey(at));
    }
    this.emitToast(`${name} 전초기지를 빼앗겼어요. 그 자리에 둥지가 생겼어요. 커지기 전에 부수세요!`);
  }

  protected playersNear(p: PlayerState, at: { x: number; y: number }): boolean {
    return p.layer === 0 && Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) <= 6;
  }

  /** 코어와 전초기지 사이의 순간이동. to가 null이면 본진이다. */
  public travelOutpost(to: number | null, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), core = this.coreCoord;
    if (!p?.isAlive || !core || p.layer > 0) return false;
    const here = this.playersNear(p, core) || this.outposts.some((o) => this.playersNear(p, o));
    const goal = to === null ? core : this.outposts[to];
    if (!here || !goal) {
      this.emitToast('코어나 전초기지 곁에서 이동할 수 있어요.', playerId);
      return false;
    }
    this.closeModals(playerId);
    p.x = goal.x + 0.5;
    p.y = goal.y + 1.5;
    p.moveEpoch++;
    return true;
  }

  public manageOutpost(x: number, y: number, op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade', playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const post = this.outposts.find((o) => o.x === x && o.y === y);
    if (!p?.isAlive || !post || !this.playersNear(p, post)) return false;
    if (op === 'collect') {
      if (post.link || !Object.values(post.store).some(Boolean)) return false;
      for (const [key, count] of Object.entries(post.store)) {
        const item = Number(key) as ItemId;
        if (count) post.store[item] = p.inventory.addItem(item, count);
      }
      this.emitToast(Object.values(post.store).some(Boolean) ? '가방이 가득 차 일부는 남겨 뒀어요.' : '쌓인 광물을 가방에 담았어요.', playerId);
    } else if (op === 'link') {
      if (post.link) return false;
      const short = OUTPOST.LINK_COST.find((c) => this.teamCount(c.id, playerId) < c.count);
      if (short) { this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId); return false; }
      this.spend(p, OUTPOST.LINK_COST);
      post.link = true;
      for (const [key, count] of Object.entries(post.store)) {
        const id = Number(key) as ItemId;
        if (count) post.store[id] = count - this.addStock(id, count);
      }
      this.emitToast('장거리 전송을 달았어요. 모은 자원이 본진 창고로 가요.');
    } else if (op === 'upgrade') {
      if (post.strong || !post.kind || !this.hasUnlock('build', BUILD_FX.OUTPOST, playerId)) return false;
      const short = OUTPOST.STRONG_COST.find((c) => this.teamCount(c.id, playerId) < c.count);
      if (short) { this.emitToast(`재료 부족: ${getItemDefinition(short.id).displayName} ${short.count}개 필요`, playerId); return false; }
      this.spend(p, OUTPOST.STRONG_COST);
      if (post.kind === 'mine') this.fortifyPost(x, y);
      post.strong = true;
      this.train(p, 'build', STAT_XP.KILL_BIG);
      this.emitToast('전초기지를 강화했어요! 채굴형과 요새형을 함께 갖췄어요.');
    } else {
      if (post.kind || (op !== 'mine' && op !== 'fort')) return false;
      post.kind = op;
      if (op === 'fort') this.fortifyPost(x, y);
    }
    return true;
  }

  protected fortifyPost(x: number, y: number): void {
    const at = { x, y, layer: 0 }, tile = this.world.getTile(at);
    this.world.setTile(at, { ...tile, objectHp: tile.objectHp * OUTPOST.FORT_HP, objectMaxHp: tile.objectMaxHp * OUTPOST.FORT_HP });
  }

  /** 낮에 그 밤 노려지는 전초기지를 정한다. 세운 날에는 노리지 않는다. */
  protected addChips(count: number): void {
    const n = this.nights;
    if (!n) return;
    const before = this.era;
    n.data = (n.data ?? 0) + count;
    this.emitToast(`고대 칩 ${count}개를 찾았어요. (모두 ${n.data}개)`);
    this.announceEra(before);
  }

  /** 노려진 전초기지 곁에 팀원이 있으면 지킨 것으로 적어 둔다. 무너지면 raidOn에서 빠진다. */
  protected markHeldOutposts(n: NightState): void {
    for (const o of this.outposts) {
      const key = tileKey({ x: o.x, y: o.y, layer: 0 });
      if (!n.raidOn?.includes(key) || n.held?.includes(key)) continue;
      if (this.getConnectedPlayers().some((p) => p.isAlive && p.layer === 0 && Math.hypot(p.x - o.x, p.y - o.y) <= OUTPOST.RADIUS)) (n.held ??= []).push(key);
    }
  }

  protected planOutpostRaids(n: NightState): void {
    const ready = this.outposts.filter((o) => o.born < this.day);
    const count = outpostTargets(ready.length, this.nestRand(n.night + 911, this.day));
    n.raidOn = ready.map((o, i) => ({ o, r: this.nestRand(i + 933, n.night) })).sort((a, b) => a.r - b.r).slice(0, count)
      .map(({ o }) => tileKey({ x: o.x, y: o.y, layer: 0 }));
    for (const o of this.outposts) {
      if (!n.raidOn.includes(tileKey({ x: o.x, y: o.y, layer: 0 }))) continue;
      this.emitToast(`함선 AI · 오늘 밤 ${this.outpostRegion(o)?.name ?? ''} 전초기지가 노려져요. 코어에서 순간이동해 지키세요.`);
    }
  }

  protected raidOutposts(n: NightState): void {
    const online = Math.max(1, this.surfaceCrew().length);
    const scale = online === 1 ? 0.7 : 0.7 + online * 0.3;
    const count = Math.max(3, Math.round((4 + nightStrength(n.night, strengthCap(n.tier ?? 0)) * 0.6) * scale * (n.weak ? CORE_LOSS.WEAK_SCALE : 1)));
    for (const o of this.outposts) {
      const at = { x: o.x, y: o.y, layer: 0 };
      if (!n.raidOn?.includes(tileKey(at))) continue;
      const region = this.outpostRegion(o)?.id;
      const from = this.nestRand(o.x + 955, n.night + o.y) * Math.PI * 2;
      for (let i = 0; i < count; i++) {
        const angle = from + (i - count / 2) * 0.12;
        let sx = o.x + 0.5, sy = o.y + 0.5;
        // 나타날 자리는 바깥에서부터 빈 곳을 찾는다.
        for (let d = 18; d > 5; d--) {
          sx = o.x + 0.5 + Math.cos(angle) * d;
          sy = o.y + 0.5 + Math.sin(angle) * d;
          if (!this.world.isSolid({ x: Math.floor(sx), y: Math.floor(sy), layer: 0 })) break;
        }
        const kind: EnemyKind = i % 3 === 0 && region === 'canyon' ? 'flyer' : i % 3 === 0 && region === 'swamp' ? 'spore' : 'charger';
        this.spawnEnemy(kind, sx, sy, 0, { modifiers: [], homeNestId: null, isNestGuard: false }).raidTarget = { ...at };
      }
    }
  }

  /** 화산 전초기지의 건물은 조금씩 닳는다. 닳아서 부서지지는 않는다. */
  protected tickOutposts(dt: number): void {
    if (!this.outposts.length) return;
    if (this.nights?.started && this.isNight()) this.markHeldOutposts(this.nights);
    const time = (this.workSeconds.get('wear') ?? 0) + dt;
    if (time < 20) { this.workSeconds.set('wear', time); return; }
    this.workSeconds.set('wear', 0);
    const hot = this.outposts.filter((o) => this.outpostRegion(o)?.id === 'volcano');
    if (!hot.length) return;
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!hot.some((o) => Math.hypot(coord.x - o.x, coord.y - o.y) <= OUTPOST.RADIUS) || !buildingFor(newTile.object, this.buildingMod(coord)?.kind) || newTile.objectHp <= 2) continue;
      this.world.setTile(coord, { ...newTile, objectHp: newTile.objectHp - 2 });
    }
  }
}
