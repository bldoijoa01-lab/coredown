import type { SaveStore } from '../server/roomHub';

// Durable Object 저장소는 값 하나가 크면 안 되므로, 방 저장 파일을 작은 조각으로 나눠 저장한다.
// (한글은 글자당 최대 3바이트이므로 30,000자 = 최대 약 90KB)
const CHUNK_CHARS = 30_000;
const MAX_KEYS_PER_PUT = 120;
/**
 * 방 저장에 쓴다. 기본값이면 저장이 끝날 때까지 모든 방의 메시지가 붙잡혀 게임이 멈칫할 수 있다. 순서는 아래 queue가 지킨다.
 * 계정은 읽고 고쳐 쓰는 사이에 다른 요청이 끼면 안 되므로 기본값을 그대로 쓴다.
 */
const ROOM_READ = { allowConcurrency: true };
const ROOM_WRITE = { allowUnconfirmed: true };

/** 새 저장소에 없으면 이전 서버에서 읽는다. 저장은 항상 새 저장소에 한다. */
export function withLegacyRooms(store: SaveStore, readLegacy: (roomCode: string) => Promise<string | null>): SaveStore {
  return {
    write: (roomCode, text) => store.write(roomCode, text),
    read: async (roomCode) => (await store.read(roomCode)) ?? readLegacy(roomCode),
  };
}

export class DurableObjectSaveStore implements SaveStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly storage: CfDurableObjectStorage) {}

  public write(roomCode: string, text: string): Promise<void> {
    // 같은 방 저장이 겹쳐서 조각이 섞이지 않도록 한 줄로 세운다.
    const run = this.queue.then(() => this.writeNow(roomCode, text));
    this.queue = run.catch(() => undefined);
    return run;
  }

  public async read(roomCode: string): Promise<string | null> {
    const count = await this.storage.get<number>(metaKey(roomCode));
    if (!count) return null;
    const keys = Array.from({ length: count }, (_, i) => chunkKey(roomCode, i));
    const parts: string[] = [];
    for (let i = 0; i < keys.length; i += MAX_KEYS_PER_PUT) {
      const slice = keys.slice(i, i + MAX_KEYS_PER_PUT);
      const got = await this.storage.get<string>(slice);
      for (const key of slice) {
        const part = got.get(key);
        if (typeof part !== 'string') return null;
        parts.push(part);
      }
    }
    return parts.join('');
  }

  private async writeNow(roomCode: string, text: string): Promise<void> {
    const count = Math.max(1, Math.ceil(text.length / CHUNK_CHARS));
    const account = roomCode.startsWith('acct-');
    const write = account ? undefined : ROOM_WRITE;
    const previous = (await this.storage.get<number>(metaKey(roomCode), account ? undefined : ROOM_READ)) ?? 0;

    const entries: Record<string, unknown> = {};
    for (let i = 0; i < count; i++) {
      entries[chunkKey(roomCode, i)] = text.slice(i * CHUNK_CHARS, (i + 1) * CHUNK_CHARS);
    }

    if (count + 1 <= MAX_KEYS_PER_PUT) {
      // 조각과 개수를 한 번에 저장해서 중간 상태가 남지 않게 한다.
      entries[metaKey(roomCode)] = count;
      await this.storage.put(entries, write);
    } else {
      const keys = Object.keys(entries);
      for (let i = 0; i < keys.length; i += MAX_KEYS_PER_PUT) {
        const batch: Record<string, unknown> = {};
        for (const key of keys.slice(i, i + MAX_KEYS_PER_PUT)) batch[key] = entries[key];
        await this.storage.put(batch, write);
      }
      await this.storage.put({ [metaKey(roomCode)]: count }, write);
    }

    if (previous > count) {
      const stale: string[] = [];
      for (let i = count; i < previous; i++) stale.push(chunkKey(roomCode, i));
      for (let i = 0; i < stale.length; i += MAX_KEYS_PER_PUT) {
        await this.storage.delete(stale.slice(i, i + MAX_KEYS_PER_PUT), write);
      }
    }
  }
}

function metaKey(roomCode: string): string {
  return `room:${roomCode}:count`;
}

function chunkKey(roomCode: string, index: number): string {
  return `room:${roomCode}:part:${index}`;
}
