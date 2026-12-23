import { AlphaFilter, Container, Sprite } from 'pixi.js';
import type { VisibleLight } from './objectLayer';
import { TILE_PX } from './pixelRefine';

/** 그림자가 뻗는 방향과 길이(높이 1마다 x, y로 얼마나 가는지)와 짙기. */
export interface ShadowCast { readonly x: number; readonly y: number; readonly alpha: number }

const RISE = 0.22, SET = 0.8;

/** 해가 만드는 그림자. 아침에는 왼쪽으로, 저녁에는 오른쪽으로 길게 눕고 한낮에는 짧다. */
export function sunCast(timeOfDay: number): ShadowCast {
  const t = (timeOfDay - RISE) / (SET - RISE);
  if (t <= 0 || t >= 1) return { x: 0, y: 0.4, alpha: 0 };
  const side = t * 2 - 1;
  return { x: Math.sign(side) * Math.abs(side) ** 1.3 * 1.15 + 0.3, y: 0.4 - Math.abs(side) * 0.16, alpha: Math.min(1, Math.min(t, 1 - t) * 9) };
}

/** 가까운 불빛이 만드는 그림자. 불에서 멀어지는 쪽으로 뻗고, 불빛 끝에서는 사라진다. */
export function lampCast(x: number, y: number, lights: readonly VisibleLight[]): ShadowCast | null {
  let best: ShadowCast | null = null;
  for (const light of lights) {
    const dx = x - light.worldX, dy = y - light.worldY, d = Math.hypot(dx, dy);
    // 불을 내는 물건 자신과 바로 붙은 것은 뺀다.
    if (d < 0.75 || d >= light.radiusTiles) continue;
    const alpha = Math.min(1, (1 - d / light.radiusTiles) * 1.6) * Math.min(1, light.intensity * 1.8);
    if (best && best.alpha >= alpha) continue;
    const long = 0.45 + d * 0.14;
    best = { x: dx / d * long, y: dy / d * long * 0.75, alpha };
  }
  return best;
}

/** 서 있는 모든 것의 그림을 검게 눕혀 땅에 그림자로 깐다. 겹쳐도 더 짙어지지 않는다. */
export class CastShadows {
  public readonly container = new Container();
  private readonly pool: Sprite[] = [];
  private readonly fade = new AlphaFilter({ alpha: 0.46 });

  constructor() {
    this.container.filters = [this.fade];
  }

  /** `night`는 0(낮)~1(밤), `veil`은 비나 안개로 해가 가려진 정도다. */
  public update(standing: Container, lights: readonly VisibleLight[], timeOfDay: number, night: number, veil: number, underground: boolean, skip: ReadonlySet<unknown>): void {
    const sun = sunCast(timeOfDay);
    const day = underground ? 0 : sun.alpha * (1 - night) * (1 - veil * 0.8);
    const lamps = night > 0.4;
    let used = 0;
    if (day > 0.03 || lamps) for (const child of standing.children) {
      if (!(child instanceof Sprite) || !child.visible || child.alpha < 0.3 || skip.has(child)) continue;
      // 함선처럼 큰 것은 제 안에 불이 있어 밤 그림자를 뺀다.
      if (lamps && child.texture.height > 40) continue;
      const cast = lamps ? lampCast(child.x / TILE_PX, child.y / TILE_PX - 0.2, lights) : sun;
      const alpha = lamps ? (cast?.alpha ?? 0) * night : day;
      if (!cast || alpha < 0.03) continue;
      let shadow = this.pool[used];
      if (!shadow) {
        shadow = new Sprite();
        shadow.tint = 0x000000;
        this.pool.push(shadow);
        this.container.addChild(shadow);
      }
      used++;
      shadow.visible = true;
      shadow.texture = child.texture;
      shadow.anchor.copyFrom(child.anchor);
      // 큰 건물은 그림 아래에 그림자 여백이 있어 그만큼 올린다.
      shadow.position.set(child.x, child.y - (child.anchor.y === 1 ? 5 : 1));
      const long = Math.hypot(cast.x, cast.y);
      shadow.scale.set(child.scale.x, -long * Math.abs(child.scale.y));
      shadow.skew.x = Math.atan2(cast.x, cast.y);
      shadow.alpha = alpha * child.alpha;
    }
    for (let i = used; i < this.pool.length; i++) this.pool[i]!.visible = false;
    this.container.visible = used > 0;
  }

  public hide(): void { this.container.visible = false; }

  public dispose(): void {
    this.container.destroy({ children: true });
    this.fade.destroy();
  }
}
