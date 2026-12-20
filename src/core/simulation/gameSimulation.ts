import { CraftingSystem, CraftResult } from '../items/craftingSystem';
import { Inventory } from '../items/inventory';
import {
  ItemCategory,
  ItemId,
  ToolTier,
  getItemDefinition,
  getTierDisplayName,
  isStackEmpty,
} from '../items/itemTypes';
import {
  offsetTile,
  tileDistanceSq,
  tileEquals,
  tileKey,
  type TileCoord,
} from '../world/coords';
import { GroundType, TileObjectType, isObjectSolid } from '../world/types';
import { createTileWithObject, getObjectDefinition } from '../world/worldGenerator';
import { WorldMap } from '../world/worldMap';
import { HOTBAR_SLOT_COUNT, PlayerState, type PlayerInputState } from './playerState';
import { ThreatSystem } from './threatSystem';

export const CHEST_INVENTORY_SLOTS = 16;

export enum GamePhase {
  BaseSelection = 0,
  ActiveDefense = 1,
}

export interface TileBrokenEvent {
  readonly coord: TileCoord;
  readonly objectType: TileObjectType;
  readonly drops: ReadonlyArray<{ readonly id: ItemId; readonly count: number }>;
}

export interface TileDamagedEvent {
  readonly coord: TileCoord;
  readonly hp: number;
  readonly maxHp: number;
}

export class GameSimulation {
  public readonly world: WorldMap;
  public readonly player: PlayerState;
  public readonly threat: ThreatSystem;
  public readonly crafting: CraftingSystem;
  public readonly chests = new Map<string, Inventory>();

  public phase = GamePhase.BaseSelection;
  public coreCoord: TileCoord | null = null;
  public openChestCoord: TileCoord | null = null;
  public coreBuildRadius = 24;

  private readonly toastListeners = new Set<(message: string) => void>();
  private readonly tileDamagedListeners = new Set<(event: TileDamagedEvent) => void>();
  private readonly tileBrokenListeners = new Set<(event: TileBrokenEvent) => void>();
  private readonly corePlacedListeners = new Set<(coord: TileCoord) => void>();
  private readonly waveReachedListeners = new Set<(waveNumber: number) => void>();

  constructor(seed: number, worldRadius = 256) {
    this.world = new WorldMap(seed, worldRadius);
    this.player = new PlayerState();
    this.threat = new ThreatSystem();
    this.crafting = new CraftingSystem();
    this.world.ensureChunksAround(this.player.currentTileCoord, 2);
  }

  public onToast(listener: (message: string) => void): () => void {
    this.toastListeners.add(listener);
    return () => this.toastListeners.delete(listener);
  }

  public onTileDamaged(listener: (event: TileDamagedEvent) => void): () => void {
    this.tileDamagedListeners.add(listener);
    return () => this.tileDamagedListeners.delete(listener);
  }

  public onTileBroken(listener: (event: TileBrokenEvent) => void): () => void {
    this.tileBrokenListeners.add(listener);
    return () => this.tileBrokenListeners.delete(listener);
  }

  public onCorePlaced(listener: (coord: TileCoord) => void): () => void {
    this.corePlacedListeners.add(listener);
    return () => this.corePlacedListeners.delete(listener);
  }

  public onWaveTimerReached(listener: (waveNumber: number) => void): () => void {
    this.waveReachedListeners.add(listener);
    return () => this.waveReachedListeners.delete(listener);
  }

  public tick(dt: number, input: PlayerInputState): void {
    const safeDt = dt < 0 ? 0 : dt;

    if (input.selectedHotbarSlot >= 0 && input.selectedHotbarSlot < HOTBAR_SLOT_COUNT) {
      this.player.selectedHotbarSlot = input.selectedHotbarSlot;
    }

    const aimDx = input.aimWorldX - this.player.x;
    const aimDy = input.aimWorldY - this.player.y;
    if (aimDx * aimDx + aimDy * aimDy > 0.0001) {
      this.player.aimAngleRad = Math.atan2(aimDy, aimDx);
    }

    this.updateMovementAndDash(safeDt, input);

    if (this.openChestCoord) {
      const chest = this.openChestCoord;
      const dx = chest.x + 0.5 - this.player.x;
      const dy = chest.y + 0.5 - this.player.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(chest).object !== TileObjectType.Chest) {
        this.openChestCoord = null;
      }
    }

    if (input.interactPressed) {
      this.tryToggleNearestChest(input.aimWorldX, input.aimWorldY);
    }

    if (this.player.swingCooldownTimer > 0) {
      this.player.swingCooldownTimer = Math.max(0, this.player.swingCooldownTimer - safeDt);
    }

    if (input.primaryHeld || input.primaryPressed) {
      this.handlePrimaryAction(input);
    }

    this.world.tickRegrowth(safeDt);

    if (this.threat.tick(safeDt)) {
      const triggeredWave = this.threat.waveNumber - 1;
      this.emitToast(`웨이브 ${triggeredWave} 습격 타이머 도달! (적 스폰은 2단계 구현 예정)`);
      for (const listener of this.waveReachedListeners) {
        listener(triggeredWave);
      }
    }
  }

  private updateMovementAndDash(dt: number, input: PlayerInputState): void {
    if (this.player.dashCooldownTimer > 0) {
      this.player.dashCooldownTimer = Math.max(0, this.player.dashCooldownTimer - dt);
    }

    let mx = input.moveX;
    let my = input.moveY;
    const lenSq = mx * mx + my * my;
    if (lenSq > 0.0001) {
      const len = Math.sqrt(lenSq);
      mx /= len;
      my /= len;
      this.player.isMoving = true;
    } else {
      mx = 0;
      my = 0;
      this.player.isMoving = false;
    }

    if (input.dashPressed && !this.player.isDashing && this.player.dashCooldownTimer <= 0) {
      if (mx === 0 && my === 0) {
        this.player.dashDirX = Math.cos(this.player.aimAngleRad);
        this.player.dashDirY = Math.sin(this.player.aimAngleRad);
      } else {
        this.player.dashDirX = mx;
        this.player.dashDirY = my;
      }
      this.player.dashTimer = this.player.dashDuration;
      this.player.dashCooldownTimer = this.player.dashCooldown;
    }

    let vx: number;
    let vy: number;
    if (this.player.isDashing) {
      vx = this.player.dashDirX * this.player.dashSpeed;
      vy = this.player.dashDirY * this.player.dashSpeed;
      this.player.dashTimer = Math.max(0, this.player.dashTimer - dt);
      this.player.isMoving = true;
    } else {
      vx = mx * this.player.moveSpeed;
      vy = my * this.player.moveSpeed;
    }

    this.moveWithCollision(vx * dt, vy * dt);
  }

  private moveWithCollision(dx: number, dy: number): void {
    if (dx !== 0) {
      const nextX = this.player.x + dx;
      if (!this.overlapsSolid(nextX, this.player.y, this.player.radius, this.player.layer)) {
        this.player.x = nextX;
      }
    }
    if (dy !== 0) {
      const nextY = this.player.y + dy;
      if (!this.overlapsSolid(this.player.x, nextY, this.player.radius, this.player.layer)) {
        this.player.y = nextY;
      }
    }
  }

  private overlapsSolid(centerX: number, centerY: number, radius: number, layer: number): boolean {
    const eps = 0.001;
    const minX = Math.floor(centerX - radius + eps);
    const maxX = Math.floor(centerX + radius - eps);
    const minY = Math.floor(centerY - radius + eps);
    const maxY = Math.floor(centerY + radius - eps);

    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (this.world.isSolid({ x: tx, y: ty, layer })) {
          return true;
        }
      }
    }
    return false;
  }

  public getAimedTile(aimWorldX: number, aimWorldY: number): TileCoord {
    return {
      x: Math.floor(aimWorldX),
      y: Math.floor(aimWorldY),
      layer: this.player.layer,
    };
  }

  public isWithinReach(target: TileCoord): boolean {
    if (target.layer !== this.player.layer) {
      return false;
    }
    const dx = target.x + 0.5 - this.player.x;
    const dy = target.y + 0.5 - this.player.y;
    return dx * dx + dy * dy <= this.player.reach * this.player.reach;
  }

  public isInBuildArea(target: TileCoord): boolean {
    if (!this.coreCoord) {
      return true;
    }
    if (target.layer !== this.coreCoord.layer) {
      return false;
    }
    return tileDistanceSq(this.coreCoord, target) <= this.coreBuildRadius * this.coreBuildRadius;
  }

  public isNearWorkbench(radius = 3.5): boolean {
    const r = Math.ceil(radius);
    const center = this.player.currentTileCoord;
    const rSq = radius * radius;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const tc = offsetTile(center, dx, dy);
        if (this.world.getTile(tc).object === TileObjectType.Workbench) {
          const ddx = tc.x + 0.5 - this.player.x;
          const ddy = tc.y + 0.5 - this.player.y;
          if (ddx * ddx + ddy * ddy <= rSq) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public canPlaceObjectAt(target: TileCoord, objType: TileObjectType): boolean {
    if (!this.world.isInBounds(target)) {
      return false;
    }
    const existing = this.world.getTile(target);
    if (existing.ground === GroundType.Lava) {
      return false;
    }
    if (existing.object !== TileObjectType.None && existing.object !== TileObjectType.AlienGrass) {
      return false;
    }
    if (objType !== TileObjectType.Core && !this.isInBuildArea(target)) {
      return false;
    }
    if (objType === TileObjectType.Core && this.coreCoord !== null) {
      return false;
    }
    if (isObjectSolid(objType)) {
      const minX = this.player.x - this.player.radius;
      const maxX = this.player.x + this.player.radius;
      const minY = this.player.y - this.player.radius;
      const maxY = this.player.y + this.player.radius;
      if (maxX > target.x && minX < target.x + 1 && maxY > target.y && minY < target.y + 1) {
        return false;
      }
    }
    return true;
  }

  private handlePrimaryAction(input: PlayerInputState): void {
    const target = this.getAimedTile(input.aimWorldX, input.aimWorldY);
    if (!this.isWithinReach(target)) {
      return;
    }

    const held = this.player.inventory.getSlot(this.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    if (
      !isStackEmpty(held) &&
      heldDef.category === ItemCategory.Placeable &&
      heldDef.placesObject !== TileObjectType.None
    ) {
      if (input.primaryPressed) {
        this.tryPlaceItem(target, heldDef.placesObject);
      }
      return;
    }

    if (this.player.swingCooldownTimer > 0) {
      return;
    }

    let tier = ToolTier.Hand;
    let power = 10;
    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Tool) {
      tier = heldDef.toolTier;
      power = heldDef.miningPower;
    }

    this.tryMineTile(target, tier, power);
    this.player.swingCooldownTimer = this.player.swingInterval;
  }

  private tryPlaceItem(target: TileCoord, objType: TileObjectType): boolean {
    const existing = this.world.getTile(target);
    if (existing.ground === GroundType.Lava) {
      this.emitToast('용암 위에는 설치할 수 없습니다.');
      return false;
    }
    if (existing.object !== TileObjectType.None && existing.object !== TileObjectType.AlienGrass) {
      this.emitToast('빈 타일에만 설치할 수 있습니다.');
      return false;
    }
    if (objType !== TileObjectType.Core && !this.isInBuildArea(target)) {
      this.emitToast('코어 건설 가능 영역 밖입니다.');
      return false;
    }
    if (!this.canPlaceObjectAt(target, objType)) {
      this.emitToast('캐릭터 위치나 설치 불가 지점입니다.');
      return false;
    }

    const placed = createTileWithObject(existing.ground, existing.biome, objType);
    this.world.setTile(target, placed);
    this.player.inventory.removeAt(this.player.selectedHotbarSlot, 1);

    if (objType === TileObjectType.Chest) {
      this.chests.set(tileKey(target), new Inventory(CHEST_INVENTORY_SLOTS));
      this.emitToast('상자를 설치했습니다. (우클릭 / E로 열기)');
    } else if (objType === TileObjectType.Workbench) {
      this.threat.addActivity(2);
      this.emitToast('작업대를 설치했습니다. 근처에서 고급 도구를 제작할 수 있습니다.');
    } else if (objType === TileObjectType.Core) {
      this.coreCoord = target;
      this.phase = GamePhase.ActiveDefense;
      this.player.respawnCoord = offsetTile(target, 0, -1);
      this.threat.activate();
      this.emitToast('기지 코어 설치 완료! 본 게임 시작 — 첫 습격까지 05:00');
      for (const listener of this.corePlacedListeners) {
        listener(target);
      }
    } else {
      this.threat.addActivity(0.25);
    }

    return true;
  }

  private tryMineTile(target: TileCoord, toolTier: ToolTier, power: number): boolean {
    const tile = this.world.getTile(target);
    if (tile.object === TileObjectType.None) {
      return false;
    }
    if (tile.object === TileObjectType.Core) {
      this.emitToast('기지 코어는 철거할 수 없습니다.');
      return false;
    }

    const def = getObjectDefinition(tile.object);
    if (toolTier < def.requiredToolTier) {
      this.emitToast(
        `${def.displayName} 채굴에는 더 좋은 도구가 필요합니다! (${getTierDisplayName(def.requiredToolTier)} 이상)`,
      );
      return false;
    }

    if (tile.object === TileObjectType.Chest) {
      const chestInv = this.chests.get(tileKey(target));
      if (chestInv && !chestInv.isEmpty) {
        this.emitToast('비어 있지 않은 상자는 철거할 수 없습니다.');
        return false;
      }
    }

    tile.objectHp -= power;
    if (tile.objectHp > 0) {
      this.world.setTile(target, tile);
      this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
      return true;
    }

    const broken = tile.object;
    tile.object = TileObjectType.None;
    tile.objectHp = 0;
    tile.objectMaxHp = 0;
    if (def.regrowSeconds > 0) {
      tile.regrowObject = broken;
      tile.regrowTimer = def.regrowSeconds;
    }
    this.world.setTile(target, tile);

    if (broken === TileObjectType.Chest) {
      this.chests.delete(tileKey(target));
      if (this.openChestCoord && tileEquals(this.openChestCoord, target)) {
        this.openChestCoord = null;
      }
    }

    const drops: Array<{ readonly id: ItemId; readonly count: number }> = [];
    if (def.isPlayerBuilt) {
      if (def.refundItem !== ItemId.None) {
        this.player.inventory.addItem(def.refundItem, 1);
        drops.push({ id: def.refundItem, count: 1 });
        this.emitToast(`${def.displayName} 회수 완료`);
      }
    } else {
      if (def.primaryDrop !== ItemId.None && def.primaryDropCount > 0) {
        const left = this.player.inventory.addItem(def.primaryDrop, def.primaryDropCount);
        const gained = def.primaryDropCount - left;
        if (gained > 0) {
          drops.push({ id: def.primaryDrop, count: gained });
        }
        if (left > 0) {
          this.emitToast('인벤토리가 가득 차 일부 아이템을 놓쳤습니다!');
        }
      }
      if (def.secondaryDrop !== ItemId.None && def.secondaryDropCount > 0) {
        const left = this.player.inventory.addItem(def.secondaryDrop, def.secondaryDropCount);
        const gained = def.secondaryDropCount - left;
        if (gained > 0) {
          drops.push({ id: def.secondaryDrop, count: gained });
        }
      }
      this.threat.addActivity(0.15);
    }

    this.emitTileDamaged({ coord: target, hp: 0, maxHp: def.maxHp });
    for (const listener of this.tileBrokenListeners) {
      listener({ coord: target, objectType: broken, drops });
    }
    return true;
  }

  private tryToggleNearestChest(aimWorldX: number, aimWorldY: number): void {
    const aimed = this.getAimedTile(aimWorldX, aimWorldY);
    if (this.isWithinReach(aimed) && this.world.getTile(aimed).object === TileObjectType.Chest) {
      this.toggleChest(aimed);
      return;
    }

    const center = this.player.currentTileCoord;
    let nearest: TileCoord | null = null;
    let bestDistSq = 2.5 * 2.5;

    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tc = offsetTile(center, dx, dy);
        if (this.world.getTile(tc).object === TileObjectType.Chest) {
          const ddx = tc.x + 0.5 - this.player.x;
          const ddy = tc.y + 0.5 - this.player.y;
          const dSq = ddx * ddx + ddy * ddy;
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            nearest = tc;
          }
        }
      }
    }

    if (nearest) {
      this.toggleChest(nearest);
    } else if (this.openChestCoord) {
      this.openChestCoord = null;
    }
  }

  private toggleChest(coord: TileCoord): void {
    if (this.openChestCoord && tileEquals(this.openChestCoord, coord)) {
      this.openChestCoord = null;
      return;
    }
    const key = tileKey(coord);
    if (!this.chests.has(key)) {
      this.chests.set(key, new Inventory(CHEST_INVENTORY_SLOTS));
    }
    this.openChestCoord = coord;
  }

  public getOpenChestInventory(): Inventory | null {
    if (!this.openChestCoord) {
      return null;
    }
    return this.chests.get(tileKey(this.openChestCoord)) ?? null;
  }

  public closeChest(): void {
    this.openChestCoord = null;
  }

  public tryCraft(recipeId: string): CraftResult {
    const nearWb = this.isNearWorkbench();
    const result = this.crafting.tryCraft(recipeId, this.player.inventory, nearWb);
    const recipe = this.crafting.getRecipe(recipeId);

    if (result === CraftResult.Success && recipe) {
      this.emitToast(`${recipe.displayName} x${recipe.outputCount} 제작 완료!`);
      this.threat.addActivity(0.5);
    } else if (result === CraftResult.RequiresWorkbench) {
      this.emitToast('작업대 근처에서만 제작할 수 있습니다.');
    } else if (result === CraftResult.MissingIngredients) {
      this.emitToast('재료가 부족합니다.');
    } else if (result === CraftResult.InventoryFull) {
      this.emitToast('인벤토리 공간이 부족합니다.');
    }
    return result;
  }

  public tryTransferPlayerToChest(playerSlotIndex: number): number {
    const chest = this.getOpenChestInventory();
    if (!chest) {
      return 0;
    }
    return this.player.inventory.transferSlotTo(playerSlotIndex, chest);
  }

  public tryTransferChestToPlayer(chestSlotIndex: number): number {
    const chest = this.getOpenChestInventory();
    if (!chest) {
      return 0;
    }
    return chest.transferSlotTo(chestSlotIndex, this.player.inventory);
  }

  private emitToast(message: string): void {
    for (const listener of this.toastListeners) {
      listener(message);
    }
  }

  private emitTileDamaged(event: TileDamagedEvent): void {
    for (const listener of this.tileDamagedListeners) {
      listener(event);
    }
  }
}
