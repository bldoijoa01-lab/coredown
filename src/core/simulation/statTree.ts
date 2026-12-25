/**
 * 스탯 트리(docs/GAME_DESIGN.md '스탯 트리와 연구'). 레벨이 오르면 포인트를 받고, 포인트로 칸을 찍고,
 * 연구 시간이 실제 시각으로 지나면 열린다. 사람 이름마다 `nights.trees`에 저장한다. 값은 초안이다.
 *
 * 칸 번호는 스탯 × 48 + 구간 × 4 + 자리(0~2 작은 칸, 3 큰 칸)이다. 열두 구간(60레벨)이 꼭 찬다. 큰 칸은 STATS의 해금이다.
 */
import { JOB_LEVEL, SKILL_FX, STATS, STAT_IDS, carcassCut, gatherCut, statBoost, type StatId } from './skills';
import { MASTERY } from '../combat/crafted';

export interface TreeBand { readonly level: number; readonly small: number; readonly big: number; /** 연구 시간(분). */ readonly smallTime: number; readonly bigTime: number }
export const TREE_BANDS: readonly TreeBand[] = [
  { level: 5, small: 2, big: 5, smallTime: 0, bigTime: 0 },
  { level: 10, small: 2, big: 5, smallTime: 0, bigTime: 10 },
  { level: 15, small: 3, big: 6, smallTime: 5, bigTime: 30 },
  { level: 20, small: 4, big: 10, smallTime: 15, bigTime: 120 },
  { level: 25, small: 5, big: 14, smallTime: 30, bigTime: 360 },
  { level: 30, small: 6, big: 19, smallTime: 60, bigTime: 720 },
  { level: 35, small: 6, big: 16, smallTime: 90, bigTime: 960 },
  { level: 40, small: 6, big: 20, smallTime: 120, bigTime: 1200 },
  { level: 45, small: 6, big: 20, smallTime: 150, bigTime: 1440 },
  { level: 50, small: 6, big: 24, smallTime: 180, bigTime: 1680 },
  { level: 55, small: 6, big: 24, smallTime: 210, bigTime: 1920 },
  { level: 60, small: 6, big: 30, smallTime: 240, bigTime: 2160 },
];
const SMALL = 3, SLOTS = SMALL + 1, PER_STAT = 12 * SLOTS;
/** 40레벨 전의 저장이 쓰던 스탯마다의 칸 수. */
const OLD_PER_STAT = 24;
/** 큰 칸을 찍는 데 드는 같은 구간의 작은 칸 수, 줄 세울 수 있는 연구 수, 다시 찍기 간격. */
export const TREE = { NEED_SMALL: 2, QUEUE: 5, RESET_MS: 24 * 3600_000, LEVEL_POINTS: 2, FIVE_POINTS: 5 } as const;
/** 전에 없던 덤. 작은 칸 하나마다. */
export const TREE_FX = { HP: 5, WAIT: 0.03, CRAFT_TIME: 0.04, REPAIR: 0.05, STURDY: 0.03, BUILD_TIME: 0.04 } as const;

export interface TreeState {
  /** 2면 새 칸 번호를 쓴다. 없으면 40레벨 전의 저장이다. */
  v?: 2;
  /** 스탯마다 열린 칸의 비트. */
  open: number[];
  /** 연구 줄: [칸 번호, 끝나는 실제 시각(ms)]. */
  queue: [number, number][];
  /** 트리 전부터 하던 사람의 그때 레벨. 첫 칸을 찍기 전까지 예전처럼 열려 있다. */
  keep?: number[];
  /** 연구 시간 없이 바로 열리는 포인트. */
  gift?: number;
  /** 마지막으로 다시 찍은 시각. */
  reset?: number;
}
export const newTree = (): TreeState => ({ v: 2, open: STAT_IDS.map(() => 0), queue: [] });
/** 40레벨 전의 저장이면 연구 줄의 칸 번호를 새 번호로 바꾼다. */
export function renumberTree(t: TreeState): TreeState {
  if (t.v === 2) return t;
  return { ...t, v: 2, queue: t.queue.map(([n, end]) => [Math.floor(n / OLD_PER_STAT) * PER_STAT + (n % OLD_PER_STAT), end]) };
}
/** 아직 아무것도 찍지 않은 트리. 고치지 않는다. */
export const NO_TREE: TreeState = newTree();
export const cloneTree = (t: TreeState): TreeState => ({ ...t, open: [...t.open], queue: t.queue.map(([n, end]) => [n, end]), ...(t.keep ? { keep: [...t.keep] } : {}) });

export interface TreeNode { readonly n: number; readonly stat: StatId; readonly band: number; readonly slot: number; readonly big: boolean; readonly cost: number; readonly minutes: number; readonly level: number; readonly name: string; readonly desc: string }
const pct = (n: number): string => `${Math.round(n * 1000) / 10}%`;
/** 작은 칸 하나의 덤. 여섯 칸이 예전 30레벨과 같다. */
const STEP = statBoost(30) / 6;
/** 스탯마다 세 갈래의 작은 칸. */
export const SMALLS: Record<StatId, readonly (readonly [string, (n: number) => string])[]> = {
  combat: [['피해', (n) => `피해 +${pct(SKILL_FX.HUNT_DAMAGE * STEP * n)}`], ['체력', (n) => `최대 체력 +${TREE_FX.HP * n}`], ['몸놀림', (n) => `구르기와 기술 대기 −${pct(TREE_FX.WAIT * n)}`]],
  craft: [['만든 것의 힘', (n) => `만든 무기의 피해 +${pct(MASTERY.DAMAGE * STEP * n)}. 도구와 옷도 좋아져요`], ['내구', (n) => `만든 물건의 내구 +${pct(MASTERY.DUR * STEP * n)}`], ['손놀림', (n) => `장비 제작·손질 시간 −${pct(TREE_FX.CRAFT_TIME * n)}`]],
  build: [['수리', (n) => `고치는 양 +${pct(TREE_FX.REPAIR * n)}`], ['단단함', (n) => `내가 지은 건물 체력 +${pct(TREE_FX.STURDY * n)}`], ['건물 제작', (n) => `건물 만드는 시간 −${pct(TREE_FX.BUILD_TIME * n)}`]],
  gather: [['빠른 채집', (n) => `캐는 시간 −${pct(gatherCut(STEP * n))}, 사체는 −${pct(carcassCut(STEP * n))}`], ['하나 더', (n) => `하나 더 나올 확률 +${pct(SKILL_FX.GATHER_BONUS * STEP * n)}p`], ['좋은 재료', (n) => `좋은 재료 확률 +${pct(SKILL_FX.GATHER_FINE * STEP * n)}p, 사체는 +${pct(SKILL_FX.HUNT_CHANCE * STEP * n)}p`]],
};

export const TREE_TABLE: readonly TreeNode[] = STAT_IDS.flatMap((stat, s) => TREE_BANDS.flatMap((b, band) => Array.from({ length: SLOTS }, (_, slot): TreeNode => {
  const big = slot === SMALL, unlock = STATS[stat].unlocks.find((u) => u.level === b.level)!;
  return { n: s * PER_STAT + band * SLOTS + slot, stat, band, slot, big, cost: big ? b.big : b.small, minutes: big ? b.bigTime : b.smallTime, level: b.level,
    name: big ? unlock.name : SMALLS[stat][slot]![0], desc: big ? unlock.desc ?? '새로 만들고 쓸 수 있어요' : SMALLS[stat][slot]![1](1) };
})));

/** 칸 번호로 찾는다. 번호는 띄엄띄엄 있다. */
const BY_ID = new Map(TREE_TABLE.map((x) => [x.n, x]));
export const treeNode = (n: number): TreeNode | undefined => BY_ID.get(n);
export const TREE_NODES = TREE_TABLE.length;

// 48칸이라 32비트 연산을 쓰지 않는다.
const bitOf = (n: number): number => 2 ** (n % PER_STAT);
const hasBit = (bits: number, n: number): boolean => Math.floor(bits / bitOf(n)) % 2 === 1;
const statOf = (n: number): number => Math.floor(n / PER_STAT);
export const isOpen = (t: TreeState, n: number): boolean => hasBit(t.open[statOf(n)] ?? 0, n);
export const isQueued = (t: TreeState, n: number): boolean => t.queue.some(([q]) => q === n);
const put = (t: TreeState, n: number): void => { if (!isOpen(t, n)) t.open[statOf(n)] = (t.open[statOf(n)] ?? 0) + bitOf(n); };

/** 그 레벨까지 받는 포인트. */
export function pointsFor(level: number): number {
  let sum = 0;
  for (let l = 2; l <= level; l++) sum += l % 5 ? TREE.LEVEL_POINTS : TREE.FIVE_POINTS;
  return sum;
}
const costOf = (nodes: readonly TreeNode[]): number => nodes.reduce((sum, x) => sum + x.cost, 0);
export const TREE_COST = costOf(TREE_TABLE);
export const spentOf = (t: TreeState): number => costOf(TREE_TABLE.filter((x) => isOpen(t, x.n) || isQueued(t, x.n)));
export const pointsLeft = (t: TreeState, levels: readonly number[]): number => Math.max(0, levels.reduce((sum, l) => sum + pointsFor(l), 0) - spentOf(t));

/** 그 스탯의 해금(1, 5, …)이 열렸는지. */
export function unlocked(t: TreeState, stat: StatId, level: number): boolean {
  if (level <= 1) return true;
  const s = STAT_IDS.indexOf(stat);
  if (t.keep) return (t.keep[s] ?? 1) >= level;
  return isOpen(t, s * PER_STAT + (level / 5 - 1) * SLOTS + SMALL);
}
/** 작은 칸 한 갈래를 몇 개 열었는지. */
export function stepsOf(t: TreeState, stat: StatId, slot: number): number {
  const s = STAT_IDS.indexOf(stat);
  return TREE_BANDS.filter((_, band) => isOpen(t, s * PER_STAT + band * SLOTS + slot)).length;
}
/** 예전에 레벨마다 붙던 덤의 크기. 여섯 개를 다 열면 예전 30레벨과 같다. */
export const boostFor = (t: TreeState, stat: StatId, slot: number): number =>
  t.keep ? statBoost(t.keep[STAT_IDS.indexOf(stat)] ?? 1) : stepsOf(t, stat, slot) * STEP;

/** 직업이 처음부터 여는 칸을 연다. */
export function openJob(t: TreeState, job: StatId): void {
  for (const x of TREE_TABLE) if (x.stat === job && x.level <= JOB_LEVEL) put(t, x.n);
  t.queue = t.queue.filter(([n]) => !isOpen(t, n));
  const s = STAT_IDS.indexOf(job);
  if (t.keep) t.keep[s] = Math.max(t.keep[s] ?? 1, JOB_LEVEL);
}

export type PickBlock = 'done' | 'level' | 'order' | 'small' | 'points' | 'full';
/** 앞 칸이 찍혀 있는지. has로 '열린 것만' 또는 '줄 세운 것까지'를 고른다. */
function orderBlock(x: TreeNode, has: (n: number) => boolean): 'order' | 'small' | null {
  const base = x.n - x.slot;
  if (x.band && !has(base - 1)) return 'order';
  return x.big && [0, 1, 2].filter((i) => has(base + i)).length < TREE.NEED_SMALL ? 'small' : null;
}
/** 지금 찍으면 바로 열리는지. */
const atOnce = (t: TreeState, x: TreeNode): boolean => (!x.minutes || (t.gift ?? 0) >= x.cost) && !orderBlock(x, (n) => isOpen(t, n));

/** 그 칸을 못 찍는 까닭. 찍을 수 있으면 null. */
export function pickBlock(t: TreeState, levels: readonly number[], n: number): PickBlock | null {
  const x = treeNode(n);
  if (!x || isOpen(t, n) || isQueued(t, n)) return 'done';
  const order = orderBlock(x, (m) => isOpen(t, m) || isQueued(t, m));
  if (order === 'order') return order;
  if (x.big && levels[statOf(n)]! < x.level) return 'level';
  if (order) return order;
  if (x.cost > pointsLeft(t, levels)) return 'points';
  return t.queue.length >= TREE.QUEUE && !atOnce(t, x) ? 'full' : null;
}

/** 칸을 찍는다. 바로 열렸으면 'open', 연구에 들어갔으면 'queue'. */
export function pick(t: TreeState, levels: readonly number[], n: number, now: number): 'open' | 'queue' | null {
  if (pickBlock(t, levels, n)) return null;
  const x = treeNode(n)!;
  delete t.keep;
  if (atOnce(t, x)) {
    if (t.gift) t.gift = Math.max(0, t.gift - x.cost);
    put(t, n);
    return 'open';
  }
  t.queue.push([n, 0]);
  retime(t, now, t.queue.length - 1);
  return 'queue';
}

const span = (n: number): number => treeNode(n)!.minutes * 60_000;
/** from번째부터 끝나는 시각을 다시 잇는다. */
function retime(t: TreeState, now: number, from: number): void {
  for (let i = from; i < t.queue.length; i++) t.queue[i]![1] = (i ? t.queue[i - 1]![1] : now) + span(t.queue[i]![0]);
}

/** 연구를 물린다. 그 칸이 있어야 하는 뒤의 연구도 함께 물러난다. */
export function cancelPick(t: TreeState, n: number, now: number): boolean {
  const at = t.queue.findIndex(([q]) => q === n);
  if (at < 0) return false;
  const kept = t.queue.slice(0, at);
  for (const q of t.queue.slice(at + 1)) if (!orderBlock(treeNode(q[0])!, (m) => isOpen(t, m) || kept.some(([k]) => k === m))) kept.push(q);
  t.queue = kept;
  retime(t, now, at);
  return true;
}

/** 시각이 지난 연구를 열고 연 칸을 돌려준다. */
export function settleTree(t: TreeState, now: number): number[] {
  const done: number[] = [];
  // 기기 시계를 뒤로 돌려 남은 시간이 늘어났으면 처음부터 다시 잰다.
  if (t.queue[0] && t.queue[0][1] - now > span(t.queue[0][0])) retime(t, now, 0);
  while (t.queue[0] && t.queue[0][1] <= now) { const [n] = t.queue.shift()!; put(t, n); done.push(n); }
  return done;
}

/** 다시 찍기까지 남은 시간(ms). 0이면 할 수 있다. */
export function resetWait(t: TreeState, now: number): number {
  const since = t.reset === undefined ? Infinity : now - t.reset;
  return since < 0 ? 0 : Math.max(0, TREE.RESET_MS - since);
}
/** 직업의 칸만 남기고 모두 돌려받는다. */
export function resetTree(t: TreeState, job: StatId | null, now: number): boolean {
  if (t.keep || resetWait(t, now) || (!t.queue.length && !t.open.some(Boolean))) return false;
  Object.assign(t, newTree(), { reset: now });
  delete t.gift;
  if (job) openJob(t, job);
  return true;
}

/** 트리 전부터 하던 사람: 지금 레벨만큼 받은 포인트는 연구 시간 없이 쓴다. */
export function adoptTree(levels: readonly number[], job: StatId | null): TreeState {
  const t = newTree();
  if (job) openJob(t, job);
  const gift = pointsLeft(t, levels);
  return gift ? { ...t, keep: [...levels], gift } : t;
}
/** 전에 열려 있던 것을 앞 구간부터 되살린다. 포인트가 모자라면 되는 데까지. */
export function fillTree(t: TreeState, levels: readonly number[], now: number): boolean {
  const was = t.keep;
  if (!was) return false;
  const old = TREE_TABLE.filter((x) => was[statOf(x.n)]! >= x.level).sort((a, b) => a.band - b.band);
  for (const slots of [[0, 1, 3], [2]]) for (const x of old) if (slots.includes(x.slot)) pick(t, levels, x.n, now);
  delete t.keep;
  return true;
}

/** 직업이 열어 준 칸 말고 스스로 연 칸이 있는지. */
export const ownPicks = (t: TreeState, job: StatId | null): boolean =>
  TREE_TABLE.some((x) => isOpen(t, x.n) && !(x.stat === job && x.level <= JOB_LEVEL));

export const treeKey = (name: string): string => `tree:${name}`;
