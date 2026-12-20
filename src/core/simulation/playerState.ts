import { Inventory } from '../items/inventory';
import { ItemId } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';

export const DEFAULT_INVENTORY_SLOTS = 24;
export const HOTBAR_SLOT_COUNT = 8;

export interface PlayerInputState {
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  dashPressed: boolean;
  primaryHeld: boolean;
  primaryPressed: boolean;
  interactPressed: boolean;
  selectedHotbarSlot: number;
}

export function createEmptyInput(selectedHotbarSlot = 0): PlayerInputState {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 1,
    aimWorldY: 0.5,
    dashPressed: false,
    primaryHeld: false,
    primaryPressed: false,
    interactPressed: false,
    selectedHotbarSlot,
  };
}

export class PlayerState {
  public x = 0.5;
  public y = 0.5;
  public layer = 0;

  public radius = 0.32;
  public moveSpeed = 5.2;
  public dashSpeed = 13.5;
  public dashDuration = 0.18;
  public dashCooldown = 0.85;
  public reach = 3.5;
  public swingInterval = 0.28;

  public dashTimer = 0;
  public dashCooldownTimer = 0;
  public dashDirX = 1;
  public dashDirY = 0;
  public aimAngleRad = 0;
  public swingCooldownTimer = 0;
  public selectedHotbarSlot = 0;
  public isMoving = false;

  public readonly inventory: Inventory;
  public respawnCoord: TileCoord = { x: 0, y: 0, layer: 0 };

  constructor() {
    this.inventory = new Inventory(DEFAULT_INVENTORY_SLOTS);
    this.inventory.addItem(ItemId.CoreKit, 1);
  }

  public get isDashing(): boolean {
    return this.dashTimer > 0;
  }

  public get currentTileCoord(): TileCoord {
    return {
      x: Math.floor(this.x),
      y: Math.floor(this.y),
      layer: this.layer,
    };
  }
}
