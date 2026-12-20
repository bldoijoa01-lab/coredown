import { getWeaponByItemId, type WeaponDefinition } from '../combat/weaponCatalog';
import { BALANCE } from '../config/balance';
import { CraftingSystem, CraftResult } from '../items/craftingSystem';
import { Inventory } from '../items/inventory';
import {
  ItemCategory,
  ItemId,
  ToolKind,
  ToolTier,
  getItemDefinition,
  getTierDisplayName,
  isPreservedOnDeath,
  isStackEmpty,
  type ItemStack,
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
import type {
  CoreState,
  DeathDropBag,
  EnemyEntity,
  FurnaceState,
  GameStats,
  GrenadeEntity,
  ProjectileEntity,
  TurretState,
} from './entities';
import { HOTBAR_SLOT_COUNT, PlayerState, type PlayerInputState } from './playerState';
import { ThreatSystem } from './threatSystem';

export const CHEST_INVENTORY_SLOTS = 16;

export enum GamePhase {
  BaseSelection = 0,
  ActiveDefense = 1,
  GameOver = 2,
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

export interface MeleeSwingEvent {
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
  readonly range: number;
  readonly arcRad: number;
  readonly kind: 'thrust' | 'arc';
  readonly color: string;
}

export interface ExplosionEvent {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface CorePulseEvent {
  readonly coord: TileCoord;
  readonly radius: number;
}

export interface WaveWarningEvent {
  readonly waveNumber: number;
  readonly directionRad: number;
  readonly directionLabel: string;
  readonly enemyCount: number;
}

export interface ShotEvent {
  readonly source: 'player' | 'turret';
  readonly x: number;
  readonly y: number;
  readonly angleRad: number;
}

function isPlayerBuiltStructure(obj: TileObjectType): boolean {
  switch (obj) {
    case TileObjectType.WoodWall:
    case TileObjectType.StoneWallBuilt:
    case TileObjectType.Workbench:
    case TileObjectType.Chest:
    case TileObjectType.Torch:
    case TileObjectType.Furnace:
    case TileObjectType.Turret:
    case TileObjectType.Core:
      return true;
    default:
      return false;
  }
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class GameSimulation {
  public readonly world: WorldMap;
  public readonly player: PlayerState;
  public readonly threat: ThreatSystem;
  public readonly crafting: CraftingSystem;
  public readonly chests = new Map<string, Inventory>();
  public readonly furnaces = new Map<string, FurnaceState>();
  public readonly turrets = new Map<string, TurretState>();

  public readonly enemies: EnemyEntity[] = [];
  public readonly projectiles: ProjectileEntity[] = [];
  public readonly grenades: GrenadeEntity[] = [];
  public readonly dropBags: DeathDropBag[] = [];

  public readonly exploredCells = new Set<string>();
  public readonly stats: GameStats = {
    survivedSeconds: 0,
    enemiesKilled: 0,
    wavesCleared: 0,
    structuresBuilt: 0,
  };

  public phase = GamePhase.BaseSelection;
  public coreCoord: TileCoord | null = null;
  public coreState: CoreState | null = null;
  public openChestCoord: TileCoord | null = null;
  public openFurnaceCoord: TileCoord | null = null;
  public coreBuildRadius = BALANCE.CORE_LV1_BUILD_RADIUS;

  private nextEntityId = 1;
  private activeWaveInProgress = false;
  private lastFogTileKey = '';

  private readonly toastListeners = new Set<(message: string) => void>();
  private readonly tileDamagedListeners = new Set<(event: TileDamagedEvent) => void>();
  private readonly tileBrokenListeners = new Set<(event: TileBrokenEvent) => void>();
  private readonly corePlacedListeners = new Set<(coord: TileCoord) => void>();
  private readonly waveReachedListeners = new Set<(waveNumber: number) => void>();
  private readonly waveWarningListeners = new Set<(event: WaveWarningEvent) => void>();
  private readonly meleeSwingListeners = new Set<(event: MeleeSwingEvent) => void>();
  private readonly explosionListeners = new Set<(event: ExplosionEvent) => void>();
  private readonly corePulseListeners = new Set<(event: CorePulseEvent) => void>();
  private readonly shotListeners = new Set<(event: ShotEvent) => void>();

  constructor(seed: number, worldRadius = 256) {
    this.world = new WorldMap(seed, worldRadius);
    this.player = new PlayerState();
    this.threat = new ThreatSystem(seed);
    this.crafting = new CraftingSystem();
    this.world.ensureChunksAround(this.player.currentTileCoord, 2);
    this.revealFogAround(this.player.x, this.player.y, this.player.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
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
  public onWaveWarningStarted(listener: (event: WaveWarningEvent) => void): () => void {
    this.waveWarningListeners.add(listener);
    return () => this.waveWarningListeners.delete(listener);
  }
  public onMeleeSwing(listener: (event: MeleeSwingEvent) => void): () => void {
    this.meleeSwingListeners.add(listener);
    return () => this.meleeSwingListeners.delete(listener);
  }
  public onExplosion(listener: (event: ExplosionEvent) => void): () => void {
    this.explosionListeners.add(listener);
    return () => this.explosionListeners.delete(listener);
  }
  public onCorePulse(listener: (event: CorePulseEvent) => void): () => void {
    this.corePulseListeners.add(listener);
    return () => this.corePulseListeners.delete(listener);
  }
  public onShot(listener: (event: ShotEvent) => void): () => void {
    this.shotListeners.add(listener);
    return () => this.shotListeners.delete(listener);
  }

  public isWorldExplored(wx: number, wy: number, layer = 0): boolean {
    const cx = Math.floor(wx / BALANCE.FOG_CELL_SIZE);
    const cy = Math.floor(wy / BALANCE.FOG_CELL_SIZE);
    return this.exploredCells.has(`${cx},${cy},${layer}`);
  }

  public revealFogAround(worldX: number, worldY: number, layer: number, radiusTiles: number): void {
    const cellSize = BALANCE.FOG_CELL_SIZE;
    const minCx = Math.floor((worldX - radiusTiles) / cellSize);
    const maxCx = Math.floor((worldX + radiusTiles) / cellSize);
    const minCy = Math.floor((worldY - radiusTiles) / cellSize);
    const maxCy = Math.floor((worldY + radiusTiles) / cellSize);
    const rSq = radiusTiles * radiusTiles;

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const centerX = (cx + 0.5) * cellSize;
        const centerY = (cy + 0.5) * cellSize;
        const dx = centerX - worldX;
        const dy = centerY - worldY;
        if (dx * dx + dy * dy <= rSq) {
          this.exploredCells.add(`${cx},${cy},${layer}`);
        }
      }
    }
  }

  public tick(dt: number, input: PlayerInputState, isNight = false): void {
    const safeDt = dt < 0 ? 0 : dt;
    if (this.phase === GamePhase.GameOver) {
      return;
    }

    if (this.phase === GamePhase.ActiveDefense) {
      this.stats.survivedSeconds += safeDt;
    }

    if (input.toggleHotbarSetPressed) {
      this.player.toggleHotbarSet();
    } else if (input.selectedHotbarSlot >= 0 && input.selectedHotbarSlot < HOTBAR_SLOT_COUNT) {
      this.player.selectedHotbarIndex = input.selectedHotbarSlot;
    }

    if (this.player.invulnTimer > 0) {
      this.player.invulnTimer = Math.max(0, this.player.invulnTimer - safeDt);
    }
    if (this.player.hurtFlashTimer > 0) {
      this.player.hurtFlashTimer = Math.max(0, this.player.hurtFlashTimer - safeDt);
    }
    if (this.player.swingCooldownTimer > 0) {
      this.player.swingCooldownTimer = Math.max(0, this.player.swingCooldownTimer - safeDt);
    }
    if (this.player.attackCooldownTimer > 0) {
      this.player.attackCooldownTimer = Math.max(0, this.player.attackCooldownTimer - safeDt);
    }

    this.updatePlayerLifecycle(safeDt, input);

    if (this.player.isAlive) {
      const aimDx = input.aimWorldX - this.player.x;
      const aimDy = input.aimWorldY - this.player.y;
      if (aimDx * aimDx + aimDy * aimDy > 0.0001) {
        this.player.aimAngleRad = Math.atan2(aimDy, aimDx);
      }

      this.updateMovementAndDash(safeDt, input);
      const curKey = tileKey(this.player.currentTileCoord);
      if (curKey !== this.lastFogTileKey) {
        this.lastFogTileKey = curKey;
        this.revealFogAround(this.player.x, this.player.y, this.player.layer, BALANCE.FOG_REVEAL_RADIUS_TILES);
      }

      this.tryPickupDropBags();
      this.validateOpenModals();

      if (input.interactPressed) {
        this.handleInteract(input.aimWorldX, input.aimWorldY);
      }

      if (input.primaryHeld || input.primaryPressed) {
        this.handlePrimaryAction(input);
      }
    } else {
      this.player.isMoving = false;
      this.openChestCoord = null;
      this.openFurnaceCoord = null;
    }

    this.world.tickRegrowth(safeDt);
    this.tickFurnaces(safeDt);
    this.tickTurrets(safeDt);
    this.tickCore(safeDt);
    this.tickProjectiles(safeDt);
    this.tickGrenades(safeDt);
    this.tickEnemies(safeDt);

    const threatTick = this.threat.tick(safeDt, isNight);
    if (threatTick.warningStarted) {
      const ev: WaveWarningEvent = {
        waveNumber: this.threat.waveNumber,
        directionRad: this.threat.upcomingDirectionRad,
        directionLabel: this.threat.upcomingDirectionLabel,
        enemyCount: this.threat.upcomingEnemyCount,
      };
      this.emitToast(
        `⚠ 웨이브 ${ev.waveNumber} 예고! ${ev.directionLabel}에서 돌격형 ${ev.enemyCount}마리 접근`,
      );
      for (const listener of this.waveWarningListeners) {
        listener(ev);
      }
    }

    if (threatTick.waveTriggered) {
      const triggeredWave = this.threat.waveNumber - 1;
      const count = this.threat.upcomingEnemyCount;
      const dir = this.threat.upcomingDirectionRad;
      const label = this.threat.upcomingDirectionLabel;
      this.spawnWave(count, dir);
      this.activeWaveInProgress = true;
      this.threat.prepareUpcomingWave(this.threat.waveNumber);
      this.emitToast(`웨이브 ${triggeredWave} 습격 시작! (${label} 돌격형 ×${count})`);
      for (const listener of this.waveReachedListeners) {
        listener(triggeredWave);
      }
    }

    if (this.activeWaveInProgress && this.enemies.length === 0) {
      this.activeWaveInProgress = false;
      this.stats.wavesCleared += 1;
      this.emitToast(`웨이브 방어 성공! 다음 습격까지 거점을 정비하세요.`);
    }
  }

  private updatePlayerLifecycle(dt: number, input: PlayerInputState): void {
    if (this.player.lifeState === 'downed') {
      this.player.downedTimer -= dt;
      if (this.player.downedTimer <= 0 || input.skipBleedoutPressed) {
        this.dropPartialInventory();
        this.player.lifeState = 'respawning';
        this.player.respawnTimer = BALANCE.RESPAWN_WAIT_SECONDS;
        this.emitToast('쓰러짐 만료 — 소지품 일부를 떨어뜨렸습니다. 코어에서 부활 대기 중...');
      }
    } else if (this.player.lifeState === 'respawning') {
      this.player.respawnTimer -= dt;
      if (this.player.respawnTimer <= 0) {
        this.respawnPlayerAtCore();
      }
    }
  }

  private dropPartialInventory(): void {
    const dropped: ItemStack[] = [];
    for (let i = 0; i < this.player.inventory.slotCount; i++) {
      const s = this.player.inventory.getSlot(i);
      if (isStackEmpty(s) || isPreservedOnDeath(s.id)) {
        continue;
      }
      const dropCount = Math.floor(s.count * BALANCE.DEATH_RESOURCE_DROP_RATIO);
      if (dropCount > 0) {
        this.player.inventory.removeAt(i, dropCount);
        dropped.push({ id: s.id, count: dropCount });
      }
    }
    if (dropped.length > 0) {
      this.dropBags.push({
        id: this.nextEntityId++,
        x: this.player.x,
        y: this.player.y,
        layer: this.player.layer,
        items: dropped,
      });
    }
  }

  public skipBleedout(): void {
    if (this.player.lifeState === 'downed') {
      this.dropPartialInventory();
      this.player.lifeState = 'respawning';
      this.player.respawnTimer = BALANCE.RESPAWN_WAIT_SECONDS;
      this.emitToast('코어 부활 대기 시작 (15초)...');
    } else if (this.player.lifeState === 'respawning') {
      this.respawnPlayerAtCore();
    }
  }

  private respawnPlayerAtCore(): void {
    const r = this.player.respawnCoord;
    this.player.x = r.x + 0.5;
    this.player.y = r.y + 0.5;
    this.player.layer = r.layer;
    this.player.hp = this.player.maxHp;
    this.player.lifeState = 'alive';
    this.player.downedTimer = 0;
    this.player.respawnTimer = 0;
    this.player.invulnTimer = 1.5;
    this.emitToast('코어에서 부활했습니다! 떨어진 가방을 회수하세요.');
  }

  private tryPickupDropBags(): void {
    for (let i = this.dropBags.length - 1; i >= 0; i--) {
      const bag = this.dropBags[i];
      if (bag.layer !== this.player.layer) continue;
      const dx = bag.x - this.player.x;
      const dy = bag.y - this.player.y;
      if (dx * dx + dy * dy <= 1.2 * 1.2) {
        const remaining: ItemStack[] = [];
        let recovered = 0;
        for (const item of bag.items) {
          const left = this.player.inventory.addItem(item.id, item.count);
          recovered += item.count - left;
          if (left > 0) {
            remaining.push({ id: item.id, count: left });
          }
        }
        if (remaining.length === 0) {
          this.dropBags.splice(i, 1);
          this.emitToast('떨어진 소지품을 모두 회수했습니다!');
        } else {
          bag.items = remaining;
          if (recovered > 0) {
            this.emitToast('인벤토리가 부족해 일부 소지품만 회수했습니다.');
          }
        }
      }
    }
  }

  public damagePlayer(amount: number): void {
    if (!this.player.isAlive || this.player.invulnTimer > 0 || amount <= 0) {
      return;
    }
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.hurtFlashTimer = 0.2;
    this.player.invulnTimer = BALANCE.PLAYER_HURT_INVULN_DURATION;

    if (this.player.hp <= 0) {
      this.player.lifeState = 'downed';
      this.player.downedTimer = BALANCE.DOWNED_BLEEDOUT_SECONDS;
      this.emitToast('쓰러졌습니다! (구조 제한 30초 · 솔로는 R키로 코어 부활)');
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
      this.player.invulnTimer = Math.max(this.player.invulnTimer, BALANCE.PLAYER_DASH_INVULN_DURATION);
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

    this.movePlayerWithCollision(vx * dt, vy * dt);
  }

  private movePlayerWithCollision(dx: number, dy: number): void {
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

  private validateOpenModals(): void {
    if (this.openChestCoord) {
      const c = this.openChestCoord;
      const dx = c.x + 0.5 - this.player.x;
      const dy = c.y + 0.5 - this.player.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(c).object !== TileObjectType.Chest) {
        this.openChestCoord = null;
      }
    }
    if (this.openFurnaceCoord) {
      const f = this.openFurnaceCoord;
      const dx = f.x + 0.5 - this.player.x;
      const dy = f.y + 0.5 - this.player.y;
      if (dx * dx + dy * dy > 3.5 * 3.5 || this.world.getTile(f).object !== TileObjectType.Furnace) {
        this.openFurnaceCoord = null;
      }
    }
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
    const held = this.player.inventory.getSlot(this.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    // Weapons act toward 360 aim anywhere (not restricted to mining reach)
    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Weapon) {
      const weapon = getWeaponByItemId(held.id);
      if (weapon && (weapon.kind === 'thrown_explosive' ? input.primaryPressed : true)) {
        this.useWeapon(weapon, input.aimWorldX, input.aimWorldY);
      }
      return;
    }

    const target = this.getAimedTile(input.aimWorldX, input.aimWorldY);
    if (!this.isWithinReach(target)) {
      return;
    }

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
    let toolKind = ToolKind.None;
    let repairPower = 0;

    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Tool) {
      tier = heldDef.toolTier;
      power = heldDef.miningPower;
      toolKind = heldDef.toolKind;
      repairPower = heldDef.repairPower ?? 0;
    }

    // Wrench repairs damaged player structures on left click
    if (toolKind === ToolKind.Wrench) {
      if (this.tryRepairStructure(target, repairPower || 25)) {
        this.player.swingCooldownTimer = this.player.swingInterval;
        return;
      }
    }

    // Shovel levels Grass <-> Dirt on empty ground tiles
    if (toolKind === ToolKind.Shovel) {
      const tile = this.world.getTile(target);
      if (tile.object === TileObjectType.None) {
        if (tile.ground === GroundType.Grass) {
          tile.ground = GroundType.Dirt;
          this.world.setTile(target, tile);
          this.player.swingCooldownTimer = this.player.swingInterval;
          return;
        }
        if (tile.ground === GroundType.Dirt) {
          tile.ground = GroundType.Grass;
          this.world.setTile(target, tile);
          this.player.swingCooldownTimer = this.player.swingInterval;
          return;
        }
      }
    }

    this.tryMineTile(target, tier, power, toolKind);
    this.player.swingCooldownTimer = this.player.swingInterval;
  }

  private tryRepairStructure(target: TileCoord, amount: number): boolean {
    const tile = this.world.getTile(target);
    if (!isPlayerBuiltStructure(tile.object)) {
      return false;
    }
    if (tile.object === TileObjectType.Core && this.coreState) {
      if (this.coreState.hp >= this.coreState.maxHp) {
        return false;
      }
      this.coreState.hp = Math.min(this.coreState.maxHp, this.coreState.hp + amount);
      this.emitToast(`기지 코어 수리 +${amount} (${this.coreState.hp}/${this.coreState.maxHp})`);
      return true;
    }
    if (tile.objectHp >= tile.objectMaxHp) {
      return false;
    }
    tile.objectHp = Math.min(tile.objectMaxHp, tile.objectHp + amount);
    this.world.setTile(target, tile);
    this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    this.emitToast(`${getObjectDefinition(tile.object).displayName} 수리 +${amount}`);
    return true;
  }

  private useWeapon(weapon: WeaponDefinition, aimWorldX: number, aimWorldY: number): void {
    if (this.player.attackCooldownTimer > 0) {
      return;
    }

    const angle = this.player.aimAngleRad;
    if (weapon.kind === 'melee_thrust' || weapon.kind === 'melee_arc') {
      this.player.attackCooldownTimer = weapon.cooldown;
      const swingEvent: MeleeSwingEvent = {
        x: this.player.x,
        y: this.player.y,
        angleRad: angle,
        range: weapon.range,
        arcRad: weapon.arcRad,
        kind: weapon.kind === 'melee_thrust' ? 'thrust' : 'arc',
        color: weapon.color,
      };
      for (const listener of this.meleeSwingListeners) {
        listener(swingEvent);
      }

      const halfArc = weapon.arcRad * 0.5;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - this.player.x;
        const dy = e.y - this.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= weapon.range + e.radius) {
          const toEnemy = Math.atan2(dy, dx);
          if (Math.abs(angleDiff(toEnemy, angle)) <= halfArc) {
            this.damageEnemy(e, weapon.damage, Math.cos(toEnemy) * weapon.knockback, Math.sin(toEnemy) * weapon.knockback);
          }
        }
      }
      return;
    }

    if (weapon.kind === 'ranged') {
      if (weapon.ammoId !== ItemId.None && !this.player.inventory.removeItem(weapon.ammoId, 1)) {
        this.emitToast('탄약이 부족합니다! (작업대에서 기본 탄약 제작)');
        this.player.attackCooldownTimer = 0.35;
        return;
      }
      this.player.attackCooldownTimer = weapon.cooldown;
      this.spawnProjectile('player', this.player.x, this.player.y, angle, weapon.projectileSpeed, weapon.damage, weapon.knockback, weapon.range, weapon.color);
      return;
    }

    if (weapon.kind === 'thrown_explosive') {
      if (weapon.consumable) {
        this.player.inventory.removeAt(this.player.selectedHotbarSlot, 1);
      }
      this.player.attackCooldownTimer = weapon.cooldown;
      const dx = aimWorldX - this.player.x;
      const dy = aimWorldY - this.player.y;
      const dist = Math.min(weapon.range, Math.hypot(dx, dy));
      const tx = this.player.x + Math.cos(angle) * dist;
      const ty = this.player.y + Math.sin(angle) * dist;
      this.grenades.push({
        id: this.nextEntityId++,
        x: this.player.x,
        y: this.player.y,
        layer: this.player.layer,
        startX: this.player.x,
        startY: this.player.y,
        targetX: tx,
        targetY: ty,
        fuseTimer: weapon.fuseSeconds,
        maxFuse: weapon.fuseSeconds,
        damage: weapon.damage,
        blastRadius: weapon.blastRadius,
        knockback: weapon.knockback,
      });
    }
  }

  private spawnProjectile(
    source: 'player' | 'turret',
    x: number,
    y: number,
    angleRad: number,
    speed: number,
    damage: number,
    knockback: number,
    range: number,
    color: string,
  ): void {
    this.projectiles.push({
      id: this.nextEntityId++,
      source,
      x: x + Math.cos(angleRad) * 0.45,
      y: y + Math.sin(angleRad) * 0.45,
      layer: this.player.layer,
      vx: Math.cos(angleRad) * speed,
      vy: Math.sin(angleRad) * speed,
      damage,
      knockback,
      remainingDistance: range,
      color,
    });
    for (const listener of this.shotListeners) {
      listener({ source, x, y, angleRad });
    }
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
    this.stats.structuresBuilt += 1;

    if (objType === TileObjectType.Chest) {
      this.chests.set(tileKey(target), new Inventory(CHEST_INVENTORY_SLOTS));
      this.emitToast('보관·보급 상자를 설치했습니다. (포탑 옆에 두면 탄약 자동 공급)');
    } else if (objType === TileObjectType.Workbench) {
      this.threat.addActivity(2);
      this.emitToast('작업대를 설치했습니다. 근처에서 용광로·무기·포탑을 제작하세요.');
    } else if (objType === TileObjectType.Furnace) {
      this.furnaces.set(tileKey(target), {
        coord: target,
        fuel: 0,
        inputOre: ItemId.None,
        inputCount: 0,
        outputIngot: ItemId.None,
        outputCount: 0,
        progress: 0,
      });
      this.threat.addActivity(2.5);
      this.emitToast('용광로를 설치했습니다. (우클릭 / E로 연료와 광석 투입)');
    } else if (objType === TileObjectType.Turret) {
      this.turrets.set(tileKey(target), {
        coord: target,
        ammo: 0,
        maxAmmo: BALANCE.TURRET_MAX_AMMO,
        fireTimer: 0,
        aimAngleRad: 0,
        targetEnemyId: null,
      });
      this.threat.addActivity(4);
      this.emitToast('기본 포탑 설치 완료! (인접 상자에서 탄약 자동 보급 / E 수동 장전)');
    } else if (objType === TileObjectType.Core) {
      this.coreCoord = target;
      this.coreState = {
        coord: target,
        hp: BALANCE.CORE_LV1_MAX_HP,
        maxHp: BALANCE.CORE_LV1_MAX_HP,
        pulseTimer: 0,
        pulseInterval: BALANCE.CORE_PULSE_INTERVAL,
        lastDamagedTimer: 0,
      };
      this.phase = GamePhase.ActiveDefense;
      this.player.respawnCoord = offsetTile(target, 0, 1);
      this.revealFogAround(target.x + 0.5, target.y + 0.5, target.layer, BALANCE.CORE_FOG_REVEAL_RADIUS_TILES);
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

  private tryMineTile(target: TileCoord, toolTier: ToolTier, basePower: number, toolKind: ToolKind): boolean {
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

    let power = basePower;
    const isWoodLike =
      tile.object === TileObjectType.AlienTree ||
      tile.object === TileObjectType.GlowTree ||
      tile.object === TileObjectType.CrystalTree ||
      tile.object === TileObjectType.AlienGrass ||
      tile.object === TileObjectType.WoodWall;
    const isStoneLike =
      tile.object === TileObjectType.StoneWall ||
      tile.object === TileObjectType.CopperOreWall ||
      tile.object === TileObjectType.IronOreWall ||
      tile.object === TileObjectType.StoneWallBuilt;

    if (toolKind === ToolKind.Axe) {
      power = isWoodLike ? Math.round(basePower * 1.5) : Math.max(8, Math.round(basePower * 0.5));
    } else if (toolKind === ToolKind.Pickaxe) {
      power = isStoneLike ? basePower : Math.max(10, Math.round(basePower * 0.5));
    } else if (toolKind === ToolKind.Shovel && tile.object === TileObjectType.AlienGrass) {
      power = Math.round(basePower * 1.5);
    }

    tile.objectHp -= power;
    if (tile.objectHp > 0) {
      this.world.setTile(target, tile);
      this.emitTileDamaged({ coord: target, hp: tile.objectHp, maxHp: tile.objectMaxHp });
      return true;
    }

    this.destroyTileObject(target, true);
    return true;
  }

  private destroyTileObject(target: TileCoord, byPlayer: boolean): void {
    const tile = this.world.getTile(target);
    const broken = tile.object;
    if (broken === TileObjectType.None || broken === TileObjectType.Core) {
      return;
    }
    const def = getObjectDefinition(broken);
    const key = tileKey(target);

    tile.object = TileObjectType.None;
    tile.objectHp = 0;
    tile.objectMaxHp = 0;
    if (def.regrowSeconds > 0) {
      tile.regrowObject = broken;
      tile.regrowTimer = def.regrowSeconds;
    }
    this.world.setTile(target, tile);

    if (broken === TileObjectType.Chest) {
      this.chests.delete(key);
      if (this.openChestCoord && tileEquals(this.openChestCoord, target)) {
        this.openChestCoord = null;
      }
    } else if (broken === TileObjectType.Furnace) {
      const f = this.furnaces.get(key);
      if (f && byPlayer) {
        if (f.inputOre !== ItemId.None && f.inputCount > 0) this.player.inventory.addItem(f.inputOre, f.inputCount);
        if (f.outputIngot !== ItemId.None && f.outputCount > 0) this.player.inventory.addItem(f.outputIngot, f.outputCount);
      }
      this.furnaces.delete(key);
      if (this.openFurnaceCoord && tileEquals(this.openFurnaceCoord, target)) {
        this.openFurnaceCoord = null;
      }
    } else if (broken === TileObjectType.Turret) {
      const t = this.turrets.get(key);
      if (t && byPlayer && t.ammo > 0) {
        this.player.inventory.addItem(ItemId.BasicAmmo, t.ammo);
      }
      this.turrets.delete(key);
    }

    const drops: Array<{ readonly id: ItemId; readonly count: number }> = [];
    if (byPlayer) {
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
          if (gained > 0) drops.push({ id: def.primaryDrop, count: gained });
          if (left > 0) this.emitToast('인벤토리가 가득 차 일부 아이템을 놓쳤습니다!');
        }
        if (def.secondaryDrop !== ItemId.None && def.secondaryDropCount > 0) {
          const left = this.player.inventory.addItem(def.secondaryDrop, def.secondaryDropCount);
          const gained = def.secondaryDropCount - left;
          if (gained > 0) drops.push({ id: def.secondaryDrop, count: gained });
        }
        this.threat.addActivity(0.15);
      }
    }

    this.emitTileDamaged({ coord: target, hp: 0, maxHp: def.maxHp });
    for (const listener of this.tileBrokenListeners) {
      listener({ coord: target, objectType: broken, drops });
    }
  }

  private handleInteract(aimWorldX: number, aimWorldY: number): void {
    const held = this.player.inventory.getSlot(this.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);
    const aimed = this.getAimedTile(aimWorldX, aimWorldY);

    // Wrench right-click/E cleanly reclaims any non-Core player-built structure
    if (heldDef.category === ItemCategory.Tool && heldDef.toolKind === ToolKind.Wrench && this.isWithinReach(aimed)) {
      const tile = this.world.getTile(aimed);
      if (isPlayerBuiltStructure(tile.object) && tile.object !== TileObjectType.Core) {
        if (tile.object === TileObjectType.Chest) {
          const c = this.chests.get(tileKey(aimed));
          if (c && !c.isEmpty) {
            this.emitToast('비어 있지 않은 상자는 회수할 수 없습니다.');
            return;
          }
        }
        this.destroyTileObject(aimed, true);
        return;
      }
    }

    if (this.isWithinReach(aimed)) {
      const aimedObj = this.world.getTile(aimed).object;
      if (aimedObj === TileObjectType.Chest) {
        this.openFurnaceCoord = null;
        this.toggleChest(aimed);
        return;
      }
      if (aimedObj === TileObjectType.Furnace) {
        this.openChestCoord = null;
        this.toggleFurnace(aimed);
        return;
      }
      if (aimedObj === TileObjectType.Turret) {
        this.manualLoadTurret(aimed);
        return;
      }
    }

    // Fallback: toggle nearest chest or furnace within 2.5 tiles
    const center = this.player.currentTileCoord;
    let bestChest: TileCoord | null = null;
    let bestFurnace: TileCoord | null = null;
    let bestChestSq = 2.5 * 2.5;
    let bestFurnaceSq = 2.5 * 2.5;

    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tc = offsetTile(center, dx, dy);
        const obj = this.world.getTile(tc).object;
        const ddx = tc.x + 0.5 - this.player.x;
        const ddy = tc.y + 0.5 - this.player.y;
        const dSq = ddx * ddx + ddy * ddy;
        if (obj === TileObjectType.Chest && dSq <= bestChestSq) {
          bestChestSq = dSq;
          bestChest = tc;
        } else if (obj === TileObjectType.Furnace && dSq <= bestFurnaceSq) {
          bestFurnaceSq = dSq;
          bestFurnace = tc;
        }
      }
    }

    if (bestFurnace && (!bestChest || bestFurnaceSq < bestChestSq)) {
      this.openChestCoord = null;
      this.toggleFurnace(bestFurnace);
    } else if (bestChest) {
      this.openFurnaceCoord = null;
      this.toggleChest(bestChest);
    } else {
      this.openChestCoord = null;
      this.openFurnaceCoord = null;
    }
  }

  private manualLoadTurret(coord: TileCoord): void {
    const turret = this.turrets.get(tileKey(coord));
    if (!turret) return;
    const space = turret.maxAmmo - turret.ammo;
    if (space <= 0) {
      this.emitToast(`포탑 탄약이 가득 찼습니다 (${turret.ammo}/${turret.maxAmmo}).`);
      return;
    }
    const owned = this.player.inventory.countOf(ItemId.BasicAmmo);
    if (owned <= 0) {
      this.emitToast('장전할 기본 탄약이 없습니다.');
      return;
    }
    const load = Math.min(space, owned, BALANCE.TURRET_MANUAL_LOAD_AMOUNT);
    this.player.inventory.removeItem(ItemId.BasicAmmo, load);
    turret.ammo += load;
    this.emitToast(`포탑에 탄약 ${load}발 장전 (${turret.ammo}/${turret.maxAmmo})`);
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

  private toggleFurnace(coord: TileCoord): void {
    if (this.openFurnaceCoord && tileEquals(this.openFurnaceCoord, coord)) {
      this.openFurnaceCoord = null;
      return;
    }
    const key = tileKey(coord);
    if (!this.furnaces.has(key)) {
      this.furnaces.set(key, {
        coord,
        fuel: 0,
        inputOre: ItemId.None,
        inputCount: 0,
        outputIngot: ItemId.None,
        outputCount: 0,
        progress: 0,
      });
    }
    this.openFurnaceCoord = coord;
  }

  public getOpenChestInventory(): Inventory | null {
    if (!this.openChestCoord) return null;
    return this.chests.get(tileKey(this.openChestCoord)) ?? null;
  }

  public getOpenFurnaceState(): FurnaceState | null {
    if (!this.openFurnaceCoord) return null;
    return this.furnaces.get(tileKey(this.openFurnaceCoord)) ?? null;
  }

  public closeChest(): void {
    this.openChestCoord = null;
  }

  public closeModals(): void {
    this.openChestCoord = null;
    this.openFurnaceCoord = null;
  }

  public tryLoadFurnaceFuel(woodCount = 1): boolean {
    const f = this.getOpenFurnaceState();
    if (!f || !this.player.inventory.removeItem(ItemId.Wood, woodCount)) {
      this.emitToast('연료로 넣을 목재가 부족합니다.');
      return false;
    }
    f.fuel += woodCount * BALANCE.FURNACE_WOOD_FUEL_SMELTS;
    this.emitToast(`용광로 연료 투입 (+${woodCount * BALANCE.FURNACE_WOOD_FUEL_SMELTS}회 제련)`);
    return true;
  }

  public tryLoadFurnaceOre(oreId: ItemId, count = 1): boolean {
    const f = this.getOpenFurnaceState();
    if (!f) return false;
    if (oreId !== ItemId.CopperOre && oreId !== ItemId.IronOre) return false;
    const expectedOut = oreId === ItemId.CopperOre ? ItemId.CopperIngot : ItemId.IronIngot;
    if ((f.inputOre !== ItemId.None && f.inputOre !== oreId && f.inputCount > 0) ||
        (f.outputIngot !== ItemId.None && f.outputIngot !== expectedOut && f.outputCount > 0)) {
      this.emitToast('다른 광석을 제련하려면 먼저 기존 광석/주괴를 회수하세요.');
      return false;
    }
    const available = Math.min(count, this.player.inventory.countOf(oreId));
    if (available <= 0) {
      this.emitToast(`${getItemDefinition(oreId).displayName}이 부족합니다.`);
      return false;
    }
    this.player.inventory.removeItem(oreId, available);
    f.inputOre = oreId;
    f.inputCount += available;
    return true;
  }

  public tryCollectFurnaceOutput(): number {
    const f = this.getOpenFurnaceState();
    if (!f || f.outputIngot === ItemId.None || f.outputCount <= 0) {
      return 0;
    }
    const left = this.player.inventory.addItem(f.outputIngot, f.outputCount);
    const taken = f.outputCount - left;
    if (taken > 0) {
      this.emitToast(`${getItemDefinition(f.outputIngot).displayName} ×${taken} 수령!`);
    }
    f.outputCount = left;
    if (f.outputCount <= 0) {
      f.outputIngot = ItemId.None;
    }
    return taken;
  }

  private tickFurnaces(dt: number): void {
    for (const f of this.furnaces.values()) {
      if (f.fuel > 0 && f.inputOre !== ItemId.None && f.inputCount > 0) {
        f.progress += dt;
        if (f.progress >= BALANCE.FURNACE_SMELT_SECONDS) {
          f.progress -= BALANCE.FURNACE_SMELT_SECONDS;
          const ingot = f.inputOre === ItemId.CopperOre ? ItemId.CopperIngot : ItemId.IronIngot;
          f.inputCount -= 1;
          f.fuel -= 1;
          f.outputIngot = ingot;
          f.outputCount += 1;
          if (f.inputCount <= 0) {
            f.inputOre = ItemId.None;
            f.progress = 0;
          }
        }
      } else {
        f.progress = 0;
      }
    }
  }

  private tickTurrets(dt: number): void {
    const supplyR = BALANCE.TURRET_SUPPLY_RADIUS;
    const rangeSq = BALANCE.TURRET_RANGE * BALANCE.TURRET_RANGE;

    for (const t of this.turrets.values()) {
      // v0.5 §4-5: Auto-pull ammo from any adjacent supply Chest (radius 1~2 tiles)
      if (t.ammo < t.maxAmmo) {
        for (let dy = -supplyR; dy <= supplyR && t.ammo < t.maxAmmo; dy++) {
          for (let dx = -supplyR; dx <= supplyR && t.ammo < t.maxAmmo; dx++) {
            const chest = this.chests.get(tileKey(offsetTile(t.coord, dx, dy)));
            if (!chest) continue;
            const avail = chest.countOf(ItemId.BasicAmmo);
            if (avail > 0) {
              const pull = Math.min(avail, t.maxAmmo - t.ammo);
              chest.removeItem(ItemId.BasicAmmo, pull);
              t.ammo += pull;
            }
          }
        }
      }

      if (t.fireTimer > 0) {
        t.fireTimer = Math.max(0, t.fireTimer - dt);
      }

      const tx = t.coord.x + 0.5;
      const ty = t.coord.y + 0.5;
      let target: EnemyEntity | null = null;
      let bestDistSq = rangeSq;
      for (const e of this.enemies) {
        if (e.layer !== t.coord.layer) continue;
        const dx = e.x - tx;
        const dy = e.y - ty;
        const dSq = dx * dx + dy * dy;
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          target = e;
        }
      }

      if (target) {
        t.targetEnemyId = target.id;
        t.aimAngleRad = Math.atan2(target.y - ty, target.x - tx);
        if (t.ammo > 0 && t.fireTimer <= 0) {
          t.ammo -= 1;
          t.fireTimer = BALANCE.TURRET_FIRE_INTERVAL;
          this.spawnProjectile(
            'turret',
            tx,
            ty,
            t.aimAngleRad,
            BALANCE.TURRET_PROJECTILE_SPEED,
            BALANCE.TURRET_DAMAGE,
            1.4,
            BALANCE.TURRET_RANGE + 1.5,
            '#ffe37a',
          );
        }
      } else {
        t.targetEnemyId = null;
      }
    }
  }

  private tickCore(dt: number): void {
    const core = this.coreState;
    if (!core) return;

    if (core.lastDamagedTimer > 0) {
      core.lastDamagedTimer = Math.max(0, core.lastDamagedTimer - dt);
    }

    core.pulseTimer += dt;
    if (core.pulseTimer >= core.pulseInterval) {
      const cx = core.coord.x + 0.5;
      const cy = core.coord.y + 0.5;
      const rSq = BALANCE.CORE_PULSE_RADIUS * BALANCE.CORE_PULSE_RADIUS;
      let hitAny = false;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - cx;
        const dy = e.y - cy;
        if (dx * dx + dy * dy <= rSq) {
          hitAny = true;
          const dist = Math.max(0.01, Math.hypot(dx, dy));
          this.damageEnemy(
            e,
            BALANCE.CORE_PULSE_DAMAGE,
            (dx / dist) * BALANCE.CORE_PULSE_KNOCKBACK,
            (dy / dist) * BALANCE.CORE_PULSE_KNOCKBACK,
          );
        }
      }
      if (hitAny) {
        core.pulseTimer = 0;
        const ev: CorePulseEvent = { coord: core.coord, radius: BALANCE.CORE_PULSE_RADIUS };
        for (const listener of this.corePulseListeners) {
          listener(ev);
        }
      } else {
        // Keep charged and ready to fire immediately once an enemy enters radius
        core.pulseTimer = core.pulseInterval;
      }
    }
  }

  private spawnWave(count: number, directionRad: number): void {
    if (!this.coreCoord) return;
    const cx = this.coreCoord.x + 0.5;
    const cy = this.coreCoord.y + 0.5;
    const baseDist = 22;

    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) * 0.5) * 0.14;
      const ang = directionRad + spread;
      let sx = cx + Math.cos(ang) * baseDist;
      let sy = cy + Math.sin(ang) * baseDist;

      // Step inward slightly if the chosen spawn tile is solid/lava
      for (let step = 0; step < 8; step++) {
        const tc = { x: Math.floor(sx), y: Math.floor(sy), layer: this.coreCoord.layer };
        if (!this.world.isSolid(tc)) break;
        sx -= Math.cos(ang) * 1.1;
        sy -= Math.sin(ang) * 1.1;
      }

      this.enemies.push({
        id: this.nextEntityId++,
        kind: 'charger',
        x: sx,
        y: sy,
        layer: this.coreCoord.layer,
        vx: 0,
        vy: 0,
        hp: BALANCE.CHARGER_MAX_HP,
        maxHp: BALANCE.CHARGER_MAX_HP,
        radius: BALANCE.CHARGER_RADIUS,
        speed: BALANCE.CHARGER_SPEED,
        attackDamage: BALANCE.CHARGER_DAMAGE,
        attackCooldown: BALANCE.CHARGER_ATTACK_COOLDOWN,
        attackTimer: 0,
        hurtFlashTimer: 0,
        facingX: Math.cos(ang) > 0 ? -1 : 1,
      });
    }
  }

  private tickProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.remainingDistance -= Math.hypot(stepX, stepY);

      if (p.remainingDistance <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      const tc = { x: Math.floor(p.x), y: Math.floor(p.y), layer: p.layer };
      const tile = this.world.getTile(tc);
      if (tile.object !== TileObjectType.None && tile.object !== TileObjectType.AlienGrass && tile.object !== TileObjectType.Torch && !isPlayerBuiltStructure(tile.object)) {
        this.projectiles.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const r = e.radius + 0.22;
        if (dx * dx + dy * dy <= r * r) {
          const speed = Math.max(0.01, Math.hypot(p.vx, p.vy));
          this.damageEnemy(e, p.damage, (p.vx / speed) * p.knockback, (p.vy / speed) * p.knockback);
          hit = true;
          break;
        }
      }
      if (hit) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private tickGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuseTimer -= dt;
      const progress = Math.min(1, 1 - g.fuseTimer / g.maxFuse);
      g.x = g.startX + (g.targetX - g.startX) * progress;
      g.y = g.startY + (g.targetY - g.startY) * progress;

      if (g.fuseTimer <= 0) {
        this.detonateGrenade(g);
        this.grenades.splice(i, 1);
      }
    }
  }

  private detonateGrenade(g: GrenadeEntity): void {
    const rSq = g.blastRadius * g.blastRadius;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - g.targetX;
      const dy = e.y - g.targetY;
      const dSq = dx * dx + dy * dy;
      if (dSq <= rSq) {
        const dist = Math.max(0.01, Math.sqrt(dSq));
        this.damageEnemy(e, g.damage, (dx / dist) * g.knockback, (dy / dist) * g.knockback);
      }
    }

    // v0.5 §4-4: Explosives inflict friendly/environmental damage on player too!
    const pdx = this.player.x - g.targetX;
    const pdy = this.player.y - g.targetY;
    if (pdx * pdx + pdy * pdy <= rSq) {
      this.damagePlayer(Math.round(g.damage * 0.45));
    }

    const ev: ExplosionEvent = { x: g.targetX, y: g.targetY, radius: g.blastRadius };
    for (const listener of this.explosionListeners) {
      listener(ev);
    }
  }

  private damageEnemy(enemy: EnemyEntity, damage: number, kx: number, ky: number): void {
    enemy.hp -= damage;
    enemy.hurtFlashTimer = 0.16;
    enemy.vx += kx;
    enemy.vy += ky;
    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx !== -1) {
        this.enemies.splice(idx, 1);
        this.stats.enemiesKilled += 1;
        this.threat.addActivity(0.1);
      }
    }
  }

  private tickEnemies(dt: number): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hurtFlashTimer > 0) e.hurtFlashTimer = Math.max(0, e.hurtFlashTimer - dt);
      if (e.attackTimer > 0) e.attackTimer = Math.max(0, e.attackTimer - dt);

      // Decay knockback velocity smoothly
      if (Math.abs(e.vx) > 0.01 || Math.abs(e.vy) > 0.01) {
        const kx = e.vx * dt;
        const ky = e.vy * dt;
        if (!this.overlapsSolid(e.x + kx, e.y, e.radius, e.layer)) e.x += kx;
        if (!this.overlapsSolid(e.x, e.y + ky, e.radius, e.layer)) e.y += ky;
        const damp = Math.exp(-8 * dt);
        e.vx *= damp;
        e.vy *= damp;
      }

      // Target alive player if close, otherwise Core
      let tx = this.coreCoord ? this.coreCoord.x + 0.5 : this.player.x;
      let ty = this.coreCoord ? this.coreCoord.y + 0.5 : this.player.y;
      let targetingPlayer = false;

      if (this.player.isAlive) {
        const pdx = this.player.x - e.x;
        const pdy = this.player.y - e.y;
        const pDistSq = pdx * pdx + pdy * pdy;
        if (pDistSq <= BALANCE.CHARGER_PLAYER_AGGRO_RANGE * BALANCE.CHARGER_PLAYER_AGGRO_RANGE) {
          tx = this.player.x;
          ty = this.player.y;
          targetingPlayer = true;
        }
      }

      const dx = tx - e.x;
      const dy = ty - e.y;
      const dist = Math.hypot(dx, dy);
      if (dx !== 0) e.facingX = dx > 0 ? 1 : -1;

      if (targetingPlayer && dist <= BALANCE.CHARGER_ATTACK_RANGE) {
        if (e.attackTimer <= 0) {
          e.attackTimer = e.attackCooldown;
          this.damagePlayer(e.attackDamage);
        }
        continue;
      }

      if (dist > 0.05) {
        const stepX = (dx / dist) * e.speed * dt;
        const stepY = (dy / dist) * e.speed * dt;
        const canX = !this.overlapsSolid(e.x + stepX, e.y, e.radius, e.layer);
        const canY = !this.overlapsSolid(e.x, e.y + stepY, e.radius, e.layer);

        if (canX) e.x += stepX;
        if (canY) e.y += stepY;

        if (!canX || !canY) {
          // Check if blocked by a player-built structure (including Core) -> attack it!
          const probeX = e.x + (dx / dist) * (e.radius + 0.35);
          const probeY = e.y + (dy / dist) * (e.radius + 0.35);
          const blockCoord = { x: Math.floor(probeX), y: Math.floor(probeY), layer: e.layer };
          const blockTile = this.world.getTile(blockCoord);

          if (isPlayerBuiltStructure(blockTile.object) && e.attackTimer <= 0) {
            e.attackTimer = e.attackCooldown;
            this.enemyAttackStructure(blockCoord, e.attackDamage);
          } else if (!canX && !canY) {
            // Simple obstacle slide steering for natural rocks/trees
            const sideX = (-dy / dist) * e.speed * dt * 0.7;
            const sideY = (dx / dist) * e.speed * dt * 0.7;
            if (!this.overlapsSolid(e.x + sideX, e.y + sideY, e.radius, e.layer)) {
              e.x += sideX;
              e.y += sideY;
            }
          }
        }
      }
    }
  }

  private enemyAttackStructure(coord: TileCoord, damage: number): void {
    const tile = this.world.getTile(coord);
    if (tile.object === TileObjectType.Core && this.coreState) {
      this.coreState.hp = Math.max(0, this.coreState.hp - damage);
      this.coreState.lastDamagedTimer = 1.0;
      if (this.coreState.hp <= 0) {
        this.phase = GamePhase.GameOver;
        this.emitToast('기지 코어가 파괴되었습니다! (게임 오버)');
      }
      return;
    }

    tile.objectHp -= damage;
    if (tile.objectHp <= 0) {
      this.destroyTileObject(coord, false);
    } else {
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }

  public recoverFromGameOver(): void {
    if (!this.coreState) return;
    this.coreState.hp = this.coreState.maxHp;
    this.coreState.pulseTimer = 0;
    this.enemies.length = 0;
    this.projectiles.length = 0;
    this.grenades.length = 0;
    this.activeWaveInProgress = false;
    this.threat.isWarningActive = false;
    this.threat.timeUntilNextWave = this.threat.getIntervalForWave(this.threat.waveNumber);
    this.respawnPlayerAtCore();
    this.phase = GamePhase.ActiveDefense;
    this.emitToast('직전 안전 백업으로 복구했습니다!');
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
    if (!chest) return 0;
    return this.player.inventory.transferSlotTo(playerSlotIndex, chest);
  }

  public tryTransferChestToPlayer(chestSlotIndex: number): number {
    const chest = this.getOpenChestInventory();
    if (!chest) return 0;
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
