import './classicRules';
import { describe, expect, it } from 'vitest';
import { keyGuide, type KeyGuideState } from '../src/client/ui/keyGuide';
import { ItemCategory, ToolKind } from '../src/core/items/itemTypes';
import { TileObjectType } from '../src/core/world/types';

const base: KeyGuideState = { panel: null, downed: false, canRevive: false, target: TileObjectType.None, mineable: false,
  category: ItemCategory.Resource, tool: ToolKind.None, placeable: false, shipIdle: false };
const actions = (extra: Partial<KeyGuideState>) => keyGuide({ ...base, ...extra }).map((h) => h.action);

describe('keyGuide', () => {
  it('shows only what works right now', () => {
    expect(actions({})).not.toContain('채집');
    expect(actions({ target: TileObjectType.AlienTree, mineable: true })[0]).toBe('채집');
    expect(actions({ target: TileObjectType.CargoCrate })[0]).toBe('상자 열기');
    expect(actions({ target: TileObjectType.WreckHull, shipIdle: true })[0]).toBe('함선 기지 가동');
    expect(actions({ panel: 'chest' })).toEqual(['집기·놓기', '반 집기·1개 놓기', '바로 옮기기', '닫기']);
    expect(actions({ downed: true })).toEqual(['구조 포기하고 부활']);
  });
});
