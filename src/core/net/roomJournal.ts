import type { TileCoord } from '../world/coords';
import type { TileObjectType } from '../world/types';

export const ROOM_JOURNAL_LIMIT = 40;

export type JournalChange =
  | { kind: 'built'; coord: TileCoord; object: TileObjectType }
  | { kind: 'raid_cleared'; wave: number }
  | { kind: 'raid_damage' | 'wire_down' | 'ammo_empty'; coord: TileCoord };

export type RoomJournalEntry = JournalChange & { readonly id: number; readonly at: number };

export interface RoomJournalWelcome {
  readonly entries: readonly RoomJournalEntry[];
  /** null denotes the first known visit on this room. */
  readonly after: number | null;
}
