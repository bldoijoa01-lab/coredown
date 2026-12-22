import { describe, expect, it } from 'vitest';
import { facingOf, ROCK_LINK, simplifyRockLinks } from '../src/client/render/pixelSprites';
import { applyStatePacket, buildStatePacket } from '../src/core/net/mirrorState';
import { GameSimulation, ItemId, PlayerState } from '../src/core';

describe('held items in co-op', () => {
  it('shares what a teammate holds without sharing their bag', () => {
    const host = new GameSimulation(7, 64, { localPlayerId: 'a' });
    const friend = new PlayerState('b', '친구', '#7ee08a', false);
    host.players.set('b', friend);
    friend.inventory.addItem(ItemId.IronPickaxe, 1);
    friend.swingCooldownTimer = 0.2;

    const packet = JSON.parse(JSON.stringify(buildStatePacket(host, 1, 'a')));
    const sent = packet.players.find((p: { id: string }) => p.id === 'b');
    expect(sent.inventorySlots).toBeUndefined();
    expect(sent.heldItem).toBe(ItemId.IronPickaxe);

    const mirror = new GameSimulation(7, 64, { localPlayerId: 'a' });
    applyStatePacket(mirror, packet);
    expect(mirror.players.get('b')!.heldItemId).toBe(ItemId.IronPickaxe);
    expect(mirror.players.get('b')!.swingCooldownTimer).toBeCloseTo(0.2);
    // 내 손은 내 가방에서 읽는다.
    expect(mirror.player.sharedHeldItem).toBeNull();

    // 빈손과, 이 값을 보내지 않는 예전 서버는 빈손으로 본다.
    delete sent.heldItem;
    applyStatePacket(mirror, packet);
    expect(mirror.players.get('b')!.heldItemId).toBe(ItemId.None);
  });
});

describe('character and rock shapes', () => {
  it('turns the body toward the aim', () => {
    expect(facingOf(0)).toBe('side');
    expect(facingOf(Math.PI)).toBe('side');
    expect(facingOf(Math.PI / 2)).toBe('down');
    expect(facingOf(-Math.PI / 2)).toBe('up');
  });
  it('ignores diagonal rocks unless both sides are rock', () => {
    const { N, E, NE, SW } = ROCK_LINK;
    expect(simplifyRockLinks(NE | SW)).toBe(0);
    expect(simplifyRockLinks(N | NE)).toBe(N);
    expect(simplifyRockLinks(N | E | NE)).toBe(N | E | NE);
  });
});
