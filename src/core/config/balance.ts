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
} as const;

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
