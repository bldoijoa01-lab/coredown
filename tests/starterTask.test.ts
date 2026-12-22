import { describe, expect, it } from 'vitest';
import { ItemId } from '../src/core';
import { starterTask, type StarterState } from '../src/client/ui/starterTask';

const state = (items: Partial<Record<ItemId, number>> = {}, extra: Partial<StarterState> = {}): StarterState => ({
  hasCore: false, turrets: 0, coreLevel: 1, flags: new Set(), count: (id) => items[id] ?? 0, ...extra,
});

describe('starter task', () => {
  it('walks from the first spear to the core', () => {
    expect(starterTask(state())).toMatchObject({ step: 1, craft: false });
    expect(starterTask(state({ [ItemId.Wood]: 4, [ItemId.Stone]: 2, [ItemId.Fiber]: 2 }))).toMatchObject({ step: 1, craft: true });
    expect(starterTask(state({ [ItemId.WoodSpear]: 1 }))?.step).toBe(2);
  });
  it('asks to place a crafted workbench and does not go back after materials are spent', () => {
    const flags = new Set(['craft:workbench']);
    expect(starterTask(state({ [ItemId.WorkbenchItem]: 1 }, { hasCore: true, flags, }))?.step).toBe(3);
    expect(starterTask(state({}, { hasCore: true, flags }))?.step).toBe(5);
  });
  it('ends once a turret stands or the core is upgraded', () => {
    expect(starterTask(state({}, { turrets: 1 }))).toBeNull();
    expect(starterTask(state({}, { coreLevel: 2 }))).toBeNull();
  });
});
