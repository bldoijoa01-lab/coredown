import { TileObjectType, type GameSimulation } from '../../core';

/** 둘레에 흩어진 조각: 종류와 내가 쓰러진 자리에서의 거리(칸). */
const DEBRIS = [
  ['wreck-burn', 2.2, -0.5], ['wreck-seat', -1.7, 0.6], ['wreck-panel', -3, -0.7], ['wreck-bag', 1.35, 1.15],
  ['wreck-burn', -4.1, 1.7], ['wreck-panel', 4, 1.5], ['wreck-bag', -2.4, 2.4], ['wreck-seat', 5.4, -0.4], ['wreck-burn', 1.2, 3.6],
] as const;
/** 쓰러진 채로 있다가 몸을 일으키는 데 걸리는 시간(초). */
const STAND_SEC = 3.4;
/** 눈을 뜨고도 잠깐 더 누워 둘레를 본다(초). */
const DAZE_SEC = 2.9;
/** 이만큼(칸) 멀어지면 조각을 치운다. */
const LEFT_BEHIND = 30;
const smooth = (t: number): number => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** 추락한 직후. 불타는 조각 사이에 쓰러져 있다가 천천히 일어난다. 보여 주기만 하고 규칙은 모른다. */
export class Aftermath {
  private at: { x: number; y: number } | null = null;
  private lying = false;
  /** 아직 땅에 닿지 않았다. */
  private falling = false;
  /** 장면이 흐르는 중이라 조작할 수 없다. */
  private playing = false;
  private age = 0;
  private near = 0;
  private last = 0;

  /** 땅으로 옮겨지는 순간. 그 자리에 쓰러진 채로 시작한다. */
  public begin(): void { this.at = null; this.lying = this.falling = this.playing = true; this.age = 0; this.near = 1; }
  /** `quick`이면 장면이 끝났거나 건너뛴 것이다. */
  public rise(quick = false): void { if (this.lying) { this.lying = false; this.age = -DAZE_SEC; } if (quick) this.settle(); }
  /** 장면이 끝났다. 아직 누워 있으면 바로 일어난다. */
  private settle(): void { this.playing = false; this.age = Math.max(this.age, STAND_SEC * 0.62); }
  public reset(): void { this.at = null; this.lying = this.falling = this.playing = false; this.age = STAND_SEC; this.near = 0; }

  /** 0이면 서 있고 1이면 누워 있다. 한 번에 일어나지 않고 웅크린 채로 숨을 고른다. */
  public get down(): number {
    if (this.lying) return 1;
    const t = this.age / STAND_SEC;
    return t < 0.45 ? 1 - 0.45 * smooth(t / 0.45) : t < 0.62 ? 0.55 : 0.55 * (1 - smooth((t - 0.62) / 0.38));
  }
  /** 장면 중이거나 몸을 가누지 못해 아무것도 겨누지 않는다. */
  public get dazed(): boolean { return this.playing || this.down > 0.3; }
  /** 얼굴이 보일 만큼 다가가 있다가, 일어난 뒤 천천히 물러난다. */
  public get closeUp(): number { return 1 + this.near * 0.95; }

  /** 함께 떨어진 사람도 나란히 쓰러져 있다. */
  public with(sim: GameSimulation, id: string): boolean {
    const p = sim.players.get(id);
    return this.down > 0 && !!this.at && !!p && p.layer === 0 && sim.lessonOf(id) === 'spear' && Math.hypot(p.x - this.at.x, p.y - this.at.y) < 5;
  }

  /** 느린 기기에서도 나레이션과 맞게 실제 시간(`now`, ms)으로 흐른다. */
  public update(sim: GameSimulation, now = performance.now()): void {
    const { player } = sim, dt = Math.min(0.5, (now - this.last) / 1000);
    this.last = now;
    if (player.layer > 0) { if (this.at) this.reset(); return; }
    if (this.falling) { this.falling = false; this.at = { x: player.x, y: player.y }; }
    if (this.at && (player.layer !== 0 || Math.hypot(player.x - this.at.x, player.y - this.at.y) > LEFT_BEHIND)) this.at = null;
    // 걸으려고 하면 바로 일어난다.
    this.age += dt * (player.isMoving ? 5 : 1);
    if (!this.lying && this.age > STAND_SEC * 0.45) this.near += -this.near * Math.min(1, dt * 0.75);
    if (this.near < 0.002) this.near = 0;
  }

  /** 땅에 놓을 조각들. 나무나 건물이 있는 칸에는 놓지 않는다. */
  public debris(sim: GameSimulation): { id: string; kind: string; x: number; y: number }[] {
    const { at } = this;
    if (!at) return [];
    return DEBRIS.flatMap(([kind, dx, dy], k) => {
      const x = at.x + dx, y = at.y + dy, tile = { x: Math.floor(x), y: Math.floor(y), layer: 0 };
      return sim.world.isSolid(tile) || sim.world.getTile(tile).object !== TileObjectType.None ? [] : [{ id: `wreck${k}`, kind, x, y }];
    });
  }
}
