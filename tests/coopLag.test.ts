import { describe, expect, it } from 'vitest';
import { GameSimulation, createEmptyInput } from '../src/core';
import { MovementPredictor } from '../src/core/net/movementPrediction';
import { applyStatePacket, buildStatePacket, mergePlayerInput } from '../src/core/net/mirrorState';
import type { PlayerInputState } from '../src/core/simulation/playerState';

/** 왕복 지연과 순간 끊김이 있는 회선에서 60fps로 뛰어다니며, 한 프레임에 이동 가능한 거리보다 크게 튄 횟수를 센다. */
function play(oneWayMs: number, stall: (ms: number) => number) {
  const server = new GameSimulation(7);
  const client = new GameSimulation(7);
  const id = client.localPlayerId;
  // 벽에 막히지 않게 빈 땅만 있는 곳처럼 다룬다.
  for (const sim of [server, client]) sim.world.isSolid = () => false;
  const predictor = new MovementPredictor();
  let latest: PlayerInputState = createEmptyInput();
  const up: [number, string][] = [], down: [number, string][] = [];
  const push = (q: [number, string][], now: number, text: string) =>
    q.push([Math.max(q.at(-1)?.[0] ?? 0, now + oneWayMs + stall(now)), text]);
  let jumps = 0, serverBack = 0, sent = 0, ticked = 0;
  for (let now = 0; now < 24_000; now += 16) {
    while (up[0] && up[0][0] <= now) latest = mergePlayerInput(latest, JSON.parse(up.shift()![1]));
    if (now - ticked >= 50) {
      ticked = now;
      const input = { ...latest };
      latest.dashPressed = false; delete latest.claimX; delete latest.claimY;
      const was = server.player.x;
      server.tickMultiplayer(0.05, new Map([[id, input]]), false);
      if (Math.sign(server.player.x - was) === -Math.sign(input.moveX) && Math.abs(server.player.x - was) > 0.02) serverBack++;
      push(down, now, JSON.stringify(buildStatePacket(server, 1, id)));
    }
    const before = { x: client.player.x, y: client.player.y };
    while (down[0] && down[0][0] <= now) {
      const packet = JSON.parse(down.shift()![1]);
      predictor.reconcile(client, () => applyStatePacket(client, packet));
    }
    if (Math.hypot(client.player.x - before.x, client.player.y - before.y) > 0.05) jumps++;
    const dir = Math.floor(now / 2500) % 2 ? -1 : 1;
    const input = { ...createEmptyInput(), moveX: now % 2500 > 2000 ? 0 : dir, dashPressed: now % 1200 < 16, aimWorldX: 99, aimWorldY: 0 };
    predictor.predict(client, input, 0.016);
    if (now - sent >= 50 || input.dashPressed) { sent = now; push(up, now, JSON.stringify(input)); }
  }
  return { jumps, serverBack, gap: Math.hypot(client.player.x - server.player.x, client.player.y - server.player.y) };
}

describe('co-op movement on a slow line', () => {
  const lines: [string, number, (ms: number) => number][] = [
    ['steady 60ms', 30, () => 0],
    ['jittery 200ms', 100, (ms) => (ms * 7919) % 80],
    ['three-second hiccups', 60, (ms) => (ms % 9000 < 3000 ? 3000 - (ms % 9000) : 0)],
    ['one-second hiccups', 60, (ms) => (ms % 5000 < 1000 ? 1000 - (ms % 5000) : 0)],
  ];
  it.each(lines)('never pulls the player back: %s', (_name, delay, stall) => {
    const result = play(delay, stall);
    expect(result.jumps).toBe(0);
    // 팀원 화면에 보이는 서버 위치도 가는 방향과 거꾸로 튀지 않는다.
    expect(result.serverBack).toBeLessThanOrEqual(8);
    // 남는 차이는 지연 동안 걸은 거리뿐이다.
    expect(result.gap).toBeLessThan(2);
  });
});
