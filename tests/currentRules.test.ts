import { finishMaking } from './helpers/craft';
import { describe, expect, it } from 'vitest';
import {
  ADVANCEMENTS, BENCH_NAMES, BUILDINGS, CORE_UPGRADE_COSTS, CraftResult, FIELD_CARGO_LOOT, GameSimulation, ItemId, TileObjectType, advancementFlag, evaluateAdvancements, getItemDefinition, isParkedItem, openedByCore, openedByEra, seenFlag,
} from '../src/core';
import { CRAFTED } from '../src/core/combat/crafted';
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
    const sim = base(), made = new Set([...sim.crafting.recipes.map((r) => r.outputId), ...CRAFTED.flatMap((c) => [c.item, c.metal])]);
    for (const id of [ItemId.Arrow, ItemId.IronArmor, ItemId.IronAxe, ItemId.Stew, ItemId.MinerPie, ItemId.HealSoup]) expect(made.has(id), ItemId[id]).toBe(true);
    // 총과 총알은 없다.
    expect(made.has(ItemId.BoltRifle) || made.has(ItemId.BasicAmmo) || made.has(ItemId.ShockMine)).toBe(false);
    for (const [id, n] of [[ItemId.Mushroom, 2], [ItemId.Fiber, 2]] as const) sim.player.inventory.addItem(id, n);
    expect(sim.tryCraft('heal_soup')).not.toBe(CraftResult.Success);
    sim.player.inventory.addItem(ItemId.Mushroom, 1);
    expect(sim.tryAssemble('soup', [ItemId.Mushroom, ItemId.Mushroom])).toBe(true);
    finishMaking(sim);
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
    expect(text(itemEntryId(ItemId.TurretItem))).toContain('없으면 피해가 40%로 줄어요');
    const known = new Set(ENTRIES.map((e) => e.id));
    for (const e of ENTRIES) for (const line of [...e.what, ...e.from, ...e.uses, ...e.tips]) for (const s of line) if (typeof s !== 'string') expect(known.has(s.to), `${e.id} → ${s.to}`).toBe(true);
    for (const id of TIP_MATERIALS) expect(materialUse(id)).not.toMatch(/발전기|태양광|코어 Lv/);
    expect(materialUse(ItemId.IronIngot)).toContain('기계 부품');
    expect(BUILDINGS.every((b) => isParkedItem(b.icon) || findEntry(itemEntryId(b.icon)))).toBe(true);
  });

  it('안내서가 모든 건물을 어디서 만드는지 말하고, 이름과 열리는 순서가 데이터와 맞다', () => {
    for (const b of BUILDINGS) {
      const from = JSON.stringify(findEntry(itemEntryId(b.item))?.from);
      expect(from, b.name).not.toContain('지금은 만들 수 없어요');
      expect(from, b.name).toContain(b.id === 'workshop' ? '가방 화면' : BENCH_NAMES[b.bench ?? 1]);
      expect(getItemDefinition(b.item).displayName, b.id).toBe(b.name);
    }
    expect(openedByCore(2)).toEqual(expect.arrayContaining(['대포', '연구소']));
    expect(openedByCore(3)).toEqual(expect.arrayContaining(['화살 포탑', '끈끈이 늪']));
    for (const crate of FIELD_CARGO_LOOT) for (const { id } of crate) expect(isParkedItem(id), ItemId[id]).toBe(false);
    for (let seed = 1; seed < 20; seed++) expect(isParkedItem(new GameSimulation(seed, 256, { worldLayout: 'crash_site' }).world.generator.scoutRoute.bonus.id)).toBe(false);
    expect(openedByEra(5)).toEqual(['탈출 로켓']);
    for (const { id } of [...CORE_UPGRADE_COSTS[2], ...CORE_UPGRADE_COSTS[3]]) expect(text(itemEntryId(id))).toContain('기지 올리기');
    expect(text(itemEntryId(ItemId.TinOre))).toContain('청동 녹이기');
    expect(text(itemEntryId(ItemId.Coal))).toContain('강철 두드리기');
    expect(JSON.stringify(ENTRIES)).not.toMatch(/짓기\(T\)|기본 포탑|다음 업데이트/);
  });
});
