export const INITIAL_WAVE_INTERVAL = 300; // 첫 습격 5분 (확정)
export const MIN_WAVE_INTERVAL = 150;     // 하한선 2.5분
export const WAVE_INTERVAL_STEP = 25;

export class ThreatSystem {
  public isActive = false;
  public threatLevel = 0;
  public elapsedActiveTime = 0;
  public timeUntilNextWave = INITIAL_WAVE_INTERVAL;
  public waveNumber = 1;
  public activityScore = 0;

  public activate(): void {
    if (this.isActive) {
      return;
    }
    this.isActive = true;
    this.timeUntilNextWave = INITIAL_WAVE_INTERVAL;
    this.waveNumber = 1;
  }

  public addActivity(amount: number): void {
    if (amount > 0) {
      this.activityScore += amount;
    }
  }

  public getIntervalForWave(waveNumber: number): number {
    const steps = Math.max(0, waveNumber - 1);
    return Math.max(MIN_WAVE_INTERVAL, INITIAL_WAVE_INTERVAL - steps * WAVE_INTERVAL_STEP);
  }

  public tick(dt: number): boolean {
    if (!this.isActive || dt <= 0) {
      return false;
    }

    this.elapsedActiveTime += dt;
    this.threatLevel += dt * (0.08 + this.activityScore * 0.002);
    this.timeUntilNextWave -= dt;

    if (this.timeUntilNextWave <= 0) {
      this.waveNumber += 1;
      this.timeUntilNextWave += this.getIntervalForWave(this.waveNumber);
      if (this.timeUntilNextWave < 0) {
        this.timeUntilNextWave = this.getIntervalForWave(this.waveNumber);
      }
      return true;
    }
    return false;
  }
}
