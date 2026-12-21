import { ROOM_JOURNAL_LIMIT, type JournalChange, type RoomJournalEntry, type RoomJournalWelcome } from '../core/net/roomJournal';

export interface SavedRoomJournal {
  entries: RoomJournalEntry[];
  visits: Array<[string, number]>;
}

export class RoomJournal {
  private readonly entries: RoomJournalEntry[];
  private readonly visits: Map<string, number>;
  private latest: number;

  constructor(saved?: SavedRoomJournal) {
    this.entries = saved?.entries.slice(-ROOM_JOURNAL_LIMIT) ?? [];
    this.visits = new Map(saved?.visits.slice(-64));
    this.latest = this.entries.at(-1)?.id ?? 0;
  }

  public append(change: JournalChange): RoomJournalEntry {
    const entry = { ...change, id: ++this.latest, at: Date.now() };
    this.entries.push(entry);
    if (this.entries.length > ROOM_JOURNAL_LIMIT) this.entries.shift();
    return entry;
  }

  public visit(playerId: string): RoomJournalWelcome {
    const after = this.visits.get(playerId) ?? null;
    this.markPresent(playerId);
    return { after, entries: this.entries.slice() };
  }

  public markPresent(playerId: string): void {
    this.visits.delete(playerId);
    this.visits.set(playerId, this.latest);
    if (this.visits.size > 64) this.visits.delete(this.visits.keys().next().value!);
  }

  public save(): SavedRoomJournal {
    return { entries: this.entries.slice(), visits: [...this.visits] };
  }
}
