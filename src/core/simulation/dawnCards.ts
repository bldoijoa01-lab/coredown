/** 밤을 버티면 고르는 보상 카드. 효과는 그 월드에서 계속 유지된다. */
export type CardId = 'pierce' | 'twin' | 'tower' | 'thorns' | 'mend' | 'mines' | 'mechanic' | 'marksman' | 'overcharge';
export type CardGroup = '화력' | '기지' | '개척자' | '도박';

export const CARDS: Record<CardId, { readonly name: string; readonly group: CardGroup; readonly effect: string }> = {
  pierce: { name: '관통탄', group: '화력', effect: '포탑과 총의 탄이 적 2마리를 뚫고 나가요.' },
  twin: { name: '쌍열 포신', group: '화력', effect: '포탑이 1.6배 빨리 쏴요. 탄약도 그만큼 빨리 써요.' },
  tower: { name: '망루', group: '화력', effect: '포탑 사거리가 25% 늘어요.' },
  thorns: { name: '가시 벽', group: '기지', effect: '벽을 때린 적이 피해 12를 받아요.' },
  mend: { name: '자가 수리', group: '기지', effect: '새벽마다 벽이 다 고쳐지고, 그 밤에 부서진 벽도 다시 서요.' },
  mines: { name: '지뢰 공장', group: '기지', effect: '지금부터 새벽마다 한 사람에 충격 지뢰를 2개씩 받아요.' },
  mechanic: { name: '전투 수리공', group: '개척자', effect: '렌치 수리량이 2배예요.' },
  marksman: { name: '명사수', group: '개척자', effect: '소총이 대장에게 주는 피해가 2.5배예요.' },
  overcharge: { name: '과충전', group: '도박', effect: '포탑 피해가 50% 늘지만, 포탑이 전력을 1.5배 써요.' },
};
export const CARD_IDS = Object.keys(CARDS) as CardId[];

export const CARD_FX = {
  PIERCE: 2, TWIN_INTERVAL: 1 / 1.6, TOWER_RANGE: 1.25, THORNS_DAMAGE: 12, MINES_PER_PLAYER: 2,
  MECHANIC_REPAIR: 2, MARKSMAN_DAMAGE: 2.5, OVERCHARGE_DAMAGE: 1.5, OVERCHARGE_WATTS: 1.5,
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
  readonly lost: number;
  /** 첫 표 뒤로 남은 시간. 표가 없으면 null. */
  voteTimer: number | null;
}

/** 아직 없는 카드에서 뽑는다. 다시 뽑을 때는 방금 나온 카드를 되도록 피한다. */
export function drawCards(owned: readonly CardId[], count: number, rand: (i: number) => number, avoid: readonly CardId[] = []): CardId[] {
  const shuffled = CARD_IDS.filter((id) => !owned.includes(id))
    .map((id, i) => ({ id, key: rand(i) + (avoid.includes(id) ? 1 : 0) }))
    .sort((a, b) => a.key - b.key);
  return shuffled.slice(0, count).map((c) => c.id);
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
