import { RoomHub, type HubClient } from '../server/roomHub';
import { ASSETS } from '../../dist-worker/assets.mjs';
import { DurableObjectSaveStore } from './doSaveStore';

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

  constructor(state: CfDurableObjectState, env: Env) {
    this.hub = new RoomHub({ store: new DurableObjectSaveStore(state.storage), accessCode: env.COREDOWN_ACCESS_CODE });
    this.hub.startLoop();
  }

  public async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true, ...this.hub.stats() });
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
    if (url.pathname === '/ws' || url.pathname.startsWith('/ws/') || url.pathname === '/health') {
      // 모든 접속자가 같은 Durable Object로 모여야 같은 방을 쓴다.
      return env.HUB.get(env.HUB.idFromName('main')).fetch(request);
    }
    return serveAsset(url.pathname);
  },
};
