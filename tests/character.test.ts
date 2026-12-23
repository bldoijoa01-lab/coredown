import { describe, expect, it } from 'vitest';
import { combosOf, forgeText, weaponFor } from '../src/core/combat/forge';
import { carcassYields } from '../src/core/simulation/gathering';
import { ItemId } from '../src/core';

describe('캐릭터 성장', () => {
  it('두 특성이 만나면 조합이 붙고 수치가 는다', () => {
    const forge = { mats: [ItemId.Claw, ItemId.Stone, ItemId.IronOre], by: '' };
    expect(combosOf(forge).map((c) => c.name)).toEqual(['강타']);
    expect(forgeText(forge)).toContain('✦강타');
    const plain = weaponFor({ id: ItemId.WoodSpear, count: 1 })!;
    expect(weaponFor({ id: ItemId.WoodSpear, count: 1, forge })!.damage).toBeGreaterThan(Math.round(plain.damage * 1.12));
  });

  it('잡은 방식에 따라 사체에서 나오는 것이 다르다', () => {
    const count = (how: 'melee' | 'shot' | 'blast') => carcassYields('grazer', false, undefined, how)[0]!.count;
    expect([count('melee'), count('shot'), count('blast')]).toEqual([3, 2, 1]);
    expect(carcassYields('beast', false, undefined, 'shot').every((y) => y.chance === undefined)).toBe(true);
    expect(carcassYields('grazer', false, undefined, 'shot', true).length).toBeGreaterThan(2);
  });
});
