import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Weather } from '../../core/simulation/weather';
import { TILT } from '../three/shade';
import { TILE_PX } from './pixelSprites';

export type GraphicsQuality = 'low' | 'medium' | 'high';

const FOG_RADIUS_TILES = 30;

// A cell keeps the same seed as the camera moves, including at negative coordinates.
function cellNoise(x: number, y: number, salt: number): number {
  let h = Math.imul(x, 0x85ebca6b) ^ Math.imul(y, 0xc2b2ae35) ^ Math.imul(salt, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class AtmosphereLayer {
  public readonly worldFxContainer = new Container();
  public readonly screenFxContainer = new Container();

  public quality: GraphicsQuality = 'high';
  /** 시뮬레이션이 정한 날씨. 렌더러가 매 프레임 넣는다. */
  public weather: Weather = 'clear';
  private rainAmount = 0;
  private fogAmount = 0;
  // Start right in Golden Hour (0.60) so the first frame showcases sunbeams + torch glow!
  public timeOfDay = 0.60;
  /** 지하: 시간과 날씨 없이 어둡다. 빛이 닿는 곳만 보인다. */
  public underground = false;

  private readonly godRays = new Container();
  private readonly rayTexture: Texture;
  private readonly particleGraphics = new Graphics();
  private readonly rainGraphics = new Graphics();
  private readonly fogSprite: Sprite;
  private readonly fogTexture: Texture;

  private elapsed = 0;

  constructor() {
    // 가장자리가 풀어지고 아래로 갈수록 옅어지는 빛줄기 한 장을 늘이고 기울여 쓴다.
    const rayCanvas = document.createElement('canvas');
    rayCanvas.width = rayCanvas.height = 64;
    const rctx = rayCanvas.getContext('2d')!;
    const ray = rctx.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const across = Math.sin((x + 0.5) / 64 * Math.PI) ** 2;
      ray.data.set([255, 255, 255, 255 * across * (1 - y / 64) ** 0.7], (y * 64 + x) * 4);
    }
    rctx.putImageData(ray, 0, 0);
    this.rayTexture = Texture.from(rayCanvas);
    this.rayTexture.source.scaleMode = 'linear';
    for (let i = 0; i < 6; i++) {
      const beam = new Sprite(this.rayTexture);
      beam.anchor.set(0.5, 0);
      beam.blendMode = 'add';
      this.godRays.addChild(beam);
    }
    this.particleGraphics.blendMode = 'add';

    // 안개: 캐릭터 주변만 또렷하고 멀수록 짙어진다. 반지름 30타일 기준.
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = 512;
    fogCanvas.height = 512;
    const fctx = fogCanvas.getContext('2d')!;
    const fog = fctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    fog.addColorStop(0, 'rgba(176,192,200,0.08)');
    fog.addColorStop(4 / FOG_RADIUS_TILES, 'rgba(176,192,200,0.14)');
    fog.addColorStop(10 / FOG_RADIUS_TILES, 'rgba(176,192,200,0.92)');
    fog.addColorStop(1, 'rgba(176,192,200,0.97)');
    fctx.fillStyle = fog;
    fctx.fillRect(0, 0, 512, 512);
    this.fogTexture = Texture.from(fogCanvas);
    this.fogSprite = new Sprite(this.fogTexture);
    this.fogSprite.anchor.set(0.5);

    this.screenFxContainer.addChild(
      this.godRays,
      this.fogSprite,
    );
    this.worldFxContainer.addChild(this.particleGraphics, this.rainGraphics);
  }

  /** 낮음에서는 흔들림·먼지·입자를 끈다. 밤의 어둠은 모든 품질에서 유지한다. */
  public get effectsEnabled(): boolean {
    return this.quality !== 'low';
  }

  /** 0(낮)~1(밤). 지하는 늘 밤이다. */
  public get darkness(): number { return this.underground ? 1 : this.computeNightWeight(this.timeOfDay); }
  /** 노을빛의 세기(0~1). */
  public get golden(): number { return this.underground ? 0 : this.computeGoldenWeight(this.timeOfDay); }
  /** 비나 안개로 해가 가려진 정도(0~1). */
  public get overcast(): number { return Math.min(1, this.rainAmount + this.fogAmount); }

  public update(
    dt: number,
    viewW: number,
    viewH: number,
    camX: number,
    camY: number,
    zoom: number,
    playerX: number,
    playerY: number,
  ): void {
    this.elapsed += dt;

    // 날씨는 몇 초에 걸쳐 서서히 바뀐다.
    const ease = Math.min(1, dt * 0.5);
    this.rainAmount += ((this.weather === 'rain' ? 1 : 0) - this.rainAmount) * ease;
    this.fogAmount += ((this.weather === 'fog' ? 1 : 0) - this.fogAmount) * ease;

    if (this.underground) this.rainAmount = this.fogAmount = 0;
    const t = this.timeOfDay;
    const nightWeight = this.underground ? 1 : this.computeNightWeight(t);
    const goldenWeight = this.underground ? 0 : this.computeGoldenWeight(t);

    // 3. Diagonal Golden-Hour Volumetric God Rays
    this.godRays.visible = false;
    const rayStrength = goldenWeight * 1.0 + (1 - nightWeight) * 0.14;
    if (this.quality === 'high' && rayStrength > 0.02 && this.rainAmount + this.fogAmount < 0.3) {
      const rayColor = goldenWeight > 0.3 ? 0xffd584 : 0xfff3cf;
      const slant = viewH * 0.56;
      const beamSpecs: Array<[number, number, number]> = [
        [-0.08, 74, 0.11],
        [0.14, 118, 0.14],
        [0.36, 62, 0.09],
        [0.54, 140, 0.13],
        [0.76, 86, 0.10],
        [0.95, 110, 0.08],
      ];
      for (let i = 0; i < beamSpecs.length; i++) {
        const [frac, bw, baseAlpha] = beamSpecs[i];
        const shimmer = 0.78 + 0.22 * Math.sin(this.elapsed * 0.8 + i * 1.9);
        const topX = frac * viewW + Math.sin(this.elapsed * 0.25 + i) * 18;
        const alpha = baseAlpha * rayStrength * shimmer;

        const beam = this.godRays.children[i] as Sprite;
        beam.position.set(topX, -20);
        beam.width = bw * 2.6;
        beam.height = viewH + 40;
        beam.skew.x = -Math.atan2(slant, viewH + 40);
        beam.scale.y /= Math.cos(beam.skew.x);
        beam.tint = rayColor;
        beam.alpha = Math.min(1, alpha * 1.9);
      }
      this.godRays.visible = true;
    }

    // Cull by world bounds, but never generate positions relative to the screen.
    const left = camX * TILE_PX - viewW / (2 * zoom);
    const top = camY * TILE_PX - viewH / (2 * zoom * TILT);
    const right = left + viewW / zoom;
    const bottom = top + viewH / (zoom * TILT);
    this.particleGraphics.clear();
    if (this.quality === 'high') this.drawMotes(left, top, right, bottom, nightWeight > 0.35, goldenWeight);
    this.rainGraphics.clear();
    if (this.effectsEnabled && this.rainAmount > 0.01) {
      this.rainGraphics.alpha = this.rainAmount;
      this.drawRain(left, top, right, bottom);
    }
    // 안개는 게임 효과(시야)라서 품질과 상관없이 보인다.
    this.fogSprite.visible = this.fogAmount > 0.01;
    this.fogSprite.x = viewW * 0.5 + (playerX - camX) * TILE_PX * zoom;
    this.fogSprite.y = viewH * 0.5 + (playerY - camY) * TILE_PX * zoom * TILT;
    this.fogSprite.width = FOG_RADIUS_TILES * 2 * TILE_PX * zoom;
    this.fogSprite.height = this.fogSprite.width * TILT;
    this.fogSprite.alpha = this.fogAmount * (1 - nightWeight * 0.5);
  }

  private drawMotes(left: number, top: number, right: number, bottom: number, night: boolean, golden: number): void {
    const g = this.particleGraphics.clear();
    const cell = 44;
    for (let row = Math.floor((top - 16) / cell); row <= Math.floor((bottom + 16) / cell); row++) {
      for (let col = Math.floor((left - 16) / cell); col <= Math.floor((right + 16) / cell); col++) {
        const phase = cellNoise(col, row, 1) * Math.PI * 2;
        const size = 0.45 + cellNoise(col, row, 2) * 0.55;
        const x = (col + cellNoise(col, row, 3)) * cell + Math.sin(this.elapsed * 1.2 + phase) * 8;
        const y = (row + cellNoise(col, row, 4)) * cell + Math.cos(this.elapsed * 0.8 + phase * 1.6) * 6;
        const twinkle = 0.15 + 0.85 * (0.5 + 0.5 * Math.sin(this.elapsed * 2.6 + phase)) ** 2;
        if (night) {
          const color = size < 0.56 ? 0x75e7eb : 0xe9dc73;
          g.circle(x, y, size * 3.4).fill({ color, alpha: twinkle * 0.15 });
          g.circle(x, y, size * 1.6).fill({ color, alpha: twinkle * 0.46 });
          g.circle(x, y, size * 0.68).fill({ color: 0xffffe6, alpha: twinkle * 0.86 });
        } else {
          // 볕에 뜬 꽃가루와 잎 부스러기는 네모난 도트로 바람을 탄다.
          const drift = (this.elapsed * (7 + size * 6) + phase * 40) % (cell * 2) - cell;
          g.rect(Math.round((x + drift) * 2) / 2, Math.round((y + drift * 0.35) * 2) / 2, size > 0.75 ? 2 : 1, 1).fill({ color: size > 0.6 ? 0xf2d98a : 0xc9b85a, alpha: Math.max(0, 1 - Math.abs(drift) / cell) * (0.75 + golden * 0.25) });
        }
      }
    }
  }

  private drawRain(left: number, top: number, right: number, bottom: number): void {
    const g = this.rainGraphics;
    const cell = 25;
    const wind = 0.23;
    const maxFall = 72;
    for (let row = Math.floor((top - 10) / cell); row <= Math.floor((bottom + maxFall + 10) / cell); row++) {
      for (let col = Math.floor((left - maxFall * wind - 8) / cell); col <= Math.floor((right + 8) / cell); col++) {
        const clock = this.elapsed * (1.2 + cellNoise(col, row, 5) * 0.9) + cellNoise(col, row, 6);
        const cycle = Math.floor(clock);
        const age = clock - cycle;
        const groundX = (col + cellNoise(col, row, cycle + 7)) * cell;
        const groundY = (row + cellNoise(col, row, -cycle - 8)) * cell;
        if (age < 0.72) {
          const height = (1 - age / 0.72) * maxFall;
          const tail = Math.min(8, age * maxFall);
          if (height <= 0 || groundY - height - tail > bottom + 4 || groundY - height < top - 4) continue;
          const x = groundX + height * wind;
          const y = groundY - height;
          if (tail > 0) g.moveTo(x + tail * wind, y - tail).lineTo(x, y).stroke({ width: 0.43, color: 0xbde2ff, alpha: 0.42 });
        } else if (groundY <= bottom + 5) {
          const impact = (age - 0.72) / 0.28;
          g.ellipse(groundX, groundY, 0.65 + impact * 2.55, 0.3 + impact * 1.2)
            .stroke({ width: 0.36, color: 0xd9f2ff, alpha: (1 - impact) * 0.58 });
        }
      }
    }
  }

  private computeNightWeight(t: number): number {
    if (t < 0.20 || t >= 0.86) return 1;
    if (t < 0.32) return 1 - (t - 0.20) / 0.12;
    if (t < 0.70) return 0;
    return clamp01((t - 0.70) / 0.16);
  }

  private computeGoldenWeight(t: number): number {
    if (t >= 0.54 && t <= 0.74) {
      if (t < 0.60) return (t - 0.54) / 0.06;
      if (t > 0.68) return 1 - (t - 0.68) / 0.06;
      return 1;
    }
    if (t >= 0.22 && t <= 0.32) {
      return 0.65 * Math.sin(((t - 0.22) / 0.10) * Math.PI);
    }
    return 0;
  }

  public dispose(): void {
    this.rayTexture.destroy(true);
    this.fogTexture.destroy(true);
    this.worldFxContainer.destroy({ children: true });
    this.screenFxContainer.destroy({ children: true });
  }
}
