/** 플레이테스트 기록: 시뮬레이션 상태를 관찰만 해서 습격·쓰러짐·첫 성과를 남긴다. */
import { GamePhase, type GameSimulation } from '../simulation/gameSimulation';

export type Milestone = 'first_power' | 'first_turret_shot' | 'first_nest_found';

export type PlayEvent =
  | { readonly type: 'milestone'; readonly at: number; readonly id: Milestone }
  | { readonly type: 'raid_start'; readonly at: number; readonly practice: boolean; readonly enemies: number; readonly night: boolean }
  | {
      readonly type: 'raid_end';
      readonly at: number;
      readonly practice: boolean;
      readonly seconds: number;
      readonly downs: number;
      readonly ammoUsed: number;
      readonly coreDamage: number;
    }
  | { readonly type: 'down'; readonly at: number; readonly player: string; readonly x: number; readonly y: number; readonly inRaid: boolean }
  | { readonly type: 'game_over'; readonly at: number };

export interface PlayLog {
  playSeconds: number;
  events: PlayEvent[];
}

export const MILESTONE_MESSAGES: Record<Milestone, string> = {
  first_power: '작은 승리! 첫 발전 설비가 전기를 만들기 시작했어요.',
  first_turret_shot: '작은 승리! 첫 포탑이 불을 뿜었어요.',
  first_nest_found: '작은 승리! 첫 외계 둥지를 찾아냈어요.',
};

const MAX_EVENTS = 500;

interface Raid {
  startedAt: number;
  practice: boolean;
  downs: number;
  ammoUsed: number;
  coreHp: number;
  coreDamage: number;
}

export class PlaytestRecorder {
  private raid: Raid | null = null;
  private primed = false;
  private wasGameOver = false;
  private readonly lifeStates = new Map<string, string>();
  private readonly turretAmmo = new Map<string, number>();
  private readonly reached = new Set<Milestone>();
  public readonly log: PlayLog;

  public constructor(saved?: PlayLog) {
    this.log = saved ? { playSeconds: saved.playSeconds, events: [...saved.events] } : { playSeconds: 0, events: [] };
    for (const e of this.log.events) if (e.type === 'milestone') this.reached.add(e.id);
  }

  /** 새로 기록한 이벤트를 돌려준다. 첫 호출은 기준값만 잡는다(불러온 월드의 옛 성과는 제외). */
  public observe(sim: GameSimulation, dt: number): PlayEvent[] {
    const added: PlayEvent[] = [];
    this.log.playSeconds += Math.max(0, dt);
    const at = Math.round(this.log.playSeconds);
    const push = (e: PlayEvent): void => {
      added.push(e);
      this.log.events.push(e);
      if (this.log.events.length > MAX_EVENTS) this.log.events.shift();
    };

    let ammoSpent = 0;
    for (const [key, turret] of sim.turrets) {
      const before = this.turretAmmo.get(key);
      if (before !== undefined && turret.ammo < before) ammoSpent += before - turret.ammo;
      this.turretAmmo.set(key, turret.ammo);
    }

    const raiders = sim.enemies.filter((e) => !e.isNestGuard && !e.nightRoamer);
    const coreHp = sim.coreState?.hp ?? 0;
    if (raiders.length > 0 && !this.raid) {
      const practice = raiders.every((e) => e.practice);
      this.raid = { startedAt: this.log.playSeconds, practice, downs: 0, ammoUsed: 0, coreHp, coreDamage: 0 };
      push({ type: 'raid_start', at, practice, enemies: raiders.length, night: sim.isNight() });
    }
    if (this.raid) {
      if (raiders.some((e) => !e.practice)) this.raid.practice = false;
      this.raid.ammoUsed += ammoSpent;
      this.raid.coreDamage += Math.max(0, this.raid.coreHp - coreHp);
      this.raid.coreHp = coreHp;
    }

    for (const p of sim.getConnectedPlayers()) {
      const before = this.lifeStates.get(p.id);
      this.lifeStates.set(p.id, p.lifeState);
      if (before === 'alive' && p.lifeState !== 'alive') {
        if (this.raid) this.raid.downs += 1;
        push({ type: 'down', at, player: p.name, x: Math.floor(p.x), y: Math.floor(p.y), inRaid: !!this.raid });
      }
    }

    if (this.raid && raiders.length === 0) {
      const r = this.raid;
      this.raid = null;
      push({
        type: 'raid_end',
        at,
        practice: r.practice,
        seconds: Math.round(this.log.playSeconds - r.startedAt),
        downs: r.downs,
        ammoUsed: r.ammoUsed,
        coreDamage: Math.round(r.coreDamage),
      });
    }

    const gameOver = sim.phase === GamePhase.GameOver;
    if (gameOver && !this.wasGameOver && this.primed) push({ type: 'game_over', at });
    this.wasGameOver = gameOver;

    const done: Record<Milestone, boolean> = {
      first_power: [...sim.power.nodes.values()].some((n) => n.kind !== 'core' && n.supplyWatts > 0),
      first_turret_shot: ammoSpent > 0,
      first_nest_found: sim.nests.some((n) => n.discovered),
    };
    for (const id of Object.keys(done) as Milestone[]) {
      if (!done[id] || this.reached.has(id)) continue;
      this.reached.add(id);
      if (this.primed) push({ type: 'milestone', at, id });
    }
    this.primed = true;
    return added;
  }
}
