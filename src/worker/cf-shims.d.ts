// Cloudflare Workers 런타임에만 있는 타입을 최소한으로 선언한다. (전체 workers-types 대신 필요한 것만)

interface CfWebSocket {
  accept(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: 'message', handler: (ev: { data: unknown }) => void): void;
  addEventListener(type: 'close' | 'error', handler: () => void): void;
}

declare class WebSocketPair {
  0: CfWebSocket;
  1: CfWebSocket;
}

interface CfDurableObjectStorage {
  get<T>(key: string, options?: { allowConcurrency?: boolean }): Promise<T | undefined>;
  get<T>(keys: string[], options?: { allowConcurrency?: boolean }): Promise<Map<string, T>>;
  put(entries: Record<string, unknown>, options?: { allowUnconfirmed?: boolean }): Promise<void>;
  delete(keys: string[], options?: { allowUnconfirmed?: boolean }): Promise<number>;
}

interface CfDurableObjectState {
  readonly id: unknown;
  readonly storage: CfDurableObjectStorage;
}

interface CfDurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

interface CfDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown, options?: { locationHint?: string }): CfDurableObjectStub;
}

// 빌드 중 scripts/embed-assets.mjs 가 만드는 모듈 (게임 화면 파일을 Worker 안에 담는다)
declare module '*/assets.mjs' {
  export const ASSETS: Record<string, { type: string; encoding: 'utf8' | 'base64'; body: string }>;
}
