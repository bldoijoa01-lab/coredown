import * as THREE from 'three';
import type { Lamp } from './lamps';
import { SHADE_DOTS, SHADE_SPAN, shared } from './shade';

/** 땅에 닿은 자리의 그늘. 자리와 크기는 타일, `tall`은 해 반대쪽으로 늘일 때 쓰는 높이다. */
export interface Spot { readonly x: number; readonly z: number; readonly w: number; readonly d: number; readonly dark: number; readonly tall: number; /** 건물처럼 네모난 것. */ readonly square?: boolean }

const UNIT = SHADE_DOTS / SHADE_SPAN;

/** 가운데가 짙고 가장자리로 풀어지는 그늘 한 장. */
function stamp(square: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 48;
  const ctx = canvas.getContext('2d')!, image = ctx.createImageData(48, 48);
  for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
    const i = Math.abs(x - 23.5) / 24, j = Math.abs(y - 23.5) / 24, k = Math.max(0, 1 - (square ? Math.max(i, j, Math.hypot(Math.max(0, i - 0.6), Math.max(0, j - 0.6)) + 0.6) : Math.hypot(i, j))), t = Math.min(1, k / (square ? 0.3 : 0.6));
    image.data.set([255, 255, 255, t * t * (3 - 2 * t) * 255], (y * 48 + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * 물건과 몸이 땅에 닿은 자리를 어둡게 하는 그림 한 장. 햇빛 그림자가 없는 지하와 낮은 품질에서도 떠 보이지 않게 한다.
 * 움직이지 않는 것은 따로 그려 두고, 바뀌었을 때만 다시 그린다.
 */
export class ContactMap {
  private readonly canvas = document.createElement('canvas');
  private readonly still = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly rest: CanvasRenderingContext2D;
  private readonly texture: THREE.CanvasTexture;
  private readonly round = stamp(false);
  private readonly box = stamp(true);
  private key = '';
  constructor() {
    this.canvas.width = this.canvas.height = this.still.width = this.still.height = SHADE_DOTS;
    this.ctx = this.canvas.getContext('2d')!; this.rest = this.still.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.generateMipmaps = false; this.texture.minFilter = THREE.LinearFilter; this.texture.flipY = false;
    shared.uShades.value = this.texture;
  }

  private put(ctx: CanvasRenderingContext2D, s: Spot, cx: number, cz: number, away: number, cast: number): void {
    const x = s.x - cx + SHADE_SPAN / 2, z = s.z - cz + SHADE_SPAN / 2, unit = UNIT;
    if (x < -4 || z < -4 || x > SHADE_SPAN + 4 || z > SHADE_SPAN + 4) return;
    ctx.globalAlpha = s.dark;
    ctx.drawImage(s.square ? this.box : this.round, (x - s.w / 2) * unit, (z - s.d / 2) * unit, s.w * unit, s.d * unit);
    const long = s.tall * cast;
    if (long < 0.1) return;
    // 햇빛 그림자를 끈 품질에서는 해 반대쪽으로 늘인 그늘이 대신한다.
    const wide = Math.min(s.w, s.d) * 0.8;
    ctx.save(); ctx.translate(x * unit, z * unit); ctx.rotate(away); ctx.globalAlpha = s.dark * 0.8;
    ctx.drawImage(this.round, -wide * 0.4 * unit, -wide / 2 * unit, (wide * 0.8 + long) * unit, wide * unit);
    ctx.restore();
  }

  /** 가까운 불빛 반대쪽으로 늘어지는 그림자. 가장 센 둘만 그린다. 제 몸에 붙은 불과 제 창문의 불은 건너뛴다. */
  private lit(ctx: CanvasRenderingContext2D, s: Spot, cx: number, cz: number, lamps: readonly Lamp[], strong: number): void {
    if (s.tall < 0.35) return;
    const own = Math.max(0.45, Math.hypot(s.w, s.d) * 0.5); let first: Lamp | null = null, second: Lamp | null = null, a = 0.12, b = 0.12;
    for (const lamp of lamps) {
      const dx = s.x - lamp.x, dz = s.z - lamp.z;
      if (Math.abs(dx) > lamp.radius || Math.abs(dz) > lamp.radius) continue;
      const gap = Math.hypot(dx, dz), k = gap < own ? 0 : lamp.power * (1 - gap / lamp.radius);
      if (k > a) { second = first; b = a; first = lamp; a = k; } else if (k > b) { second = lamp; b = k; }
    }
    for (const [lamp, k] of [[first, a], [second, b]] as const) {
      if (!lamp) continue;
      const x = (s.x - cx + SHADE_SPAN / 2) * UNIT, z = (s.z - cz + SHADE_SPAN / 2) * UNIT, wide = Math.min(s.w, s.d, 2.2) * 0.75, gap = Math.hypot(s.x - lamp.x, s.z - lamp.z), long = Math.min(3.2, s.tall * (0.5 + gap * 0.42));
      ctx.save(); ctx.translate(x, z); ctx.rotate(Math.atan2(s.z - lamp.z, s.x - lamp.x)); ctx.globalAlpha = Math.min(0.95, s.dark * strong * k * 2.6);
      ctx.drawImage(this.round, -wide * 0.35 * UNIT, -wide / 2 * UNIT, (wide * 0.6 + long) * UNIT, wide * UNIT);
      ctx.restore();
    }
  }

  /** `sun`은 해가 있는 방위, `cast`는 높이 1칸이 드리우는 그늘의 길이(타일). */
  public draw(x: number, z: number, sun: number, cast: number, version: string, still: () => Iterable<Spot>, moving: readonly Spot[], lamps: readonly Lamp[], fixed: readonly Lamp[], strong: number): void {
    const { ctx, rest } = this, cx = Math.round(x / 8) * 8, cz = Math.round(z / 8) * 8, slow = Math.round(sun * 25) / 25, dusk = Math.round(strong * 8) / 8, turn = (to: number): number => Math.atan2(-Math.cos(to), -Math.sin(to)), key = `${cx},${cz},${version},${cast}${cast ? `,${slow}` : ''},${dusk}`;
    if (key !== this.key) { this.key = key; rest.clearRect(0, 0, SHADE_DOTS, SHADE_DOTS); for (const s of still()) { this.put(rest, s, cx, cz, turn(slow), cast); if (dusk) this.lit(rest, s, cx, cz, fixed, dusk); } }
    shared.uShadeAt.value.set(cx, cz);
    ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, SHADE_DOTS, SHADE_DOTS); ctx.drawImage(this.still, 0, 0);
    for (const s of moving) { this.put(ctx, s, cx, cz, turn(sun), cast); if (strong > 0.05) this.lit(ctx, s, cx, cz, lamps, strong); }
    this.texture.needsUpdate = true;
  }
}
