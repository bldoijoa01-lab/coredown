// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Presence } from '../src/client/ui/presence';
import { GameSimulation } from '../src/core';

describe('presence', () => {
  it('내 접속, 팀원 합류와 퇴장을 채팅에 알린다', () => {
    const element = () => ({ setAttribute() {}, append() {}, replaceChildren() {}, style: {}, hidden: false, className: '', textContent: '' });
    (globalThis as unknown as { document: unknown }).document = { createElement: element };
    const lines: string[] = [];
    const presence = new Presence((m) => lines.push(`${m.name}${m.text}`));
    const sim = new GameSimulation(1, 256, { localPlayerId: 'a', localPlayerName: '가' });
    presence.update(sim, true, true, 0);
    presence.update(sim, true, true, 2000);
    sim.addOrReconnectPlayer('b', '나');
    presence.update(sim, true, true, 2100);
    sim.disconnectPlayer('b');
    presence.update(sim, true, true, 2200);
    expect(lines).toEqual(['가접속했어요', '나접속했어요', '나나갔어요']);
  });
});
