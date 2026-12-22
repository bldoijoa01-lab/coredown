import { describe, expect, it } from 'vitest';
import { GameSimulation, createEmptyInput } from '../src/core';
import { MovementPredictor, PREDICTION_SNAP_TILES } from '../src/core/net/movementPrediction';

const right = () => ({ ...createEmptyInput(), moveX: 1, aimWorldX: 99, aimWorldY: 0 });

describe('co-op movement prediction', () => {
  it('moves at once and keeps that position when older server state arrives', () => {
    const sim = new GameSimulation(1);
    const predictor = new MovementPredictor();
    const start = sim.player.x;
    const input = right();
    predictor.predict(sim, input, 0.05);
    expect(sim.player.x).toBeGreaterThan(start);
    expect(input.claimX).toBe(sim.player.x);
    predictor.reconcile(sim, () => { sim.player.x = start; });
    expect(sim.player.x).toBe(input.claimX);
    predictor.reconcile(sim, () => { sim.player.x = start + PREDICTION_SNAP_TILES + 2; });
    expect(sim.player.x).toBe(start + PREDICTION_SNAP_TILES + 2);
  });
  it('lets the server take a nearby claim but not a far one', () => {
    const sim = new GameSimulation(1);
    const id = sim.localPlayerId;
    const start = sim.player.x;
    sim.tickMultiplayer(0.05, new Map([[id, { ...createEmptyInput(), claimX: start + 0.6, claimY: sim.player.y }]]), false);
    expect(sim.player.x).toBeCloseTo(start + 0.6);
    sim.tickMultiplayer(0.05, new Map([[id, { ...createEmptyInput(), claimX: start + 40, claimY: sim.player.y }]]), false);
    expect(sim.player.x).toBeCloseTo(start + 0.6);
  });
});
