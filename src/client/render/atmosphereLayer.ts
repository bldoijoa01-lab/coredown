import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { BALANCE } from '../../core';
import type { VisibleLight } from './objectLayer';
import { TILE_PX } from './pixelSprites';

export type TimeMode = 'auto' | 'day' | 'golden' | 'night';

const LIGHTMAP_W = 320;
const LIGHTMAP_H = 180;
const CYCLE_SECONDS = BALANCE.DAY_CYCLE_SECONDS;

interface AmbientParticle {
  x: number; // normalized viewport 0..1
  y: number; // normalized viewport 0..1
  vx: number;
  vy: number;
  phase: number;
  size: number;
  cyan: boolean;
}

interface RainDrop {
  x: number;
  y: number;
  speed: number;
  len: number;
}

interface RainSplash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRgb(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export class AtmosphereLayer {
  public readonly worldFxContainer = new Container();
  public readonly screenFxContainer = new Container();

  public effectsEnabled = true;
  public timeMode: TimeMode = 'auto';
  public rainEnabled = false;
  // Start right in Golden Hour (0.60) so the first frame showcases sunbeams + torch glow!
  public timeOfDay = 0.60;

  private readonly bloomTexture: Texture;
  private readonly bloomSprites: Sprite[] = [];
  private readonly lightmapCanvas: HTMLCanvasElement;
  private readonly lightmapCtx: CanvasRenderingContext2D;
  private readonly lightmapTexture: Texture;
  private readonly lightmapSprite: Sprite;
  private readonly godRayGraphics = new Graphics();
  private readonly particleGraphics = new Graphics();
  private readonly rainGraphics = new Graphics();
  private readonly vignetteSprite: Sprite;
  private readonly vignetteTexture: Texture;

  private readonly particles: AmbientParticle[] = [];
  private readonly rainDrops: RainDrop[] = [];
  private readonly splashes: RainSplash[] = [];
  private elapsed = 0;

  constructor() {
    // Smooth radial gradient texture for silky shader-like additive bloom halos
    const bloomCanvas = document.createElement('canvas');
    bloomCanvas.width = 128;
    bloomCanvas.height = 128;
    const bctx = bloomCanvas.getContext('2d')!;
    const bgrad = bctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    bgrad.addColorStop(0.0, 'rgba(255, 252, 230, 1.0)');
    bgrad.addColorStop(0.18, 'rgba(255, 240, 200, 0.72)');
    bgrad.addColorStop(0.45, 'rgba(255, 220, 170, 0.28)');
    bgrad.addColorStop(0.75, 'rgba(255, 200, 140, 0.08)');
    bgrad.addColorStop(1.0, 'rgba(255, 190, 120, 0.0)');
    bctx.fillStyle = bgrad;
    bctx.fillRect(0, 0, 128, 128);
    this.bloomTexture = Texture.from(bloomCanvas);
    this.bloomTexture.source.scaleMode = 'linear';

    // Offscreen multiply lightmap for smooth colored ambient + radial light pools
    this.lightmapCanvas = document.createElement('canvas');
    this.lightmapCanvas.width = LIGHTMAP_W;
    this.lightmapCanvas.height = LIGHTMAP_H;
    this.lightmapCtx = this.lightmapCanvas.getContext('2d')!;
    this.lightmapTexture = Texture.from(this.lightmapCanvas);
    this.lightmapTexture.source.scaleMode = 'linear';
    this.lightmapSprite = new Sprite(this.lightmapTexture);
    this.lightmapSprite.blendMode = 'multiply';

    this.godRayGraphics.blendMode = 'add';
    this.particleGraphics.blendMode = 'add';

    // Subtle edge vignette
    const vigCanvas = document.createElement('canvas');
    vigCanvas.width = 256;
    vigCanvas.height = 256;
    const vctx = vigCanvas.getContext('2d')!;
    const grad = vctx.createRadialGradient(128, 128, 62, 128, 128, 175);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.65, 'rgba(8,14,26,0.12)');
    grad.addColorStop(1, 'rgba(6,10,20,0.52)');
    vctx.fillStyle = grad;
    vctx.fillRect(0, 0, 256, 256);
    this.vignetteTexture = Texture.from(vigCanvas);
    this.vignetteSprite = new Sprite(this.vignetteTexture);

    this.screenFxContainer.addChild(
      this.lightmapSprite,
      this.godRayGraphics,
      this.particleGraphics,
      this.rainGraphics,
      this.vignetteSprite,
    );

    // Pooled floating golden sparkles / midnight fireflies
    for (let i = 0; i < 48; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.022,
        vy: -0.008 - Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        size: 1.5 + Math.random() * 1.8,
        cyan: i % 5 === 0,
      });
    }

    // Pooled rain streaks
    for (let i = 0; i < 110; i++) {
      this.rainDrops.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.75 + Math.random() * 0.55,
        len: 10 + Math.random() * 10,
      });
    }
  }

  public getTimeLabel(): string {
    const t = this.getEffectiveTime();
    if (t < 0.20 || t >= 0.84) return '밤';
    if (t < 0.30) return '새벽';
    if (t < 0.54) return '낮';
    if (t < 0.72) return '노을';
    return '황혼';
  }

  public isNight(): boolean {
    const t = this.getEffectiveTime();
    return t < 0.22 || t >= 0.80;
  }

  public getEffectiveTime(): number {
    if (this.timeMode === 'day') return 0.42;
    if (this.timeMode === 'golden') return 0.62;
    if (this.timeMode === 'night') return 0.94;
    return this.timeOfDay;
  }

  public cycleTimeMode(): TimeMode {
    if (this.timeMode === 'auto') this.timeMode = 'golden';
    else if (this.timeMode === 'golden') this.timeMode = 'night';
    else if (this.timeMode === 'night') this.timeMode = 'day';
    else this.timeMode = 'auto';
    return this.timeMode;
  }

  public getTimeModeLabel(): string {
    switch (this.timeMode) {
      case 'golden':
        return '고정: 노을';
      case 'night':
        return '고정: 밤';
      case 'day':
        return '고정: 낮';
      default:
        return `자동 (${this.getTimeLabel()})`;
    }
  }

  public update(
    dt: number,
    viewW: number,
    viewH: number,
    camX: number,
    camY: number,
    zoom: number,
    playerX: number,
    playerY: number,
    lights: readonly VisibleLight[],
  ): void {
    this.elapsed += dt;
    if (this.timeMode === 'auto') {
      this.timeOfDay = (this.timeOfDay + dt / CYCLE_SECONDS) % 1;
    }

    this.worldFxContainer.visible = this.effectsEnabled;
    this.screenFxContainer.visible = this.effectsEnabled;
    if (!this.effectsEnabled) {
      return;
    }

    const t = this.getEffectiveTime();
    const ambient = this.computeAmbientColor(t);
    const nightWeight = this.computeNightWeight(t);
    const goldenWeight = this.computeGoldenWeight(t);

    // 1. World-space smooth additive radial bloom halos over lights
    while (this.bloomSprites.length < lights.length) {
      const sp = new Sprite(this.bloomTexture);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      this.worldFxContainer.addChild(sp);
      this.bloomSprites.push(sp);
    }
    for (let i = 0; i < this.bloomSprites.length; i++) {
      const sp = this.bloomSprites[i];
      if (i >= lights.length) {
        sp.visible = false;
        continue;
      }
      const light = lights[i];
      const flicker =
        light.flickerSeed === 0
          ? 0.95 + Math.sin(this.elapsed * 3.2) * 0.05
          : 0.88 + Math.sin(this.elapsed * 8.3 + light.flickerSeed) * 0.08 + Math.cos(this.elapsed * 13.7 + light.flickerSeed * 0.7) * 0.04;
      sp.visible = true;
      sp.x = light.worldX * TILE_PX;
      sp.y = light.worldY * TILE_PX;
      const diameter = light.radiusTiles * TILE_PX * 1.18 * flicker;
      sp.width = diameter;
      sp.height = diameter;
      sp.tint = light.bloomHex;
      sp.alpha = lerp(0.26, 0.56, nightWeight) * light.intensity;
    }

    // 2. Offscreen multiply lightmap with smooth colored radial light pools
    const ctx = this.lightmapCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgb(${ambient[0]}, ${ambient[1]}, ${ambient[2]})`;
    ctx.fillRect(0, 0, LIGHTMAP_W, LIGHTMAP_H);

    if (this.rainEnabled) {
      ctx.fillStyle = 'rgba(42, 62, 92, 0.32)';
      ctx.fillRect(0, 0, LIGHTMAP_W, LIGHTMAP_H);
    }

    const scaleX = LIGHTMAP_W / Math.max(1, viewW);
    const scaleY = LIGHTMAP_H / Math.max(1, viewH);
    const worldToLm = (wx: number, wy: number): [number, number] => {
      const sx = viewW * 0.5 + (wx - camX) * TILE_PX * zoom;
      const sy = viewH * 0.5 + (wy - camY) * TILE_PX * zoom;
      return [sx * scaleX, sy * scaleY];
    };

    ctx.globalCompositeOperation = 'lighter';

    // Personal explorer suit lantern (warm cozy halo around player)
    const [plx, ply] = worldToLm(playerX, playerY - 0.2);
    const pRad = 4.4 * TILE_PX * zoom * scaleX;
    this.drawRadialLight(ctx, plx, ply, pRad, '#ffdfb0', lerp(0.18, 0.72, nightWeight));

    // All visible world light sources (torches, core, glow trees, workbench, lava, vents)
    for (const light of lights) {
      const flicker =
        light.flickerSeed === 0
          ? 0.96 + Math.sin(this.elapsed * 3.0) * 0.04
          : 0.90 + Math.sin(this.elapsed * 7.8 + light.flickerSeed) * 0.07 + Math.sin(this.elapsed * 14.1 + light.flickerSeed * 0.3) * 0.03;
      const [lx, ly] = worldToLm(light.worldX, light.worldY);
      const rad = light.radiusTiles * TILE_PX * zoom * scaleX * flicker;
      const strength = light.intensity * lerp(0.22, 0.95, nightWeight);
      this.drawRadialLight(ctx, lx, ly, rad, light.colorHex, strength);
    }

    this.lightmapTexture.source.update();
    this.lightmapSprite.width = viewW;
    this.lightmapSprite.height = viewH;

    // 3. Diagonal Golden-Hour Volumetric God Rays
    this.godRayGraphics.clear();
    const rayStrength = goldenWeight * 1.0 + (1 - nightWeight) * 0.14;
    if (rayStrength > 0.02 && !this.rainEnabled) {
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

        // Soft outer beam
        this.godRayGraphics
          .poly([
            topX - bw * 0.65, -20,
            topX + bw * 0.65, -20,
            topX + slant + bw * 0.95, viewH + 20,
            topX + slant - bw * 0.35, viewH + 20,
          ])
          .fill({ color: rayColor, alpha: alpha * 0.55 });

        // Brighter inner core beam
        this.godRayGraphics
          .poly([
            topX - bw * 0.25, -20,
            topX + bw * 0.25, -20,
            topX + slant + bw * 0.45, viewH + 20,
            topX + slant - bw * 0.05, viewH + 20,
          ])
          .fill({ color: 0xfff1bf, alpha: alpha * 0.55 });
      }
    }

    // 4. Drifting Golden Sparkles / Midnight Fireflies
    this.particleGraphics.clear();
    const fireflyMode = nightWeight > 0.35;
    for (const p of this.particles) {
      p.x += (p.vx + Math.sin(this.elapsed * 0.9 + p.phase) * 0.012) * dt;
      p.y += (p.vy + Math.cos(this.elapsed * 0.7 + p.phase * 1.3) * 0.008) * dt;
      if (p.x < -0.02) p.x = 1.02;
      if (p.x > 1.02) p.x = -0.02;
      if (p.y < -0.02) p.y = 1.02;
      if (p.y > 1.02) p.y = -0.02;

      const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.elapsed * (fireflyMode ? 2.6 : 3.4) + p.phase), 1.6);
      const sx = p.x * viewW;
      const sy = p.y * viewH;

      if (fireflyMode) {
        const col = p.cyan ? 0x6bf7ff : 0xffe45e;
        this.particleGraphics.circle(sx, sy, p.size * 3.8).fill({ color: col, alpha: twinkle * 0.16 });
        this.particleGraphics.circle(sx, sy, p.size * 1.9).fill({ color: col, alpha: twinkle * 0.38 });
        this.particleGraphics.circle(sx, sy, p.size * 0.75).fill({ color: 0xffffe6, alpha: twinkle * 0.95 });
      } else {
        const alpha = twinkle * (goldenWeight > 0.25 ? 0.78 : 0.45);
        this.particleGraphics.circle(sx, sy, p.size * 1.6).fill({ color: 0xfff5c7, alpha: alpha * 0.28 });
        this.particleGraphics.rect(sx - 1.5, sy - 1.5, 3, 3).fill({ color: 0xffffff, alpha });
      }
    }

    // 5. Optional Gentle Rain + Ground Splash Rings
    this.rainGraphics.clear();
    if (this.rainEnabled) {
      for (const drop of this.rainDrops) {
        drop.x -= 0.14 * drop.speed * dt;
        drop.y += drop.speed * dt;
        if (drop.y > 1.02 || drop.x < -0.04) {
          if (Math.random() < 0.35 && this.splashes.length < 40) {
            this.splashes.push({
              x: clamp01(drop.x) * viewW,
              y: Math.random() * viewH,
              life: 0.24,
              maxLife: 0.24,
            });
          }
          drop.x = Math.random() * 1.18;
          drop.y = -0.05;
        }
        const sx = drop.x * viewW;
        const sy = drop.y * viewH;
        this.rainGraphics
          .moveTo(sx, sy)
          .lineTo(sx - drop.len * 0.24, sy + drop.len)
          .stroke({ width: 1.3, color: 0xbde2ff, alpha: 0.44 });
      }

      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const sp = this.splashes[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          this.splashes.splice(i, 1);
          continue;
        }
        const progress = 1 - sp.life / sp.maxLife;
        this.rainGraphics
          .ellipse(sp.x, sp.y, 2 + progress * 6, 1 + progress * 2.4)
          .stroke({ width: 1, color: 0xd9f2ff, alpha: (1 - progress) * 0.48 });
      }
    } else if (this.splashes.length > 0) {
      this.splashes.length = 0;
    }

    // 6. Edge Vignette
    this.vignetteSprite.width = viewW;
    this.vignetteSprite.height = viewH;
    this.vignetteSprite.alpha = lerp(0.55, 0.92, nightWeight);
  }

  private drawRadialLight(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    colorHex: string,
    alpha: number,
  ): void {
    if (radius <= 1 || alpha <= 0.01) return;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    const r = parseInt(colorHex.slice(1, 3), 16);
    const g = parseInt(colorHex.slice(3, 5), 16);
    const b = parseInt(colorHex.slice(5, 7), 16);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${Math.min(1, alpha)})`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${Math.min(1, alpha * 0.55)})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  private computeAmbientColor(t: number): [number, number, number] {
    const night: [number, number, number] = [44, 58, 102];
    const dawn: [number, number, number] = [206, 166, 148];
    const day: [number, number, number] = [242, 248, 255];
    const golden: [number, number, number] = [255, 206, 148];
    const dusk: [number, number, number] = [118, 96, 152];

    if (t < 0.20) return night;
    if (t < 0.28) return lerpRgb(night, dawn, (t - 0.20) / 0.08);
    if (t < 0.36) return lerpRgb(dawn, day, (t - 0.28) / 0.08);
    if (t < 0.54) return day;
    if (t < 0.60) return lerpRgb(day, golden, (t - 0.54) / 0.06);
    if (t < 0.72) return golden;
    if (t < 0.80) return lerpRgb(golden, dusk, (t - 0.72) / 0.08);
    if (t < 0.86) return lerpRgb(dusk, night, (t - 0.80) / 0.06);
    return night;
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
    this.bloomTexture.destroy(true);
    this.lightmapTexture.destroy(true);
    this.vignetteTexture.destroy(true);
    this.worldFxContainer.destroy({ children: true });
    this.screenFxContainer.destroy({ children: true });
  }
}
