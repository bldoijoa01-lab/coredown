/**
 * Data-driven v0.5 prototype balance constants (docs/GAME_DESIGN.md §8-1).
 * Adjust values here during playtesting without touching simulation logic.
 */

export const BALANCE = {
  // Day/Night & Threat (§8-1.1)
  DAY_CYCLE_SECONDS: 600, // 10 min (6m day / 4m night)
  NIGHT_THREAT_MULTIPLIER: 1.5,
  BASE_THREAT_PER_MINUTE: 1.0,
  WAVE_INTERVALS: [300, 255, 210, 170, 140] as readonly number[],
  MIN_WAVE_INTERVAL: 120,
  WAVE_WARNING_SECONDS: 45,
  FIRST_WAVE_CHARGER_COUNT: 3,
  CHARGER_COUNT_PER_WAVE_STEP: 2,

  // Core Lv1 (§8-1.2)
  CORE_LV1_MAX_HP: 500,
  CORE_LV1_BUILD_RADIUS: 18,
  CORE_PULSE_INTERVAL: 10,
  CORE_PULSE_RADIUS: 5,
  CORE_PULSE_DAMAGE: 15,
  CORE_PULSE_KNOCKBACK: 4.5,

  // Player Survival & Cooperation (§8-1.4)
  PLAYER_MAX_HP: 100,
  PLAYER_MOVE_SPEED: 5.2,
  PLAYER_DASH_SPEED: 13.5,
  PLAYER_DASH_DURATION: 0.20,
  PLAYER_DASH_COOLDOWN: 1.2,
  PLAYER_DASH_INVULN_DURATION: 0.25,
  PLAYER_HURT_INVULN_DURATION: 0.45,
  DOWNED_BLEEDOUT_SECONDS: 30,
  RESPAWN_WAIT_SECONDS: 15,
  DEATH_RESOURCE_DROP_RATIO: 0.5,

  // Enemies — Charger (§8-1.5)
  CHARGER_MAX_HP: 45,
  CHARGER_RADIUS: 0.34,
  CHARGER_SPEED: 3.2,
  CHARGER_DAMAGE: 10,
  CHARGER_ATTACK_COOLDOWN: 1.0,
  CHARGER_ATTACK_RANGE: 1.15,
  CHARGER_PLAYER_AGGRO_RANGE: 6.5,

  // Basic Turret (§4-5, §8-1.3)
  TURRET_MAX_HP: 120,
  TURRET_RANGE: 7.5,
  TURRET_FIRE_INTERVAL: 0.65,
  TURRET_DAMAGE: 18,
  TURRET_PROJECTILE_SPEED: 20,
  TURRET_MAX_AMMO: 20,
  TURRET_SUPPLY_RADIUS: 2,
  TURRET_MANUAL_LOAD_AMOUNT: 10,

  // Furnace (§4-5)
  FURNACE_MAX_HP: 80,
  FURNACE_SMELT_SECONDS: 2.5,
  FURNACE_WOOD_FUEL_SMELTS: 2,

  // Power grid (§6-3, §8-1.3) — 100W standard units
  POWER_COPPER_WIRE_WATTS: 100,
  POWER_IRON_WIRE_WATTS: 300,
  POWER_COPPER_WIRE_HP: 40,
  POWER_IRON_WIRE_HP: 120,
  POWER_FUSE_TRIP_SECONDS: 0.5,
  POWER_OVERLOAD_BREAK_SECONDS: 3,
  POWER_MAX_LINK_DISTANCE: 16,
  POWER_RELAY_WATTS: 5,
  POWER_CORE_AUX_WATTS_LV1: 40,
  POWER_GENERATOR_WATTS: 60,
  POWER_GENERATOR_SECONDS_PER_WOOD: 20,
  POWER_GENERATOR_MAX_FUEL_SECONDS: 240,
  POWER_BATTERY_CAPACITY_WS: 6000,
  POWER_BATTERY_MAX_RATE_WATTS: 100,
  POWER_TURRET_WATTS: 20,
  POWER_MIN_OPERATING_SATISFACTION: 0.25,
  RELAY_BUILD_RADIUS: 14,

  // Stage 4c: Solar Panel, Oxygen, Burrower & Attracted Enemies (v0.5 §8-1)
  SOLAR_PANEL_MAX_HP: 80,
  POWER_SOLAR_DAY_WATTS: 80,

  OXYGEN_MAX: 100,
  OXYGEN_RECOVERY_PER_SEC: 20,
  OXYGEN_LOW_ZONE_DRAIN_PER_SEC: 2.5,
  OXYGEN_TANK_DRAIN_PER_SEC: 0.8,
  OXYGEN_GENERATOR_RADIUS: 12,
  OXYGEN_GENERATOR_MAX_HP: 90,
  POWER_OXYGEN_GENERATOR_WATTS: 40,
  OXYGEN_ZERO_SPEED_MULT: 0.7,
  OXYGEN_ZERO_DAMAGE_PER_TICK: 5,
  OXYGEN_ZERO_DAMAGE_INTERVAL: 1.0,

  BURROWER_MAX_HP: 75,
  BURROWER_RADIUS: 0.36,
  BURROWER_SPEED: 2.8,
  BURROWER_UNDERGROUND_SPEED: 3.6,
  BURROWER_DAMAGE: 14,
  BURROWER_ATTACK_COOLDOWN: 1.1,
  BURROWER_EMERGE_RANGE: 2.6,

  ATTRACTED_MAX_HP: 90,
  ATTRACTED_RADIUS: 0.38,
  ATTRACTED_SPEED: 3.0,
  ATTRACTED_DAMAGE: 8,
  ATTRACTED_ATTACK_COOLDOWN: 1.1,
  ATTRACTED_DRAIN_WATTS: 25,
  ATTRACTED_ATTACH_RANGE: 1.5,

  // Stage 5: Core Levels, Modules, Emergency Shield, Geothermal & Nests (v0.6 §5-2, §6-1, §8-1)
  CORE_EMERGENCY_SHIELD_COOLDOWN: 480,
  CORE_EMERGENCY_SHIELD_DURATION: 10,
  CORE_EMERGENCY_SHIELD_RADIUS: 8,
  CORE_EMERGENCY_SHIELD_DAMAGE: 150,
  CORE_EMERGENCY_SHIELD_KNOCKBACK: 10,

  POWER_MODULE_SCANNER_WATTS: 25,
  SCANNER_MODULE_RADIUS: 120,
  SCANNER_WAVE_WARNING_SECONDS: 60,

  POWER_MODULE_BARRIER_WATTS: 80,
  BARRIER_MODULE_RADIUS: 12,
  BARRIER_MAX_SHIELD: 400,
  BARRIER_REGEN_DELAY: 15,
  BARRIER_REGEN_PER_SEC: 20,

  POWER_MODULE_REPAIR_DRONE_WATTS: 40,
  REPAIR_DRONE_RADIUS: 22,
  REPAIR_DRONE_COUNT: 2,
  REPAIR_DRONE_HP_PER_SEC: 15,

  THREAT_PER_100W_PER_MINUTE: 0.3,

  GEOTHERMAL_MAX_HP: 120,
  POWER_GEOTHERMAL_WATTS: 250,

  NEST_INITIAL_COUNT: 6,
  NEST_MAX_COUNT: 16,
  NEST_SAFE_RADIUS_FROM_CORE: 30,
  NEST_WAVES_TO_GROW: 3,
  NEST_BREED_MIN_THREAT: 60,
  NEST_BREED_INTERVAL_SECONDS: 180,
  NEST_OUTER_RESPAWN_INTERVAL_SECONDS: 240,
  NEST_PATROL_ACTIVATE_RADIUS: 18,
  NEST_REGEN_DELAY_SECONDS: 6,
  NEST_MOD_NOCTURNAL_MULT: 1.25,
  NEST_MOD_ARMORED_DAMAGE_MULT: 0.75,
  NEST_MOD_REGEN_PCT_PER_SEC: 0.02,
  NEST_MOD_SWARM_COUNT_MULT: 1.4,
  NEST_MOD_SWARM_HP_MULT: 0.8,

  // Fog of War
  FOG_CELL_SIZE: 4,
  FOG_REVEAL_RADIUS_TILES: 16,
  CORE_FOG_REVEAL_RADIUS_TILES: 22,

  // Stage 3 Multiplayer, Co-op & Persistence (v0.5 §4-1, §4-4, §8-1, §9-1)
  MAX_PLAYERS: 4,
  CORE_PROPOSAL_OK_RADIUS: 10,
  REVIVE_HOLD_SECONDS: 3.0,
  REVIVE_RADIUS: 2.0,
  REVIVE_HP_RATIO: 0.4,
  PLAYER_SCALING_ENEMY_PER_EXTRA: 0.45,
  PLAYER_SCALING_THREAT_PER_EXTRA: 0.25,
  AUTOSAVE_INTERVAL_SECONDS: 300,
  MAX_SAFE_BACKUPS: 3,

  // Stage 6 Escape Rocket Ending (v0.6 §6-1)
  ROCKET_MAX_HP: 2000,
  ROCKET_MAX_STAGE: 5,
  ROCKET_CHARGE_WATTS: 300,
  ROCKET_CHARGE_SECONDS: 300,
  ROCKET_CHARGE_WAVE_INTERVAL: 45,
  ROCKET_LAUNCH_COUNTDOWN_SECONDS: 15,
  ROCKET_BOARD_RADIUS: 4.5,
  ROCKET_MIN_POWER_SATISFACTION: 0.95,
} as const;

export type CoreLevel = 1 | 2 | 3;

export interface CoreLevelConfig {
  readonly level: CoreLevel;
  readonly maxHp: number;
  readonly buildRadius: number;
  readonly moduleSlots: number;
  readonly auxWatts: number;
  readonly threatBonusPerMin: number;
}

export const CORE_LEVELS: Record<CoreLevel, CoreLevelConfig> = {
  1: {
    level: 1,
    maxHp: 500,
    buildRadius: 18,
    moduleSlots: 1,
    auxWatts: 40,
    threatBonusPerMin: 0,
  },
  2: {
    level: 2,
    maxHp: 1200,
    buildRadius: 26,
    moduleSlots: 2,
    auxWatts: 80,
    threatBonusPerMin: 0.5,
  },
  3: {
    level: 3,
    maxHp: 2500,
    buildRadius: 36,
    moduleSlots: 3,
    auxWatts: 120,
    threatBonusPerMin: 1.2,
  },
};

/** 태양광 효율 (0~1): 밤(0.22 미만, 0.80 이상) 0, 일출/일몰 각 0.05(30초) 선형 감쇠. */
export function getSolarEfficiency(timeOfDay: number): number {
  const t = ((timeOfDay % 1) + 1) % 1;
  if (t < 0.22 || t >= 0.8) return 0;
  if (t < 0.27) return (t - 0.22) / 0.05;
  if (t <= 0.75) return 1;
  return (0.8 - t) / 0.05;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface DifficultyModifiers {
  readonly label: string;
  readonly enemyScale: number;
  readonly damageScale: number;
  readonly threatScale: number;
  readonly waveIntervalScale: number;
}

export const DIFFICULTY_MODIFIERS: Record<Difficulty, DifficultyModifiers> = {
  easy: {
    label: '쉬움',
    enemyScale: 0.70,
    damageScale: 0.70,
    threatScale: 0.75,
    waveIntervalScale: 1.25,
  },
  normal: {
    label: '보통',
    enemyScale: 1.00,
    damageScale: 1.00,
    threatScale: 1.00,
    waveIntervalScale: 1.00,
  },
  hard: {
    label: '어려움',
    enemyScale: 1.35,
    damageScale: 1.35,
    threatScale: 1.30,
    waveIntervalScale: 0.85,
  },
};
