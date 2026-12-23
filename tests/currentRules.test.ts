import { describe, expect, it } from 'vitest';
import {
  ADVANCEMENTS, BUILDINGS, CraftResult, GameSimulation, ItemId, TileObjectType, advancementFlag, evaluateAdvancements, isParkedItem, seenFlag,
} from '../src/core';
import { ENTRIES, findEntry, itemEntryId } from '../src/client/ui/handbookData';
import { TIP_MATERIALS, materialUse } from '../src/client/ui/materialHints';
import { interactPrompt } from '../src/client/ui/interactPrompt';

function base(): GameSimulation {
  const sim = new GameSimulation(7, 256, { worldLayout: 'crash_site' });
  sim['activateShipBase'](sim.player);
  sim.enemies.length = 0;
  return sim;
}
const text = (id: string): string => JSON.stringify(findEntry(id));

describe('지금 규칙', () => {
  it('용광로·조립기·연구소를 우클릭해도 보이지 않는 옛 창이 열리지 않는다', () => {
    const sim = base(), at = { x: Math.floor(sim.player.x) + 1, y: Math.floor(sim.player.y), layer: 0 };
    for (const type of [TileObjectType.Furnace, TileObjectType.Assembler, TileObjectType.ResearchStation]) {
      sim.world.setTile(at, { ...sim.world.getTile(at)!, object: type });
      sim['handleInteractFor'](sim.player, at.x + .5, at.y + .5);
      const p = sim.player;
      expect([p.openFurnaceCoord ?? null, p.openAssemblerCoord ?? null, p.openResearchCoord ?? null], TileObjectType[type]).toEqual([null, null, null]);
      if (type === TileObjectType.Furnace) expect(interactPrompt(sim, at)?.key).toBe('우클릭');
    }
  });

  it('철 장비와 요리를 제작 화면에서 만들 수 있다', () => {
    const sim = base(), made = new Set(sim.crafting.recipes.map((r) => r.outputId));
    for (const id of [ItemId.Shotgun, ItemId.ShockMine, ItemId.IronSword, ItemId.IronAxe, ItemId.Stew, ItemId.MinerPie, ItemId.HealSoup]) expect(made.has(id), ItemId[id]).toBe(true);
    // 총알은 손으로 만들지 않는다.
    expect(made.has(ItemId.ShotgunAmmo) || made.has(ItemId.BasicAmmo)).toBe(false);
    for (const [id, n] of [[ItemId.Mushroom, 2], [ItemId.Fiber, 2]] as const) sim.player.inventory.addItem(id, n);
    expect(sim.tryCraft('heal_soup')).toBe(CraftResult.Success);
    expect(sim.player.inventory.countOf(ItemId.HealSoup)).toBe(1);
  });

  it('창고에 들어온 주괴도 도전과제로 친다', () => {
    const sim = base();
    sim.stock.set(ItemId.IronIngot, 1);
    evaluateAdvancements(sim);
    expect(sim.guideFlags.has(advancementFlag('iron'))).toBe(true);
    sim['noteFinds']();
    expect(sim.guideFlags.has(seenFlag(ItemId.IronIngot))).toBe(true);
    expect(ADVANCEMENTS.some((a) => a.name === '번개 탑')).toBe(false);
  });

  it('안내서와 재료 안내가 지금 규칙을 말한다', () => {
    const all = JSON.stringify(ENTRIES.filter((e) => !e.id.startsWith('page-')).map((e) => [e.what, e.from, e.uses, e.tips]));
    for (const old of ['작업대', '조리대', '전선', '발전기', '산소', '포만감', '게임이 끝나요', '코어 Lv3']) expect(all, old).not.toContain(old);
    expect(text(itemEntryId(ItemId.FurnaceItem))).toContain('연구 필요');
    expect(text(itemEntryId(ItemId.TurretItem))).toContain('탄약은 필요 없어요');
    const known = new Set(ENTRIES.map((e) => e.id));
    for (const e of ENTRIES) for (const line of [...e.what, ...e.from, ...e.uses, ...e.tips]) for (const s of line) if (typeof s !== 'string') expect(known.has(s.to), `${e.id} → ${s.to}`).toBe(true);
    for (const id of TIP_MATERIALS) expect(materialUse(id)).not.toMatch(/발전기|태양광|코어 Lv/);
    expect(materialUse(ItemId.IronIngot)).toContain('기계 부품');
    expect(BUILDINGS.every((b) => isParkedItem(b.icon) || findEntry(itemEntryId(b.icon)))).toBe(true);
  });
});
