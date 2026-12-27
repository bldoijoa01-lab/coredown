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
  NODES, NO_BOOK, adoptBooks, bookKey, cancelLearn, forget, knows, learn, learnBlock, newBook, nodesOf, perkOf, pointsLeft, settleBook, skillNode,
  type BookState, type LearnBlock,
} from '../skillBook';
import { MASTERY } from '../../combat/crafted';
import { ABILITY, ABILITY_FX, abilityAt, abilityKey, abilityLeft, abilityWait, isAbilityId, type AbilityId, type AbilityState } from '../abilities';
import { CATS, CAT_TOP, CAT_XP, catLevelOf, catXpFor, isCatId, type CatId } from '../skillCats';
import { LESSON, LESSON_FOE, START_PARTY, lessonKey, lessonStep, type LessonStep } from '../lessons';
import { JOB_LEVEL, STAT_XP, PLAYER_LEVEL, levelKey, levelXpFor, playerLevelOf, statXpFor } from '../skills';
import { type Yield } from '../gathering';
import { TRAINING, trainingTile } from '../../world/worldGenerator';
import type { EnemyEntity } from '../entities';
import { PlayerState } from '../playerState';
import { razeKey } from './shared';
import type { StartParty } from '../nightRaids';
import { SimSpawning } from './spawning';

const PASSIVE: ReadonlySet<CatId> = new Set(['defense', 'survival', 'farm', 'cook']);
/** 스킬·플레이어 레벨·직업과 훈련장. */
export abstract class SimGrowth extends SimSpawning {
  // 뒤 묶음이 채우는 것
  protected abstract keepOldArms(): void;
  public abstract toolSlotFor(p: PlayerState, y: Pick<Yield, 'tool' | 'tier'>): number;
  protected abstract nestRand(seedA: number, seedB: number): number;
  public abstract petOf(playerId?: string): PetRecord | null;
  protected abstract wornStats(p: PlayerState): Required<WearStats>;

  /** 분류에 쌓은 경험과 레벨(1~60). */
  public catXp(id: CatId, playerId = this.localPlayerId): number {
    const name = this.players.get(playerId)?.name;
    return name === undefined ? 0 : this.nights?.disciplines?.[`${id}:${name}`] ?? 0;
  }
  public catLevel(id: CatId, playerId = this.localPlayerId): number { return catLevelOf(this.catXp(id, playerId)); }

  /** 그 사람이 배운 것. 읽기만 한다. */
  public bookOf(playerId = this.localPlayerId): BookState {
    return this.nights?.books?.[bookKey(this.players.get(playerId)?.name ?? '')] ?? NO_BOOK;
  }
  /** 분류의 해금을 배웠는지. level은 1·5·…·60이고 1은 누구나. */
  public hasUnlock(cat: CatId, level: number, playerId = this.localPlayerId): boolean { return knows(this.bookOf(playerId), cat, level); }
  /** 그 분류의 강화(0 첫째, 1 둘째)가 주는 크기. */
  public perk(cat: CatId, side: 0 | 1, playerId = this.localPlayerId): number { return perkOf(this.bookOf(playerId), cat, side); }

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

  /** 전투 기술의 대기 배율. */
  protected moveWait(playerId: string): number { return 1 - this.perk('melee', 1, playerId); }

  /** 만드는 시간의 비율. 무기·도구, 손질, 건물마다 다른 강화가 줄인다. */
  public workPace(kind: 'smith' | 'process' | 'tailor' | 'build', playerId = this.localPlayerId): number {
    const cut = kind === 'smith' ? this.perk('smith', 1, playerId) : kind === 'process' ? this.perk('process', 0, playerId) : kind === 'build' ? this.perk('build', 1, playerId) : 0;
    return (1 - cut) * (1 - ABILITY_FX.DEX_WORK * this.ability('dex', playerId));
  }

  protected timed(seconds: number, kind: 'smith' | 'process' | 'tailor' | 'build', playerId: string): { left: number; pace?: number } {
    const pace = this.workPace(kind, playerId);
    return pace < 1 ? { left: seconds * pace, pace } : { left: seconds };
  }

  /** 만든 물건에 남는 품질. 옷은 ‘옷 효과’만큼 오른다(forge.part.level 1마다 +3%). */
  public craftQuality(kind: 'smith' | 'tailor', playerId = this.localPlayerId): number { return kind === 'tailor' ? 1 + Math.round(this.perk('tailor', 1, playerId) / 0.03) : 1; }
  /** 내구를 정하는 품질(1마다 내구 +10%). */
  public craftLasting(kind: 'smith' | 'tailor', playerId = this.localPlayerId): number { return 1 + this.perk(kind, 0, playerId) / MASTERY.DUR; }
  /** 손질에 드는 주재료 수. */
  public processCost(spec: ProcessSpec, times: number, playerId = this.localPlayerId): number {
    return Math.max(1, Math.ceil(Math.round(spec.cost * times * (1 - this.perk('process', 1, playerId)) * 1000) / 1000));
  }

  /** 실제 시각(ms). 참가자 화면은 방의 시계에 맞춘다. */
  public wallNow(): number { return this.clock() + this.clockSkew; }

  public skillPoints(playerId = this.localPlayerId): number { return this.nights ? pointsLeft(this.bookOf(playerId), this.playerLevel(playerId)) : 0; }
  public bookBlock(id: string, playerId = this.localPlayerId): LearnBlock | null {
    const x = skillNode(id);
    return x ? learnBlock(this.bookOf(playerId), this.catLevel(x.cat, playerId), this.playerLevel(playerId), id) : 'done';
  }
  /** 지금 배울 수 있는 칸이 있는지. */
  public skillReady(playerId = this.localPlayerId): boolean {
    if (!this.nights) return false;
    const book = this.bookOf(playerId), player = this.playerLevel(playerId), levels = new Map<CatId, number>();
    return NODES.some((x) => {
      let level = levels.get(x.cat);
      if (level === undefined) levels.set(x.cat, level = this.catLevel(x.cat, playerId));
      return !learnBlock(book, level, player, x.id);
    });
  }

  /** 스킬 창에서 하는 일: 배우기, 연구 물리기, 지우기. */
  public tryBook(act: unknown, id?: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId), x = skillNode(id);
    if (!p || !this.nights || !x) return false;
    const all = (this.nights.books ??= {}), key = bookKey(p.name), book = all[key] ?? newBook(), now = this.wallNow();
    let done = false;
    if (act === 'learn') {
      const how = learn(book, this.catLevel(x.cat, playerId), this.playerLevel(playerId), x.id, now);
      done = how !== null;
      if (how === 'open') this.emitToast(`🔓 ${this.nodeText(x.id)}`, playerId);
    } else if (act === 'cancel') done = cancelLearn(book, x.id, now);
    else if (act === 'forget') done = forget(book, x.id, now);
    if (!done) return false;
    all[key] = book;
    this.fitHealth(p);
    return true;
  }

  protected nodeText(id: string): string {
    const x = skillNode(id)!;
    return `${CATS[x.cat].name} ‘${x.name}’ 배움! ${x.desc}`;
  }

  /** 끝난 연구를 연다. 접속하지 않은 사람 것은 다시 들어왔을 때 열고 알린다. */
  protected tickBooks(dt: number): void {
    if (!this.nights?.books) return;
    this.treeTimer -= dt;
    if (this.treeTimer > 0) return;
    this.treeTimer = 1;
    const now = this.wallNow();
    for (const p of this.getConnectedPlayers()) {
      const book = this.nights.books[bookKey(p.name)];
      if (book?.gift && !book.learned.length && !book.queue.length && !this.treeTold.has(p.id)) {
        this.treeTold.add(p.id);
        this.emitToast('스킬이 12분류로 바뀌었어요! 가방의 ‘스킬’에서 배우면 돼요. 돌려받은 점수는 기다리지 않아요.', p.id);
      }
      const done = book ? settleBook(book, now) : [];
      if (done.length) this.emitToast(done.length > 1 ? `🔓 연구 ${done.length}개가 끝났어요: ${done.map((n) => skillNode(n)!.name).join(', ')}` : `🔓 연구 끝! ${this.nodeText(done[0]!)}`, p.id);
      this.fitHealth(p);
    }
  }

  /** 최대 체력을 트리와 레벨에 맞춘다. 늘어난 만큼은 채워 준다. */
  protected fitHealth(p: PlayerState): void {
    const max = BALANCE.PLAYER_MAX_HP + this.perk('defense', 0, p.id) + PLAYER_LEVEL.HP * (this.playerLevel(p.id) - 1) + ABILITY_FX.VIT_HP * this.ability('vit', p.id);
    if (p.maxHp === max) return;
    if (p.isAlive) p.hp = Math.min(max, p.hp + Math.max(0, max - p.maxHp));
    p.maxHp = max;
  }

  /** 네 스탯의 저장: 분류로 옮기고 점수를 돌려준다. 갖고 있던 무기는 배우지 않아도 쓴다. */
  protected adoptSkillBooks(): void {
    if (!this.nights || !adoptBooks(this.nights)) return;
    this.keepOldArms();
    for (const p of this.players.values()) this.fitHealth(p);
  }

  /** 분류와 플레이어 레벨에 경험을 쌓는다. */
  protected train(p: PlayerState, id: CatId, amount: number): void {
    if (!this.nights || amount <= 0) return;
    // 맞거나 밖을 걷거나 밭에서 저절로 쌓이는 것은 플레이어 레벨을 올리지 않는다(레벨이 오르면 체력이 차기 때문이다).
    if (!PASSIVE.has(id)) this.gainLevelXp(p, amount);
    const before = this.catLevel(id, p.id);
    (this.nights.disciplines ??= {})[`${id}:${p.name}`] = Math.min(catXpFor(CAT_TOP), Math.round((this.catXp(id, p.id) + amount) * 100) / 100);
    const now = this.catLevel(id, p.id);
    if (now <= before) return;
    const near = nodesOf(id).filter((o) => o.kind === 'unlock' && o.level > before && o.level <= now && !this.hasUnlock(id, o.level, p.id)).map((o) => `‘${o.name}’`);
    if (near.length || now % 5 === 0) this.emitToast(`${CATS[id].icon} ${CATS[id].name} ${now}!${near.length ? ` 스킬 창에서 ${near.join(', ')}을(를) 배울 수 있는 레벨이 됐어요` : ''}`, p.id);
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
    this.train(p, 'build', Math.min(STAT_XP.BUILD_MAX, Math.max(STAT_XP.BUILD_MIN, spec.cost.reduce((sum, c) => sum + c.count, 0) * STAT_XP.BUILD_PER)));
  }

  protected trainRepair(target: TileCoord, gained: number, playerId: string): void {
    const key = tileKey(target), own = Math.min(gained, this.selfHurt.get(key) ?? 0);
    if (own) this.selfHurt.set(key, this.selfHurt.get(key)! - own);
    const p = this.players.get(playerId);
    if (p) this.train(p, 'build', (gained - own) * STAT_XP.REPAIR);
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

  /** 그 자리의 장비함이 몇 번째인지(`LOCKERS`). 장비함이 아니면 null. */
  public lockerAt(x: number, y: number, layer: number): number | null {
    const at = { x: Math.floor(x), y: Math.floor(y), layer };
    if (layer <= 0 || this.world.getTile(at).object !== TileObjectType.CabinLocker) return null;
    const i = (TRAINING.CABIN.LOCKERS as readonly number[]).indexOf(at.x);
    return i < 0 ? null : i;
  }

  /** 대기실에서 함께 출발한 사람들을 한 구조선에 태운다. 나중에 온 사람은 저마다 따로 탄다. */
  public boardTogether(ids: readonly string[]): void {
    if (this.nights && ids.length > 1) this.nights.party = { ids: [...ids], layer: 0, waited: 0 };
  }

  /** 함께 탄 일행 가운데 아직 구조선에 있거나 이제 탈 사람. */
  private aboard(party: StartParty): PlayerState[] {
    return this.getConnectedPlayers().filter((p) => party.ids.includes(p.id) && (this.needsTraining(p.id) || (p.layer === party.layer && this.inCabin(p.id))));
  }

  /** 직업을 고르고 일행을 기다리는 중이면 고른 사람과 모두의 수. */
  public waitingForParty(playerId = this.localPlayerId): { readonly ready: number; readonly total: number } | null {
    const party = this.nights?.party;
    if (!party || party.fell || !this.jobOf(playerId) || !this.inCabin(playerId) || this.players.get(playerId)!.layer !== party.layer) return null;
    const all = this.aboard(party);
    return { ready: all.filter((p) => this.jobOf(p.id)).length, total: all.length };
  }

  /** 직업을 골랐고(함께 탔으면 일행도) 이제 객실이 떨어진다. */
  public cabinFalling(playerId = this.localPlayerId): boolean {
    return this.inCabin(playerId) && !!this.jobOf(playerId) && !this.waitingForParty(playerId);
  }

  /** 처음 온 사람을 구조선 객실에 태운다. 혼자 온 사람은 혼자만의 배에, 함께 시작한 사람은 같은 배에 탄다. 객실이 떨어지는 장면이 끝나면 화면이 다시 불러 떨어진 숲으로 옮긴다. */
  public enterTraining(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (p?.isAlive && this.cabinFalling(playerId)) {
      const party = this.nights?.party, seat = party && party.layer === p.layer ? Math.max(0, party.ids.indexOf(p.id)) : 0, [x, y] = TRAINING.SPOTS[seat % TRAINING.SPOTS.length]!;
      this.movePlayer(p, x + 0.5, y + 0.5, p.layer);
      return true;
    }
    if (!p?.connected || !p.isAlive || !this.needsTraining(playerId)) return false;
    const party = this.nights?.party, together = party && !party.fell && party.ids.includes(p.id) ? party : undefined;
    let layer = together?.layer || 1;
    if (!together?.layer) {
      while (party?.layer === layer || [...this.players.values()].some((o) => o.layer === layer)) layer++;
      // 앞사람이 캔 것을 되돌려 놓는다.
      this.regrowTraining(layer);
      if (together) together.layer = layer;
    }
    const [x, dy] = TRAINING.CABIN.SEATS[together ? together.ids.indexOf(p.id) % TRAINING.CABIN.SEATS.length : 0]!;
    if (this.jobOf(playerId)) this.movePlayer(p, TRAINING.START.x + 0.5, TRAINING.START.y + 0.5, layer);
    else this.movePlayer(p, x + 0.5, TRAINING.CABIN.y + dy + 0.5, layer);
    return true;
  }

  /** 시작 이야기의 땅을 처음처럼 되돌린다. 사람이 서 있거나 캐고 있는 자리는 그대로 둔다. */
  private regrowTraining(layer: number): void {
    const here = [...this.players.values()].filter((p) => p.connected && p.layer === layer), using = new Set(here.flatMap((p) => p.gather?.tile ? [tileKey(p.gather.tile)] : []));
    for (const { coord } of this.world.getModifiedTiles()) {
      if (coord.layer !== layer || using.has(tileKey(coord)) || here.some((p) => Math.hypot(coord.x + 0.5 - p.x, coord.y + 0.5 - p.y) < 1.3)) continue;
      const tile = trainingTile(coord.x, coord.y);
      if (this.world.getTile(coord).object !== tile.object) this.world.setTile(coord, tile);
    }
    for (const key of this.gatherGot.keys()) if (key.endsWith(`,${layer}`) && !using.has(key)) this.gatherGot.delete(key);
  }

  /** 함께 시작한 일행: 모두 고르면 같이 떨어지고, 떨어진 숲의 재료는 여럿이 써도 모자라지 않게 다시 찬다. */
  private tickParty(dt: number): void {
    const party = this.nights?.party;
    if (!party?.layer) return;
    const here = [...this.players.values()].filter((p) => p.layer === party.layer);
    if (!here.length) { delete this.nights!.party; return; }
    if (!party.fell) {
      const all = this.aboard(party), ready = all.filter((p) => this.jobOf(p.id)).length;
      if (!ready) return;
      if (ready * 2 >= all.length) party.waited += dt;
      if (ready === all.length || party.waited >= START_PARTY.WAIT_SECONDS) party.fell = true;
      return;
    }
    this.partyRegrow -= dt;
    if (this.partyRegrow > 0) return;
    this.partyRegrow = START_PARTY.REGROW_SECONDS;
    if (here.some((p) => p.connected && !this.inCabin(p.id) && (this.lessonOf(p.id) === 'gather' || this.lessonOf(p.id) === 'spear'))) this.regrowTraining(party.layer);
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
    this.tickParty(LESSON_FOE.RETRY_SECONDS);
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
  public jobOf(playerId = this.localPlayerId): CatId | null {
    const name = this.players.get(playerId)?.name, job = name === undefined ? null : this.nights?.jobs?.[`job:${name}`];
    return isCatId(job) ? job : null;
  }

  /** 직업은 한 번만 고른다. 그 분류가 15보다 낮으면 15에서 시작한다. */
  public tryChooseJob(job: unknown, playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    if (!p || !this.nights || !isCatId(job) || this.jobOf(playerId)) return false;
    const learned = this.nights.lessons?.[lessonKey(p.name)];
    (this.nights.jobs ??= {})[`job:${p.name}`] = job;
    (this.nights.disciplines ??= {})[`${job}:${p.name}`] = Math.max(this.catXp(job, playerId), catXpFor(JOB_LEVEL));
    this.emitToast(`${CATS[job].icon} 직업: ${CATS[job].name}! ${CATS[job].name} 레벨 ${this.catLevel(job, playerId)}에서 시작해요. 가방의 ‘스킬’에서 배우세요.`, playerId);
    const party = this.nights.party;
    if (party && party.layer === p.layer && !party.fell) for (const o of this.aboard(party)) if (o.id !== p.id) this.emitToast(`${p.name}님이 ${CATS[job].icon} ${CATS[job].name} 장비를 챙겼어요.`, o.id);
    // 처음 온 사람은 여기서부터 배운다. 예전 순서로 이미 다 배운 사람은 바로 본대로 간다.
    if (this.nights.lessons && learned === undefined) this.setLesson(p, 0);
    if (p.layer > 0 && (learned ?? 0) >= LESSON.DONE) this.leaveTraining(p);
    return true;
  }

  /** 만드는 데 모자란 해금. 없으면 null. */
  public craftNeed(spec: CraftedSpec, playerId = this.localPlayerId): readonly [CatId, number] | null {
    return this.nights && spec.need && !this.hasUnlock(spec.need[0], spec.need[1], playerId) ? spec.need : null;
  }

  /** 무기를 쓰는 데 모자란 해금. 스탯 전에 만든 것과 전설 무기는 누구나 쓴다. */
  public useNeed(stack: ItemStack, playerId = this.localPlayerId): readonly [CatId, number] | null {
    const spec = stack.forge && !stack.forge.old ? craftedByItem(stack.id) : undefined;
    return spec?.kind === 'weapon' && !spec.anyone ? this.craftNeed(spec, playerId) : null;
  }

  public canProcess(spec: ProcessSpec, playerId = this.localPlayerId): boolean {
    return this.hasUnlock(spec.skill === 'cook' ? 'cook' : 'process', spec.level, playerId);
  }

  protected learnCook(p: PlayerState): void { this.train(p, 'cook', CAT_XP.COOK); }

  /** 캐는 간격의 배율(강화를 뺀 것). 땅의 것에는 ‘캐는 속도’, 사체에는 ‘손질 속도’가 더 붙는다. */
  protected gatherPace(p: PlayerState): number {
    return (this.petOf(p.id)?.kind === 'grazer' ? 1 - PET.GATHER : 1) * (1 - this.wornStats(p).gather) * (1 - ABILITY_FX.DEX_GATHER * this.ability('dex', p.id));
  }
}
