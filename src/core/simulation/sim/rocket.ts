import { MAX_TIER } from '../research';
import { REGIONS, type Region } from '../outposts';
import { BALANCE } from '../../config/balance';
import { ROCKET_STAGE_SPECS } from '../../items/craftingSystem';
import type { EscapeRocketState } from '../entities';
import { attackCount, bossStrength, planGreatRaid, waveShare } from '../nightRaids';
import { evaluateAdvancements } from '../advancements';
import { evaluateLore } from '../lore';
import { GamePhase } from './shared';
import { SimOldSaves } from './oldSaves';

/** 탈출 로켓. */
export abstract class SimRocket extends SimOldSaves {
  /** 지금 부품에 필요한데 전초기지가 없는 지역. */
  public rocketMissingRegions(): Region[] {
    const spec = this.rocketState && ROCKET_STAGE_SPECS[this.rocketState.stage];
    if (!spec) return [];
    return spec.regions.filter((id) => !this.outposts.some((o) => this.outpostRegion(o)?.id === id)).map((id) => REGIONS[id]);
  }

  protected rocketAt(playerId: string): EscapeRocketState | null {
    const p = this.players.get(playerId);
    const rocket = this.rocketState;
    if (!p?.isAlive || !rocket) return null;
    if (p.layer !== rocket.coord.layer || Math.hypot(rocket.coord.x + 0.5 - p.x, rocket.coord.y + 0.5 - p.y) > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('로켓 가까이에서 해 주세요.', playerId);
      return null;
    }
    return rocket;
  }

  /** 지금 부품의 조립을 시작하거나 멈춘다. 넣은 자원은 남는다. */
  public tryAdvanceRocketStage(playerId = this.localPlayerId): boolean {
    const rocket = this.rocketAt(playerId);
    if (!rocket || rocket.status !== 'assembling') return false;
    const spec = ROCKET_STAGE_SPECS[rocket.stage];
    if (!spec) return false;
    if (rocket.filling) {
      rocket.filling = false;
      return true;
    }
    const missing = this.rocketMissingRegions();
    if (missing.length) {
      this.emitToast(`${spec.displayName}에는 ${missing.map((r) => r.name).join('·')} 전초기지가 필요해요.`, playerId);
      return false;
    }
    rocket.filling = true;
    this.emitToast(`${spec.displayName} 조립을 시작해요. 창고 자원이 알아서 들어가요.`);
    return true;
  }

  /** 부품을 다 모은 뒤 발사를 건다. 접속자의 과반이 동의하면 마지막 방어전이 시작된다. */
  public tryStartRocketCharging(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const rocket = this.rocketAt(playerId);
    if (!p || !rocket) return false;
    if (rocket.status !== 'assembling' || rocket.stage < BALANCE.ROCKET_MAX_STAGE) {
      this.emitToast('부품 다섯을 모두 조립해야 발사할 수 있어요.', playerId);
      return false;
    }
    if (!this.isLinked(rocket.coord)) {
      this.emitToast('로켓에 연결기가 닿지 않아요.', playerId);
      return false;
    }
    const connected = this.surfaceCrew().map((other) => other.id);
    const votes = (rocket.votes ?? []).filter((id) => connected.includes(id) && id !== playerId);
    if (!(rocket.votes ?? []).includes(playerId)) votes.push(playerId);
    rocket.votes = votes;
    if (votes.length * 2 <= connected.length) {
      this.emitToast(`${p.name}님이 발사하자고 해요 (${votes.length}/${Math.floor(connected.length / 2) + 1}). 로켓에서 동의할 수 있어요.`);
      return true;
    }
    Object.assign(rocket, { status: 'charging', chargeSeconds: 0, chargeWaveTimer: 10, powerPaused: false, votes: [] });
    this.emitRocketEvent({ kind: 'charge_start', stage: rocket.stage });
    this.emitToast(`🚀 발사 준비 시작! ${BALANCE.ROCKET_CHARGE_SECONDS / 60}분 동안 로켓을 지키세요. 사방에서 몰려와요.`);
    this.news('로켓 발사 준비를 시작했어');
    return true;
  }

  protected abortLaunch(): void {
    const rocket = this.rocketState;
    if (!rocket || rocket.status === 'launched') return;
    Object.assign(rocket, { status: 'assembling', chargeSeconds: 0, launchCountdown: BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS, boardedPlayerIds: [], powerPaused: false, votes: [] });
  }

  /** 마지막 방어전의 한 차수. 다섯 시대의 대습격을 다섯으로 나눠 보낸다. */
  protected sendLaunchWave(rocket: EscapeRocketState): void {
    const waves = BALANCE.ROCKET_CHARGE_SECONDS / BALANCE.ROCKET_CHARGE_WAVE_INTERVAL;
    const k = Math.min(waves - 1, Math.floor(rocket.chargeSeconds / BALANCE.ROCKET_CHARGE_WAVE_INTERVAL));
    const attacks = planGreatRaid(MAX_TIER, this.nests, this.coreCoord!, (i) => this.nestRand(i + 901 + k, this.day));
    let total = 0;
    attacks.forEach((a, i) => {
      const count = waveShare(attackCount(a, this.threat.getEnemyScaleMultiplier(), 0, attacks.length), waves, k);
      const boss = k === 2 || k === waves - 1 ? bossStrength(5 + MAX_TIER * 5) : 0;
      total += count;
      if (count) this.spawnWave(count, a.directionRad, 2, this.nests.find((nest) => nest.id === a.nestId) ?? null, i === 1 ? rocket.coord : this.coreCoord, a.raid, boss);
    });
    this.activeWaveInProgress = true;
    this.emitToast(`마지막 방어전 ${k + 1}/${waves}차! ×${total}`);
  }

  public tryToggleBoardRocket(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const rocket = this.rocketState;
    if (!p || !rocket || !p.connected || !p.isAlive) return false;
    if (rocket.status !== 'ready_to_launch' && rocket.status !== 'launching') {
      this.emitToast('충전 완료 후에만 탑승할 수 있습니다.', playerId);
      return false;
    }
    const dist = Math.hypot(rocket.coord.x + 0.5 - p.x, rocket.coord.y + 0.5 - p.y);
    if (p.layer !== rocket.coord.layer || dist > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('로켓 곁에서만 탑승할 수 있습니다.', playerId);
      return false;
    }
    const idx = rocket.boardedPlayerIds.indexOf(playerId);
    if (idx >= 0) {
      rocket.boardedPlayerIds.splice(idx, 1);
      this.emitToast(`${p.name}님이 로켓에서 하차했습니다.`);
    } else {
      rocket.boardedPlayerIds.push(playerId);
      this.emitToast(`${p.name}님이 탈출 로켓에 탑승했습니다! (${rocket.boardedPlayerIds.length}명 탑승)`);
    }
    return true;
  }

  public tryStartRocketLaunch(playerId = this.localPlayerId): boolean {
    const p = this.players.get(playerId);
    const rocket = this.rocketState;
    if (!p || !rocket || !p.connected || !p.isAlive) return false;
    if (rocket.status !== 'ready_to_launch') {
      this.emitToast('충전이 완료된 뒤 발사할 수 있습니다.', playerId);
      return false;
    }
    const dist = Math.hypot(rocket.coord.x + 0.5 - p.x, rocket.coord.y + 0.5 - p.y);
    if (p.layer !== rocket.coord.layer || dist > BALANCE.ROCKET_BOARD_RADIUS) {
      this.emitToast('로켓 곁에서만 발사를 시작할 수 있습니다.', playerId);
      return false;
    }
    rocket.status = 'launching';
    rocket.launchCountdown = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
    this.lastRocketCountdownSec = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
    if (!rocket.boardedPlayerIds.includes(playerId)) {
      rocket.boardedPlayerIds.push(playerId);
    }
    this.emitRocketEvent({ kind: 'launch_start', countdownSec: BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS });
    this.emitToast(`🚀 발사 카운트다운 시작! ${BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS}초 후 이륙합니다! 로켓으로 모이세요!`);
    return true;
  }

  /** 조립 중인 부품에 창고 자원을 넣는다. */
  protected fillRocket(rocket: EscapeRocketState, dt: number): void {
    const spec = ROCKET_STAGE_SPECS[rocket.stage];
    if (!rocket.filling || !spec) return;
    rocket.powerPaused = !this.isLinked(rocket.coord) || this.rocketMissingRegions().length > 0;
    if (rocket.powerPaused) return;
    const time = (this.workSeconds.get('rocket') ?? 0) + dt;
    if (time < 1) { this.workSeconds.set('rocket', time); return; }
    this.workSeconds.set('rocket', time - 1);
    const paid = (rocket.paid ??= {});
    for (const need of spec.ingredients) {
      const have = this.stock.get(need.id) ?? 0;
      const take = Math.min(have, need.count - (paid[need.id] ?? 0), BALANCE.ROCKET_FLOW_PER_SECOND);
      if (take <= 0) continue;
      this.stock.set(need.id, have - take);
      paid[need.id] = (paid[need.id] ?? 0) + take;
    }
    if (spec.ingredients.some((need) => (paid[need.id] ?? 0) < need.count)) {
      const total = spec.ingredients.reduce((sum, need) => sum + need.count, 0);
      const done = spec.ingredients.reduce((sum, need) => sum + (paid[need.id] ?? 0), 0);
      const quarter = Math.floor((done / total) * 4);
      const key = `rocketmark:${spec.stage}:${quarter}`;
      if (quarter >= 1 && !this.workSeconds.has(key)) {
        this.workSeconds.set(key, 1);
        this.emitToast(`🚀 ‘${spec.displayName}’ ${quarter * 25}% — ${quarter === 3 ? '거의 다 됐어요!' : '계속 쌓여요.'}`);
      }
      return;
    }
    Object.assign(rocket, { stage: spec.stage, filling: false, paid: {} });
    this.emitRocketEvent({ kind: 'stage_complete', stage: spec.stage });
    this.emitToast(spec.stage < BALANCE.ROCKET_MAX_STAGE ? `🚀 ${spec.stage}/5 ‘${spec.displayName}’ 조립 완료!` : '🚀 로켓 완성! 준비가 되면 로켓에서 발사를 시작하세요.');
    this.news(`로켓 ${spec.displayName}을(를) 다 만들었어`);
  }

  protected tickRocket(dt: number): void {
    const rocket = this.rocketState;
    if (!rocket || rocket.status === 'launched') return;

    if (rocket.status === 'assembling') this.fillRocket(rocket, dt);

    if (rocket.status === 'charging') {
      if (this.isLinked(rocket.coord)) {
        rocket.powerPaused = false;
        rocket.chargeWaveTimer -= dt;
        if (rocket.chargeWaveTimer <= 0) {
          this.sendLaunchWave(rocket);
          rocket.chargeWaveTimer += BALANCE.ROCKET_CHARGE_WAVE_INTERVAL;
        }
        rocket.chargeSeconds = Math.min(rocket.chargeTargetSeconds, rocket.chargeSeconds + dt);
      } else if (!rocket.powerPaused) {
        rocket.powerPaused = true;
        this.emitToast('로켓 연결이 끊겨 발사 준비가 멈췄어요! 연결기를 다시 이어 주세요.');
      }

      if (rocket.chargeSeconds >= rocket.chargeTargetSeconds) {
        rocket.status = 'ready_to_launch';
        rocket.powerPaused = false;
        this.emitRocketEvent({ kind: 'charge_complete', stage: rocket.stage });
        this.emitToast('🚀 발사 준비 끝! 로켓에 타고 발사 카운트다운을 시작하세요!');
      }
    }

    if (rocket.status === 'ready_to_launch' || rocket.status === 'launching') {
      const maxR = BALANCE.ROCKET_BOARD_RADIUS + 1.0;
      const maxRSq = maxR * maxR;
      rocket.boardedPlayerIds = rocket.boardedPlayerIds.filter((pid) => {
        const pl = this.players.get(pid);
        if (!pl || !pl.connected || !pl.isAlive || pl.layer !== rocket.coord.layer) return false;
        const dx = rocket.coord.x + 0.5 - pl.x;
        const dy = rocket.coord.y + 0.5 - pl.y;
        return dx * dx + dy * dy <= maxRSq;
      });
    }

    if (rocket.status === 'launching') {
      rocket.launchCountdown = Math.max(0, rocket.launchCountdown - dt);
      const sec = Math.ceil(rocket.launchCountdown);
      if (sec !== this.lastRocketCountdownSec && sec > 0) {
        this.lastRocketCountdownSec = sec;
        this.emitRocketEvent({ kind: 'countdown_tick', countdownSec: sec });
      }
      if (rocket.launchCountdown <= 0) {
        if (rocket.boardedPlayerIds.length >= 1) {
          rocket.status = 'launched';
          const connected = this.getConnectedPlayers();
          const escaped = connected.filter((pl) => rocket.boardedPlayerIds.includes(pl.id));
          const leftBehind = connected.filter((pl) => !rocket.boardedPlayerIds.includes(pl.id));
          this.victorySummary = {
            escapedPlayerIds: escaped.map((pl) => pl.id),
            escapedPlayerNames: escaped.map((pl) => pl.name),
            leftBehindPlayerIds: leftBehind.map((pl) => pl.id),
            leftBehindPlayerNames: leftBehind.map((pl) => pl.name),
            survivedSeconds: this.stats.survivedSeconds,
            enemiesKilled: this.stats.enemiesKilled,
            wavesCleared: this.stats.wavesCleared,
            structuresBuilt: this.stats.structuresBuilt,
            nestsDestroyed: this.stats.nestsDestroyed ?? 0,
            hardcore: this.hardcore,
          };
          for (const pl of this.players.values()) {
            pl.openChestCoord = null;
            pl.openFurnaceCoord = null;
            pl.openCoreConsole = false;
            pl.openRocketConsole = false;
            pl.openAssemblerCoord = null;
            pl.openResearchCoord = null;
          }
          this.phase = GamePhase.Victory;
          evaluateAdvancements(this.whole);
          evaluateLore(this.whole);
          this.emitRocketEvent({ kind: 'launched' });
          this.emitToast('🎉 탈출 로켓 이륙 성공! 행성 탈출에 성공했습니다!');
        } else {
          rocket.status = 'ready_to_launch';
          rocket.launchCountdown = BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS;
          this.lastRocketCountdownSec = -1;
          this.emitToast('탑승한 인원이 없어 발사가 취소되었습니다! 탑승 후 다시 시도하세요.');
        }
      }
    }
  }
}
