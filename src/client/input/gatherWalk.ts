/** 멀리 있는 채집물을 우클릭하면 걸어가서 채집 창을 연다. 규칙은 그대로이고 이동 입력만 대신 넣는다. */
import { TileObjectType, isObjectSolid, isTrunk, type GameSimulation, type PlayerInputState, type TileCoord } from '../../core';
import { isGatherable } from '../../core/simulation/gathering';

/** 이보다 먼 것은 걸어가지 않는다(칸). */
export const WALK_RANGE = 18;
/** 협동에서 서버 위치가 조금 늦어도 닿도록 손 길이보다 바짝 붙는다. */
const STOP_SHORT = 0.6;
const STUCK_SECONDS = 0.5;

type Step = { readonly x: number; readonly y: number };

/** 막힌 칸을 돌아 대상 곁까지 가는 길. 길이 없으면 null. */
export function pathToReach(sim: GameSimulation, target: TileCoord): Step[] | null {
  const p = sim.player, layer = p.layer, sx = Math.floor(p.x), sy = Math.floor(p.y);
  const open = (x: number, y: number): boolean => {
    const at = { x, y, layer };
    return sim.world.isInBounds(at) && (!sim.world.isSolid(at) || sim.world.getTile(at).object === TileObjectType.Gate);
  };
  // 나무는 밑동만 막으므로 모서리로 스쳐 지나갈 수 있다.
  const slim = (x: number, y: number): boolean => open(x, y) || isTrunk(sim.world.getTile({ x, y, layer }).object);
  const near = (x: number, y: number): boolean => Math.hypot(x - target.x, y - target.y) <= p.reach - STOP_SHORT;
  const size = WALK_RANGE * 2 + 9, half = size >> 1;
  const from = new Int32Array(size * size).fill(-1);
  const index = (x: number, y: number): number => (y - sy + half) * size + (x - sx + half);
  const queue = [index(sx, sy)];
  from[queue[0]!] = queue[0]!;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head]!, x = at % size - half + sx, y = Math.floor(at / size) - half + sy;
    if (near(x, y)) {
      const steps: Step[] = [];
      for (let i = at; i !== queue[0]; i = from[i]!) steps.push({ x: i % size - half + sx + 0.5, y: Math.floor(i / size) - half + sy + 0.5 });
      return steps.reverse();
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nx = x + dx, ny = y + dy;
      if (Math.abs(nx - sx) > half || Math.abs(ny - sy) > half || from[index(nx, ny)] !== -1 || !open(nx, ny)) continue;
      // 모서리에 걸리지 않게 대각선은 양옆이 트였을 때만 간다.
      if (dx && dy && !(slim(nx, y) && slim(x, ny))) continue;
      from[index(nx, ny)] = at;
      queue.push(index(nx, ny));
    }
  }
  return null;
}

export class GatherWalk {
  private target: (TileCoord & { readonly object: TileObjectType }) | null = null;
  private steps: Step[] = [];
  private hp = 0;
  private stuck = 0;
  private last: Step = { x: 0, y: 0 };

  /** 걸어가는 중인 대상. 화면이 테두리를 켜 둔다. */
  public get goal(): TileCoord | null { return this.target; }
  public cancel(): void { this.target = null; }

  /** 손이 닿지 않는 채집물이면 걷기 시작하고 true를 돌려준다. */
  public start(sim: GameSimulation, at: TileCoord): boolean {
    this.target = null;
    const p = sim.player;
    if (p.lifeState !== 'alive' || !sim.world.isInBounds(at)) return false;
    const object = sim.world.getTile(at).object;
    if (!isGatherable(object) || sim.isWithinReach(at) || Math.hypot(at.x + 0.5 - p.x, at.y + 0.5 - p.y) > WALK_RANGE) return false;
    const steps = pathToReach(sim, at);
    if (!steps) return false;
    this.target = { ...at, object };
    this.steps = steps;
    this.hp = p.hp;
    this.stuck = 0;
    this.last = { x: p.x, y: p.y };
    return true;
  }

  /** 걷는 동안의 입력. 직접 움직이거나 다른 것을 하면 그만둔다. */
  public apply(sim: GameSimulation, input: PlayerInputState, dt: number): PlayerInputState {
    const goal = this.target, p = sim.player;
    if (!goal) return input;
    if (input.moveX || input.moveY || input.primaryPressed || input.primaryHeld || input.dashPressed || input.skillPressed || input.interactPressed
        || p.lifeState !== 'alive' || p.hp < this.hp || p.layer !== goal.layer || sim.world.getTile(goal).object !== goal.object) {
      this.target = null;
      return input;
    }
    this.hp = p.hp;
    while (this.steps[0] && Math.hypot(this.steps[0].x - p.x, this.steps[0].y - p.y) < 0.15) this.steps.shift();
    const step = this.steps[0];
    if (!step) {
      this.target = null;
      return sim.isWithinReach(goal) ? { ...input, aimWorldX: goal.x + 0.5, aimWorldY: goal.y + 0.5, interactPressed: true } : input;
    }
    this.stuck = Math.hypot(p.x - this.last.x, p.y - this.last.y) < 0.01 ? this.stuck + dt : 0;
    this.last = { x: p.x, y: p.y };
    if (this.stuck > STUCK_SECONDS) { this.target = null; return input; }
    const dx = step.x - p.x, dy = step.y - p.y, length = Math.hypot(dx, dy);
    return { ...input, moveX: dx / length, moveY: dy / length, interactHeld: false };
  }
}

/** 상호작용 버튼·G 키처럼 가리키는 곳이 없을 때 고를 가장 가까운 채집물. 큰 바위산의 안쪽은 뺀다.
 *  가진 도구로 못 캐는 것은 다른 것이 없을 때만 고른다(착륙지 곁의 광맥이 늘 먼저 잡히지 않게). */
export function nearestGatherable(sim: GameSimulation, range: number, facing?: Step): Step | null {
  const p = sim.player, r = Math.ceil(range);
  const known = new Map<TileObjectType, boolean>();
  const can = (object: TileObjectType): boolean => { if (!known.has(object)) known.set(object, sim.canGather(object, p.id)); return known.get(object)!; };
  let best: Step | null = null, gap = Infinity;
  for (let y = Math.floor(p.y) - r; y <= Math.floor(p.y) + r; y++) for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
    const far = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
    if (far > range || far > gap || !standsOut(sim, x, y, p.layer)) continue;
    // 바라보는 쪽을 알면 등 뒤의 것은 멀게 친다.
    const turn = facing && far ? (1 - ((x + 0.5 - p.x) * facing.x + (y + 0.5 - p.y) * facing.y) / far) * 1.2 : 0;
    const d = can(sim.world.getTile({ x, y, layer: p.layer }).object) ? far + turn : far + turn + range;
    if (d > gap) continue;
    best = { x: x + 0.5, y: y + 0.5 }; gap = d;
  }
  return best;
}

/** 채집물이며 둘레가 절반 넘게 트였는지. 바위산 속까지 테두리를 두르지 않는다. */
export function standsOut(sim: GameSimulation, x: number, y: number, layer: number): boolean {
  const at = { x, y, layer };
  if (!sim.world.isInBounds(at) || !isGatherable(sim.world.getTile(at).object)) return false;
  let walls = 0;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const next = { x: x + dx, y: y + dy, layer };
    if (sim.world.isInBounds(next) && isObjectSolid(sim.world.getTile(next).object)) walls++;
  }
  return walls <= 2;
}
