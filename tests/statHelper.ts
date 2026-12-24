import { STAT_IDS, TREE_TABLE, newTree, statXpFor, treeKey, type GameSimulation, type StatId } from '../src/core';

/** 그 스탯을 그 레벨로 두고, 거기까지의 칸을 모두 연다. */
export const setLevel = (sim: GameSimulation, id: StatId, level: number, name = sim.player.name): void => {
  (sim.nights!.stats ??= {})[`${id}:${name}`] = statXpFor(level);
  const tree = ((sim.nights!.trees ??= {})[treeKey(name)] ??= newTree());
  tree.open[STAT_IDS.indexOf(id)] = TREE_TABLE.filter((x) => x.stat === id && x.level <= level).reduce((bits, x) => bits | (1 << (x.n % 24)), 0);
};
