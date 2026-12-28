import { describe, expect, it } from 'vitest';
import { BUILDINGS, CraftingSystem, getItemDefinition, type ItemId } from '../src/core';
import { CRAFTED, PROCESSES, PROPS } from '../src/core/combat/crafted';
import { buildingNeeds, buildingStats, partRole, whereFrom } from '../src/client/ui/craftHints';

describe('제작 화면의 설명', () => {
  it('만드는 데 드는 재료마다 얻는 법이 있다', () => {
    const ids = new Set<ItemId>([...BUILDINGS.flatMap((b) => b.cost.map((c) => c.id)), ...new CraftingSystem().recipes.flatMap((r) => r.ingredients.map((c) => c.id)),
      ...CRAFTED.flatMap((c) => (c.extra ?? []).map((e) => e.id)), ...PROCESSES.flatMap((p) => p.from), ...Object.values(PROPS).flatMap((t) => Object.keys(t).map(Number) as ItemId[])]);
    const missing = [...ids].filter((id) => !whereFrom(id) || /만들 수 없|아직/.test(whereFrom(id))).map((id) => getItemDefinition(id).displayName);
    expect(missing).toEqual([]);
  });
  it('포탑은 능력치와 이어야 한다는 것을, 벽은 체력만 보인다', () => {
    const of = (id: string) => BUILDINGS.find((b) => b.id === id)!;
    expect(buildingStats(of('cannon'))).toContain('피해 30');
    expect(buildingNeeds(of('cannon'))).toContain('탄약고');
    expect(buildingNeeds(of('laser'))).not.toContain('탄약고');
    expect(buildingStats(of('stone_wall'))).toMatch(/^체력 \d+$/);
    expect(buildingNeeds(of('stone_wall'))).toBe('');
  });
  it('모든 재료 칸이 무엇을 정하는지 말한다', () => {
    for (const c of CRAFTED) for (const p of c.parts) expect(partRole(c, p.prop), `${c.name} ${p.name}`).not.toBe('');
  });
});
