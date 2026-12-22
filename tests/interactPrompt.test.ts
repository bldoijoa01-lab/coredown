import { describe, expect, it } from 'vitest';
import { interactPrompt } from '../src/client/ui/interactPrompt';
import { CARGO_LOOT, GameSimulation, getCargoCrates } from '../src/core';

describe('interactPrompt', () => {
  it('화물 상자에 다가가거나 마우스를 대면 키와 내용물을 보여 준다', () => {
    const sim = new GameSimulation(5, 256, { worldLayout: 'crash_site' });
    const crate = { ...getCargoCrates(5, 'crash_site')[0]!, layer: 0 };
    sim.player.x = crate.x + 0.5; sim.player.y = crate.y + 1.5;
    expect(interactPrompt(sim, crate)).toMatchObject({ title: '함선 화물 상자', key: '우클릭', action: '상자 열기', items: CARGO_LOOT[0] });
    expect(interactPrompt(sim, null)?.key).toBe('우클릭');
    sim.player.y = crate.y + 12;
    expect(interactPrompt(sim, crate)).toMatchObject({ key: '', action: '가까이 가면 상자 열기' });
    expect(interactPrompt(sim, null)).toBeNull();
  });
});
