import './classicRules';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newerBuild } from '../src/client/appUpdate';
import { stripKey, touchWording } from '../src/client/input/touchControls';
import { BALANCE, type SignalMessage, type WorldSaveSnapshot } from '../src/core';
import { RoomHub, type HubClient } from '../src/server/roomHub';

const page = (file: string) => `<script type="module" crossorigin src="/assets/${file}"></script>`;

class FakeClient implements HubClient {
  public readonly sent: { type: string; [key: string]: unknown }[] = [];
  constructor(public readonly id: string) {}
  public send(text: string): void { this.sent.push(JSON.parse(text)); }
  public close(): void {}
  public types(): string[] { return this.sent.map((m) => m.type); }
}

describe('플레이 중 업데이트', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('첫 화면이 다른 게임 파일을 가리킬 때만 새 버전으로 본다', () => {
    const running = 'https://game.example/assets/index-AAA_1-b.js';
    expect(newerBuild(page('index-BBB2.js'), running)).toBe('/assets/index-BBB2.js');
    expect(newerBuild(page('index-AAA_1-b.js'), running)).toBeNull();
    expect(newerBuild('<h1>502 Bad Gateway</h1>', running)).toBeNull();
    expect(newerBuild(page('index-BBB2.js'), 'http://localhost:5173/src/client/main.ts')).toBeNull();
  });

  it('서버가 저장 없이 사라져도 최근 저장에서 같은 방으로 돌아간다', async () => {
    vi.useFakeTimers();
    const files = new Map<string, string>();
    const store = { read: async (code: string) => files.get(code) ?? null, write: async (code: string, text: string) => { files.set(code, text); } };
    const playerKey = 'a'.repeat(64);
    const old = new RoomHub({ store });
    old.startLoop();
    const first = new FakeClient('1');
    await old.handleMessage(first, JSON.stringify({ type: 'ws_create', playerId: 'p1', playerName: '가', playerKey, seed: 7 } satisfies SignalMessage));
    const roomCode = String(first.sent.find((m) => m.type === 'welcome')!.roomCode);
    const created = files.get(roomCode);
    await vi.advanceTimersByTimeAsync((BALANCE.ROOM_AUTOSAVE_INTERVAL_SECONDS + 2) * 1000);
    expect(files.get(roomCode)).not.toBe(created);
    old.stopLoop(); // shutdown을 부르지 않는다: 배포로 바뀐 Worker는 저장할 틈이 없다.

    const next = new RoomHub({ store });
    const again = new FakeClient('2');
    await next.handleMessage(again, JSON.stringify({ type: 'ws_join', roomCode, playerId: 'p1', playerName: '가', playerKey } satisfies SignalMessage));
    const welcome = again.sent.find((m) => m.type === 'welcome') as unknown as { snapshot: WorldSaveSnapshot };
    expect(welcome.snapshot.players[0].satiety).toBeLessThan(JSON.parse(created!).latest.players[0].satiety);
  });

  it('P2P 팀원이 다시 들어온 뒤 옛 연결이 닫혀도 방장에게 나갔다고 알리지 않는다', async () => {
    const hub = new RoomHub({ store: { read: async () => null, write: async () => {} } });
    const host = new FakeClient('h');
    const before = new FakeClient('a');
    const after = new FakeClient('b');
    await hub.handleMessage(host, JSON.stringify({ type: 'signal_host', roomCode: 'ABCDEF', playerId: 'host' }));
    for (const peer of [before, after]) await hub.handleMessage(peer, JSON.stringify({ type: 'signal_join', roomCode: 'ABCDEF', peerId: 'p2', peerName: '나' }));
    hub.handleClose(before);
    expect(host.types()).not.toContain('signal_peer_left');
    hub.handleClose(after);
    expect(host.types()).toContain('signal_peer_left');
  });
});

describe('폰 문구', () => {
  it('버튼 이름에서 단축키만 뗀다', () => {
    expect(['가방 E', '메뉴 Esc', '지도 (M)', '착륙 평원 · M', '건너뛰기 (Space)', '몰입 모드 전환 (V)'].map(stripKey))
      .toEqual(['가방', '메뉴', '지도', '착륙 평원', '건너뛰기', '몰입 모드 전환']);
    expect(stripKey('지금 저장')).toBe('지금 저장');
    expect(touchWording('추락한 함선을 우클릭 · 기지 가동')).toBe('추락한 함선을 상호작용 · 기지 가동');
  });
});
