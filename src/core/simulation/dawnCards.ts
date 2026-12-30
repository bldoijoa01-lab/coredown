/** 밤을 버티면 고르는 보상 카드. 효과는 그 월드에서 계속 유지된다. */
export type CardId =
  | 'pierce' | 'twin' | 'tower' | 'lastblast' | 'chain' | 'execute' | 'recycle' | 'firstshot' | 'fire' | 'frost'
  | 'thorns' | 'mend' | 'mines' | 'sticky' | 'double' | 'shockwall' | 'door' | 'backup' | 'rearm' | 'decoy'
  | 'mechanic' | 'marksman' | 'phoenix' | 'bombbag' | 'comrade' | 'rescue' | 'commander' | 'snack' | 'molotov' | 'laststand'
  | 'overcharge' | 'blood' | 'glass' | 'dim' | 'black' | 'allin' | 'oneleg' | 'greed' | 'silence' | 'bowl';
export type CardGroup = '화력' | '기지' | '개척자' | '도박';
export type CardRarity = 'common' | 'rare' | 'legend';

export interface CardInfo {
  readonly name: string;
  readonly group: CardGroup;
  readonly rarity: CardRarity;
  readonly effect: string;
  /** 혼자인 월드에서는 뽑지 않는다. */
  readonly coop?: boolean;
  /** 고르는 순간('now') 또는 다음 밤('night')에만 쓰이고 사라져 다시 나올 수 있다. */
  readonly once?: 'now' | 'night';
}

export const CARDS: Record<CardId, CardInfo> = {
  pierce: { name: '관통탄', group: '화력', rarity: 'rare', effect: '포탑과 총의 탄이 적 2마리를 뚫고 나가요.' },
  twin: { name: '쌍열 포신', group: '화력', rarity: 'rare', effect: '포탑이 1.6배 빨리 쏴요.' },
  tower: { name: '망루', group: '화력', rarity: 'common', effect: '포탑 사거리가 25% 늘어요.' },
  lastblast: { name: '폭발 최후', group: '화력', rarity: 'common', effect: '적이 부순 포탑이 터지며 둘레 3칸의 적에게 피해 60을 줘요.' },
  chain: { name: '연쇄 번개', group: '화력', rarity: 'legend', effect: '포탑에 맞은 적에서 가까운 적 2마리로 번개가 튀어 절반 피해를 줘요.' },
  execute: { name: '처형', group: '화력', rarity: 'rare', effect: '체력이 15% 아래로 떨어진 적은 바로 쓰러져요. 대장은 빼고요.' },
  recycle: { name: '탄약 재활용', group: '화력', rarity: 'common', effect: '포탑과 활이 30% 확률로 탄약고의 탄약이나 가방의 화살을 아껴요.' },
  firstshot: { name: '첫 발', group: '화력', rarity: 'common', effect: '아직 다치지 않은 적을 때리면 피해가 2배예요.' },
  fire: { name: '화염탄', group: '화력', rarity: 'rare', effect: '포탑과 총에 맞은 적이 3초 동안 불타며 피해 12를 더 받아요.' },
  frost: { name: '냉기탄', group: '화력', rarity: 'rare', effect: '포탑과 총에 맞은 적이 1.5초 동안 30% 느려져요.' },
  thorns: { name: '가시 벽', group: '기지', rarity: 'common', effect: '벽을 때린 적이 피해 12를 받아요.' },
  mend: { name: '자가 수리', group: '기지', rarity: 'rare', effect: '새벽마다 벽이 다 고쳐지고, 그 밤에 부서진 벽도 다시 서요.' },
  mines: { name: '화살 공방', group: '기지', rarity: 'common', effect: '지금부터 새벽마다 한 사람에 화살을 20발씩 받아요.' },
  sticky: { name: '끈끈이 바닥', group: '기지', rarity: 'common', effect: '전기 울타리·방전 코일 둘레 2칸에서 적이 40% 느려져요.' },
  double: { name: '이중 벽', group: '기지', rarity: 'rare', effect: '벽마다 하룻밤에 한 번, 부서질 때 체력 절반으로 버텨요.' },
  shockwall: { name: '전류 벽', group: '기지', rarity: 'rare', effect: '벽을 때린 적이 피해 8을 받고 1초 동안 느려져요.' },
  door: { name: '자동문', group: '기지', rarity: 'rare', effect: '우리 팀은 직접 지은 벽을 그냥 지나다녀요. 적은 못 지나가요.' },
  backup: { name: '비상 발전', group: '기지', rarity: 'common', effect: '밤에 전기가 모자라면 기지가 80W를 더 내요. 하룻밤에 90초까지예요.' },
  rearm: { name: '함정 재장전', group: '기지', rarity: 'common', effect: '지뢰가 터진 뒤 그 자리에서 한 번 더 터져요.' },
  decoy: { name: '미끼 인형', group: '기지', rarity: 'common', effect: '새벽마다 한 사람에 미끼 설비를 1개씩 받아요. 달리는 좀비도 꾀어요.' },
  mechanic: { name: '전투 수리공', group: '개척자', rarity: 'common', effect: '렌치 수리량이 2배예요.' },
  marksman: { name: '명사수', group: '개척자', rarity: 'common', effect: '활이 대장에게 주는 피해가 2.5배예요.' },
  phoenix: { name: '불사조', group: '개척자', rarity: 'legend', effect: '사람마다 하루에 한 번, 쓰러질 피해를 받아도 체력 40%로 일어서요.' },
  bombbag: { name: '폭탄 배낭', group: '개척자', rarity: 'rare', effect: '구르면 그 자리에 폭탄을 떨어뜨려 둘레 적에게 피해 35를 줘요. 우리는 안 다쳐요.' },
  comrade: { name: '전우애', group: '개척자', rarity: 'common', effect: '팀원과 6칸 안에 있으면 받는 피해가 25% 줄어요.', coop: true },
  rescue: { name: '빠른 구조', group: '개척자', rarity: 'common', effect: '쓰러진 팀원을 1초 만에 일으켜요.', coop: true },
  commander: { name: '지휘관', group: '개척자', rarity: 'rare', effect: '핑을 찍은 곳의 적들이 12초 동안 피해를 30% 더 받아요.' },
  snack: { name: '야식', group: '개척자', rarity: 'common', effect: '밤에는 배가 꺼지지 않아요.' },
  molotov: { name: '화염병', group: '개척자', rarity: 'common', effect: '새벽마다 한 사람에 화염병을 2개씩 받아요. 던지면 둘레 적이 불타요.' },
  laststand: { name: '최후의 저항', group: '개척자', rarity: 'legend', effect: '코어 체력이 30% 아래면 모든 피해가 50% 늘고, 우리가 받는 피해는 30% 줄어요.' },
  overcharge: { name: '과충전', group: '도박', rarity: 'rare', effect: '포탑 피해가 50% 늘지만, 포탑이 전력을 1.5배 써요.' },
  blood: { name: '피의 신호', group: '도박', rarity: 'rare', effect: '다음 밤을 버티면 카드를 2장 골라요. 대신 그 밤의 적이 30% 늘어요.', once: 'night' },
  glass: { name: '유리 요새', group: '도박', rarity: 'rare', effect: '포탑 사거리가 20%, 연사가 25% 늘지만, 벽이 피해를 1.5배 받아요.' },
  dim: { name: '꺼진 불', group: '도박', rarity: 'common', effect: '적이 절반 거리에서만 사람을 알아채고 소음도 절반만 들어요. 대신 불빛이 30% 좁아져요.' },
  black: { name: '검은 결정', group: '도박', rarity: 'legend', effect: '우리가 주는 모든 피해가 40% 늘지만, 밤마다 대장이 하나 더 와요.' },
  allin: { name: '올인', group: '도박', rarity: 'rare', effect: '바로 전설 카드 1장을 받아요. 대신 지금 코어와 벽의 체력이 절반이 돼요.', once: 'now' },
  oneleg: { name: '외다리 방어', group: '도박', rarity: 'rare', effect: '지금 포탑이 가장 많은 쪽의 포탑 피해가 60% 늘고, 반대쪽은 20% 줄어요.' },
  greed: { name: '광부의 욕심', group: '도박', rarity: 'rare', effect: '캐는 광석이 2배예요. 대신 밤이 1분 20초 길어지고 적이 20% 늘어요.' },
  silence: { name: '침묵', group: '도박', rarity: 'common', effect: '다음 밤의 적이 30% 줄어요. 대신 그 새벽에는 카드가 없어요.', once: 'night' },
  bowl: { name: '여섯 번째 그릇', group: '도박', rarity: 'common', effect: '고르기 전에는 아무도 몰라요. 좋은 카드일 수도, 빈 그릇일 수도 있어요.', once: 'now' },
};
export const CARD_IDS = Object.keys(CARDS) as CardId[];

/** 끈 규칙에 기대는 카드는 뽑기에서 뺀다. */
export function isParkedCard(id: CardId): boolean {
  if ((id === 'backup' || id === 'overcharge')) return true;
  if (id === 'snack') return true;
  // 지뢰와 화염병은 없앴다.
  return id === 'recycle' || id === 'molotov' || id === 'rearm';
}
/** 한 번 얻으면 계속 남는 카드. */
export const LASTING_CARDS = CARD_IDS.filter((id) => !CARDS[id].once);

export const CARD_FX = {
  PIERCE: 2, TWIN_INTERVAL: 1 / 1.6, TOWER_RANGE: 1.25, THORNS_DAMAGE: 12, ARROWS_PER_PLAYER: 20,
  MECHANIC_REPAIR: 2, MARKSMAN_DAMAGE: 2.5, OVERCHARGE_DAMAGE: 1.5, OVERCHARGE_WATTS: 1.5,
  LAST_BLAST: { radius: 3, damage: 60 }, CHAIN: { targets: 2, radius: 3.5, share: 0.5 }, EXECUTE_BELOW: 0.15, RECYCLE_CHANCE: 0.3, FIRST_SHOT: 2,
  BURN_SECONDS: 3, BURN_DPS: 4, FROST_SECONDS: 1.5, FROST_SPEED: 0.7,
  STICKY_RADIUS: 2, STICKY_SPEED: 0.6, SHOCK_WALL_DAMAGE: 8, SHOCK_WALL_SECONDS: 1, BACKUP_WATTS: 80, BACKUP_SECONDS: 90, REARM_SECONDS: 1.5, DECOYS_PER_PLAYER: 1,
  PHOENIX_HP: 0.4, BOMB: { radius: 2.2, damage: 35, fuse: 0.6 }, COMRADE_RADIUS: 6, COMRADE_DAMAGE: 0.75, RESCUE_SECONDS: 1,
  MARK_RADIUS: 3, MARK_SECONDS: 12, MARK_DAMAGE: 1.3, MOLOTOV_BURN_SECONDS: 6,
  LAST_STAND_BELOW: 0.3, LAST_STAND_DAMAGE: 1.5, LAST_STAND_HURT: 0.7,
  BLOOD_ENEMIES: 1.3, GLASS_RANGE: 1.2, GLASS_INTERVAL: 1 / 1.25, GLASS_WALL_HURT: 1.5, DIM_SIGHT: 0.5, DIM_NOISE: 0.5, DIM_LIGHT: 0.7,
  BLACK_DAMAGE: 1.4, ONE_LEG_FRONT: 1.6, ONE_LEG_BACK: 0.8, GREED_ORE: 2, GREED_NIGHT_PACE: 0.75, GREED_ENEMIES: 1.2, SILENCE_ENEMIES: 0.7,
} as const;

/** 새벽 결산과 고르기 전인 카드. */
export interface DawnState {
  readonly night: number;
  options: CardId[];
  /** 플레이어별로 고른 칸. */
  votes: Record<string, number>;
  rerolled: boolean;
  /** 기지 피해가 없었는지. 없으면 4장이다. */
  readonly clean: boolean;
  readonly kills: number;
  /** 사람마다 잡은 수. 나머지는 포탑·함정 몫이다. */
  readonly killsBy?: readonly (readonly [string, number])[];
  readonly lost: number;
  /** 앞으로 더 고를 수 있는 장수. 없으면 1. */
  picks?: number;
  /** 첫 표 뒤로 남은 시간. 표가 없으면 null. */
  voteTimer: number | null;
}

/** 밤이 갈수록 희귀·전설이 잘 나온다. */
const rarityWeight = (rarity: CardRarity, night: number): number =>
  rarity === 'common' ? 1 : rarity === 'rare' ? Math.min(1, 0.35 + night * 0.06) : Math.min(0.6, 0.05 + night * 0.035);

/** 아직 없는 카드에서 뽑는다. 다시 뽑을 때는 방금 나온 카드를 되도록 피한다. */
export function drawCards(
  owned: readonly CardId[], count: number, rand: (i: number) => number, avoid: readonly CardId[] = [], night = 1, solo = false, only?: CardRarity,
): CardId[] {
  const left = CARD_IDS.filter((id) => !owned.includes(id) && !isParkedCard(id) && !(solo && CARDS[id].coop) && (!only || CARDS[id].rarity === only));
  // 남는 카드를 다 모았으면 한 번짜리 카드만 되풀이해 권하지 않는다.
  if (!left.some((id) => !CARDS[id].once)) return [];
  return left
    .filter((id) => id !== 'allin' || left.some((other) => CARDS[other].rarity === 'legend'))
    .map((id) => ({ id, key: Math.max(1e-9, rand(CARD_IDS.indexOf(id))) ** (1 / rarityWeight(CARDS[id].rarity, night)) - (avoid.includes(id) ? 1 : 0) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, count).map((c) => c.id);
}

/** 가장 많은 표. 동점이면 방장이 고른 것, 방장 표가 동점에 없으면 앞의 카드. 표가 없으면 null. */
export function tallyVotes(votes: Readonly<Record<string, number>>, captainId: string | null): number | null {
  const counts = new Map<number, number>();
  for (const v of Object.values(votes)) counts.set(v, (counts.get(v) ?? 0) + 1);
  if (!counts.size) return null;
  const best = Math.max(...counts.values());
  const tied = [...counts].filter(([, n]) => n === best).map(([v]) => v).sort((a, b) => a - b);
  const captain = captainId === null ? undefined : votes[captainId];
  return captain !== undefined && tied.includes(captain) ? captain : tied[0]!;
}
