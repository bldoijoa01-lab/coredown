import { describe, expect, it } from 'vitest';
import { GameSimulation, createEmptyInput } from '../src/core';
import { MovementPredictor } from '../src/core/net/movementPrediction';

const right = () => ({ ...createEmptyInput(), moveX: 1, aimWorldX: 99, aimWorldY: 0 });

describe('co-op movement prediction', () => {
  it('keeps its position over older server state and follows only a forced move', () => {
    const sim = new GameSimulation(1);
    const predictor = new MovementPredictor();
    const start = sim.player.x;
    const input = right();
    predictor.predict(sim, input, 0.05);
    expect(sim.player.x).toBeGreaterThan(start);
    expect(input.claimX).toBe(sim.player.x);
    predictor.reconcile(sim, () => { sim.player.x = start; });
    expect(sim.player.x).toBe(input.claimX);
    predictor.reconcile(sim, () => { sim.player.x = start - 9; });
    expect(sim.player.x).toBe(input.claimX);
    predictor.reconcile(sim, () => { sim.player.x = start + 6; sim.player.moveEpoch++; });
    expect(sim.player.x).toBe(start + 6);
  });
  it('lets the server take a nearby claim but not a far one', () => {
    const sim = new GameSimulation(1);
    const id = sim.localPlayerId;
    const start = sim.player.x;
    sim.tickMultiplayer(0.05, new Map([[id, { ...createEmptyInput(), claimX: start + 0.6, claimY: sim.player.y }]]), false);
    expect(sim.player.x).toBeCloseTo(start + 0.6);
    sim.tickMultiplayer(0.05, new Map([[id, { ...createEmptyInput(), claimX: start + 40, claimY: sim.player.y }]]), false);
    expect(sim.player.x).toBeCloseTo(start + 0.6);
    // 거절하면 참가자 화면을 되돌리고, 그 전에 보낸 위치는 더 받지 않는다.
    expect(sim.player.moveEpoch).toBe(1);
    sim.tickMultiplayer(0.05, new Map([[id, { ...createEmptyInput(), claimX: start + 1, claimY: sim.player.y, claimEpoch: 0 }]]), false);
    expect(sim.player.x).toBeCloseTo(start + 0.6);
    expect(sim.player.moveEpoch).toBe(1);
  });
  it('catches up after a stalled line instead of refusing the player', () => {
    const sim = new GameSimulation(1);
    sim.world.isSolid = () => false;
    const id = sim.localPlayerId;
    const start = sim.player.x;
    const claim = (x: number) => ({ ...createEmptyInput(), moveX: 1, claimX: x, claimY: sim.player.y });
    sim.tickMultiplayer(0.05, new Map([[id, claim(start)]]), false);
    for (let i = 0; i < 40; i++) sim.tickMultiplayer(0.05, new Map([[id, { ...createEmptyInput(), moveX: 1 }]]), false);
    expect(sim.player.x).toBe(start);
    sim.tickMultiplayer(0.05, new Map([[id, claim(start + 11)]]), false);
    expect(sim.player.x).toBeCloseTo(start + 11);
    expect(sim.player.moveEpoch).toBe(0);
  });
});
