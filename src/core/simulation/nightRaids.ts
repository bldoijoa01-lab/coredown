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
  /** 해가 떠도 남은 적은 이만큼 더 싸우다 물러난다. */
  RETREAT_SECONDS: 60,
  /** 처음 며칠은 일부러 약하다. */
  GENTLE_NIGHTS: 3,
  NOISE_PER_TILE: 0.015,
  NOISE_MAX: 0.5,
  NOISE_MAX_GENTLE: 0.2,
  MAX_ENEMIES: 60,
  VOTE_SECONDS: 45,
  /** 이 시각까지 고르지 않으면 표대로(없으면 첫 카드로) 정한다. */
  PICK_UNTIL: 0.7,
} as const;

export interface NightAttack {
  readonly nestId: number;
  readonly directionRad: number;
  readonly directionLabel: string;
  /** 첫날 밤은 이름 없는 약한 돌격형이다. */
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
  /** 만들어 둔 건물(사람마다, 건물 id별). */
  kits?: Record<string, Record<string, number>>;
  /** 제작소 예약. 앞에서부터 제작소 수만큼 동시에 만든다. */
  orders?: { id: string; owner: string; left: number }[];
  /** 제작소가 놓인 칸. */
  workshops?: string[];
  /** 핵 갑옷이 마지막으로 버틴 날(사람마다). */
  armorUsed?: Record<string, number>;
  /** 탄약 공장이 만들어 둔 내 총알. */
  bullets?: number;
  /** 이번 밤에 모두 쓰러진 적이 있다. 새벽 카드가 없다. */
  wiped?: boolean;
  /** 외다리 방어가 키우는 쪽(라디안). */
  stance?: number | null;
}

export const createNights = (): NightState => ({
  night: 1, planned: false, started: false, attacks: [], waves: 0, sent: 0, noise: 0, remaining: 0, hold: 0,
  damaged: false, raided: false, lost: false, killsAt: 0, cards: [], dawn: null,
});

export const cloneNights = (n: NightState): NightState => ({
  ...n, meal: n.meal && { ...n.meal }, shield: n.shield && { ...n.shield }, greatVotes: [...(n.greatVotes ?? [])], armorUsed: n.armorUsed && { ...n.armorUsed },
    kits: n.kits && Object.fromEntries(Object.entries(n.kits).map(([k, v]) => [k, { ...v }])), orders: n.orders?.map((o) => ({ ...o })), workshops: n.workshops && [...n.workshops],
  mods: Object.fromEntries(Object.entries(n.mods ?? {}).map(([k, v]) => [k, { ...v }])), ammo: n.ammo && { ...n.ammo }, tech: n.tech && cloneTech(n.tech),
    outposts: n.outposts && cloneOutposts(n.outposts), raidOn: n.raidOn && [...n.raidOn], events: n.events && cloneEvents(n.events),
  attacks: n.attacks.map((a) => ({ ...a })), cards: [...n.cards], braced: [...(n.braced ?? [])], phoenix: [...(n.phoenix ?? [])],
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
export const waveTimes = (waves: number): readonly number[] => (waves >= 3 ? NIGHT.WAVES_THREE : NIGHT.WAVES_TWO);
export const bossStrength = (night: number): number => 1 + (night / 5 - 1) * 0.6;

const SIZE_BY_RAID: Record<RaidTypeId, number> = { rush: 1.6, tunnel: 0.7, blackout: 1, siege: 0.8, swoop: 1.2, breach: 0.7, miasma: 0.8 };
const LESSONS: Record<number, readonly [RaidTypeId | null, number]> = { 1: [null, 4], 2: ['rush', 10], 3: ['tunnel', 4], 4: ['blackout', 5] };

const angleGap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** 그 밤에 올 방향과 유형. 남은 둥지에서만 오므로 둥지가 없으면 빈 목록이다. */
export function planAttacks(
  night: number,
  nests: readonly NestEntity[],
  core: { readonly x: number; readonly y: number; readonly layer: number },
  seen: (raid: RaidTypeId) => boolean,
  rand: (i: number) => number,
  /** 적의 수를 정하는 밤. 대습격을 깨지 않으면 여기서 멈춘다. */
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

/** 대습격을 깨지 않았을 때 밤의 세기가 멈추는 밤. */
export const strengthCap = (tier: number): number => 6 + tier * 5;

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
