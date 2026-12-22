import { ACCOUNT_BODY_LIMIT, AccountService } from '../server/accounts';
import { RoomHub, type HubClient } from '../server/roomHub';
import { ASSETS } from '../../dist-worker/assets.mjs';
import { DurableObjectSaveStore, withLegacyRooms } from './doSaveStore';

/** 처음 만든 서버는 미국에 고정돼 있어 아시아에 새로 만들었다. 옛 이름은 저장한 방을 읽을 때만 쓴다. */
const HUB_NAME = 'asia-1';
const LEGACY_HUB_NAME = 'main';
/** 서버끼리만 쓰는 경로. 바깥 요청은 아래 라우터가 넘기지 않는다. */
const ROOM_EXPORT = '/__room/';

interface Env {
  HUB: CfDurableObjectNamespace;
  COREDOWN_ACCESS_CODE?: string;
}

let nextClientId = 1;

/** Cloudflare WebSocket 하나를 RoomHub가 다루는 클라이언트로 감싼다. */
class WorkerHubClient implements HubClient {
  public readonly id = `cf-${nextClientId++}`;
  private open = true;

  constructor(private readonly socket: CfWebSocket, public readonly connectionAddress?: string) {}

  public send(text: string): void {
    if (!this.open) return;
    try {
      this.socket.send(text);
    } catch {
      this.open = false;
    }
  }

  public close(code = 1000, reason = ''): void {
    if (!this.open) return;
    this.open = false;
    try {
      this.socket.close(code, reason);
    } catch {
      // 이미 닫힌 연결이면 무시
    }
  }

  /** 처음 닫힐 때만 true. */
  public markClosed(): boolean {
    const wasOpen = this.open;
    this.open = false;
    return wasOpen;
  }
}

/**
 * 모든 방을 담는 Durable Object. 접속한 WebSocket이 있는 동안 메모리에 살아 있고
 * 게임 시뮬레이션을 20Hz로 돌린다. 방 저장은 이 객체의 저장소에 한다.
 */
export class CoredownHub {
  private readonly hub: RoomHub;

  private readonly saves: DurableObjectSaveStore;

  private readonly accounts: AccountService;

  constructor(state: CfDurableObjectState, env: Env) {
    this.saves = new DurableObjectSaveStore(state.storage);
    const legacy = env.HUB.idFromName(LEGACY_HUB_NAME);
    const store = String(state.id) === String(legacy) ? this.saves : withLegacyRooms(this.saves, async (roomCode) => {
      const response = await env.HUB.get(legacy).fetch(new Request(`https://hub${ROOM_EXPORT}${encodeURIComponent(roomCode)}`));
      return response.ok ? response.text() : null;
    });
    this.accounts = new AccountService(this.saves);
    this.hub = new RoomHub({ store, accessCode: env.COREDOWN_ACCESS_CODE });
    this.hub.startLoop();
  }

  public async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith(ROOM_EXPORT)) {
      const saved = await this.saves.read(decodeURIComponent(url.pathname.slice(ROOM_EXPORT.length)));
      return saved === null ? new Response('Not found', { status: 404 }) : new Response(saved);
    }
    if (url.pathname === '/health') {
      return Response.json({ ok: true, ...this.hub.stats() });
    }
    if (url.pathname === '/api/account') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      const text = await request.text();
      if (text.length > ACCOUNT_BODY_LIMIT) return Response.json({ error: '저장이 너무 커요.' }, { status: 413 });
      let body: unknown = null;
      try { body = JSON.parse(text); } catch { /* 아래에서 잘못된 요청으로 답한다. */ }
      const reply = await this.accounts.handle(body, request.headers.get('CF-Connecting-IP') ?? undefined);
      return Response.json(reply.body, { status: reply.status, headers: { 'Cache-Control': 'no-store' } });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket 연결만 받습니다.', { status: 426 });
    }

    const pair = new WebSocketPair();
    const serverSide = pair[1];
    serverSide.accept();

    const client = new WorkerHubClient(serverSide, request.headers.get('CF-Connecting-IP') ?? undefined);
    serverSide.addEventListener('message', (ev) => {
      if (typeof ev.data === 'string') void this.hub.handleMessage(client, ev.data);
    });
    const onGone = (): void => {
      if (client.markClosed()) this.hub.handleClose(client);
    };
    serverSide.addEventListener('close', onGone);
    serverSide.addEventListener('error', onGone);

    return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
  }
}

function serveAsset(pathname: string): Response {
  let key = pathname === '/' ? '/index.html' : pathname;
  let asset = ASSETS[key];
  if (!asset) {
    // 알 수 없는 주소는 게임 첫 화면으로 보낸다. (파일 확장자가 있으면 진짜 없는 파일)
    if (/\.[a-z0-9]+$/i.test(pathname)) return new Response('Not found', { status: 404 });
    key = '/index.html';
    asset = ASSETS[key];
  }
  if (!asset) return new Response('게임 파일이 없습니다. 빌드를 다시 해 주세요.', { status: 500 });

  const body =
    asset.encoding === 'base64' ? Uint8Array.from(atob(asset.body), (c) => c.charCodeAt(0)) : asset.body;
  const immutable = key.startsWith('/assets/');
  return new Response(body, {
    headers: {
      'Content-Type': asset.type,
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/ws' || url.pathname.startsWith('/ws/') || url.pathname === '/health' || url.pathname === '/api/account') {
      // 모든 접속자가 같은 Durable Object로 모여야 같은 방을 쓴다.
      return env.HUB.get(env.HUB.idFromName(HUB_NAME), { locationHint: 'apac' }).fetch(request);
    }
    return serveAsset(url.pathname);
  },
};
