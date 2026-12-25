import * as THREE from 'three';
import { LAMP_DOTS, LAMP_SPAN, shared } from './shade';

/** 땅을 밝히는 불빛 하나. 자리와 반지름은 타일. */
export interface Lamp { readonly x: number; readonly z: number; readonly radius: number; readonly color: string; readonly power: number; readonly seed: number; /** 불꽃처럼 일렁이는지. 전등과 코어는 잔잔하다. */ readonly fire?: boolean }

const pools = new Map<string, HTMLCanvasElement>();
/** 가운데가 밝고 가장자리로 풀어지는 빛 한 덩이. 색마다 한 번만 그린다. */
function pool(color: string): HTMLCanvasElement {
  let canvas = pools.get(color);
  if (canvas) return canvas;
  canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!, light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, alpha] of [[0, 1], [0.25, 0.72], [0.5, 0.36], [0.75, 0.11], [1, 0]] as const) light.addColorStop(at, `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`);
  ctx.fillStyle = light; ctx.fillRect(0, 0, 64, 64);
  pools.set(color, canvas);
  return canvas;
}

/** 지금 얼마나 밝은지. 불꽃은 빠르고 고르지 않게 흔들리고, 전등은 천천히 숨 쉰다. */
export function pulse({ seed, fire }: Pick<Lamp, 'seed' | 'fire'>, time: number): number {
  return fire ? 0.92 + Math.sin(time * 7.8 + seed) * 0.045 + Math.sin(time * 13.3 + seed * 2.7) * 0.035 + Math.sin(time * 23.1 + seed * 0.3) * 0.02 : 0.97 + Math.sin(time * 1.7 + seed) * 0.03;
}

/** 화면 둘레의 불빛을 위에서 본 그림 한 장에 모은다. */
export class LampMap {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  constructor() {
    this.canvas.width = this.canvas.height = LAMP_DOTS;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.generateMipmaps = false; this.texture.minFilter = THREE.LinearFilter; this.texture.flipY = false;
    shared.uLamps.value = this.texture;
  }
  public draw(x: number, z: number, time: number, lamps: Iterable<Lamp>): void {
    const { ctx } = this, unit = LAMP_DOTS / LAMP_SPAN, cx = Math.round(x), cz = Math.round(z);
    shared.uLampAt.value.set(cx, cz);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, LAMP_DOTS, LAMP_DOTS);
    ctx.globalCompositeOperation = 'lighter';
    for (const lamp of lamps) {
      if (Math.abs(lamp.x - cx) > LAMP_SPAN / 2 || Math.abs(lamp.z - cz) > LAMP_SPAN / 2) continue;
      const beat = pulse(lamp, time), r = lamp.radius * unit * beat;
      ctx.globalAlpha = Math.min(1, lamp.power * beat);
      ctx.drawImage(pool(lamp.color), (lamp.x - cx + LAMP_SPAN / 2) * unit - r, (lamp.z - cz + LAMP_SPAN / 2) * unit - r, r * 2, r * 2);
    }
    this.texture.needsUpdate = true;
  }
}
