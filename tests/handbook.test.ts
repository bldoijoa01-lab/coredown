import './classicRules';
import { describe, expect, it } from 'vitest';
import { ITEM_REGISTRY, ItemId, LORE, createEmptyInput, loreFlag, LocalTransport } from '../src/core';
import { ENTRIES, findEntry, itemEntryId, searchEntries } from '../src/client/ui/handbookData';
import { nextTip, type TipState } from '../src/client/ui/tips';
import { ASSEMBLER_RECIPES, CORE_UPGRADE_COSTS, CraftingSystem } from '../src/core';
import { BEST_USES, TIP_MATERIALS, materialUse } from '../src/client/ui/materialHints';

describe('개척자 안내서', () => {
  it('모든 아이템에 항목이 있고 링크와 전설 조건이 끊기지 않는다', () => {
    for (const key of Object.keys(ITEM_REGISTRY)) {
      if (Number(key) !== ItemId.None) expect(findEntry(itemEntryId(Number(key) as ItemId)), key).toBeDefined();
    }
    expect(new Set(ENTRIES.map((e) => e.id)).size).toBe(ENTRIES.length);
    for (const entry of ENTRIES) {
      for (const line of [...entry.what, ...entry.from, ...entry.uses, ...entry.tips]) {
        for (const s of line) if (typeof s !== 'string') expect(findEntry(s.to), `${entry.id} → ${s.to}`).toBeDefined();
      }
      if (entry.legend) expect(LORE[entry.legend.lore], entry.legend.lore).toBeDefined();
    }
  });

  it('재료와 획득처를 게임 데이터에서 읽고 검색한다', () => {
    const turret = findEntry(itemEntryId(ItemId.TurretItem))!;
    expect(turret.from.flat().some((s) => typeof s !== 'string' && s.to === itemEntryId(ItemId.CopperIngot))).toBe(true);
    expect(searchEntries('포탑').map((e) => e.id)).toContain(turret.id);
  });

  it('전설은 겪은 뒤에만 열린다', () => {
    const transport = new LocalTransport(7);
    const sim = transport.getSimulation();
    transport.tick(1.1, false);
    expect(sim.guideFlags.has(loreFlag('wood'))).toBe(false);
    sim.player.inventory.addItem(ItemId.Wood, 1);
    transport.sendInput(createEmptyInput(0));
    transport.tick(1.1, false);
    expect(sim.guideFlags.has(loreFlag('wood'))).toBe(true);
  });
});

describe('첫 만남 팁', () => {
  const calm: TipState = { hasCore: false, shipBase: true, turrets: 0, achieved: false, satiety: 60, players: 1,
    night: false, hangarSite: true, hangarBuilt: false, touch: false, powerShort: false, materials: new Set() };

  it('조건이 맞을 때 한 번만 알려 주고 폰에서는 말이 다르다', () => {
    expect(nextTip(calm, new Set())).toBeNull();
    expect(nextTip({ ...calm, achieved: true }, new Set())?.id).toBe('achievement');
    expect(nextTip({ ...calm, achieved: true }, new Set(['achievement']))).toBeNull();
    expect(nextTip({ ...calm, achieved: true, touch: true }, new Set())?.text).not.toContain('L을');
  });

  it('포탑을 세우면 전기를, 귀한 재료를 얻으면 쓰는 곳을 알려 준다', () => {
    expect(nextTip({ ...calm, turrets: 1 }, new Set())?.id).toBe('power');
    expect(nextTip({ ...calm, turrets: 3, powerShort: true }, new Set())?.id).toBe('power-short');
    const tip = nextTip({ ...calm, materials: new Set([ItemId.RareIngot]) }, new Set());
    expect(tip?.text).toContain('코어 Lv3');
    expect(nextTip({ ...calm, materials: new Set([ItemId.RareIngot]) }, new Set([tip!.id]))).toBeNull();
    for (const id of TIP_MATERIALS) expect(materialUse(id), ItemId[id]).not.toBe('');
  });

  it('적어 둔 쓰는 곳은 실제 제작법·코어 재료와 맞는다', () => {
    const recipes = [...new CraftingSystem().recipes, ...ASSEMBLER_RECIPES];
    for (const [key, uses] of Object.entries(BEST_USES)) {
      const id = Number(key) as ItemId;
      for (const use of uses!) {
        if (typeof use === 'number') expect(recipes.some((r) => r.outputId === use && r.ingredients.some((i) => i.id === id)), `${ItemId[id]} → ${ItemId[use]}`).toBe(true);
        else if (use.startsWith('코어 Lv')) expect(CORE_UPGRADE_COSTS[Number(use.at(-1)) as 2 | 3].some((c) => c.id === id), use).toBe(true);
      }
    }
  });
});
