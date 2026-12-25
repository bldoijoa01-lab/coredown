import type { Container } from 'pixi.js';
import type { EnemyKind } from '../../core/simulation/entities';
import type { PlayerState } from '../../core/simulation/playerState';

/** 캐릭터·적·물건의 움직임. 그림의 크기와 기울기만 바꾸고 게임 규칙은 건드리지 않는다. */

export const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
export const easeOutBack = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));

/** 두 각도 사이를 가까운 쪽으로 돌린다. */
export function turnToward(from: number, to: number, amount: number): number {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + gap * clamp01(amount);
}

export const POP_SEC = 0.3;

/** 새로 놓인 물건이 납작하게 나와 통통 튀며 자리 잡는다. */
export function popScale(age: number): { x: number; y: number } {
  if (age >= POP_SEC) return { x: 1, y: 1 };
  const t = clamp01(age / POP_SEC);
  const grow = easeOutBack(t);
  return { x: 0.75 + 0.25 * grow + (1 - t) * 0.2 * Math.sin(t * Math.PI), y: 0.25 + 0.75 * grow };
}

export const LUNGE_SEC = 0.24;
export const HIT_SEC = 0.16;

export interface EnemyMotion {
  /** 화면에서 움직이는 빠르기(칸/초). */
  speed: number;
  velX: number;
  lunge: number;
  hit: number;
  age: number;
  lastAttack: number;
}

/** 종류마다의 걸음 박자. */
export const GAIT: Record<EnemyKind, number> = { charger: 13, attracted: 9, burrower: 11, flyer: 0, tank: 6, spore: 8, grazer: 9, beast: 12, rockback: 7, spitter: 12, cavebear: 7, frosthorn: 8, magmaw: 7, firemane: 13 };

const ROLL_SEC = 0.32;

/** 구르기와 쓰러짐의 진행. 캐릭터마다 하나씩 둔다. */
export class PlayerMotion {
  private wasDashing = false;
  private fall = 0;
  /** 구르기가 얼마나 나아갔는지(1이면 끝). */
  public rollAt = 1;

  public get rolling(): boolean { return this.rollAt < 1; }
  /** 쓰러진 정도(0~1). */
  public get fallen(): number { return this.fall > 0 ? easeOutBack(this.fall) : 0; }

  public update(p: PlayerState, dt: number): void {
    if (p.isDashing && !this.wasDashing) this.rollAt = 0;
    this.wasDashing = p.isDashing;
    this.rollAt = Math.min(1, this.rollAt + dt / ROLL_SEC);
    const down = p.lifeState === 'downed';
    this.fall = clamp01(this.fall + (down ? dt / 0.28 : -dt / 0.18));
    if (down) this.rollAt = 1;
  }
}

interface Clip { node: Container; age: number; life: number; step: (t: number, dt: number) => void }

/** 잠깐 나왔다 사라지는 그림. 끝나면 스스로 지운다. */
export class Clips {
  private readonly clips: Clip[] = [];

  /** step의 t는 0에서 1까지 간다. */
  public play(node: Container, life: number, step: (t: number, dt: number) => void): void {
    step(0, 0);
    this.clips.push({ node, age: 0, life, step });
  }

  public update(dt: number): void {
    for (let i = this.clips.length - 1; i >= 0; i--) {
      const c = this.clips[i]!;
      c.age += dt;
      if (c.age >= c.life) { c.node.destroy(); this.clips.splice(i, 1); } else c.step(c.age / c.life, dt);
    }
  }

  public clear(): void {
    for (const c of this.clips) c.node.destroy();
    this.clips.length = 0;
  }
}
