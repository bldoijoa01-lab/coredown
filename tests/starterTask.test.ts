import './classicRules';
import { describe, expect, it } from 'vitest';
import { ItemId } from '../src/core';
import { starterTask, type StarterState } from '../src/client/ui/starterTask';

type Items = Partial<Record<ItemId, number>>;
const state = (items: Items = {}, extra: Partial<StarterState> = {}): StarterState => ({
  hasCore: false, turrets: 0, coreLevel: 1, players: 1, furnaces: 0, shared: false, geared: false, flags: new Set(),
  count: (id) => items[id] ?? 0, ...extra,
});
const gear: Items = { [ItemId.WoodSpear]: 1, [ItemId.StonePickaxe]: 1 };

describe('starter task', () => {
  it('walks from the first spear to the core', () => {
    expect(starterTask(state())).toMatchObject({ step: 1, craft: false });
    expect(starterTask(state({ [ItemId.Wood]: 4, [ItemId.Stone]: 2, [ItemId.Fiber]: 2 }))).toMatchObject({ step: 1, craft: true });
    expect(starterTask(state({ [ItemId.WoodSpear]: 1 }))?.step).toBe(2);
  });
  it('asks to place a crafted workbench and does not go back after materials are spent', () => {
    const flags = new Set(['craft:workbench']);
    expect(starterTask(state({ ...gear, [ItemId.WorkbenchItem]: 1 }, { hasCore: true, flags }))?.step).toBe(4);
    expect(starterTask(state(gear, { hasCore: true, flags: new Set(['craft:workbench', 'built:workbench']) }))?.step).toBe(5);
  });
  it('keeps personal gear per player and team facilities shared in co-op', () => {
    const flags = new Set(['built:workbench', 'built:furnace']);
    expect(starterTask(state({}, { hasCore: true, players: 2, flags }))?.step).toBe(1);
    expect(starterTask(state({ [ItemId.WoodSpear]: 1 }, { players: 2 }))?.how).toContain('동료에게');
    const teammateHolds = state(gear, { hasCore: true, players: 2, flags: new Set(['craft:workbench']) });
    expect(starterTask(teammateHolds)?.title).toBe('작업대 기다리기');
  });
  it('guides a late joiner through personal gear only', () => {
    const late = { hasCore: true, turrets: 2, coreLevel: 2, players: 2, shared: true };
    expect(starterTask(state({}, late))).toMatchObject({ step: 1, total: 2 });
    expect(starterTask(state({ [ItemId.WoodSpear]: 1 }, late))?.how).toContain('포탑 2개');
    expect(starterTask(state(gear, late))).toBeNull();
    expect(starterTask(state({}, { ...late, geared: true }))).toBeNull();
  });
  it('ends once a turret stands or the core is upgraded', () => {
    expect(starterTask(state({}, { turrets: 1 }))).toBeNull();
    expect(starterTask(state({}, { coreLevel: 2 }))).toBeNull();
  });
  it('teaches moving, crates and the ship base before gear in a crash-site world', () => {
    const at = (extra: Partial<StarterState>, items: Items = {}) => starterTask(state(items, { shipBase: true, crates: 3, ...extra }));
    expect(at({})).toMatchObject({ step: 1, total: 8, title: '몸부터 움직여 보기' });
    expect(at({ moved: true })).toMatchObject({ step: 2, materials: [{ have: 0, need: 3 }] });
    expect(at({ moved: true, crates: 0 })).toMatchObject({ step: 3, title: '함선을 기지로 바꾸기' });
    expect(at({ moved: true, crates: 0, hasCore: true })).toMatchObject({ step: 4, title: '몸을 지킬 창 만들기' });
    expect(at({ moved: true, crates: 0, hasCore: true }, { [ItemId.WoodSpear]: 1 })?.step).toBe(5);
  });
});

describe('opening raids radio', () => {
  const at = (items: Items, flags: string[], extra: Partial<StarterState> = {}) =>
    starterTask(state(items, { hasCore: true, shipBase: true, flags: new Set(flags), ...extra }));
  it('teaches the spear, then the turret, then returns to the usual steps', () => {
    expect(at({}, ['prologue:start'])?.title).toBe('첫 습격: 창부터 만들기');
    expect(at(gear, ['prologue:start'])?.title).toBe('첫 습격: 창으로 막기');
    expect(at(gear, ['prologue:start', 'prologue:wave1'], { underAttack: true })?.title).toBe('첫 습격: 창으로 막기');
    expect(at(gear, ['prologue:start', 'prologue:wave1'])?.title).toBe('두 번째 습격: 포탑 세우기');
    expect(at(gear, ['prologue:start', 'prologue:wave1', 'prologue:wave2'], { underAttack: true, turrets: 1 })?.title).toBe('두 번째 습격: 포탑 곁에서 버티기');
    // 선물 받은 포탑을 세웠어도 작업대와 용광로 안내는 이어진다.
    const done = ['prologue:start', 'prologue:wave1', 'prologue:wave2'];
    expect(at(gear, done, { turrets: 1 })?.title).toBe('작업대 만들기');
    expect(at(gear, [...done, 'built:furnace'], { turrets: 1 })).toBeNull();
  });
});
