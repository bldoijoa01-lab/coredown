import { CAT_IDS, bookKey, catXpFor, newBook, nodesOf, type CatId, type GameSimulation } from '../src/core';

/** 네 스탯의 이름으로 부르면 그것이 갈라진 분류를 함께 올린다. */
const SPLIT: Record<string, readonly CatId[]> = { combat: ['melee', 'ranged', 'defense'], craft: ['smith', 'process', 'tailor'], gather: ['gather', 'butcher', 'survival'] };

/** 그 분류를 그 레벨로 두고, 거기까지의 해금을 배운 것으로 한다. 강화는 `enhanced`일 때만. */
export const setLevel = (sim: GameSimulation, id: CatId | 'combat' | 'craft', level: number, name = sim.player.name, enhanced = false): void => {
  for (const cat of SPLIT[id] ?? [id as CatId]) {
    if (!CAT_IDS.includes(cat)) throw new Error(cat);
    (sim.nights!.disciplines ??= {})[`${cat}:${name}`] = catXpFor(level);
    const book = ((sim.nights!.books ??= {})[bookKey(name)] ??= newBook());
    const open = nodesOf(cat).filter((x) => x.level <= level && x.cost > 0 && !x.soon && (enhanced || x.kind === 'unlock')).map((x) => x.id);
    book.learned = [...book.learned.filter((n) => !n.startsWith(`${cat}:`)), ...open];
  }
};
