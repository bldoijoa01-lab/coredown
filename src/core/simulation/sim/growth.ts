import { type BuildingSpec } from '../build';
import { type WearStats } from '../../combat/forge';
import { craftedByItem, type CraftedSpec, type ProcessSpec } from '../../combat/crafted';
import { BALANCE } from '../../config/balance';
import { TileObjectType } from '../../world/types';
import { ItemId, ToolKind, type ItemStack } from '../../items/itemTypes';
import { offsetTile, tileKey, type TileCoord } from '../../world/coords';
import { FIRST_DAY } from '../firstDay';
import { PET, type PetRecord } from '../pets';
import {
  NO_TREE,
  TREE_FX,
  TREE_TABLE,
  treeNode,
  adoptTree,
  boostFor,
  cancelPick,
  fillTree,
  newTree,
  openJob,
  pick,
  pickBlock,
  pointsFor,
  pointsLeft,
  resetTree,
  settleTree,
  stepsOf,
  treeKey,
  unlocked,
  type PickBlock,
  type TreeState,
} from '../statTree';
import { ABILITY, ABILITY_FX, abilityAt, abilityKey, abilityLeft, abilityWait, isAbilityId, type AbilityId, type AbilityState } from '../abilities';
import { CAT_TOP, CAT_XP, catLevelOf, catXpFor, type CatId } from '../skillCats';
import { LESSON, LESSON_FOE, lessonKey, lessonStep, type LessonStep } from '../lessons';
import {
  COOK,
  JOB_LEVEL,
  STATS,
  STAT_XP,
  STAT_XP_TOP,
  cookLevelOf,
  gatherCut,
  isStatId,
  STAT_IDS,
  statLevelOf,
  statXpFor,
  PLAYER_LEVEL,
  levelKey,
  levelXpFor,
  playerLevelOf,
  type StatId,
} from '../skills';
import { type Yield } from '../gathering';
import { TRAINING, trainingTile } from '../../world/worldGenerator';
import type { EnemyEntity } from '../entities';
import { PlayerState } from '../playerState';
import { razeKey } from './shared';
import { SimSpawning } from './spawning';

/** 스탯·트리·플레이어 레벨·직업과 훈련장. */
export abstract class SimGrowth extends SimSpawning {
  // 뒤 묶음이 채우는 것
  protected abstract keepOldArms(): void;
  public abstract toolSlotFor(p: PlayerState, y: Pick<Yield, 'tool' | 'tier'>): number;
  protected abstract nestRand(seedA: number, seedB: number): number;
  public abstract petOf(playerId?: string): PetRecord | null;
  protected abstract wornStats(p: PlayerState): Required<WearStats>;

  /** 그 사람이 스탯에 쌓은 경험과 레벨(1~30). */
  public statXp(id: StatId, playerId = this.localPlayerId): number {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? 0 : this.nights?.stats?.[`${id}:${name}`] ?? 0;
  }

  public statLevel(id: StatId, playerId = this.localPlayerId): number { return statLevelOf(this.statXp(id, playerId)); }

  protected levelsOf(playerId: string): number[] { return STAT_IDS.map((id) => this.statLevel(id, playerId)); }

  /** 그 사람의 스탯 트리. 읽기만 한다. */
  public treeOf(playerId = this.localPlayerId): TreeState {
    return this.nights?.trees?.[treeKey(this.players.get(playerId)?.name ?? '')] ?? NO_TREE;
  }

  /** 스탯의 큰 칸이 열렸는지. level은 1·5·…·30. */
  public hasUnlock(id: StatId, level: number, playerId = this.localPlayerId): boolean { return unlocked(this.treeOf(playerId), id, level); }

  protected boostOf(id: StatId, slot: number, playerId: string): number { return boostFor(this.treeOf(playerId), id, slot); }

  /** 그 사람의 능력치. 읽기만 한다. */
  public abilitiesOf(playerId = this.localPlayerId): AbilityState | undefined {
    return this.nights?.abilities?.[abilityKey(this.players.get(playerId)?.name ?? '')];
  }
  public ability(id: AbilityId, playerId = this.localPlayerId): number { return abilityAt(this.abilitiesOf(playerId), id); }
  /** 아직 안 쓴 능력치 점수. */
  public abilityPoints(playerId = this.localPlayerId): number { return this.nights ? abilityLeft(this.abilitiesOf(playerId), this.playerLevel(playerId)) : 0; }

  /** 능력치에 점수를 하나 넣거나(add), 모두 돌려받는다(reset, 하루 한 번). */
  public tryAbility(act: unknown, id?: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !this.nights) return false;
    const all = (this.nights.abilities ??= {}), key = abilityKey(p.name), mine = all[key] ?? { points: {} }, now = this.wallNow();
    if (act === 'add') {
      if (!isAbilityId(id) || !this.abilityPoints(playerId) || abilityAt(mine, id) >= ABILITY.TOP) return false;
      mine.points[id] = abilityAt(mine, id) + 1;
    } else if (act === 'reset') {
      if (abilityWait(mine, now) || !Object.values(mine.points).some(Boolean)) return false;
      mine.points = {};
      mine.reset = now;
    } else return false;
    all[key] = mine;
    this.fitHealth(p);
    return true;
  }

  /** 구르기와 기술의 대기가 줄어드는 비율. */
  protected moveWait(playerId: string): number { return 1 - TREE_FX.WAIT * stepsOf(this.treeOf(playerId), 'combat', 2); }

  /** 장비·손질이나 건물을 만드는 시간의 비율. */
  public workPace(kind: 'craft' | 'build', playerId = this.localPlayerId): number {
    return (1 - (kind === 'craft' ? TREE_FX.CRAFT_TIME : TREE_FX.BUILD_TIME) * stepsOf(this.treeOf(playerId), kind, 2)) * (1 - ABILITY_FX.DEX_WORK * this.ability('dex', playerId));
  }

  protected timed(seconds: number, kind: 'craft' | 'build', playerId: string): { left: number; pace?: number } {
    const pace = this.workPace(kind, playerId);
    return pace < 1 ? { left: seconds * pace, pace } : { left: seconds };
  }

  /** 만든 물건에 남는 품질(1 + 제작 덤)과, 내구를 정하는 품질. */
  public craftQuality(playerId = this.localPlayerId): number { return Math.round((1 + this.boostOf('craft', 0, playerId)) * 100) / 100; }
  public craftLasting(playerId = this.localPlayerId): number { return 1 + this.boostOf('craft', 1, playerId); }

  /** 실제 시각(ms). 참가자 화면은 방의 시계에 맞춘다. */
  public wallNow(): number { return this.clock() + this.clockSkew; }

  public treePoints(playerId = this.localPlayerId): number { return pointsLeft(this.treeOf(playerId), this.levelsOf(playerId)); }
  /** 지금 찍을 수 있는 칸이 있는지. */
  public treeReady(playerId = this.localPlayerId): boolean {
    const tree = this.treeOf(playerId), levels = this.levelsOf(playerId);
    return !!this.nights && TREE_TABLE.some((x) => !pickBlock(tree, levels, x.n));
  }
  public treeBlock(n: number, playerId = this.localPlayerId): PickBlock | null { return pickBlock(this.treeOf(playerId), this.levelsOf(playerId), n); }

  /** 스탯 트리에서 하는 일: 찍기, 연구 물리기, 다시 찍기, 예전처럼 채우기. */
  public tryTree(act: unknown, node?: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !this.nights) return false;
    const all = (this.nights.trees ??= {}), key = treeKey(p.name), tree = all[key] ?? newTree(), now = this.wallNow(), levels = this.levelsOf(playerId);
    const n = typeof node === 'number' && Number.isInteger(node) ? node : -1;
    let done = false;
    if (act === 'pick') {
      const how = pick(tree, levels, n, now);
      done = how !== null;
      if (how === 'open') this.emitToast(`🔓 ${this.nodeText(n)}`, playerId);
    } else if (act === 'cancel') done = cancelPick(tree, n, now);
    else if (act === 'reset') done = resetTree(tree, this.jobOf(playerId), now);
    else if (act === 'fill') done = fillTree(tree, levels, now);
    if (!done) return false;
    all[key] = tree;
    this.fitHealth(p);
    return true;
  }

  protected nodeText(n: number): string {
    const x = treeNode(n)!;
    return `${STATS[x.stat].name} ‘${x.name}’ 열림! ${x.desc}`;
  }

  /** 끝난 연구를 연다. 접속하지 않은 사람 것은 다시 들어왔을 때 열고 알린다. */
  protected tickTrees(dt: number): void {
    if (!this.nights?.trees) return;
    this.treeTimer -= dt;
    if (this.treeTimer > 0) return;
    this.treeTimer = 1;
    const now = this.wallNow();
    for (const p of this.getConnectedPlayers()) {
      const tree = this.nights.trees[treeKey(p.name)];
      if (tree?.keep && !this.treeTold.has(p.id)) {
        this.treeTold.add(p.id);
        this.emitToast('스탯 트리가 생겼어요! 가방의 ‘스탯’에서 받은 포인트로 칸을 찍어요.', p.id);
      }
      const done = tree ? settleTree(tree, now) : [];
      if (done.length) this.emitToast(done.length > 1 ? `🔓 연구 ${done.length}개가 끝났어요: ${done.map((n) => treeNode(n)!.name).join(', ')}` : `🔓 연구 끝! ${this.nodeText(done[0]!)}`, p.id);
      this.fitHealth(p);
    }
  }

  /** 최대 체력을 트리와 레벨에 맞춘다. 늘어난 만큼은 채워 준다. */
  protected fitHealth(p: PlayerState): void {
    const max = BALANCE.PLAYER_MAX_HP + TREE_FX.HP * stepsOf(this.treeOf(p.id), 'combat', 1) + PLAYER_LEVEL.HP * (this.playerLevel(p.id) - 1) + ABILITY_FX.VIT_HP * this.ability('vit', p.id);
    if (p.maxHp === max) return;
    if (p.isAlive) p.hp = Math.min(max, p.hp + Math.max(0, max - p.maxHp));
    p.maxHp = max;
  }

  /** 트리 전의 저장: 그때 레벨만큼 포인트를 주고, 갖고 있던 무기는 칸이 없어도 쓰게 한다. */
  protected adoptTrees(): void {
    const n = this.nights;
    if (!n || n.trees) return;
    const names = new Set([...Object.keys(n.stats ?? {}), ...Object.keys(n.jobs ?? {})].map((key) => key.slice(key.indexOf(':') + 1)));
    n.trees = Object.fromEntries([...names].map((name) => [treeKey(name), adoptTree(STAT_IDS.map((id) => statLevelOf(n.stats?.[`${id}:${name}`] ?? 0)), n.jobs?.[`job:${name}`] ?? null)]));
    this.keepOldArms();
  }

  /** 분류에 쌓은 경험과 레벨(1~60). */
  public catXp(id: CatId, playerId = this.localPlayerId): number {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? 0 : this.nights?.disciplines?.[`${id}:${name}`] ?? 0;
  }
  public catLevel(id: CatId, playerId = this.localPlayerId): number { return catLevelOf(this.catXp(id, playerId)); }

  protected trainCat(p: PlayerState, id: CatId, amount: number): void {
    if (!this.nights || amount <= 0) return;
    (this.nights.disciplines ??= {})[`${id}:${p.name}`] = Math.min(catXpFor(CAT_TOP), Math.round((this.catXp(id, p.id) + amount) * 100) / 100);
  }

  /** 분류와 옛 스탯에 함께 쌓는다. */
  protected train(p: PlayerState, id: StatId, amount: number, cat: CatId): void {
    if (!this.nights || amount <= 0) return;
    this.trainCat(p, cat, amount);
    this.gainLevelXp(p, amount);
    const before = this.statLevel(id, p.id), xp = Math.min(STAT_XP_TOP, Math.round((this.statXp(id, p.id) + amount) * 100) / 100);
    (this.nights.stats ??= {})[`${id}:${p.name}`] = xp;
    const now = statLevelOf(xp);
    if (now <= before) return;
    const near = STATS[id].unlocks.filter((o) => o.level > before && o.level <= now && !this.hasUnlock(id, o.level, p.id)).map((o) => `‘${o.name}’`);
    this.emitToast(`${STATS[id].icon} ${STATS[id].name} ${now}! 스탯 포인트 +${pointsFor(now) - pointsFor(before)}${near.length ? ` · ${near.join(', ')} 칸의 레벨이 됐어요` : ''}`, p.id);
  }

  /** 플레이어 레벨과 그 경험. */
  public levelXp(playerId = this.localPlayerId): number { return this.nights?.levels?.[levelKey(this.players.get(playerId)?.name ?? '')] ?? 0; }
  public playerLevel(playerId = this.localPlayerId): number { return playerLevelOf(this.levelXp(playerId)); }

  protected gainLevelXp(p: PlayerState, amount: number): void {
    if (!this.nights) return;
    const before = this.playerLevel(p.id);
    (this.nights.levels ??= {})[levelKey(p.name)] = Math.min(levelXpFor(PLAYER_LEVEL.TOP), Math.round((this.levelXp(p.id) + amount) * 100) / 100);
    const now = this.playerLevel(p.id);
    if (now === before) return;
    this.fitHealth(p);
    if (p.isAlive) p.hp = p.maxHp;
    this.emitToast(`⭐ 레벨 ${now}! 최대 체력이 ${p.maxHp}이 되고 체력이 가득 찼어요. 능력치 점수 +${ABILITY.PER_LEVEL * (now - before)}`, p.id);
  }

  /** 레벨 전의 저장: 그때까지 쌓은 스탯 경험만큼 레벨을 준다. 직업으로 받은 몫은 뺀다. */
  protected adoptLevels(): void {
    const n = this.nights;
    if (!n || n.levels) return;
    n.levels = {};
    for (const [key, xp] of Object.entries(n.stats ?? {})) {
      const at = key.indexOf(':'), name = key.slice(at + 1), gift = n.jobs?.[`job:${name}`] === key.slice(0, at) ? statXpFor(JOB_LEVEL) : 0;
      n.levels[levelKey(name)] = Math.min(levelXpFor(PLAYER_LEVEL.TOP), (n.levels[levelKey(name)] ?? 0) + Math.max(0, xp - gift));
    }
    for (const p of this.players.values()) this.fitHealth(p);
  }

  protected trainBuild(p: PlayerState, spec: BuildingSpec): void {
    const key = razeKey(spec), razed = this.nights?.razed;
    // 철거한 것을 다시 짓는 동안에는 오르지 않는다.
    if (razed?.[key]) { razed[key]! -= 1; return; }
    this.train(p, 'build', Math.min(STAT_XP.BUILD_MAX, Math.max(STAT_XP.BUILD_MIN, spec.cost.reduce((sum, c) => sum + c.count, 0) * STAT_XP.BUILD_PER)), 'build');
  }

  protected trainRepair(target: TileCoord, gained: number, playerId: string): void {
    const key = tileKey(target), own = Math.min(gained, this.selfHurt.get(key) ?? 0);
    if (own) this.selfHurt.set(key, this.selfHurt.get(key)! - own);
    const p = this.players.get(playerId);
    if (p) this.train(p, 'build', (gained - own) * STAT_XP.REPAIR, 'build');
  }

  /** 지금 배우는 것. 직업을 고르고 다 배워 본대에 있으면 null. */
  public lessonOf(playerId = this.localPlayerId): LessonStep | null {
    const p = this.players.get(playerId);
    if (!p || !this.nights) return null;
    if (!this.jobOf(playerId)) return 'job';
    const step = lessonStep(this.lessonProgress(playerId));
    return step === 'leave' && p.layer <= 0 ? null : step;
  }

  /** 배운 만큼(나무 1, 돌 2 …). 이 칸이 없던 저장에 있던 사람과 이미 직업이 있던 사람은 다 배운 것으로 본다. */
  public lessonProgress(playerId = this.localPlayerId): number {
    const { lessons } = this.nights ?? {};
    return lessons ? lessons[lessonKey(this.players.get(playerId)?.name ?? '')] ?? (this.jobOf(playerId) ? LESSON.DONE : 0) : LESSON.DONE;
  }

  protected setLesson(p: PlayerState, progress: number): void { (this.nights!.lessons ??= {})[lessonKey(p.name)] = progress; }

  /** 아직 아무것도 배우지 않아 구조선에서 시작할 사람인지. */
  public needsTraining(playerId = this.localPlayerId): boolean {
    return !!this.nights && this.players.get(playerId)?.layer === 0 && !this.lessonProgress(playerId);
  }

  /** 직업을 고르는 구조선 객실 안인지. */
  public inCabin(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    return !!p && p.layer > 0 && p.y < TRAINING.SPACE;
  }

  /** 그 자리의 장비함이 어느 직업의 것인지. */
  public lockerAt(x: number, y: number, layer: number): StatId | null {
    const at = { x: Math.floor(x), y: Math.floor(y), layer };
    if (layer <= 0 || this.world.getTile(at).object !== TileObjectType.CabinLocker) return null;
    return STAT_IDS[(TRAINING.CABIN.LOCKERS as readonly number[]).indexOf(at.x)] ?? null;
  }

  /** 처음 온 사람을 혼자만의 구조선 객실에 태운다. 직업을 고른 뒤 객실이 떨어지는 장면이 끝나면 화면이 다시 불러 떨어진 숲으로 옮긴다. */
  public enterTraining(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (p?.isAlive && this.inCabin(playerId) && this.jobOf(playerId)) { this.movePlayer(p, TRAINING.START.x + 0.5, TRAINING.START.y + 0.5, p.layer); return true; }
    if (!p?.connected || !p.isAlive || !this.needsTraining(playerId)) return false;
    let layer = 1;
    while ([...this.players.values()].some((o) => o.layer === layer)) layer++;
    // 앞사람이 캔 것을 되돌려 놓는다.
    for (const { coord } of this.world.getModifiedTiles()) if (coord.layer === layer) this.world.setTile(coord, trainingTile(coord.x, coord.y));
    for (const key of this.gatherGot.keys()) if (key.endsWith(`,${layer}`)) this.gatherGot.delete(key);
    const start = this.jobOf(playerId) ? TRAINING.START : TRAINING.CABIN.START;
    this.movePlayer(p, start.x + 0.5, start.y + 0.5, layer);
    return true;
  }

  /** 다 배우고 걸어 나가면 팀이 있는 곳에 닿는다. */
  protected leaveTraining(p: PlayerState): void {
    const base = this.coreCoord ? offsetTile(this.coreCoord, 0, 1) : { x: 0, y: 0, layer: 0 };
    let at = base;
    search: for (let r = 0; r <= 4; r++) for (let dy = 0; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (this.overlapsSolid(base.x + dx + 0.5, base.y + dy + 0.5, p.radius, 0)) continue;
      at = { x: base.x + dx, y: base.y + dy, layer: 0 };
      break search;
    }
    this.movePlayer(p, at.x + 0.5, at.y + 0.5, 0);
    p.hp = p.maxHp;
    p.invulnTimer = Math.max(p.invulnTimer, 3);
  }

  protected movePlayer(p: PlayerState, x: number, y: number, layer: number): void {
    this.closeModals(p.id);
    p.gather = null;
    Object.assign(p, { x, y, layer });
    p.moveEpoch++;
    this.world.ensureChunksAround(p.currentTileCoord, 1);
    this.revealFogAround(x, y, layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
    this.threat.setScaling(Math.max(1, this.surfaceCrew().length), this.difficulty);
  }

  /** 배우기를 건너뛰고 본대로 간다. 직업은 그래도 고른다. */
  public skipLesson(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), step = this.lessonOf(playerId);
    if (!p || !step || step === 'job') return false;
    this.setLesson(p, LESSON.DONE);
    if (p.layer > 0) this.leaveTraining(p);
    return true;
  }

  protected learnGather(p: PlayerState, id: ItemId): void {
    const bit = id === ItemId.Wood || id === ItemId.Twig ? LESSON.WOOD : id === ItemId.Stone || id === ItemId.Pebble ? LESSON.STONE : 0;
    if (bit && this.lessonOf(p.id) === 'gather') this.setLesson(p, this.lessonProgress(p.id) | bit);
  }

  /** 적을 하나 잡으면 다음으로 간다. 연습 상대는 다른 사람이 잡아 줘도 된다. */
  protected learnFight(enemy: EnemyEntity, fighter?: PlayerState): void {
    if (enemy.kind === 'grazer') return;
    for (const p of [fighter, enemy.lesson ? this.players.get(enemy.lesson) : undefined]) if (p && this.lessonOf(p.id) === 'foe') this.setLesson(p, LESSON.DONE);
  }

  protected tickLessons(dt: number): void {
    if (!this.nights?.lessons) return;
    this.lessonTimer -= dt;
    if (this.lessonTimer > 0) return;
    this.lessonTimer = LESSON_FOE.RETRY_SECONDS;
    const learning = (p?: PlayerState): p is PlayerState => !!p?.connected && p.isAlive && p.layer >= 0 && this.lessonOf(p.id) === 'foe';
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]!, p = e.lesson ? this.players.get(e.lesson) : undefined;
      if (e.lesson && (!learning(p) || p.layer !== e.layer || Math.hypot(p.x - e.x, p.y - e.y) > LESSON_FOE.GONE)) this.enemies.splice(i, 1);
    }
    // 밤이나 싸움 중에는 몰려온 적 하나를 잡으면 된다.
    const busy = this.isNight() || this.enemies.some((e) => !e.isNestGuard && !e.nightRoamer);
    for (const p of this.getConnectedPlayers()) {
      if (this.lessonOf(p.id) === 'spear' && FIRST_DAY.WEAPONS.some((id) => p.inventory.countOf(id) > 0) && this.toolSlotFor(p, { tool: ToolKind.Axe }) >= 0) this.setLesson(p, LESSON.FOE);
      if (p.layer > 0 && p.x >= TRAINING.EXIT && this.lessonOf(p.id) === 'leave') this.leaveTraining(p);
      if ((!busy || p.layer > 0) && learning(p) && !this.enemies.some((e) => e.lesson === p.id)) this.sendLessonFoe(p);
    }
  }

  /** 걸어올 길이 트인 가까운 곳에 약한 놈 하나를 세운다. 자리가 없으면 다음 번에 다시 찾는다. */
  protected sendLessonFoe(p: PlayerState): void {
    const start = this.nestRand(++this.wildRolls + 6101, this.day) * Math.PI * 2;
    for (let r = LESSON_FOE.FAR; r >= LESSON_FOE.NEAR; r -= 1) for (let i = 0; i < 12; i++) {
      const angle = start + (i / 12) * Math.PI * 2, dx = Math.cos(angle), dy = Math.sin(angle);
      let open = true;
      for (let d = 1; open && d <= r; d += 0.5) open = !this.overlapsSolid(p.x + dx * d, p.y + dy * d, 0.45, p.layer);
      if (!open || !this.world.isInBounds({ x: Math.floor(p.x + dx * r), y: Math.floor(p.y + dy * r), layer: p.layer })) continue;
      const foe = this.spawnEnemy('charger', p.x + dx * r, p.y + dy * r, p.layer, { isNestGuard: true });
      Object.assign(foe, { wild: true, lesson: p.id, hp: LESSON_FOE.HP, maxHp: LESSON_FOE.HP, speed: LESSON_FOE.SPEED, attackDamage: LESSON_FOE.DAMAGE });
      return;
    }
  }

  /** 고른 직업. 아직이면 null. */
  public jobOf(playerId = this.localPlayerId): StatId | null {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? null : this.nights?.jobs?.[`job:${name}`] ?? null;
  }

  /** 직업은 한 번만 고른다. 그 스탯이 15보다 낮으면 15에서 시작한다. */
  public tryChooseJob(job: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !this.nights || !isStatId(job) || this.jobOf(playerId)) return false;
    const learned = this.nights.lessons?.[lessonKey(p.name)];
    (this.nights.jobs ??= {})[`job:${p.name}`] = job;
    (this.nights.stats ??= {})[`${job}:${p.name}`] = Math.max(this.statXp(job, playerId), statXpFor(JOB_LEVEL));
    const tree = ((this.nights.trees ??= {})[treeKey(p.name)] ??= newTree());
    openJob(tree, job);
    this.fitHealth(p);
    this.emitToast(`${STATS[job].icon} 직업: ${STATS[job].name}! ${STATS[job].name} 스탯이 ${this.statLevel(job, playerId)}이고 15까지의 칸이 열렸어요.`, playerId);
    // 처음 온 사람은 여기서부터 배운다. 예전 순서로 이미 다 배운 사람은 바로 본대로 간다.
    if (this.nights.lessons && learned === undefined) this.setLesson(p, 0);
    if (p.layer > 0 && (learned ?? 0) >= LESSON.DONE) this.leaveTraining(p);
    return true;
  }

  /** 만드는 데 모자란 스탯. 없으면 null. */
  public craftNeed(spec: CraftedSpec, playerId = this.localPlayerId): readonly [StatId, number] | null {
    return this.nights && spec.need && !this.hasUnlock(spec.need[0], spec.need[1], playerId) ? spec.need : null;
  }

  /** 무기를 쓰는 데 모자란 스탯. 스탯 전에 만든 것과 전설 무기는 누구나 쓴다. */
  public useNeed(stack: ItemStack, playerId = this.localPlayerId): readonly [StatId, number] | null {
    const spec = stack.forge && !stack.forge.old ? craftedByItem(stack.id) : undefined;
    return spec?.kind === 'weapon' && !spec.anyone ? this.craftNeed(spec, playerId) : null;
  }

  public canProcess(spec: ProcessSpec, playerId = this.localPlayerId): boolean {
    return spec.skill === 'cook' ? this.cookLevel(playerId) >= spec.level : this.hasUnlock('craft', spec.level, playerId);
  }

  /** 요리 숙련의 경험과 단계(1~5). */
  public cookXp(playerId = this.localPlayerId): number {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? 0 : this.nights?.skills?.[`cook:${name}`] ?? 0;
  }

  public cookLevel(playerId = this.localPlayerId): number { return cookLevelOf(this.cookXp(playerId)); }

  protected learnCook(p: PlayerState): void {
    if (!this.nights) return;
    const before = this.cookLevel(p.id), xp = this.cookXp(p.id) + 1, now = cookLevelOf(xp);
    (this.nights.skills ??= {})[`cook:${p.name}`] = xp;
    this.trainCat(p, 'cook', CAT_XP.COOK);
    if (now > before) this.emitToast(`${COOK.icon} ${COOK.name} 숙련 ${now}단계! ${COOK.gains(now - 1)}`, p.id);
  }

  /** 채집 스탯만큼 캐는 간격이 줄어든다. */
  protected gatherPace(p: PlayerState): number {
    return (this.petOf(p.id)?.kind === 'grazer' ? 1 - PET.GATHER : 1) * (1 - gatherCut(this.boostOf('gather', 0, p.id))) * (1 - this.wornStats(p).gather) * (1 - ABILITY_FX.DEX_GATHER * this.ability('dex', p.id));
  }
}
