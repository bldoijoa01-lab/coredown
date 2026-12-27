import { describe, expect, it } from 'vitest';
import { ABILITY, GameSimulation, applyClientAction, carryGrowth, cloneNights, levelKey, levelXpFor, NEW_WORLD_LAYOUT } from '../src/core';

function sim(level: number): GameSimulation {
  const s = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT });
  s.nights!.levels = { [levelKey(s.player.name)]: levelXpFor(level) };
  return s;
}

describe('능력치', () => {
  it('플레이어 레벨마다 1점을 받아 한 칸씩 찍는다', () => {
    const s = sim(4);
    expect(s.abilityPoints()).toBe(3);
    expect(s.tryAbility('add', 'str')).toBe(true);
    expect(s.tryAbility('add', 'str')).toBe(true);
    expect(s.tryAbility('add', 'nope')).toBe(false);
    expect(s.ability('str')).toBe(2);
    expect(s.abilityPoints()).toBe(1);
  });

  it('칸은 상한까지만 오르고 점수가 없으면 못 찍는다', () => {
    const s = sim(60);
    for (let i = 0; i < ABILITY.TOP; i++) expect(s.tryAbility('add', 'vit')).toBe(true);
    expect(s.tryAbility('add', 'vit')).toBe(false);
    expect(sim(1).tryAbility('add', 'str')).toBe(false);
  });

  it('체력은 최대 체력을, 손재주는 만드는 시간을 바꾸고 다시 찍으면 돌아온다', () => {
    const s = sim(21), pace = s.workPace('craft');
    for (let i = 0; i < 10; i++) { s.tryAbility('add', 'vit'); s.tryAbility('add', 'dex'); }
    expect(s.player.maxHp).toBe(100 + 20 + 30);
    expect(s.workPace('craft')).toBeLessThan(pace);
    expect(s.tryAbility('reset')).toBe(true);
    expect(s.abilityPoints()).toBe(20);
    s.tryAbility('add', 'str');
    expect(s.tryAbility('reset')).toBe(false);
  });

  it('방으로 온 동작으로 찍고, 복사와 이름 바꾸기에도 남는다', () => {
    const s = sim(3);
    applyClientAction(s, s.localPlayerId, { type: 'ability', act: 'add', id: 'luck' });
    expect(s.ability('luck')).toBe(1);
    const copy = cloneNights(s.nights!);
    copy.abilities![`able:${s.player.name}`]!.points.luck = 9;
    expect(s.ability('luck')).toBe(1);
    expect(carryGrowth(s.nights!, s.player.name, '새이름').abilities!['able:새이름']!.points.luck).toBe(1);
  });
});
