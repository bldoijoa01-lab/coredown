import { Graphics } from 'pixi.js';
import { TRAINING } from '../../core';
import { TILE_PX } from './pixelSprites';
import type { Lamp } from '../three/lamps';

/** 순항 → 정전 → 추락 → 암전. */
export type FlightPhase = 'cruise' | 'alarm' | 'fall' | 'over';

const { CABIN } = TRAINING;
/** 객실이 화면에서 가리는 자리(칸). 위로는 벽의 높이만큼 더 가린다. */
const HULL = { left: -CABIN.HALF_W, right: CABIN.HALF_W + 1, top: CABIN.y - CABIN.HALF_H - 1.62, bottom: CABIN.y + CABIN.HALF_H + 1.05 };

/** 구조선 객실의 불빛과 창밖. 내가 객실 안에 있는 채로 전원이 꺼지고 떨어진다. */
export class CabinFlight {
  public readonly view = new Graphics();
  public phase: FlightPhase = 'cruise';
  private age = 0;
  private time = 0;

  public set(phase: FlightPhase): void { if (phase !== this.phase) { this.phase = phase; this.age = 0; } }

  /** 객실이 원래 밝기의 몇 배로 보이는지. 전원이 나갈 때는 몇 번 깜빡이다 꺼진다. */
  public get power(): number {
    if (this.phase === 'cruise') return 1;
    return this.phase === 'alarm' && this.age < 0.9 && Math.floor(this.age * 14) % 3 !== 1 ? 0.8 : 0.16;
  }

  /** 화면이 흔들리는 세기(px). */
  public get shake(): number {
    return this.phase === 'cruise' ? 0 : this.phase === 'alarm' ? 1.6 + Math.max(0, 0.6 - this.age) * 14 : this.phase === 'fall' ? 4 + Math.min(1, this.age / 3) * 7 : 0;
  }

  public lamps(): Lamp[] {
    const lit = this.power, y = CABIN.y, out: Lamp[] = [];
    if (lit > 0.5) for (const x of [-4.5, 0.5, 5.5]) out.push({ x, z: y + 0.5, radius: 5, color: '#ffdca8', power: 0.6 * lit, seed: x });
    if (this.phase === 'cruise') return out;
    // 비상등이 돌며 객실을 훑는다.
    const turn = this.time * 4.2;
    for (const [x, off] of [[-3.5, 0], [4.5, 2]] as const) out.push({ x: x + Math.cos(turn + off) * 2.6, z: y + 0.5 + Math.sin(turn + off) * 1.6, radius: 4.6, color: '#ff3020', power: 0.95, seed: off });
    if (this.phase === 'fall') for (const x of [-7.5, 8.5]) out.push({ x, z: y, radius: 6, color: '#ff8a2c', power: 1, seed: x, fire: true });
    return out;
  }

  public update(dt: number): void {
    this.age += dt; this.time += dt;
    const g = this.view.clear(), falling = this.phase === 'fall', speed = this.phase === 'cruise' ? 3.5 : falling ? 34 : 11;
    const bar = (x: number, y: number, w: number, h: number, color: number, alpha: number): void => {
      if (x + w > HULL.left && x < HULL.right && y + h > HULL.top && y < HULL.bottom) return;
      g.rect(x * TILE_PX, y * TILE_PX, w * TILE_PX, h * TILE_PX).fill({ color, alpha });
    };
    // 떨어질수록 창밖이 달아오른다.
    if (falling) {
      const heat = Math.min(0.55, this.age * 0.2);
      for (const [x0, y0, x1, y1] of [[-40, -40, 40, HULL.top], [-40, HULL.bottom, 40, 40 + CABIN.y], [-40, HULL.top, HULL.left, HULL.bottom], [HULL.right, HULL.top, 40, HULL.bottom]] as const) {
        const top = y0 === -40 ? CABIN.y - 40 : y0;
        g.rect(x0 * TILE_PX, top * TILE_PX, (x1 - x0) * TILE_PX, (y1 - top) * TILE_PX).fill({ color: 0xc8481c, alpha: heat });
      }
    }
    // 곁을 스쳐 가는 별과 불티. 떨어질 때는 아래에서 위로 솟는다.
    for (let k = 0; k < (falling ? 110 : 46); k++) {
      const a = (k * 0.618034) % 1, b = (k * 0.754877) % 1, near = 0.5 + ((k * 0.3819) % 1);
      const run = this.time * speed * near;
      if (falling) bar(-26 + a * 52, CABIN.y + 20 - ((b * 40 + run) % 40), 0.07, 0.6 + near * 1.5, k % 3 ? 0xffb050 : 0xfff0c0, 0.85);
      else bar(26 - ((a * 52 + run) % 52), CABIN.y - 20 + b * 40, 0.06 + speed * 0.035 * near, 0.06, 0xdcecff, 0.35 + near * 0.35);
    }
  }
}
