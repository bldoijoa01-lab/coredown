import { FOCUS_FX } from '../focus';
import { MAX_TIER } from '../research';
import { OUTPOST } from '../outposts';
import { DEFENSE, CORE_LOSS, GREAT_BOSS_MULT } from '../build';
import { isParkedCard } from '../dawnCards';
import { NAMED_RAIDS, type RaidTypeId } from '../namedRaids';
import { FARM } from '../farming';
import { BALANCE } from '../../config/balance';
import { ItemId, getItemDefinition } from '../../items/itemTypes';
import { tileEquals, tileKey, type TileCoord } from '../../world/coords';
import { TileObjectType } from '../../world/types';
import { isFirstDay } from '../firstDay';
import { PROLOGUE, PROLOGUE_START, nextPrologueWave, prologueWaveFlag } from '../prologue';
import { bossForNight } from '../bosses';
import { PLAYER_LEVEL } from '../skills';
import { createTileWithObject } from '../../world/worldGenerator';
import { NEST_SIZE_CONFIGS } from '../nestCatalog';
import { directionLabel } from '../threatSystem';
import { CARD_FX, CARDS, LASTING_CARDS, drawCards, tallyVotes, type CardId } from '../dawnCards';
import {
  NIGHT,
  attackCount,
  bossStrength,
  isBossNight,
  nightStrength,
  noiseBonus,
  planAttacks,
  planGreatRaid,
  strengthCap,
  wildAttacks,
  waveShare,
  waveTimes,
  type NightState,
} from '../nightRaids';
import { type WaveWarningEvent, angleDiff, WALLS } from './shared';
import { SimUnderground } from './underground';

/** 밤마다 오는 습격과 새벽 보상 카드. */
export abstract class SimNights extends SimUnderground {
  // 뒤 묶음이 채우는 것
  protected abstract restoreLosses(losses?: typeof this.nightLosses, share?: number): void;
  protected abstract winGreatRaid(n: NightState): void;
  public abstract get dangerLevel(): number;
  protected abstract sideOf(coord: TileCoord): string;

  protected addSignalNoise(coord: TileCoord, amount: number): void {
    const key = tileKey(coord);
    this.signalNoise.set(key, Math.min(BALANCE.SIGNAL_NOISE_LIMIT, (this.signalNoise.get(key) ?? 0) + amount));
  }

  /** 첫 두 번의 습격이 남아 있으면 둥지 신호 대신 진행한다. 해당 없으면 null. */
  protected tickPrologue(dt: number): { warningStarted: boolean; waveTriggered: boolean } | null {
    const t = this.threat;
    const index = nextPrologueWave(this.guideFlags);
    if (index === null || !this.coreCoord || !this.coreState) return null;
    t.signalSources = [];
    t.signalCircles = [];
    t.isWarningActive = false;
    t.upcomingNestId = null;
    t.upcomingRaid = null;
    // 앞 습격을 다 막은 뒤에 다음을 센다.
    if (this.activeWaveInProgress && (this.prologueFight += dt) < PROLOGUE.MAX_FIGHT_SECONDS) return { warningStarted: false, waveTriggered: false };
    const [seconds, base] = PROLOGUE.WAVES[index]!;
    const first = this.prologueTimer === null;
    this.prologueTimer = (this.prologueTimer ?? seconds) - dt;
    // 예고 방향과 실제로 오는 길이 같도록 셀 때마다 뚫린 방향을 쓴다.
    if (first) t.upcomingDirectionRad = this.openApproach(t.upcomingDirectionRad).angle;
    const angle = t.upcomingDirectionRad;
    t.upcomingDirectionLabel = directionLabel(angle);
    t.upcomingEnemyCount = Math.max(1, Math.round(base * t.getEnemyScaleMultiplier()));
    t.timeUntilNextWave = Math.max(0, this.prologueTimer);
    t.isWarningActive = this.prologueTimer > 0;
    if (this.prologueTimer > 0) return { warningStarted: first, waveTriggered: false };
    this.prologueTimer = null;
    this.guideFlags.add(prologueWaveFlag(index));
    // 평소 습격처럼 번호를 세지는 않아, 이후 첫 둥지 습격은 여전히 1번이다.
    for (let i = 0; i < t.upcomingEnemyCount; i++) {
      const from = this.openApproach(angle + (i - (t.upcomingEnemyCount - 1) / 2) * 0.12);
      const enemy = this.spawnEnemy('charger', from.x, from.y, this.coreCoord.layer, { isNestGuard: false });
      enemy.hp = enemy.maxHp = PROLOGUE.ENEMY_HP;
      enemy.attackDamage = PROLOGUE.ENEMY_DAMAGE;
    }
    this.prologueFight = 0;
    this.activeWaveInProgress = true;
    this.raidEntries = [];
    this.emitToast(`습격 시작! ${t.upcomingDirectionLabel}에서 ${t.upcomingEnemyCount}마리`);
    return { warningStarted: false, waveTriggered: false };
  }

  /** 원하는 방향에서 가장 가까우면서, 기지까지 곧게 걸어올 수 있는 출발점. */
  protected openApproach(preferred: number): { angle: number; x: number; y: number } {
    const core = this.coreCoord!;
    const cx = core.x + 0.5;
    const cy = core.y + 0.5;
    for (let distance = PROLOGUE.SPAWN_DISTANCE; distance >= 6; distance -= 3) {
      for (let turn = 0; turn <= 16; turn++) {
        const angle = preferred + (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * (Math.PI / 8);
        let clear = true;
        // 모퉁이에 걸리지 않게 몸보다 넉넉한 폭으로 본다.
        for (let d = 1.6; d <= distance && clear; d += 0.2) {
          clear = !this.overlapsSolid(cx + Math.cos(angle) * d, cy + Math.sin(angle) * d, BALANCE.CHARGER_RADIUS + 0.2, core.layer);
        }
        if (clear) return { angle, x: cx + Math.cos(angle) * distance, y: cy + Math.sin(angle) * distance };
      }
    }
    return { angle: preferred, x: cx + Math.cos(preferred) * 6, y: cy + Math.sin(preferred) * 6 };
  }

  /** 창고에 작물이 넉넉하면 해가 질 때 모두 먹고 그 밤 동안 힘을 낸다. */
  protected serveNightMeal(n: NightState): void {
    const need = FARM.MEAL * Math.max(1, this.surfaceCrew().length);
    const eat = (id: ItemId): boolean => {
      if ((this.stock.get(id) ?? 0) < need) return false;
      this.stock.set(id, this.stock.get(id)! - need);
      return true;
    };
    n.meal = { grain: eat(ItemId.Grain), mushroom: eat(ItemId.Mushroom) };
    if (n.meal.grain || n.meal.mushroom) this.guideFlags.add('meal');
    const effects = [n.meal.grain ? '덜 아프고' : '', n.meal.mushroom ? '쉬면 빨리 나아요' : ''].filter(Boolean);
    if (effects.length) this.emitToast(`밤참을 먹었어요. 오늘 밤은 ${effects.join(' ')}${n.meal.mushroom ? '' : ' 버텨요'}.`);
  }

  protected nightMeal(kind: 'grain' | 'mushroom'): boolean {
    return !!this.nights?.started && !!this.nights.meal?.[kind];
  }

  protected tickNights(n: NightState, dt: number, extraSignal: number): void {
    const t = this.threat;
    if (t.debugWaveDelay !== null) {
      t.debugWaveDelay = null;
      if (!this.isNight()) this.timeOfDay = NIGHT.DUSK;
    }
    this.tickDawnVote(n, dt);
    const night = this.isNight();
    // 해가 진 뒤로 흐른 초. 낮에는 밤 길이를 넘긴다.
    const elapsed = ((this.timeOfDay - NIGHT.DUSK + 1) % 1) * BALANCE.DAY_CYCLE_SECONDS;
    const raiders = (): number => this.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer).length;

    if (!n.started) {
      // 연습 습격이 늦게 끝나도 그 밤을 거르지 않는다. 밤에 정해지면 준비할 시간을 잠깐 준다.
      if (!n.planned && !isFirstDay(this.guideFlags) && (!night || elapsed < NIGHT.LATE_PLAN_SECONDS)) {
        this.planNight(n);
        if (n.planned && (night || this.timeOfDay >= NIGHT.PLAN_UNTIL)) n.hold = NIGHT.LATE_WARN_SECONDS;
      }
      if (n.planned) {
        n.noise = noiseBonus(n.night, extraSignal) * (this.hasCard('dim') ? CARD_FX.DIM_NOISE : 1);
        if (night) {
          n.started = true;
          n.fell = false;
          n.wiped = false;
          n.killsAt = this.stats.enemiesKilled;
          n.tally = {};
          n.waved = false;
          this.nightLosses = [];
          this.raidOutposts(n);
          this.serveNightMeal(n);
        }
      }
    }
    // 둥지가 사라진 방향에서는 오지 않는다.
    const gone = n.attacks.filter((a) => a.nestId >= 0 && !this.nests.some((nest) => nest.id === a.nestId));
    if (gone.length) {
      n.attacks = n.attacks.filter((a) => !gone.includes(a));
      const rest = n.attacks.length ? '' : n.started ? ' 더 올 적이 없어요.' : ' 오늘 밤은 조용해요.';
      this.emitToast(`${gone.map((a) => a.directionLabel).join('·')} 둥지가 사라져 그쪽 습격이 없어졌어요.${rest}`);
    }

    const times = waveTimes(n.waves, n.night);
    if (n.started) {
      n.hold = Math.max(0, n.hold - dt);
      if (!n.attacks.length) n.sent = n.waves;
      if (n.sent < n.waves && elapsed >= times[n.sent]! && n.hold <= 0) this.sendNightWave(n);
      n.remaining = raiders();
      if (elapsed >= NIGHT.SECONDS && n.sent >= n.waves) {
        if (n.remaining && elapsed < NIGHT.SECONDS + NIGHT.RETREAT_SECONDS) { this.sunburn(); return this.showNextWave(n, null); }
        if (n.remaining) {
          for (let i = this.enemies.length - 1; i >= 0; i--) if (!this.enemies[i]!.isNestGuard && !this.enemies[i]!.nightRoamer) this.enemies.splice(i, 1);
          this.emitToast('해가 뜨자 남은 좀비가 물러갔어요.');
        }
        this.endNight(n);
        return this.showNextWave(n, null);
      }
    }

    if (!n.planned || !n.attacks.length || n.sent >= n.waves) return this.showNextWave(n, null);
    const seconds = n.started ? Math.max(n.hold, (times[n.sent]! - elapsed) / this.nightPace) : BALANCE.DAY_CYCLE_SECONDS - elapsed + times[0]!;
    const early = this.watching ? DEFENSE.WATCH_WARN : 0;
    this.showNextWave(n, seconds, n.started ? !n.remaining || seconds <= 10 + early : seconds <= NIGHT.WARN_SECONDS + times[0]! + early);
  }

  /** 해가 뜨면 남은 좀비는 볕에 타들어 간다. 대장과 보스는 버티다가 물러간다. */
  protected sunburn(): void {
    const weak = this.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer && !e.leader && !e.boss && e.layer === 0);
    if (weak.length && !weak.some((e) => e.sunlit)) this.emitToast('해가 떴어요! 남은 좀비가 볕에 타들어 가요.');
    for (const e of weak) {
      e.sunlit = true;
      e.burnSeconds = Math.max(e.burnSeconds ?? 0, 1);
      e.poisonSeconds = Math.max(e.poisonSeconds ?? 0, 1.5);
      e.poisonDps = Math.max(e.poisonDps ?? 0, Math.ceil(e.maxHp / NIGHT.SUN_SECONDS));
    }
  }

  /** 경고 배너·화살표·음악이 읽는 값을 다음 차수에 맞춘다. */
  protected showNextWave(n: NightState, seconds: number | null, warn = false): void {
    const t = this.threat;
    const main = n.attacks[0];
    const wasWarning = t.isWarningActive;
    t.threatLevel = 0;
    t.isWarningActive = warn && seconds !== null && !!main;
    t.timeUntilNextWave = seconds ?? 0;
    t.upcomingNestId = main?.nestId ?? null;
    t.upcomingRaid = main?.raid ?? null;
    if (!main) return;
    t.upcomingDirectionRad = main.directionRad;
    t.upcomingDirectionLabel = [...new Set(n.attacks.map((a) => a.directionLabel))].join('·');
    t.upcomingEnemyCount = this.nightWaveCounts(n, n.sent).reduce((a, b) => a + b, 0);
    t.upcomingNestModifiers = n.night > 5
      ? [...new Set(n.attacks.flatMap((a) => this.nests.find((nest) => nest.id === a.nestId)?.modifiers ?? []))] : [];
    if (!t.isWarningActive || wasWarning || n.started) return;
    if (n.night === 1 && !n.great) this.emitToast(`해가 기울어요. ${t.upcomingDirectionLabel}이 이상하게 조용해요. 창을 들고 불빛 곁에 있으세요.`);
    else this.emitToast(`⚠ 곧 밤이에요! ${this.describeAttacks(n)}. ${this.turrets.size ? '포탑과 벽을 확인하세요.' : '창을 들고 기지 곁을 지키세요.'}`);
    const ev: WaveWarningEvent = {
      waveNumber: t.waveNumber, directionRad: main.directionRad, directionLabel: t.upcomingDirectionLabel, enemyCount: t.upcomingEnemyCount,
    };
    for (const listener of this.waveWarningListeners) listener(ev);
  }

  protected describeAttacks(n: NightState): string {
    return n.attacks.map((a) => `${a.directionLabel} ${a.raid ? NAMED_RAIDS[a.raid].name : '좀비'}`).join(', ');
  }

  protected planNight(n: NightState): void {
    Object.assign(n, { planned: true, sent: 0, waves: n.night > 5 || isBossNight(n.night) ? 3 : 2, damaged: false, lost: false, hold: 0 });
    const rand = (i: number): number => this.nestRand(i + 701, n.night);
    this.checkGreatDeadline(n);
    const seen = (raid: RaidTypeId): boolean => this.guideFlags.has(`raid-seen:${raid}`);
    const strength = nightStrength(n.night, strengthCap(n.tier ?? 0));
    if (n.great) n.attacks = planGreatRaid(n.tier ?? 0, this.nests, this.coreCoord!, rand);
    else {
      const hasNest = this.nests.some((nest) => nest.layer === this.coreCoord!.layer);
      n.attacks = hasNest ? planAttacks(n.night, this.nests, this.coreCoord!, seen, rand, strength)
        : wildAttacks(n.night, this.coreCoord!, seen, rand, strength);
    }
    if (n.great) n.waves = 3;
    this.planOutpostRaids(n);
    // 오래 둔 둥지는 본진으로도 습격대를 보낸다.
    for (const nest of this.nests) {
      if (!nest.born || this.day - nest.born < OUTPOST.NEST_RAID_DAYS || n.attacks.some((a) => a.nestId === nest.id)) continue;
      const directionRad = Math.atan2(nest.y - this.coreCoord!.y - 0.5, nest.x - this.coreCoord!.x - 0.5);
      n.attacks.push({ nestId: nest.id, directionRad, directionLabel: directionLabel(directionRad), raid: 'rush', firstTime: false, size: 8 });
    }
    n.raided = n.attacks.length > 0 || !!n.raidOn?.length;
    if (n.attacks.length) this.emitToast(`함선 AI · 오늘 밤(${n.great ? '대습격' : `${n.night}번째`})은 ${this.describeAttacks(n)}. 지도(M)에서 방향을 확인하세요.`);
  }

  /** 대습격을 너무 오래 미루면 그날 밤 저절로 온다. 계획을 세우는 낮에 알린다. */
  protected checkGreatDeadline(n: NightState): void {
    // 처음 보는 월드: 새 월드는 25번째 밤, 기한이 지난 예전 월드는 며칠 뒤, 이미 깬 팀은 지금부터 다시 센다.
    n.greatDue ??= (n.tier ?? 0) > 0 ? n.night + NIGHT.GREAT_DEADLINE
      : n.night < NIGHT.GREAT_DEADLINE ? NIGHT.GREAT_DEADLINE : n.night + NIGHT.GREAT_GRACE;
    if (n.great || (n.tier ?? 0) >= MAX_TIER || n.night < n.greatDue) return;
    Object.assign(n, { great: true, forced: true, greatVotes: [] });
    this.news('대습격을 오래 미뤄서 저절로 몰려왔어');
    this.emitToast('⚠ 더는 미룰 수 없어요! 오늘 밤 대습격이 저절로 와요.');
  }

  /** 카드가 바꾼 오늘 밤의 적 수 배율. */
  protected get nightEnemyScale(): number {
    return this.threat.getEnemyScaleMultiplier() * (this.hasCard('blood') ? CARD_FX.BLOOD_ENEMIES : 1)
      * (this.hasCard('silence') ? CARD_FX.SILENCE_ENEMIES : 1) * (this.hasCard('greed') ? CARD_FX.GREED_ENEMIES : 1)
      * (this.nights?.weak ? CORE_LOSS.WEAK_SCALE : 1);
  }

  /** 밤에 시간이 흐르는 빠르기. 1보다 작으면 밤이 길다. */
  public get nightPace(): number { return this.isNight() && this.hasCard('greed') ? CARD_FX.GREED_NIGHT_PACE : 1; }

  /** 방향마다 k번째 차수에 오는 수. */
  protected nightWaveCounts(n: NightState, k: number): number[] {
    return n.attacks.map((a) => waveShare(this.attackSize(n, a), n.waves, k));
  }

  /** 오늘 밤 모두 몇 마리가 오는지. */
  public get nightEnemyTotal(): number {
    const n = this.nights;
    return n ? n.attacks.reduce((sum, a) => sum + this.attackSize(n, a), n.attacks.length && this.hasCard('black') ? 1 : 0) : 0;
  }

  /** 습격 방향에 전초기지가 있으면 그쪽은 약해진다. */
  protected attackSize(n: NightState, a: NightState['attacks'][number]): number {
    const core = this.coreCoord;
    const guarded = !!core && this.outposts.some((o) => {
      const gap = Math.atan2(o.y - core.y, o.x - core.x) - a.directionRad;
      return Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))) < Math.PI / 8;
    });
    const gap = n.calm == null ? Math.PI : n.calm - a.directionRad;
    const calmed = Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))) < Math.PI / 3;
    return attackCount(a, this.nightEnemyScale * (guarded ? 0.8 : 1) * (calmed ? 0.7 : 1), n.noise, n.attacks.length);
  }

  protected sendNightWave(n: NightState): void {
    const t = this.threat;
    const last = n.sent === n.waves - 1;
    const counts = this.nightWaveCounts(n, n.sent);
    if (n.sent === 0) {
      t.waveNumber += 1;
      for (const listener of this.waveReachedListeners) listener(t.waveNumber - 1);
    }
    if (!this.activeWaveInProgress) this.raidEntries = [];
    this.activeWaveInProgress = true;
    n.attacks.forEach((a, i) => {
      const nest = this.nests.find((other) => other.id === a.nestId) ?? null;
      const cap = 5 + (n.tier ?? 0) * 5;
      const boss = !last ? 0 : n.great ? bossStrength(cap) * GREAT_BOSS_MULT : bossStrength(Math.max(5, nightStrength(n.night, cap)));
      if (counts[i]) this.spawnWave(counts[i]!, a.directionRad, n.night > 5 || n.great ? 2 : 1, nest, this.coreCoord, a.raid, boss, !n.great || bossForNight(n.night) === 'mother' ? bossForNight(n.night) : null);
      if (a.raid) this.guideFlags.add(`raid-seen:${a.raid}`);
      if (n.sent === 0 && nest) nest.wavesDispatched += 1;
    });
    const extra = last ? n.attacks[0] : undefined;
    if (extra && this.hasCard('black')) {
      this.spawnWave(1, extra.directionRad + 0.3, 1, this.nests.find((nest) => nest.id === extra.nestId) ?? null, this.coreCoord, 'siege', Math.max(0.5, bossStrength(n.night)));
      this.emitToast('검은 결정에 이끌려 대장이 하나 더 나타났어요!');
    }
    n.sent += 1;
    n.hold = NIGHT.WAVE_GAP_SECONDS;
    // 첫 밤은 숫자 대신 소리와 화살표로 알린다.
    if (n.night === 1 && !n.great) this.emitToast(n.sent === 1 ? `${n.attacks[0]?.directionLabel ?? ''}에서 무언가 달려와요!` : `아직 끝나지 않았어요. ${n.attacks[0]?.directionLabel ?? ''}에서 또 와요!`);
    else this.emitToast(`${n.great ? '대습격' : `${n.night}번째 밤`} · ${n.sent}/${n.waves}차 습격! ${this.describeAttacks(n)} ×${counts.reduce((a, b) => a + b, 0)}`);
  }

  /** 카드를 드물게 주는 만큼 높은 등급이 더 잘 나온다. */
  protected cardLuck(night: number): number {
    return night + 6;
  }

  protected endNight(n: NightState): void {
    n.hold = 0;
    const lost = this.nightLosses;
    this.nightLosses = [];
    const { night, damaged, raided } = n;
    const won = !!n.great && !n.lost;
    if (won) this.winGreatRaid(n);
    if (n.great) n.greatDue = n.night + NIGHT.GREAT_DEADLINE;
    if (!n.lost) n.weak = Math.max(0, (n.weak ?? 0) - 1);
    Object.assign(n, { great: false, forced: false, greatVotes: [] });
    Object.assign(n, { planned: false, started: false, sent: 0, remaining: 0, noise: 0, braced: [], phoenix: [], backupUsed: 0 });
    n.attacks = [];
    if (n.lost) { this.emitToast('날이 밝았어요. 같은 밤을 다시 준비해요.'); return; }
    n.night += 1;
    n.raidOn = [];
    n.calm = null;
    // 결정은 노려진 전초기지를 곁에서 지킨 밤에만 나온다.
    const defended = (n.held ?? []).length;
    n.held = [];
    if (defended) {
      this.addStock(ItemId.Crystal, defended, this.dangerLevel);
      this.emitToast(`전초기지를 지켜 냈어요! 결정 ${defended}개를 창고에 넣었어요.`);
    }
    if (raided || won) {
      const sides = [...new Set(lost.map(({ coord }) => (this.coreCoord ? this.sideOf(coord) : '')))].filter(Boolean);
      this.news(won ? '대습격을 막아 냈어!' : lost.length ? `${night}번째 밤: ${sides.join('·')} 건물 ${lost.length}개가 부서졌어` : `${night}번째 밤은 잘 막았어`);
    }
    for (const nest of this.nests) {
      if (!nest.born || nest.sizeTier !== 'small' || this.day - nest.born < OUTPOST.NEST_ELITE_DAYS) continue;
      const size = NEST_SIZE_CONFIGS.medium;
      Object.assign(nest, { sizeTier: 'medium', hp: size.maxHp, maxHp: size.maxHp, radius: size.radius });
      this.emitToast('전초기지 자리의 둥지가 커졌어요.');
    }
    if (n.cards.includes('mend')) this.mendWalls(lost);
    if (this.focusRank('defense') > 1) this.rebuildBase(lost);
    this.giveDawnGifts();
    if (raided || won) for (const p of this.surfaceCrew()) this.gainLevelXp(p, PLAYER_LEVEL.NIGHT);
    if (!raided && !won) return;
    // 카드는 첫 밤, 5의 배수 밤, 대습격 승리에만 준다. 모두 쓰러진 밤에는 없다.
    // '다음 밤' 카드(침묵·피의 신호)는 보상이 없는 새벽에도 여기서 끝난다. 피의 신호는 버티면 카드를 준다.
    const silenced = n.cards.includes('silence');
    const blood = n.cards.includes('blood');
    n.cards = n.cards.filter((id) => id !== 'silence' && id !== 'blood');
    if (!won && (n.wiped || (night !== 1 && night % 5 !== 0 && !blood))) {
      this.emitToast(`${night}번째 밤을 버텼어요!`);
      for (const listener of this.milestoneListeners) listener();
      return;
    }
    if (silenced) {
      this.emitToast(`${night}번째 밤을 버텼어요! 침묵의 대가로 이번 새벽에는 카드가 없어요.`);
      for (const listener of this.milestoneListeners) listener();
      return;
    }
    const picks = blood ? 2 : 1;
    const options = drawCards(n.cards, damaged ? 3 : 4, (i) => this.nestRand(i + 301, night), [], this.cardLuck(night), this.players.size < 2,
      won ? 'legend' : undefined);
    if (options.length) {
      n.dawn = { night, options, votes: {}, rerolled: false, clean: !damaged, kills: this.stats.enemiesKilled - n.killsAt, killsBy: Object.entries(n.tally ?? {}).sort((a, b) => b[1] - a[1]), lost: lost.length, picks, voteTimer: null };
      this.emitToast(`${night}번째 밤을 버텼어요! 보상 카드를 ${picks > 1 ? `${picks}장 ` : ''}고르세요.`);
    } else if (this.coreCoord) {
      this.dropBags.push({ id: this.nextEntityId++, x: this.coreCoord.x + 0.5, y: this.coreCoord.y + 1.5, layer: this.coreCoord.layer, items: [{ id: ItemId.RareIngot, count: 2 }] });
      this.emitToast(`${night}번째 밤을 버텼어요! 카드를 모두 모아서 티타늄 주괴 2개를 코어 앞에 뒀어요.`);
    }
    for (const listener of this.milestoneListeners) listener();
  }

  /** 방어 특화 2단계: 밤에 부서진 본진 건물을 절반의 체력으로 다시 세운다. 무너진 전초기지는 되살리지 않는다. */
  protected rebuildBase(lost: typeof this.nightLosses): void {
    const core = this.coreCoord;
    if (!core) return;
    const mine = lost.filter(({ coord, object }) => object !== TileObjectType.RocketPad && object !== TileObjectType.OutpostCore && coord.layer === core.layer && !this.outpostAt(coord)
      && Math.hypot(coord.x - core.x, coord.y - core.y) <= FOCUS_FX.REBUILD_RADIUS && this.world.getTile(coord).object === TileObjectType.None
      && ![...this.players.values()].some((p) => p.connected && tileEquals(p.currentTileCoord, coord)));
    if (!mine.length) return;
    this.restoreLosses(mine, FOCUS_FX.REBUILD_HP);
    this.emitToast(`방어 특화: 밤에 부서진 건물 ${mine.length}개를 다시 세웠어요. 체력은 절반이에요.`);
  }

  /** 새벽의 자가 수리: 벽을 다 채우고, 그 밤에 부서진 벽을 빈자리에 다시 세운다. */
  protected mendWalls(lost: ReadonlyArray<{ coord: TileCoord; object: TileObjectType }>): void {
    for (const entry of lost) {
      if (!WALLS.has(entry.object)) continue;
      const tile = this.world.getTile(entry.coord);
      const occupied = [...this.players.values()].some((p) => tileEquals(p.currentTileCoord, entry.coord));
      if (tile.object === TileObjectType.None && !occupied) this.world.setTile(entry.coord, createTileWithObject(tile.ground, tile.biome, entry.object));
    }
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!WALLS.has(newTile.object) || newTile.objectHp >= newTile.objectMaxHp) continue;
      const tile = this.world.getTile(coord);
      tile.objectHp = tile.objectMaxHp;
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }

  /** 새벽마다 물건을 주는 카드. only가 있으면 그 카드만 준다. */
  protected giveDawnGifts(only?: CardId): void {
    const gifts: ReadonlyArray<readonly [CardId, ItemId, number]> = [
      ['mines', ItemId.Arrow, CARD_FX.ARROWS_PER_PLAYER], ['decoy', ItemId.DecoyBeaconItem, CARD_FX.DECOYS_PER_PLAYER],
    ];
    for (const [card, item, count] of gifts) {
      if (only ? card !== only : !this.hasCard(card)) continue;
      for (const p of this.getConnectedPlayers()) {
        const left = p.inventory.addItem(item, count);
        if (left > 0) this.dropBags.push({ id: this.nextEntityId++, x: p.x, y: p.y, layer: p.layer, items: [{ id: item, count: left }] });
        this.emitToast(`${CARDS[card].name} 카드로 ${getItemDefinition(item).displayName} ${count}개를 받았어요.`, p.id);
      }
    }
  }

  public hasCard(id: CardId): boolean { return !!this.nights?.cards.includes(id); }

  /** 동서남북 가운데 포탑이 가장 많은 쪽. */
  protected busiestSide(): number {
    const sides = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
    const core = this.coreCoord!;
    const count = (side: number): number => [...this.turrets.values()]
      .filter((t) => Math.abs(angleDiff(Math.atan2(t.coord.y - core.y, t.coord.x - core.x), side)) <= Math.PI / 4).length;
    return sides.reduce((best, side) => (count(side) > count(best) ? side : best));
  }
  /** 동점일 때 정하는 사람. */
  public get captain(): string | null { return this.captainId ?? this.players.keys().next().value ?? null; }

  /** 새벽 카드에 투표한다. 접속한 모두가 고르면 바로 정해진다. */
  public voteCard(index: number, playerId = this.localPlayerId): void {
    const dawn = this.nights?.dawn;
    if (!dawn || !this.players.get(playerId)?.connected || !Number.isInteger(index) || !dawn.options[index]) return;
    dawn.votes[playerId] = index;
    dawn.voteTimer ??= NIGHT.VOTE_SECONDS;
    if (this.surfaceCrew().length && this.surfaceCrew().every((p) => dawn.votes[p.id] !== undefined)) this.settleCard();
  }

  /** 새벽마다 한 번, 모두의 카드를 다시 뽑는다. */
  public rerollCards(playerId = this.localPlayerId): void {
    const n = this.nights;
    const p = this.players.get(playerId);
    if (!n?.dawn || n.dawn.rerolled || !p?.connected) return;
    const old = n.dawn.options;
    n.dawn.options = drawCards(n.cards, old.length, (i) => this.nestRand(i + 501 + n.cards.length, n.dawn!.night), old, this.cardLuck(n.dawn.night), this.players.size < 2,
      old.every((id) => CARDS[id].rarity === 'legend') ? 'legend' : undefined);
    n.dawn.rerolled = true;
    n.dawn.votes = {};
    n.dawn.voteTimer = null;
    this.emitToast(`${p.name}님이 보상 카드를 다시 뽑았어요.`);
  }

  protected tickDawnVote(n: NightState, dt: number): void {
    const dawn = n.dawn;
    if (!dawn) return;
    // 나간 사람의 표는 세지 않는다.
    for (const id of Object.keys(dawn.votes)) if (!this.players.get(id)?.connected) delete dawn.votes[id];
    const connected = this.surfaceCrew();
    if (dawn.voteTimer !== null) dawn.voteTimer -= dt;
    const late = this.timeOfDay >= NIGHT.PICK_UNTIL;
    const all = connected.length > 0 && connected.every((p) => dawn.votes[p.id] !== undefined);
    if (late || all || (dawn.voteTimer !== null && dawn.voteTimer <= 0)) this.settleCard();
  }

  protected settleCard(): void {
    const n = this.nights;
    if (!n?.dawn) return;
    const id = n.dawn.options[tallyVotes(n.dawn.votes, this.captain) ?? 0]!;
    const dawn = n.dawn;
    const note = CARDS[id].once === 'now' ? this.playInstantCard(id, dawn.night) : this.gainCard(id);
    n.lastPick = { id, note };
    this.emitToast(`★ 보상 카드: ${CARDS[id].name}. ${note || CARDS[id].effect}`);
    // 피의 신호: 남은 카드에서 한 장 더 고른다.
    const rest = dawn.options.filter((other) => other !== id && !n.cards.includes(other));
    if ((dawn.picks ?? 1) > 1 && rest.length) Object.assign(dawn, { options: rest, picks: dawn.picks! - 1, votes: {}, voteTimer: null });
    else n.dawn = null;
    for (const listener of this.milestoneListeners) listener();
  }

  /** 카드를 갖고, 바로 일어나는 일을 처리한다. 알릴 말이 있으면 돌려준다. */
  protected gainCard(id: CardId): string {
    const n = this.nights!;
    n.cards.push(id);
    this.giveDawnGifts(id);
    if (id === 'overcharge') for (const turret of this.turrets.values()) this.power.setDemand(tileKey(turret.coord), this.turretWatts);
    if (id === 'oneleg' && this.coreCoord) {
      n.stance = this.busiestSide();
      return `${directionLabel(n.stance)} 포탑이 강해졌어요.`;
    }
    return '';
  }

  protected playInstantCard(id: CardId, night: number): string {
    const n = this.nights!;
    const pick = (salt: number, ok: (card: CardId) => boolean): CardId | undefined => {
      const pool = LASTING_CARDS.filter((card) => !n.cards.includes(card) && !isParkedCard(card) && ok(card) && !(this.players.size < 2 && CARDS[card].coop));
      return pool[Math.min(pool.length - 1, Math.floor(this.nestRand(salt, night) * pool.length))];
    };
    const gain = (cards: ReadonlyArray<CardId | undefined>): string =>
      cards.filter((card) => card !== undefined).map((card) => { this.gainCard(card); return CARDS[card].name; }).join(', ');
    if (id === 'allin') {
      const got = gain([pick(801, (card) => CARDS[card].rarity === 'legend')]);
      this.halveDefenses();
      return `${got} 획득! 코어와 벽의 체력이 절반이 됐어요.`;
    }
    const roll = this.nestRand(802, night);
    if (roll < 0.75) {
      const first = pick(803, (card) => CARDS[card].group !== '도박' && (roll >= 0.4 || CARDS[card].rarity !== 'common'));
      const second = roll < 0.4 ? undefined : pick(804, (card) => card !== first && CARDS[card].group !== '도박');
      const got = gain([first, second]);
      if (got) return `${got} 획득!`;
    }
    return '빈 그릇이었어요. 아무 일도 없었어요.';
  }

  protected halveDefenses(): void {
    if (this.coreState) this.coreState.hp = Math.max(1, Math.ceil(this.coreState.hp / 2));
    for (const { coord, newTile } of this.world.getModifiedTiles()) {
      if (!WALLS.has(newTile.object)) continue;
      const tile = this.world.getTile(coord);
      tile.objectHp = Math.max(1, Math.ceil(tile.objectHp / 2));
      this.world.setTile(coord, tile);
      this.emitTileDamaged({ coord, hp: tile.objectHp, maxHp: tile.objectMaxHp });
    }
  }

  /** 첫 밤 준비(예전 월드는 연습 습격)가 남아 있는지. */
  public get practicing(): boolean {
    return isFirstDay(this.guideFlags) || (this.guideFlags.has(PROLOGUE_START) && nextPrologueWave(this.guideFlags) !== null);
  }
}
