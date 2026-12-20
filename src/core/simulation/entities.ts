import type { CoreLevel } from '../config/balance';
import type { ItemId, ItemStack } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';
import type { NestArchetypeId, NestModifierId, NestSizeTier } from './nestCatalog';

export type EnemyKind = 'charger' | 'burrower' | 'attracted';

export type CoreModuleId = 'scanner' | 'barrier' | 'repair_drone';

export interface RepairDroneVisual {
  x: number;
  y: number;
  targetCoord: TileCoord | null;
}

export interface NestEntity {
  readonly id: number;
  archetypeId: NestArchetypeId;
  sizeTier: NestSizeTier;
  readonly coord: TileCoord;
  x: number;
  y: number;
  layer: number;
  hp: number;
  maxHp: number;
  radius: number;
  modifiers: NestModifierId[];
  wavesDispatched: number;
  breedTimer: number;
  alarmWavesTriggered: number;
  alarmCooldownTimer: number;
  patrolSpawned: boolean;
  discovered: boolean;
  lastDamagedTimer: number;
  hurtFlashTimer: number;
}

export interface EnemyEntity {
  readonly id: number;
  readonly kind: EnemyKind;
  x: number;
  y: number;
  layer: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  attackDamage: number;
  attackCooldown: number;
  attackTimer: number;
  hurtFlashTimer: number;
  facingX: number;
  burrowed?: boolean;
  drainingNodeId?: string | null;
  modifiers?: NestModifierId[];
  lastDamagedTimer?: number;
  homeNestId?: number | null;
  isNestGuard?: boolean;
}

export interface ProjectileEntity {
  readonly id: number;
  readonly source: 'player' | 'turret';
  x: number;
  y: number;
  layer: number;
  vx: number;
  vy: number;
  damage: number;
  knockback: number;
  remainingDistance: number;
  color: string;
  ownerPlayerId?: string;
}

export interface GrenadeEntity {
  readonly id: number;
  x: number;
  y: number;
  layer: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  fuseTimer: number;
  maxFuse: number;
  damage: number;
  blastRadius: number;
  knockback: number;
  ownerPlayerId?: string;
}

export interface TurretState {
  readonly coord: TileCoord;
  ammo: number;
  maxAmmo: number;
  fireTimer: number;
  aimAngleRad: number;
  targetEnemyId: number | null;
}

export interface GeneratorState {
  readonly coord: TileCoord;
  /** 남은 연료 시간(초). 나무 1개 = 20초. */
  fuelSeconds: number;
}

export interface FurnaceState {
  readonly coord: TileCoord;
  fuel: number; // remaining smelts (1 Wood = 2 smelts)
  inputOre: ItemId;
  inputCount: number;
  outputIngot: ItemId;
  outputCount: number;
  progress: number;
}

export interface DeathDropBag {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly layer: number;
  items: ItemStack[];
}

export interface CoreState {
  readonly coord: TileCoord;
  hp: number;
  maxHp: number;
  pulseTimer: number;
  pulseInterval: number;
  lastDamagedTimer: number;
  level: CoreLevel;
  modules: CoreModuleId[];
  barrierHp: number;
  barrierMaxHp: number;
  barrierRegenDelayTimer: number;
  emergencyShieldCooldown: number;
  emergencyShieldActiveTimer: number;
  repairDrones?: RepairDroneVisual[];
}

export interface GameStats {
  survivedSeconds: number;
  enemiesKilled: number;
  wavesCleared: number;
  structuresBuilt: number;
  nestsDestroyed?: number;
}

export interface CoreProposalState {
  readonly coord: TileCoord;
  readonly proposerId: string;
  approvals: string[];
  readonly okRadius: number;
}

export interface EnemyDamagedEvent {
  readonly enemyId: number;
  readonly x: number;
  readonly y: number;
  readonly damage: number;
  readonly killed: boolean;
  readonly remainingHp: number;
}

export interface PlayerDamagedEvent {
  readonly playerId: string;
  readonly x: number;
  readonly y: number;
  readonly damage: number;
}

export interface StructureRepairedEvent {
  readonly coord: TileCoord;
  readonly amount: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface PlayerRevivedEvent {
  readonly targetId: string;
  readonly reviverId: string;
  readonly x: number;
  readonly y: number;
}

export interface PingEvent {
  readonly playerId: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
}
