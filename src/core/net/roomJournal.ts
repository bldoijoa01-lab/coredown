import type { TileCoord } from '../world/coords';
import type { ItemId } from '../items/itemTypes';
import type { OutpostStep } from './roomBoard';
import type { TileObjectType } from '../world/types';

export const ROOM_JOURNAL_LIMIT = 40;

export type JournalChange =
  | { kind: 'built'; coord: TileCoord; object: TileObjectType }
  | { kind: 'raid_cleared'; wave: number }
  | { kind: 'news'; text: string }
  | { kind: 'outpost_started'; coord: TileCoord }
  | { kind: 'outpost_step'; coord: TileCoord; step: OutpostStep }
  | { kind: 'supply_closed'; coord: TileCoord; item: ItemId; quantity: number }
  | { kind: 'mining_completed' | 'mining_claimed' }
  | { kind: 'expedition_started' | 'expedition_completed' | 'expedition_claimed'; coord: TileCoord }
  | { kind: 'idle_production'; seconds: number; ingots: number; batteries: number; chargedWs: number; drones?: number; crops?: number }
  | { kind: 'raid_damage' | 'wire_down' | 'ammo_empty'; coord: TileCoord };

export type RoomJournalEntry = JournalChange & { readonly id: number; readonly at: number };

export interface RoomJournalWelcome {
  readonly entries: readonly RoomJournalEntry[];
  /** null denotes the first known visit on this room. */
  readonly after: number | null;
  readonly settlementId?: number;
}
