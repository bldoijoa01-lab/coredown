import type { GameSimulation } from '../../src/core';

/** 손으로 만들던 것을 모두 마칠 때까지 시간을 보낸다. */
export const finishMaking = (sim: GameSimulation, playerId = sim.localPlayerId): void => {
  for (let i = 0; i < 60 && sim.making(playerId); i++) sim['tickWorkshops'](60);
};
