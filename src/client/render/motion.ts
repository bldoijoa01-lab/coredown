import type { Container, Sprite } from 'pixi.js';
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

export interface Pose { x: number; y: number; sx: number; sy: number; rot: number }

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

const GAIT: Record<EnemyKind, { step: number; hop: number; sway: number; squash: number }> = {
  charger: { step: 11, hop: 2.2, sway: 0.05, squash: 0.09 },
  attracted: { step: 9, hop: 1.6, sway: 0.08, squash: 0.07 },
  burrower: { step: 9, hop: 1, sway: 0.06, squash: 0.08 },
  flyer: { step: 0, hop: 0, sway: 0, squash: 0 },
  tank: { step: 5, hop: 0.8, sway: 0.055, squash: 0.03 },
  spore: { step: 5, hop: 0.8, sway: 0.07, squash: 0.07 },
  grazer: { step: 7, hop: 1.2, sway: 0.04, squash: 0.05 },
  beast: { step: 11, hop: 2, sway: 0.05, squash: 0.08 },
  rockback: { step: 5, hop: 0.8, sway: 0.05, squash: 0.03 },
  spitter: { step: 10, hop: 1.4, sway: 0.07, squash: 0.06 },
  cavebear: { step: 5.5, hop: 1, sway: 0.06, squash: 0.05 },
  frosthorn: { step: 6.5, hop: 1.4, sway: 0.05, squash: 0.05 },
  magmaw: { step: 5, hop: 1.6, sway: 0.05, squash: 0.08 },
  firemane: { step: 13, hop: 2.2, sway: 0.05, squash: 0.09 },
};

/** 걷기·달려들기·맞기를 합친 자세. 가만히 있으면 숨만 쉰다. */
export function enemyPose(kind: EnemyKind, id: number, time: number, facing: number, m: EnemyMotion): Pose {
  const gait = GAIT[kind];
  const moving = clamp01(m.speed / 0.8);
  const phase = time * gait.step + id * 1.7;
  const hop = Math.abs(Math.sin(phase)) * moving;
  const breath = Math.sin(time * 2.8 + id) * 0.025 * (1 - moving);
  const pose: Pose = {
    x: 0, y: -hop * gait.hop,
    sx: 1 - (hop - 0.5 * moving) * gait.squash - breath,
    sy: 1 + (hop - 0.5 * moving) * gait.squash + breath,
    rot: Math.sin(phase) * gait.sway * moving,
  };
  if (kind === 'flyer') pose.rot = Math.max(-0.3, Math.min(0.3, m.velX * 0.09));
  if (m.lunge > 0) {
    // 앞으로 튀어나갔다가 돌아온다.
    const reach = Math.sin(Math.PI * clamp01(m.lunge / LUNGE_SEC));
    pose.x += facing * reach * 5;
    pose.rot += facing * reach * 0.22;
    pose.sx += reach * 0.14;
    pose.sy -= reach * 0.1;
  }
  if (m.hit > 0) {
    const k = clamp01(m.hit / HIT_SEC);
    pose.x -= facing * k * 2.6;
    pose.sx += k * 0.2;
    pose.sy -= k * 0.2;
  }
  if (m.age < POP_SEC) {
    const pop = popScale(m.age);
    pose.sx *= pop.x;
    pose.sy *= pop.y;
  }
  return pose;
}

const ROLL_SEC = 0.26;
const ROLL_HEIGHT = 7;

/** 구르기·쓰러짐·숨쉬기. 캐릭터마다 하나씩 둔다. */
export class PlayerMotion {
  private roll = 1;
  private spin = 1;
  private wasDashing = false;
  private fall = 0;
  private lastX = 0;

  public get rolling(): boolean { return this.roll < 1; }

  /** 자리와 좌우 방향을 정한 다음에 부른다. */
  public apply(sprite: Sprite, p: PlayerState, time: number, walk: number, dt: number): void {
    if (p.isDashing && !this.wasDashing) {
      this.roll = 0;
      const moved = sprite.x - this.lastX;
      this.spin = (Math.abs(moved) > 0.05 ? moved : Math.cos(p.aimAngleRad)) < 0 ? -1 : 1;
    }
    this.wasDashing = p.isDashing;
    this.lastX = sprite.x;
    this.roll = Math.min(1, this.roll + dt / ROLL_SEC);
    const down = p.lifeState === 'downed';
    this.fall = clamp01(this.fall + (down ? dt / 0.28 : -dt / 0.18));
    if (down) this.roll = 1;

    let sx = 1, sy = 1;
    if (p.isMoving) sy = 0.97 + 0.06 * Math.abs(Math.sin(walk));
    else if (!down) sy = 1 + Math.sin(time * 2.6) * 0.022;
    if (p.hurtFlashTimer > 0) { sx = 1.1; sy = 0.9; }
    sprite.rotation = Math.PI * 0.45 * easeOutBack(this.fall) * (this.fall > 0 ? 1 : 0);
    if (this.rolling) {
      const angle = this.spin * Math.PI * 2 * easeOutCubic(this.roll);
      sprite.rotation = angle;
      sprite.x -= Math.sin(angle) * ROLL_HEIGHT;
      sprite.y += Math.cos(angle) * ROLL_HEIGHT - ROLL_HEIGHT + 1.5;
      sx = 1.04; sy = 0.86;
    }
    sprite.scale.set(Math.sign(sprite.scale.x) * sx, sy);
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
