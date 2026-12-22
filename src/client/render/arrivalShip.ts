import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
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

/** 합류한 사람을 내려 주고 다시 떠나는 작은 수송선. */
export class ArrivalShip {
  private readonly shadow = new Graphics();
  private readonly ship = new Graphics();
  private readonly walker = new Sprite();
  private time = 0;

  /** `home`은 합류한 사람이 설 자리(px). 배는 한 칸 위에 내린다. */
  constructor(parent: Container, private readonly home: { x: number; y: number }, pilot: Texture) {
    this.walker.anchor.set(0.5, 0.88);
    this.walker.texture = pilot;
    this.walker.visible = false;
    parent.addChild(this.shadow, this.ship, this.walker);
  }

  public get done(): boolean { return this.time >= ARRIVAL_TOTAL; }
  public get riding(): boolean { return arrivalPose(this.time).riding; }

  public destroy(): void {
    this.shadow.destroy();
    this.ship.destroy();
    this.walker.destroy();
  }

  public update(dt: number): void {
    this.time += dt;
    const pose = arrivalPose(this.time);
    const x = this.home.x;
    const ground = this.home.y - TILE_PX;
    const near = 1 - clamp(pose.lift / SKY);

    this.shadow.clear();
    this.shadow.ellipse(x, ground, 14 + near * 18, 4 + near * 7).fill({ color: '#04100d', alpha: 0.45 * near * pose.alpha });
    this.shadow.zIndex = 0;

    const g = this.ship;
    g.clear();
    g.x = x;
    g.y = ground - pose.lift + (pose.lift === 0 ? 0 : Math.sin(this.time * 22));
    g.alpha = pose.alpha;
    // 땅에 있을 때는 걸어 나온 캐릭터가 앞에 보이고, 날 때는 모든 것 위에 그린다.
    g.zIndex = pose.lift > TILE_PX ? 1_000_000 : ground / TILE_PX * 100;
    if (pose.lift > 0) {
      for (const side of [-17, 17]) {
        const flick = 8 + ((this.time * 37 + side) % 5);
        g.rect(side - 4, -4, 8, flick).fill({ color: '#ff9a3a', alpha: 0.9 });
        g.rect(side - 2, -4, 4, flick * 0.6).fill({ color: '#fff1b8' });
      }
    }
    g.rect(-22, -5, 10, 5).fill('#152b35').rect(12, -5, 10, 5).fill('#152b35');
    g.rect(-26, -20, 52, 16).fill('#789896').rect(-18, -30, 36, 10).fill('#789896');
    g.rect(-18, -30, 36, 3).fill('#b5c5ad').rect(-26, -20, 8, 3).fill('#b5c5ad').rect(18, -20, 8, 3).fill('#b5c5ad');
    g.rect(-10, -27, 20, 5).fill('#8fe6ff').rect(-26, -10, 52, 3).fill('#e08347').rect(-26, -5, 52, 2).fill('#2b4a53');
    g.rect(-8, -19, 16, 16).fill('#06121a');
    g.rect(-6, -17, 12, 14).fill({ color: '#ffc271', alpha: 0.9 * pose.hatch });
    g.rect(-6, -17, 12, 14 * (1 - pose.hatch)).fill('#3c5560');

    this.walker.visible = pose.riding && pose.walk > 0;
    const step = smooth(pose.walk);
    this.walker.x = x;
    this.walker.y = ground - 3 + (this.home.y - ground + 3) * step - Math.abs(Math.sin(pose.walk * 12)) * 2;
    this.walker.alpha = clamp(pose.walk * 4);
    this.walker.zIndex = this.walker.y / TILE_PX * 100 + 1;
  }
}
