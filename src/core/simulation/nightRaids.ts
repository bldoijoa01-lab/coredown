import type { RichSite } from './riches';
import { FOCUS_KINDS, type FocusKind } from './focus';
import { cloneAbility, type AbilityState } from './abilities';
import type { PetRecord } from './pets';
import type { UsedLot } from '../items/materialLevel';
import { cloneBook, type BookState } from './skillBook';
import type { CatId } from './skillCats';
import type { StatId } from './skills';
import type { Forge } from '../items/itemTypes';
import type { DodamState } from './dodam';
import type { ExpeditionSite } from './expeditions';
import { cloneEvents, type DayEvent } from './dayEvents';
import { cloneOutposts, type Outpost } from './outposts';
import { cloneTech, type TechState } from './research';
import type { AmmoKind, BuildingMod } from './build';
import { BALANCE } from '../config/balance';
import type { NestEntity } from './entities';
import type { CardId, DawnState } from './dawnCards';
import { RAID_FIRST_TIME_SCALE, nestRaid, type RaidTypeId } from './namedRaids';
import { directionLabel } from './threatSystem';

/** 새 월드의 밤마다 오는 습격. 수치는 초안이며 플레이테스트로 조정한다. */
export const NIGHT = {
  /** 낮에 계획을 못 세웠어도 해가 진 뒤 이 시간까지는 그 밤의 습격을 정한다. */
  LATE_PLAN_SECONDS: 170,
  LATE_WARN_SECONDS: 25,
  /** 늦게 시작한 밤에 차수가 한꺼번에 몰리지 않게 띄우는 시간. */
  WAVE_GAP_SECONDS: 20,
  DUSK: 0.8,
  SECONDS: 0.4 * BALANCE.DAY_CYCLE_SECONDS,
  /** 이 시각까지 준비가 끝나야 그날 밤부터 습격이 온다. */
  PLAN_UNTIL: 0.77,
  WARN_SECONDS: 60,
  /** 해가 진 뒤 각 차수가 출발하는 초. */
  WAVES_TWO: [10, 110],
  WAVES_THREE: [10, 80, 150],
  /** 첫 밤은 어둠이 깔리고 눈이 켜질 시간을 준 뒤에 온다. */
  WAVES_FIRST: [32, 120],
  /** 해가 떠도 남은 적은 이만큼 더 싸우다 물러난다. */
  RETREAT_SECONDS: 60,
  /** 볕을 쬔 좀비가 쓰러지기까지의 시간. */
  SUN_SECONDS: 12,
  /** 처음 며칠은 일부러 약하다. */
  GENTLE_NIGHTS: 3,
  NOISE_PER_TILE: 0.015,
  NOISE_MAX: 0.5,
  NOISE_MAX_GENTLE: 0.2,
  MAX_ENEMIES: 60,
  /** 대습격으로 올린 상한을 넘으면 이만큼의 밤마다 1밤어치씩 더 세진다. */
  DRIFT_NIGHTS: 2,
  /** 이 밤까지 대습격을 치르지 않으면 그날 밤 저절로 온다. 치른 뒤에도 같은 간격이다. */
  GREAT_DEADLINE: 25,
  /** 이미 기한이 지난 예전 월드에 주는 말미. */
  GREAT_GRACE: 3,
  /** 둥지가 하나도 없을 때 아무 방향에서나 오는 습격의 크기. */
  NO_NEST_SCALE: 0.7,
  VOTE_SECONDS: 45,
  /** 이 시각까지 고르지 않으면 표대로(없으면 첫 카드로) 정한다. */
  PICK_UNTIL: 0.7,
} as const;

export interface NightAttack {
  readonly nestId: number;
  readonly directionRad: number;
  readonly directionLabel: string;
  /** 첫날 밤은 이름 없는 약한 달리는 좀비다. */
  readonly raid: RaidTypeId | null;
  readonly firstTime: boolean;
  /** 소음을 더하기 전, 혼자·보통 난이도의 적 수. */
  readonly size: number;
}

export interface NightState {
  /** 지금 준비하거나 치르는 밤. 기지를 켠 뒤 겪은 밤만 센다. */
  night: number;
  planned: boolean;
  started: boolean;
  attacks: NightAttack[];
  waves: number;
  sent: number;
  /** 소음으로 늘어난 비율(0~). 해가 지면 굳는다. */
  noise: number;
  /** 남은 습격대. 저장을 불러오면 이 값이 있을 때 마지막 차수를 다시 보낸다. */
  remaining: number;
  /** 다음 차수를 잠깐 미루는 초(저장을 불러온 직후). */
  hold: number;
  damaged: boolean;
  /** 습격이 잡혀 있던 밤인지. 둥지가 하나도 없는 밤에는 보상도 없다. */
  raided: boolean;
  /** 이 밤에 코어를 잃었다. 보상 없이 같은 밤을 다시 겪는다. */
  lost: boolean;
  /** 창고에서 쓴 기록(오래된 것부터). */
  ledger?: { day: number; name: string; id: number; count: number }[];
  /** 그 밤에 사람마다 잡은 수(이름). */
  tally?: Record<string, number>;
  killsAt: number;
  cards: CardId[];
  dawn: DawnState | null;
  /** 마지막으로 정해진 카드와, 그 자리에서 일어난 일. */
  lastPick?: { readonly id: CardId; readonly note: string } | null;
  /** 오늘 밤 이중 벽을 이미 쓴 자리. */
  braced?: string[];
  /** 오늘 불사조를 이미 쓴 사람. */
  phoenix?: string[];
  /** 오늘 밤 비상 발전을 쓴 초. */
  backupUsed?: number;
  /** 깬 대습격 수. 밤의 세기와 시대를 정한다. */
  tier?: number;
  /** 대습격을 치르지 않으면 저절로 오는 밤. */
  greatDue?: number;
  /** 이번 대습격이 기한이 되어 저절로 온 것인지. */
  forced?: boolean;
  /** 대습격 호출에 동의한 사람. */
  greatVotes?: string[];
  /** 이번 밤(또는 다음 밤)이 대습격인지. */
  great?: boolean;
  /** 코어를 잃은 횟수. 첫 번째는 모두 되살린다. */
  losses?: number;
  /** 코어를 잃은 뒤 약해지는 남은 밤 수. */
  weak?: number;
  /** 코어를 잃고 아직 새 밤이 오지 않았다. 도담이 설명한다. */
  fell?: boolean;
  /** 건물마다의 종류와 등급. 타일 키가 열쇠다. */
  mods?: Record<string, BuildingMod>;
  outposts?: Outpost[];
  /** 낮 사건과 그것을 굴린 날. */
  events?: DayEvent[];
  eventDay?: number;
  /** 반복 원정지. */
  sites?: ExpeditionSite[];
  /** 찾은 풍부한 광맥. */
  riches?: RichSite[];
  /** 사라진 도담을 찾는 이야기의 진도. */
  dodam?: DodamState;
  /** 둥지 씨앗을 부순 방향. 그 밤은 약하다. */
  calm?: number | null;
  /** 원정에서 찾은 고대 칩 수. 잃지 않는다. (예전 연구 자료 칸을 그대로 쓴다.) */
  data?: number;
  /** 제작에 쓴 고대 칩. 시대는 찾은 수(data)로 보므로 쓴 수를 따로 센다. */
  chipsSpent?: number;
  /** 오늘 밤의 밤참: 곡물이면 덜 아프고 버섯이면 빨리 낫는다. */
  meal?: { grain: boolean; mushroom: boolean };
  /** 보호막이 켜져 있는 끝과 다시 켤 수 있는 때(습격 시계 기준). */
  shield?: { until: number; ready: number };
  /** 노려진 전초기지 가운데 팀원이 곁에서 지킨 곳. */
  held?: string[];
  /** 오늘 밤 노려지는 전초기지의 타일 키. */
  raidOn?: string[];
  /** 연구. 코어가 깨져도 남는다. */
  tech?: TechState;
  /** 팀이 고른 특수탄과 남은 발. */
  ammo?: { type: AmmoKind; charges: number };
  handmadeAmmo?: boolean;
  ammoReserve?: number;
  /** 만들어 둔 건물(사람마다, 건물 id별). */
  kits?: Record<string, Record<string, number>>;
  /** 제작소 예약. 앞에서부터 제작소 수만큼 동시에 만든다. */
  orders?: WorkOrder[];
  /** 제작소가 놓인 칸. */
  workshops?: string[];
  /** 핵 갑옷이 마지막으로 버틴 날(사람마다). */
  armorUsed?: Record<string, number>;
  /** 옛 저장의 제작 숙련. adoptStats가 스탯으로 옮기고 지운다. */
  mastery?: Record<string, number>;
  /** 요리 숙련의 경험. 키는 `cook:이름`이다. */
  skills?: Record<string, number>;
  /** 스탯마다 쌓은 경험. 키는 `스탯:이름`이다. */
  stats?: Record<string, number>;
  /** 플레이어 레벨의 경험. 키는 `level:이름`이다. 이 칸이 없으면 레벨 전의 저장이다. */
  levels?: Record<string, number>;
  /** 스킬 12분류의 경험. 키는 `분류:이름`. */
  disciplines?: Record<string, number>;
  /** 고른 직업. 키는 `job:이름`이다. 이 칸이 없으면 스탯 전의 저장이다. */
  jobs?: Record<string, CatId | StatId>;
  /** 스탯 트리. 키는 `tree:이름`이다. 이 칸이 없으면 트리 전의 저장이다. */
  trees?: Record<string, unknown>;
  /** 배운 것과 연구 줄. 키는 `book:이름`. 이 칸이 없으면 네 스탯의 저장이다. */
  books?: Record<string, BookState>;
  /** 캐릭터 능력치(`able:이름`). */
  abilities?: Record<string, AbilityState>;
  /** 이름마다 길들인 동물. 키는 `pet:이름`. */
  pets?: Record<string, PetRecord>;
  /** 배우기 진도(LESSON). 키는 `lesson:이름`이다. */
  lessons?: Record<string, number>;
  /** 대기실에서 함께 출발해 같은 구조선에 탄 사람들. 모두 본대에 닿으면 사라진다. */
  party?: StartParty;
  /** 철거해서 다시 지어도 건설 경험을 주지 않을 건물 수. */
  razed?: Record<string, number>;
  /** 재료를 덜 들여 만든 건물의 수(건물별). 철거할 때 그만큼은 덜 돌려준다. */
  cheap?: Record<string, number>;
  /** 건설 스탯으로 코어를 강화했다. */
  fortified?: true;
  /** 코어 특화. 코어를 올리거나 대습격을 이겨 고른 차례대로다. */
  focus?: FocusKind[];
  /** 이번 밤에 코어의 충격파가 이미 터졌다. */
  waved?: boolean;
  /** 이번 밤에 모두 쓰러진 적이 있다. 새벽 카드가 없다. */
  wiped?: boolean;
  /** 외다리 방어가 키우는 쪽(라디안). */
  stance?: number | null;
}

/** 함께 시작한 사람들. `layer`는 함께 쓰는 시작 이야기의 층(아직 아무도 타지 않았으면 0)이다. */
export interface StartParty {
  ids: string[];
  layer: number;
  /** 반 넘게 골랐을 때부터 남은 사람을 기다린 시간(초). */
  waited: number;
  /** 떨어지기 시작했다. 늦게 고른 사람은 고르는 대로 뒤따라 떨어진다. */
  fell?: true;
}

/** 제작소 예약 하나. id는 건물이거나 장비 제작법이다. */
export interface WorkOrder {
  id: string;
  owner: string;
  left: number;
  /** 장비는 주문한 제작대(타일 키)에서 먼저 만든다. */
  at?: string;
  /** 부품 무기 주문의 재료·특성. 다 만들면 그 무기에 담긴다. */
  forge?: Forge;
  /** 손질: 몇 번 분량인지와 재료의 레벨. */
  n?: number;
  lv?: number;
  /** 쓴 재료. 취소하면 레벨까지 그대로 돌려준다. */
  used?: readonly UsedLot[];
  /** 스탯으로 줄어든 시간의 비율. */
  pace?: number;
  /** 건설 스탯으로 재료를 덜 들인 건물. */
  cheap?: true;
}

export const createNights = (): NightState => ({
  handmadeAmmo: true,
  night: 1, planned: false, started: false, attacks: [], waves: 0, sent: 0, noise: 0, remaining: 0, hold: 0,
  damaged: false, raided: false, lost: false, killsAt: 0, cards: [], dawn: null, jobs: {}, lessons: {}, books: {}, levels: {},
});

export const cloneNights = (n: NightState): NightState => ({
  ...n, mastery: n.mastery && { ...n.mastery }, skills: n.skills && { ...n.skills }, stats: n.stats && { ...n.stats }, levels: n.levels && { ...n.levels }, disciplines: n.disciplines && { ...n.disciplines }, pets: n.pets && { ...n.pets }, jobs: n.jobs && { ...n.jobs }, lessons: n.lessons && { ...n.lessons }, party: n.party && { ...n.party, ids: [...n.party.ids] }, books: n.books && Object.fromEntries(Object.entries(n.books).map(([k, b]) => [k, cloneBook(b)])), abilities: n.abilities && Object.fromEntries(Object.entries(n.abilities).map(([k, a]) => [k, cloneAbility(a)])), razed: n.razed && { ...n.razed }, cheap: n.cheap && { ...n.cheap }, ledger: n.ledger?.map((l) => ({ ...l })), tally: n.tally && { ...n.tally }, meal: n.meal && { ...n.meal }, shield: n.shield && { ...n.shield }, greatVotes: [...(n.greatVotes ?? [])], armorUsed: n.armorUsed && { ...n.armorUsed },
    kits: n.kits && Object.fromEntries(Object.entries(n.kits).map(([k, v]) => [k, { ...v }])), orders: n.orders?.map((o) => ({ ...o, ...(o.forge ? { forge: { ...o.forge, mats: [...o.forge.mats], ...(o.forge.part ? { part: { ...o.forge.part } } : {}) } } : {}) })), workshops: n.workshops && [...n.workshops],
  mods: Object.fromEntries(Object.entries(n.mods ?? {}).map(([k, v]) => [k, { ...v, ...(v.rounds ? { rounds: { ...v.rounds } } : {}) }])), ammo: n.ammo && { ...n.ammo }, tech: n.tech && cloneTech(n.tech),
    outposts: n.outposts && cloneOutposts(n.outposts), raidOn: n.raidOn && [...n.raidOn], events: n.events && cloneEvents(n.events), sites: n.sites?.map((s) => ({ ...s })), riches: n.riches?.map((r) => ({ ...r })), dodam: n.dodam && { ...n.dodam, ...(n.dodam.body ? { body: { ...n.dodam.body } } : {}) },
  attacks: n.attacks.map((a) => ({ ...a })), cards: [...n.cards], focus: n.focus && n.focus.filter((k) => FOCUS_KINDS.includes(k)), braced: [...(n.braced ?? [])], phoenix: [...(n.phoenix ?? [])],
  dawn: n.dawn ? { ...n.dawn, options: [...n.dawn.options], votes: { ...n.dawn.votes } } : null,
});

/** 저장을 불러온다. 싸우던 적은 저장되지 않으므로 마지막 차수를 다시 보낸다. */
export function resumeNights(saved: NightState): NightState {
  const n = cloneNights(saved);
  if (n.started && n.remaining > 0 && n.sent > 0) { n.sent -= 1; n.hold = 10; }
  n.remaining = 0;
  return n;
}

export const isBossNight = (night: number): boolean => night % 5 === 0;
export const waveTimes = (waves: number, night = 0): readonly number[] => (night === 1 && waves < 3 ? NIGHT.WAVES_FIRST : waves >= 3 ? NIGHT.WAVES_THREE : NIGHT.WAVES_TWO);
export const bossStrength = (night: number): number => 1 + (night / 5 - 1) * 0.6;

const SIZE_BY_RAID: Record<RaidTypeId, number> = { rush: 1.6, tunnel: 0.7, blackout: 1, siege: 0.8, swoop: 1.2, breach: 0.7, miasma: 0.8 };
const LESSONS: Record<number, readonly [RaidTypeId | null, number]> = { 1: [null, 4], 2: ['rush', 10], 3: ['tunnel', 4], 4: ['blackout', 5] };

const angleGap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 그 밤에 올 방향과 유형. */
export function planAttacks(
  night: number,
  nests: readonly NestEntity[],
  core: { readonly x: number; readonly y: number; readonly layer: number },
  seen: (raid: RaidTypeId) => boolean,
  rand: (i: number) => number,
  /** 적의 수를 정하는 밤(nightStrength). */
  strengthNight = night,
): NightAttack[] {
  const near = nests.filter((n) => n.layer === core.layer);
  if (!near.length) return [];
  const angleOf = (n: NestEntity): number => Math.atan2(n.y - core.y - 0.5, n.x - core.x - 0.5);
  const pick = (list: readonly NestEntity[], salt: number): NestEntity => list[Math.min(list.length - 1, Math.floor(rand(salt) * list.length))]!;
  const attack = (nest: NestEntity, raid: RaidTypeId | null, base: number): NightAttack => {
    const firstTime = night > 5 && raid !== null && !seen(raid);
    const directionRad = angleOf(nest);
    return { nestId: nest.id, directionRad, directionLabel: directionLabel(directionRad), raid, firstTime,
      size: base * (firstTime ? RAID_FIRST_TIME_SCALE : 1) * (night > 5 && nest.modifiers.includes('swarm') ? BALANCE.NEST_MOD_SWARM_COUNT_MULT : 1) };
  };

  const lesson = LESSONS[night];
  if (lesson) {
    const [raid, size] = lesson;
    const own = near.filter((n) => nestRaid(n) === raid);
    return [attack(pick(own.length ? own : near, night), raid, size)];
  }

  const growth = 9 + (Math.max(6, strengthNight) - 6) * 1.3;
  const boss = isBossNight(night);
  const attacks: NightAttack[] = [];
  if (boss) {
    const order = { small: 0, medium: 1, large: 2 } as Record<string, number>;
    const biggest = Math.max(...near.map((n) => order[n.sizeTier] ?? 0));
    attacks.push(attack(pick(near.filter((n) => (order[n.sizeTier] ?? 0) === biggest), night), 'siege', night === 5 ? 7 : growth * 0.7));
    if (night === 5) return attacks;
  } else {
    const nest = pick(near, night);
    const raid = nestRaid(nest);
    attacks.push(attack(nest, raid, (growth / 2) * SIZE_BY_RAID[raid]));
  }
  // 두 번째 방향은 첫 방향과 가장 멀리 떨어진 둥지 가운데서 고른다.
  const first = attacks[0]!;
  const others = near.filter((n) => n.id !== first.nestId)
    .sort((a, b) => angleGap(angleOf(b), first.directionRad) - angleGap(angleOf(a), first.directionRad));
  if (others.length) {
    const nest = pick(others.slice(0, Math.max(1, Math.ceil(others.length / 2))), night + 50);
    let raid = nestRaid(nest);
    if (raid === first.raid) {
      const rest = (['rush', 'tunnel', 'blackout'] as const).filter((r) => r !== first.raid);
      raid = rest[Math.min(rest.length - 1, Math.floor(rand(night + 90) * rest.length))]!;
    }
    attacks.push(attack(nest, raid, (growth / 2) * (boss ? 0.8 : 1) * SIZE_BY_RAID[raid]));
  }
  return attacks;
}

/** 대습격을 깬 수가 정하는 밤 세기의 기준. */
export const strengthCap = (tier: number): number => 6 + tier * 5;
/** 그 밤의 세기가 몇 번째 밤어치인지. 기준을 넘으면 날짜에 따라 천천히 오른다. */
export const nightStrength = (night: number, cap: number): number =>
  night <= cap ? night : cap + Math.floor((night - cap) / NIGHT.DRIFT_NIGHTS);

/** 둥지가 하나도 없는 밤: 아무 방향에서나 작은 규모로 온다. 둥지 번호는 음수라 사라졌다고 지우지 않는다. */
export function wildAttacks(
  night: number,
  core: { readonly x: number; readonly y: number; readonly layer: number },
  seen: (raid: RaidTypeId) => boolean,
  rand: (i: number) => number,
  strengthNight = night,
): NightAttack[] {
  const start = rand(3) * Math.PI * 2;
  const kinds = ['plains_nest', 'burrow_nest', 'thermal_nest'] as const;
  const stand = [0, Math.PI].map((turn, i) => ({
    id: -1 - i, layer: core.layer, sizeTier: 'small', modifiers: [],
    archetypeId: kinds[Math.min(kinds.length - 1, Math.floor(rand(night + 5 + i) * kinds.length))]!,
    x: core.x + 0.5 + Math.cos(start + turn) * 40, y: core.y + 0.5 + Math.sin(start + turn) * 40,
  })) as unknown as NestEntity[];
  return planAttacks(night, stand, core, seen, rand, strengthNight).map((a) => ({ ...a, size: a.size * NIGHT.NO_NEST_SCALE }));
}

/** 대습격: 서로 먼 세 방향에서 대장과 떼가 함께 온다. 둥지가 없어도 온다. */
export function planGreatRaid(
  tier: number,
  nests: readonly NestEntity[],
  core: { readonly x: number; readonly y: number; readonly layer: number },
  rand: (i: number) => number,
): NightAttack[] {
  const near = nests.filter((n) => n.layer === core.layer);
  const scale = 1 + tier * 0.5;
  const start = rand(7) * Math.PI * 2;
  return ([['siege', 8], ['rush', 16], ['blackout', 8]] as const).map(([raid, size], i) => {
    const wanted = start + (i * Math.PI * 2) / 3;
    const angleOf = (n: NestEntity): number => Math.atan2(n.y - core.y - 0.5, n.x - core.x - 0.5);
    const nest = [...near].sort((a, b) => angleGap(angleOf(a), wanted) - angleGap(angleOf(b), wanted))[0];
    const directionRad = nest ? angleOf(nest) : Math.atan2(Math.sin(wanted), Math.cos(wanted));
    return { nestId: nest?.id ?? -1, directionRad, directionLabel: directionLabel(directionRad), raid, firstTime: false, size: size * scale };
  });
}

/** 신호가 기본 반경보다 넓어진 만큼 적이 늘어난다. */
export function noiseBonus(night: number, extraTiles: number): number {
  return Math.min(night <= NIGHT.GENTLE_NIGHTS ? NIGHT.NOISE_MAX_GENTLE : NIGHT.NOISE_MAX, Math.max(0, extraTiles) * NIGHT.NOISE_PER_TILE);
}

/** 한 방향에서 밤새 오는 수. 인원과 난이도, 소음을 더한다. */
export function attackCount(attack: NightAttack, scale: number, noise: number, attacks = 1): number {
  const minimum = attack.raid === 'siege' ? 3 : 2;
  return Math.min(Math.floor(NIGHT.MAX_ENEMIES / attacks), Math.max(minimum, Math.round(attack.size * scale * (1 + noise))));
}

/** k번째 차수의 몫. 나머지는 뒤 차수로 몰려 마지막이 가장 크다. */
export const waveShare = (total: number, waves: number, k: number): number => Math.floor(total / waves) + (k >= waves - (total % waves) ? 1 : 0);

const GROWTH = ['stats', 'levels', 'disciplines', 'jobs', 'lessons', 'trees', 'books', 'abilities', 'skills', 'pets', 'mastery'] as const;
const ownerOf = (key: string): string => key.slice(key.indexOf(':') + 1);
/** 그 이름으로 쌓은 스탯·레벨·직업·트리·배우기·숙련이 있는지. */
export const hasGrowth = (n: NightState, name: string): boolean => GROWTH.some((k) => Object.keys(n[k] ?? {}).some((key) => (k === 'mastery' ? key : ownerOf(key)) === name));
/** 이름마다 쌓은 기록을 새 이름으로 옮긴다. keep이면 옛 이름에도 남긴다. */
export function carryGrowth(n: NightState, from: string, to: string, keep = false): NightState {
  const out: Record<string, unknown> = { ...n };
  for (const k of GROWTH) {
    const all = cloneNights(n)[k] as Record<string, unknown> | undefined;
    if (!all) continue;
    out[k] = Object.fromEntries(Object.entries(all).flatMap(([key, value]) => {
      if ((k === 'mastery' ? key : ownerOf(key)) !== from) return [[key, value]];
      const moved = [key.slice(0, key.length - from.length) + to, value];
      return keep ? [[key, value], k === 'books' ? [moved[0], cloneBook(value as BookState)] : k === 'abilities' ? [moved[0], cloneAbility(value as AbilityState)] : moved] : [moved];
    }));
  }
  return out as unknown as NightState;
}
