import { Graphics } from 'pixi.js';
import { CABIN, CARS, carAt } from '../../core';
import { TILE_PX } from './pixelSprites';
import type { Lamp } from '../three/lamps';

/** 순항 → 정전 → 추락 → 암전. */
export type FlightPhase = 'cruise' | 'alarm' | 'fall' | 'over';

/** 선체가 화면에서 가리는 자리(칸). 위로는 지붕의 높이만큼 더 가린다. */
const HULL = { left: CABIN.LEFT - 5, right: CABIN.RIGHT + 6, top: CABIN.y - CABIN.HALF_H - CABIN.ROOF - 2.1, bottom: CABIN.y + CABIN.HALF_H + CABIN.KEEL + 1 };
/** 칸마다의 등 색. */
const TONES: Record<(typeof CARS)[number]['id'], string> = { cargo: '#ffc88a', seats: '#ffdca8', galley: '#ffcf8a', gear: '#dfeaff', bridge: '#9fd4ff' };

/** 구조선의 불빛과 선체 밖. 내가 배 안에 있는 채로 전원이 꺼지고 떨어진다. 창밖은 `three/cabinView.ts`가 그린다. */
export class CabinFlight {
  public readonly view = new Graphics();
  public phase: FlightPhase = 'cruise';
  private age = 0;
  private time = 0;
  /** 조종간을 건드려 휘청하는 정도. */
  private sway = 0;
  private x = 0;
  /** 칸마다 불이 켜진 정도. 처음 들어서면 깜빡이며 켜진다. */
  private readonly lit = CARS.map(() => 0);

  public set(phase: FlightPhase): void { if (phase !== this.phase) { this.phase = phase; this.age = 0; } }
  public nudge(): void { this.sway = 1; }

  /** 배 안이 원래 밝기의 몇 배로 보이는지. 전원이 나갈 때는 몇 번 깜빡이다 꺼진다. */
  public get power(): number {
    if (this.phase === 'cruise') return 1 - (this.sway > 0.6 && Math.floor(this.time * 16) % 3 === 0 ? 0.35 : 0);
    return this.phase === 'alarm' && this.age < 0.9 && Math.floor(this.age * 14) % 3 !== 1 ? 0.8 : 0.16;
  }
  /** 창밖이 흐르는 빠르기(칸/초). */
  public get speed(): number { return this.phase === 'cruise' ? 1.1 + this.sway * 5 : this.phase === 'fall' ? 16 : 5; }

  /** 화면이 흔들리는 세기(px). */
  public get shake(): number {
    return this.phase === 'cruise' ? this.sway * 4 : this.phase === 'alarm' ? 1.6 + Math.max(0, 0.6 - this.age) * 14 : this.phase === 'fall' ? 4 + Math.min(1, this.age / 3) * 7 : 0;
  }

  public lamps(): Lamp[] {
    const power = this.power, y = CABIN.y + 0.5, out: Lamp[] = [], { x } = this;
    if (power > 0.5) CARS.forEach((car, k) => {
      const wide = (car.to - car.from + 1) / 2, mid = car.from + wide, on = this.lit[k]!, blink = on < 1 && on > 0.12 && Math.floor(on * 22) % 3 === 1 ? 0.25 : 1;
      if (Math.abs(mid - x) < 22) for (const side of [-0.5, 0.5]) out.push({ x: mid + side * wide, z: y, radius: 5.4, color: TONES[car.id], power: (0.12 + 0.68 * on * blink) * power, seed: k + side });
    });
    if (this.phase === 'cruise') return out;
    // 비상등이 돌며 둘레를 훑는다.
    const turn = this.time * 4.2;
    for (const [dx, off] of [[-4, 0], [4, 2]] as const) out.push({ x: x + dx + Math.cos(turn + off) * 2.6, z: y + Math.sin(turn + off) * 1.6, radius: 4.8, color: '#ff3020', power: 0.95, seed: off });
    // 창으로 불길의 빛이 새어 든다.
    if (this.phase === 'fall') for (const at of CABIN.WINDOWS) if (Math.abs(at - x) < 11) out.push({ x: at + 0.5, z: CABIN.y - 2.6, radius: 3.4, color: '#ff8a2c', power: 0.8, seed: at, fire: true });
    return out;
  }

  public update(dt: number, x: number): void {
    this.age += dt; this.time += dt; this.x = x; this.sway = Math.max(0, this.sway - dt * 0.9);
    const here = carAt(x);
    CARS.forEach((car, k) => { if (car === here) this.lit[k] = Math.min(1, this.lit[k]! + dt * 1.5); else if (this.lit[k]! > 0.45) this.lit[k] = Math.max(0.45, this.lit[k]! - dt * 0.8); });
    const g = this.view.clear(), falling = this.phase === 'fall', speed = this.phase === 'cruise' ? 3.5 : falling ? 34 : 11;
    const bar = (at: number, y: number, w: number, h: number, color: number, alpha: number): void => {
      if (at + w > HULL.left && at < HULL.right && y + h > HULL.top && y < HULL.bottom) return;
      g.rect(at * TILE_PX, y * TILE_PX, w * TILE_PX, h * TILE_PX).fill({ color, alpha });
    };
    // 떨어질수록 배 밖이 달아오른다.
    if (falling) for (const [y0, y1] of [[CABIN.y - 40, HULL.top], [HULL.bottom, CABIN.y + 40]] as const) g.rect((x - 40) * TILE_PX, y0 * TILE_PX, 80 * TILE_PX, (y1 - y0) * TILE_PX).fill({ color: 0xc8481c, alpha: Math.min(0.55, this.age * 0.2) });
    // 곁을 스쳐 가는 별과 불티. 떨어질 때는 아래에서 위로 솟는다.
    for (let k = 0; k < (falling ? 110 : 60); k++) {
      const a = (k * 0.618034) % 1, b = (k * 0.754877) % 1, near = 0.5 + ((k * 0.3819) % 1), run = this.time * speed * near;
      const wrap = (v: number, size: number): number => ((v % size) + size) % size;
      if (falling) bar(x - 26 + a * 52, CABIN.y + 20 - wrap(b * 40 + run, 40), 0.07, 0.6 + near * 1.5, k % 3 ? 0xffb050 : 0xfff0c0, 0.85);
      else bar(x + 26 - wrap(a * 52 + run + x, 52), CABIN.y - 20 + b * 40, 0.06 + speed * 0.035 * near, 0.06, 0xdcecff, 0.35 + near * 0.35);
    }
  }
}
