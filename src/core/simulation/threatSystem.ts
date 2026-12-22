import type { RaidTypeId } from './namedRaids';
import { BALANCE, CORE_LEVELS, DIFFICULTY_MODIFIERS, type CoreLevel, type Difficulty } from '../config/balance';
import type { TileCoord } from '../world/coords';
import type { NestModifierId } from './nestCatalog';

export const INITIAL_WAVE_INTERVAL = BALANCE.WAVE_INTERVALS[0]; // 300s (5 min)
export const MIN_WAVE_INTERVAL = BALANCE.MIN_WAVE_INTERVAL;     // 120s (2 min floor)

/** Effective additions to an anchor's radius, in tiles after night and noise limits. */
export interface SignalSource {
  readonly coord: TileCoord;
  readonly anchor: TileCoord;
  readonly power: number;
  readonly machinery: number;
  readonly noise: number;
}

export function directionLabel(angleRad: number): string {
  // PixiJS screen coords: +X right (동), +Y down (남)
  const norm = ((angleRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const octant = Math.round(norm / (Math.PI / 4)) % 8;
  switch (octant) {
    case 0:
      return '동쪽';
    case 1:
      return '남동쪽';
    case 2:
      return '남쪽';
    case 3:
      return '남서쪽';
    case 4:
      return '서쪽';
    case 5:
      return '북서쪽';
    case 6:
      return '북쪽';
    default:
      return '북동쪽';
  }
}

export class ThreatSystem {
  public debugWaveDelay: number | null = null;
  public signalCircles: Array<{ x: number; y: number; layer: number; radius: number }> = [];
  public signalSources: readonly SignalSource[] = [];
  public isActive = false;
  public threatLevel = 0;
  public elapsedActiveTime = 0;
  public timeUntilNextWave = INITIAL_WAVE_INTERVAL;
  public waveNumber = 1;
  public activityScore = 0;

  public playerCount = 1;
  public difficulty: Difficulty = 'normal';
  public coreLevel: CoreLevel = 1;
  public gridDemandWatts = 0;
  public warningSeconds: number = BALANCE.WAVE_WARNING_SECONDS;

  public isWarningActive = false;
  public upcomingDirectionRad = 0;
  public upcomingDirectionLabel = '동쪽';
  public upcomingEnemyCount: number = BALANCE.FIRST_WAVE_CHARGER_COUNT;
  public upcomingNestId: number | null = null;
  public upcomingNestModifiers: NestModifierId[] = [];
  public upcomingRaid: RaidTypeId | null = null;

  private readonly seedOffset: number;

  constructor(seed = 1, difficulty: Difficulty = 'normal') {
    this.seedOffset = Math.abs(seed | 0) % 8;
    this.difficulty = difficulty;
    this.prepareUpcomingWave(1);
  }

  public setScaling(playerCount: number, difficulty?: Difficulty): void {
    this.playerCount = Math.max(1, Math.min(BALANCE.MAX_PLAYERS, Math.round(playerCount)));
    if (difficulty) {
      this.difficulty = difficulty;
    }
    if (!this.isWarningActive) {
      this.upcomingEnemyCount = this.getEnemyCountForWave(this.waveNumber);
    }
  }

  public getEnemyScaleMultiplier(): number {
    const playerMult = 1 + (this.playerCount - 1) * BALANCE.PLAYER_SCALING_ENEMY_PER_EXTRA;
    return playerMult * DIFFICULTY_MODIFIERS[this.difficulty].enemyScale;
  }

  public getEnemyCountMultiplier(): number {
    return this.getEnemyScaleMultiplier();
  }

  public getEnemyHpMultiplier(): number {
    return DIFFICULTY_MODIFIERS[this.difficulty].enemyScale;
  }

  public getEnemyDamageMultiplier(): number {
    return DIFFICULTY_MODIFIERS[this.difficulty].damageScale;
  }

  public getThreatRateMultiplier(): number {
    const playerMult = 1 + (this.playerCount - 1) * BALANCE.PLAYER_SCALING_THREAT_PER_EXTRA;
    return playerMult * DIFFICULTY_MODIFIERS[this.difficulty].threatScale;
  }

  public activate(): void {
    if (this.isActive) {
      return;
    }
    this.isActive = true;
    this.timeUntilNextWave = this.getIntervalForWave(1);
    this.waveNumber = 1;
    this.isWarningActive = false;
    this.prepareUpcomingWave(1);
  }

  public addActivity(amount: number): void {
    if (amount > 0) {
      this.activityScore += amount;
    }
  }

  public getIntervalForWave(waveNumber: number): number {
    const idx = Math.max(0, waveNumber - 1);
    const base = idx < BALANCE.WAVE_INTERVALS.length ? BALANCE.WAVE_INTERVALS[idx] : MIN_WAVE_INTERVAL;
    return Math.round(base * DIFFICULTY_MODIFIERS[this.difficulty].waveIntervalScale);
  }

  public getEnemyCountForWave(waveNumber: number): number {
    const base =
      BALANCE.FIRST_WAVE_CHARGER_COUNT + Math.max(0, waveNumber - 1) * BALANCE.CHARGER_COUNT_PER_WAVE_STEP;
    return Math.max(1, Math.round(base * this.getEnemyScaleMultiplier()));
  }

  public prepareUpcomingWave(waveNumber: number): void {
    const angle = (waveNumber * 2.39996 + this.seedOffset * 0.7854) % (Math.PI * 2);
    this.upcomingDirectionRad = angle;
    this.upcomingDirectionLabel = directionLabel(angle);
    this.upcomingEnemyCount = this.getEnemyCountForWave(waveNumber);
    this.upcomingNestId = null;
    this.upcomingNestModifiers = [];
    this.upcomingRaid = null;
  }

  public setUpcomingFromNest(
    nest: { id: number; x: number; y: number; modifiers: readonly NestModifierId[] },
    coreCoord: TileCoord,
    waveNumber: number,
  ): void {
    const angle = Math.atan2(nest.y - (coreCoord.y + 0.5), nest.x - (coreCoord.x + 0.5));
    this.upcomingDirectionRad = angle;
    this.upcomingDirectionLabel = directionLabel(angle);
    this.upcomingEnemyCount = this.getEnemyCountForWave(waveNumber);
    this.upcomingNestId = nest.id;
    this.upcomingNestModifiers = [...nest.modifiers];
  }

  public applyNestDestroyed(threatReductionPct: number, waveDelaySeconds: number): void {
    const pct = Math.max(0, Math.min(0.9, threatReductionPct));
    this.threatLevel = Math.max(0, this.threatLevel * (1 - pct));
    if (waveDelaySeconds > 0 && this.isActive) {
      this.timeUntilNextWave += waveDelaySeconds;
      if (this.isWarningActive && this.timeUntilNextWave > this.warningSeconds) {
        this.isWarningActive = false;
      }
    }
  }

  /** Helper for QA/playtesting to pull the upcoming wave to ~3 seconds out. */
  public triggerWaveSoon(seconds = 3): void {
    if (!this.isActive) {
      return;
    }
    this.debugWaveDelay = seconds;
    if (this.timeUntilNextWave === 0 || this.timeUntilNextWave > seconds) {
      this.timeUntilNextWave = seconds;
    }
  }

  public tick(
    dt: number,
    isNight = false,
  ): { warningStarted: boolean; waveTriggered: boolean } {
    if (!this.isActive || dt <= 0) {
      return { warningStarted: false, waveTriggered: false };
    }

    this.elapsedActiveTime += dt;
    const nightMult = isNight ? BALANCE.NIGHT_THREAT_MULTIPLIER : 1.0;
    const scaleMult = this.getThreatRateMultiplier();
    const powerBonusPerMin = (this.gridDemandWatts / 100) * BALANCE.THREAT_PER_100W_PER_MINUTE;
    const coreBonusPerMin = CORE_LEVELS[this.coreLevel]?.threatBonusPerMin ?? 0;
    const basePerSec =
      ((BALANCE.BASE_THREAT_PER_MINUTE + powerBonusPerMin + coreBonusPerMin) / 60) * nightMult * scaleMult;
    this.threatLevel += dt * (basePerSec + this.activityScore * 0.002 * nightMult * scaleMult);

    this.timeUntilNextWave -= dt;
    let warningStarted = false;
    if (!this.isWarningActive && this.timeUntilNextWave <= this.warningSeconds && this.timeUntilNextWave > 0) {
      this.isWarningActive = true;
      warningStarted = true;
    }

    if (this.timeUntilNextWave <= 0) {
      this.waveNumber += 1;
      this.timeUntilNextWave += this.getIntervalForWave(this.waveNumber);
      if (this.timeUntilNextWave < 0) {
        this.timeUntilNextWave = this.getIntervalForWave(this.waveNumber);
      }
      this.isWarningActive = false;
      return { warningStarted, waveTriggered: true };
    }

    return { warningStarted, waveTriggered: false };
  }
}
