import * as core from '../../src/core';

/** 제작소에서 미리 만들어 둔 것처럼 건물을 넉넉히 쥐여 준다. */
export const giveKits = (sim: core.GameSimulation, count = 99): void => {
  sim.nights!.kits = { [sim.player.id]: Object.fromEntries(core.BUILDINGS.filter((b) => !core.DIRECT_BUILDINGS.has(b.id)).map((b) => [b.id, count])) };
};
