import { describe, expect, it } from 'vitest';
import {
  GameSimulation, NEW_WORLD_LAYOUT, applyStatePacket, buildStatePacket, createEmptyInput, deserializeSimulation, serializeSimulation,
} from '../src/core';
import { ItemCategory, ToolKind } from '../src/core/items/itemTypes';
import { TileObjectType } from '../src/core/world/types';
import { getCargoCrates } from '../src/core/world/worldGenerator';
import { touchWording } from '../src/client/input/touchControls';
import { interactPrompt } from '../src/client/ui/interactPrompt';
import { keyGuide } from '../src/client/ui/keyGuide';

describe('협동 안내', () => {
  it('동료가 비운 화물 상자를 참가자 화면도 비운 것으로 보고, 다시 채워도 되돌리지 않는다', () => {
    const save = (s: GameSimulation) => serializeSimulation(s, { worldId: 'w', worldName: 'w', reason: 'auto' });
    const sim = new GameSimulation(7, 256, { worldLayout: NEW_WORLD_LAYOUT, localPlayerId: 'a', localPlayerName: 'a' });
    sim.addOrReconnectPlayer('b', 'b');
    const guest = deserializeSimulation(save(sim), 'b', 'b');
    const idle = (seconds: number): void => { for (let t = 0; t < seconds; t += .05) sim.tickMultiplayer(.05, new Map(), false); };
    const crate = { ...getCargoCrates(7, NEW_WORLD_LAYOUT)[0]!, layer: 0 };
    guest.player.x = crate.x + .5; guest.player.y = crate.y + 1.5;
    expect(guest.cargoCratesLeft).toBe(3);
    expect(interactPrompt(guest, crate)?.items).not.toEqual([]);
    for (const c of getCargoCrates(7, NEW_WORLD_LAYOUT)) {
      sim.player.x = c.x + .5; sim.player.y = c.y + 1.5;
      sim.tickMultiplayer(.05, new Map([['a', { ...createEmptyInput(5), aimWorldX: c.x + .5, aimWorldY: c.y + .5, interactPressed: true }]]), false);
      for (let i = 0; i < 5; i++) sim.tryTransferChestToPlayer(i, 'a');
      idle(1.1);
    }
    applyStatePacket(guest, buildStatePacket(sim, 1, 'b'));
    expect(guest.cargoCratesLeft).toBe(0);
    guest.player.x = crate.x + .5; guest.player.y = crate.y + 1.5;
    expect(interactPrompt(guest, crate)?.items).toEqual([]);
    expect(sim.tryTransferPlayerToChest(sim.player.inventory.getSlotsSnapshot().findIndex((s) => s.count > 0), 'a')).toBeGreaterThan(0);
    expect(sim.cargoCratesLeft).toBe(0);
    expect(deserializeSimulation(save(sim), 'a', 'a').cargoCratesLeft).toBe(0);
  });

  it('터치 기기 문구가 자연스럽다', () => {
    expect(touchWording('코어를 보고 우클릭해 올려.')).toBe('코어를 보고 상호작용해 올려.');
    expect(touchWording('함선을 우클릭하면 열려요.')).toBe('함선을 상호작용하면 열려요.');
  });

  it('렌치를 들면 우클릭은 회수 하나만 보인다', () => {
    const hints = keyGuide({
      panel: null, downed: false, canRevive: false, target: TileObjectType.Furnace, mineable: false, removable: true,
      category: ItemCategory.Tool, tool: ToolKind.Wrench, placeable: false, shipIdle: false,
    }).filter((h) => h.key === '우클릭').map((h) => h.action);
    expect(hints).toEqual(['회수']);
  });
});
