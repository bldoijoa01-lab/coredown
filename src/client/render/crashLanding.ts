import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { TILE_PX } from './pixelSprites';

/** 화면에 내려앉기까지, 먼지가 가라앉기까지, 해치가 열리기까지, 조종사가 걸어 나오기까지(초). */
const FALL = 1.6;
const SETTLE = 1.5;
const DOOR = 0.7;
const WALK = 1.8;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const rand = (n: number): number => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
const smooth = (p: number): number => p * p * (3 - 2 * p);

export interface LandingFrame {
  /** 카메라가 함선을 보는 정도(1이면 함선, 0이면 플레이어) */
  readonly focus: number;
  readonly zoomScale: number;
  readonly shake: number;
}

/** 게임 화면 안에서 함선이 떨어져 원래 자리에 박히는 연출. 함선 그림은 실제 물체를 그대로 쓴다. */
export class CrashLanding {
  public readonly container = new Container();
  private readonly under = new Graphics();
  private readonly over = new Graphics();
  private readonly ship: Sprite;
  private readonly hatch = new Graphics();
  private readonly walker = new Sprite();
  private time = 0;
  private touched = false;

  constructor(private readonly source: Sprite, private readonly onTouchdown: () => void) {
    this.ship = new Sprite(source.texture);
    this.ship.anchor.copyFrom(source.anchor);
    this.walker.anchor.set(0.5, 0.88);
    this.walker.visible = false;
    this.container.addChild(this.under, this.ship, this.hatch, this.over, this.walker);
    source.visible = false;
  }

  public get done(): boolean { return this.time >= FALL + SETTLE + DOOR + WALK; }
  /** 함선 몸통의 중심(타일 좌표) */
  public get center(): { x: number; y: number } {
    return { x: this.source.x / TILE_PX, y: (this.source.y - this.source.height * (this.source.anchor.y - 0.5)) / TILE_PX };
  }

  public destroy(): void {
    this.source.visible = true;
    this.container.destroy({ children: true });
  }

  /** `home`은 조종사가 걸어가 설 자리(px), `pilot`은 그 캐릭터 그림. */
  public update(dt: number, home: { x: number; y: number }, pilot: Texture): LandingFrame {
    this.time += dt;
    const t = this.time;
    const p = clamp(t / FALL);
    const after = t - FALL;
    const { x, y } = this.source;
    // 왼쪽 위에서 비스듬히 내려와 점점 가파르게 꽂힌다.
    const dx = -(1 - p) * TILE_PX * 15;
    const dy = -(1 - p * p) * TILE_PX * 11;
    const slide = after > 0 ? Math.sin(clamp(after / 0.35) * Math.PI) * 6 : 0;
    this.ship.x = x + dx + slide;
    this.ship.y = y + dy - Math.abs(slide) * 0.4;
    this.ship.rotation = (1 - p) * 0.4;
    this.under.clear();
    this.over.clear();
    const ground = this.center.y * TILE_PX + 20;
    this.under.ellipse(x + dx, ground, 22 + p * 36, 6 + p * 12).fill({ color: '#04100d', alpha: (0.15 + p * 0.4) * clamp(1 - after / SETTLE) });

    if (after < 0) {
      for (let i = 0; i < 46; i++) {
        const age = (t * 2.2 + rand(i)) % 1;
        const color = age < 0.15 ? '#fff6c8' : age < 0.35 ? '#ffb347' : age < 0.6 ? '#d95a2c' : '#3a3038';
        this.under.circle(
          this.ship.x - 40 - age * 130 + (rand(i + 9) - 0.5) * 18 * age,
          this.ship.y - 30 - age * 90 + (rand(i + 5) - 0.5) * 18 * age,
          10 * (1 - age * 0.6),
        ).fill({ color, alpha: 0.95 - age * 0.4 });
      }
    } else {
      if (!this.touched) { this.touched = true; this.onTouchdown(); }
      const cy = this.center.y * TILE_PX + 8;
      const ring = clamp(after / 0.5);
      if (ring < 1) this.over.ellipse(x, cy, 30 + ring * 190, 14 + ring * 100).stroke({ color: '#fff0c4', width: 4 * (1 - ring) + 1, alpha: 1 - ring });
      const fade = clamp(1 - after / SETTLE);
      for (let i = 0; i < 70; i++) {
        const angle = rand(i) * Math.PI * 2;
        const far = (30 + rand(i + 3) * 90) * (1 - (1 - clamp(after / 0.7)) ** 3);
        const hop = Math.sin(clamp(after / 0.7) * Math.PI) * (10 + rand(i + 4) * 40);
        this.over.rect(x + Math.cos(angle) * far, cy + Math.sin(angle) * far * 0.55 - hop, 3, 3)
          .fill({ color: ['#5a3b26', '#33231a', '#ff9a3a', '#3f8a5c'][i % 4]!, alpha: fade });
      }
      for (let i = 0; i < 30; i++) {
        const angle = (i / 30) * Math.PI * 2;
        const far = 46 + clamp(after) * (18 + rand(i + 20) * 40);
        this.over.circle(x + Math.cos(angle) * far, cy + Math.sin(angle) * far * 0.5 - after * 10, 8 + rand(i + 21) * 10 + after * 5)
          .fill({ color: i % 2 ? '#9a8d70' : '#6d685a', alpha: 0.6 * fade });
      }
      const flash = 1 - clamp(after / 0.22);
      if (flash > 0) this.over.circle(x, cy, 130).fill({ color: '#fff8e0', alpha: flash * 0.8 });
    }

    const open = smooth(clamp((t - FALL - SETTLE) / DOOR));
    const walk = clamp((t - FALL - SETTLE - DOOR) / WALK);
    // 해치: 선체 아래 가운데 문이 위로 열리며 안쪽 불빛이 새어 나온다.
    const door = { x, y: y + 10 };
    this.hatch.clear();
    if (open > 0) {
      this.hatch.rect(door.x - 9, door.y - 24, 18, 24).fill({ color: '#06121a' });
      this.hatch.rect(door.x - 7, door.y - 22, 14, 22).fill({ color: '#ffc271', alpha: 0.85 * open });
      this.hatch.rect(door.x - 7, door.y - 22, 14, 22 * (1 - open)).fill({ color: '#3c5560' });
      this.hatch.ellipse(door.x, door.y + 6, 10 + open * 16, 4 + open * 6).fill({ color: '#ffd9a0', alpha: 0.3 * open });
      for (let i = 0; i < 12; i++) {
        const age = clamp((t - FALL - SETTLE) * 0.9 - rand(i + 60) * 0.5);
        if (age <= 0 || age >= 1) continue;
        this.over.circle(door.x + (rand(i + 61) - 0.5) * 60 * age, door.y - 4 - age * 18 + rand(i + 62) * 10, 3 + age * 7)
          .fill({ color: '#e6f4ee', alpha: 0.55 * (1 - age) });
      }
    }
    this.walker.visible = walk > 0;
    if (walk > 0) {
      const step = smooth(walk);
      this.walker.texture = pilot;
      this.walker.x = door.x + (home.x - door.x) * step;
      this.walker.y = door.y + (home.y - door.y) * step - (walk < 1 ? Math.abs(Math.sin(walk * 18)) * 3 : 0);
      this.walker.alpha = clamp(walk * 5);
    }

    return {
      focus: 1 - smooth(walk),
      // 멀리서 내려다보다가 충돌 순간 원래 거리로 다가선다.
      zoomScale: 1 - 0.3 * (1 - smooth(p)),
      shake: after > 0 ? 10 * clamp(1 - after / 0.9) : 0,
    };
  }
}
