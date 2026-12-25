import { Sprite, type Container } from 'pixi.js';
import type { Stance } from '../three/cast';
import { TILE_PX } from './pixelSprites';

/** 내려앉기, 해치 열기, 걸어 나오기, 해치 닫기, 다시 떠나기(초). */
export const ARRIVAL = { DESCEND: 1.3, OPEN: 0.35, WALK: 0.7, CLOSE: 0.35, LEAVE: 1.3 } as const;
const OUT = ARRIVAL.DESCEND + ARRIVAL.OPEN + ARRIVAL.WALK;
export const ARRIVAL_TOTAL = OUT + ARRIVAL.CLOSE + ARRIVAL.LEAVE;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (p: number): number => p * p * (3 - 2 * p);
/** 화면 밖까지의 높이(px). */
const SKY = TILE_PX * 14;

export interface ArrivalPose {
  /** 땅에서 뜬 높이(px). */
  readonly lift: number;
  readonly hatch: number;
  /** 0이면 해치 안, 1이면 설 자리. */
  readonly walk: number;
  readonly alpha: number;
  /** 진짜 캐릭터 그림을 아직 숨기는지. */
  readonly riding: boolean;
}

export function arrivalPose(t: number): ArrivalPose {
  const down = clamp(t / ARRIVAL.DESCEND);
  const up = clamp((t - OUT - ARRIVAL.CLOSE) / ARRIVAL.LEAVE);
  return {
    lift: SKY * ((1 - down) ** 2 + up * up),
    hatch: clamp((t - ARRIVAL.DESCEND) / ARRIVAL.OPEN) * (1 - clamp((t - OUT) / ARRIVAL.CLOSE)),
    walk: clamp((t - ARRIVAL.DESCEND - ARRIVAL.OPEN) / ARRIVAL.WALK),
    alpha: clamp(t / 0.3) * (1 - clamp((up - 0.6) / 0.4)),
    riding: t < OUT,
  };
}

/** 3D 화면에 있는 배. 자리와 높이는 타일이다. */
interface Shuttle { place(x: number, y: number, lift: number): void; drop(): void }

/** 합류한 사람을 내려 주고 다시 떠나는 작은 수송선. */
export class ArrivalShip {
  private readonly walker = new Sprite();
  private readonly stance: Stance;
  private time = 0;

  /** `home`은 합류한 사람이 설 자리(px). 배는 한 칸 위에 내린다. */
  constructor(parent: Container, private readonly ship: Shuttle, private readonly home: { x: number; y: number }, dress: (walker: Sprite) => Stance) {
    this.walker.anchor.set(0.5, 0.88);
    this.stance = dress(this.walker); this.stance.heading = Math.PI / 2;
    this.walker.visible = false;
    parent.addChild(this.walker);
  }

  public get done(): boolean { return this.time >= ARRIVAL_TOTAL; }
  public get riding(): boolean { return arrivalPose(this.time).riding; }

  public destroy(): void {
    this.ship.drop();
    this.walker.destroy();
  }

  public update(dt: number): void {
    this.time += dt;
    const pose = arrivalPose(this.time), ground = this.home.y - TILE_PX * 1.4, step = smooth(pose.walk);
    this.ship.place(this.home.x / TILE_PX, ground / TILE_PX, (pose.lift + (pose.lift === 0 ? 0 : Math.sin(this.time * 22))) / TILE_PX * 1.6);
    this.walker.visible = pose.riding && pose.walk > 0;
    const y = ground + 10 + (this.home.y - ground - 10) * step;
    this.walker.position.set(this.home.x, y);
    Object.assign(this.stance, { time: this.time, walk: this.time * 11, moving: pose.walk < 1 ? 1 : 0 });
    this.walker.alpha = clamp(pose.walk * 4);
    this.walker.zIndex = y / TILE_PX * 100;
  }
}
