import * as core from '../../src/core';

/** 건물을 지을 때마다 미리 만들어 둔 것처럼 하나를 쥐여 준다. 가방은 채우지 않는다. */
export const giveKits = (sim: core.GameSimulation): void => {
  const build = sim.tryBuild.bind(sim);
  sim.tryBuild = (buildingId, x, y, playerId = sim.player.id) => {
    const spec = core.findBuilding(buildingId), bag = sim.players.get(playerId)?.inventory;
    const lend = spec && bag && !bag.countOf(spec.item);
    if (lend) bag.addItem(spec.item, 1);
    const built = build(buildingId, x, y, playerId);
    if (!built && lend) bag.removeItem(spec.item, 1);
    return built;
  };
};
