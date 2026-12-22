import {
  adoptSoloSave,
  decodeSaveFile,
  encodeSaveFile,
  pushSafeBackup,
  toWorldSlotMeta,
  type WorldSaveSnapshot,
  type WorldSlotMeta,
  type WorldSlotRecord,
} from '../../core';

const DB_NAME = 'coredown-saves-v1';
const DB_VERSION = 1;
const STORE_NAME = 'worlds';
const IDENTITY_KEY = 'coredown-player-identity-v1';
const FALLBACK_KEY = 'coredown-saves-fallback-v1';

export interface PlayerIdentity {
  playerId: string;
  playerName: string;
}

/** 이 브라우저에서 전에 플레이한 적이 있는지. */
export function hasPlayerIdentity(): boolean {
  try { return localStorage.getItem(IDENTITY_KEY) !== null; } catch { return false; }
}

export function getOrCreatePlayerIdentity(): PlayerIdentity {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerIdentity>;
      if (parsed.playerId && typeof parsed.playerId === 'string') {
        return {
          playerId: parsed.playerId,
          playerName:
            parsed.playerName && typeof parsed.playerName === 'string' && parsed.playerName.trim()
              ? parsed.playerName.trim().slice(0, 20)
              : '개척자',
        };
      }
    }
  } catch {
    // Ignore storage read errors.
  }
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const identity: PlayerIdentity = {
    playerId: `p-${Date.now().toString(36)}-${suffix}`,
    playerName: `개척자-${suffix.slice(0, 3)}`,
  };
  savePlayerIdentity(identity);
  return identity;
}

export function savePlayerIdentity(identity: PlayerIdentity): void {
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    // Ignore storage write errors.
  }
}

export class WorldSaveStore {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly memoryFallback = new Map<string, WorldSlotRecord>();
  /** 계정 동기화가 저장과 삭제를 알아채는 자리. */
  public onSaved?: () => void;
  public onDeleted?: (worldId: string) => void;

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        if (typeof indexedDB === 'undefined') {
          resolve(null);
          return;
        }
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'worldId' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private readFallbackAll(): WorldSlotRecord[] {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      if (raw) {
        const list = JSON.parse(raw) as WorldSlotRecord[];
        for (const rec of list) {
          this.memoryFallback.set(rec.worldId, rec);
        }
      }
    } catch {
      // Ignore fallback read errors.
    }
    return Array.from(this.memoryFallback.values());
  }

  private writeFallbackRecord(record: WorldSlotRecord): void {
    this.memoryFallback.set(record.worldId, record);
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(Array.from(this.memoryFallback.values())));
    } catch {
      // Quota exceeded or blocked.
    }
  }

  private deleteFallbackRecord(worldId: string): void {
    this.memoryFallback.delete(worldId);
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(Array.from(this.memoryFallback.values())));
    } catch {
      // Ignore fallback write errors.
    }
  }

  public async getRecord(worldId: string): Promise<WorldSlotRecord | null> {
    const db = await this.openDb();
    if (!db) {
      this.readFallbackAll();
      return this.memoryFallback.get(worldId) ?? null;
    }
    return await new Promise<WorldSlotRecord | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(worldId);
        req.onsuccess = () => resolve((req.result as WorldSlotRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async saveWorld(snapshot: WorldSaveSnapshot, pushBackup = false): Promise<WorldSlotRecord> {
    const existing = await this.getRecord(snapshot.worldId);
    let record: WorldSlotRecord;
    if (!existing) {
      record = {
        worldId: snapshot.worldId,
        worldName: snapshot.worldName,
        updatedAt: snapshot.savedAt,
        latest: snapshot,
        backups: pushBackup ? [snapshot] : [],
      };
    } else if (pushBackup) {
      record = pushSafeBackup(existing, snapshot);
    } else {
      record = {
        ...existing,
        worldName: snapshot.worldName,
        updatedAt: snapshot.savedAt,
        latest: snapshot,
      };
    }

    const db = await this.openDb();
    if (!db) {
      this.writeFallbackRecord(record);
      this.onSaved?.();
      return record;
    }

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          this.writeFallbackRecord(record);
          resolve();
        };
      } catch {
        this.writeFallbackRecord(record);
        resolve();
      }
    });
    this.onSaved?.();
    return record;
  }

  public async listWorlds(): Promise<WorldSlotMeta[]> {
    const db = await this.openDb();
    let records: WorldSlotRecord[];
    if (!db) {
      records = this.readFallbackAll();
    } else {
      records = await new Promise<WorldSlotRecord[]>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).getAll();
          req.onsuccess = () => resolve((req.result as WorldSlotRecord[]) ?? []);
          req.onerror = () => resolve(this.readFallbackAll());
        } catch {
          resolve(this.readFallbackAll());
        }
      });
    }
    return records
      .filter((r) => r && r.latest)
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .map((r) => toWorldSlotMeta(r));
  }

  public async loadWorld(worldId: string): Promise<WorldSaveSnapshot | null> {
    const rec = await this.getRecord(worldId);
    return rec?.latest ?? null;
  }

  public async loadLatestSafeBackup(worldId: string): Promise<WorldSaveSnapshot | null> {
    const rec = await this.getRecord(worldId);
    if (!rec) return null;
    return rec.backups[0] ?? rec.latest ?? null;
  }

  public async deleteWorld(worldId: string): Promise<void> {
    this.onDeleted?.(worldId);
    const db = await this.openDb();
    if (!db) {
      this.deleteFallbackRecord(worldId);
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(worldId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
    this.deleteFallbackRecord(worldId);
  }

  public async importSaveFile(raw: string, player: PlayerIdentity): Promise<WorldSaveSnapshot> {
    const snapshot = adoptSoloSave(decodeSaveFile(raw), player.playerId, player.playerName);
    await this.saveWorld(snapshot, true);
    return snapshot;
  }

  public triggerJsonDownload(snapshot: WorldSaveSnapshot): void {
    const blob = new Blob([encodeSaveFile(snapshot)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = snapshot.worldName.replace(/[^a-zA-Z0-9가-힣_-]+/g, '_') || snapshot.worldId;
    a.href = url;
    a.download = `coredown-${safeName}-w${snapshot.threat.waveNumber}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
