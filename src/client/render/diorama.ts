import { Filter, GlProgram, Sprite, Container, UniformGroup, defaultFilterVert, type Texture } from 'pixi.js';
import { Brush, TILE_PX, fineTexture, hash, rgb } from './pixelRefine';
import type { BuildingGlow } from './buildingArt';

const fragment = `
in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform highp vec4 uInputClamp;
uniform float uWarm;
uniform float uDay;
uniform float uDepth;
uniform float uSoft;

vec3 at(vec2 offset) { return texture(uTexture, clamp(vTextureCoord + offset * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)).rgb; }

void main(void) {
  float y = vTextureCoord.y * uInputSize.y / uOutputFrame.w;
  float far = smoothstep(0.3, 0.0, y) * uDepth;
  float blur = (far * 2.4 + smoothstep(0.86, 1.0, y) * uDepth * 2.2) * uSoft;
  vec3 color = at(vec2(0.0));
  vec3 bloom = vec3(0.0);
  vec3 sum = color;
  // 해바라기 씨처럼 고르게 흩은 자리에서 흐림과 번짐을 함께 읽는다.
  for (int i = 1; i <= 12; i++) {
    float k = float(i), a = k * 2.39996, r = sqrt(k / 12.0);
    vec2 dir = vec2(cos(a), sin(a)) * r;
    if (blur > 0.2) sum += at(dir * blur);
    bloom += max(at(dir * 9.0 * uSoft) - 0.8, 0.0);
  }
  if (blur > 0.2) color = sum / 13.0;
  color += bloom / 12.0 * 0.9;
  // 그늘은 푸르게, 밝은 곳은 따뜻하게 갈라 물들인다.
  float light = dot(color, vec3(0.3, 0.59, 0.11));
  vec3 shade = mix(vec3(1.0), vec3(0.92, 1.0, 1.12), uDay);
  vec3 sun = mix(vec3(1.0), vec3(1.1, 1.0, 0.84), uWarm);
  color *= mix(shade, sun, smoothstep(0.05, 0.5, light));
  color = mix(vec3(dot(color, vec3(0.3, 0.59, 0.11))), color, 1.02);
  color = mix(color, color * color * (3.0 - 2.0 * color), 0.22);
  color *= 1.0 + 0.08 * uDay;
  // 먼 쪽은 낮에는 하늘빛, 노을에는 주황빛으로 옅어진다.
  color = mix(color, mix(vec3(0.8, 0.92, 0.94), vec3(1.0, 0.84, 0.6), uWarm), far * 0.38 * uDay);
  finalColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

/** 화면 전체를 작은 모형처럼 보이게 하는 마무리: 색감, 빛 번짐, 먼 쪽의 흐림과 안개. */
export class DioramaFilter extends Filter {
  private readonly look: UniformGroup;

  constructor(resolution: number) {
    const look = new UniformGroup({
      uWarm: { value: 0.5, type: 'f32' }, uDay: { value: 1, type: 'f32' }, uDepth: { value: 1, type: 'f32' }, uSoft: { value: 1, type: 'f32' },
    });
    super({ glProgram: GlProgram.from({ vertex: defaultFilterVert, fragment, name: 'diorama' }), resources: { look }, resolution });
    this.look = look;
  }

  /** `golden`은 노을(0~1), `night`는 밤(0~1), `depth`는 먼 쪽을 흐리는 정도다. */
  public tune(golden: number, night: number, depth: number, zoom: number): void {
    const u = this.look.uniforms as { uWarm: number; uDay: number; uDepth: number; uSoft: number };
    u.uDay = 1 - night;
    u.uWarm = (0.35 + golden * 0.22) * (1 - night) + night * 0.2;
    u.uDepth = depth;
    u.uSoft = zoom / 3;
  }
}

/** 화면에 보이는 건물의 굴뚝과 창문. 좌표는 월드 픽셀이다. */
export interface Hearth { readonly x: number; readonly y: number; readonly glow: BuildingGlow }

function puffTexture(): Texture {
  const b = new Brush(20, 20), tones = ['#9fb0d0', '#c6d2e8', '#eaf0fa', '#ffffff'].map(rgb);
  for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) {
    const nx = (x - 9.5) / 9, ny = (y - 9.5) / 9, d = Math.hypot(nx, ny) + (hash(x >> 1, y >> 1, 33) - 0.5) * 0.1;
    if (d < 1) b.dot(x, y, tones[Math.max(0, Math.min(3, Math.floor(2.1 - nx * 0.9 - ny * 1.3)))]!, 0.95);
  }
  return fineTexture(b.done());
}

const PUFFS = 6;

/** 굴뚝 연기와 창문 불빛. 상태 없이 시간만으로 그려 화면을 옮겨도 이어진다. */
export class HearthLayer {
  /** 연기는 어둠의 영향을 받고, 창문 불빛은 어둠 위에 얹힌다. */
  public readonly smoke = new Container();
  public readonly windows = new Container();
  private readonly puff = puffTexture();
  private readonly puffs: Sprite[] = [];
  private readonly panes: Sprite[] = [];
  private time = 0;

  constructor(private readonly halo: Texture) {
    this.windows.blendMode = 'add';
  }

  public update(dt: number, hearths: readonly Hearth[], lit: number, enabled: boolean): void {
    this.time += dt;
    let puffs = 0, panes = 0;
    if (enabled) for (const { x, y, glow } of hearths) {
      if (glow.smoke) for (let i = 0; i < PUFFS; i++) {
        const sprite = this.puffs[puffs] ??= this.add(this.smoke, this.puff);
        puffs++;
        const seed = (x * 0.13 + y * 0.07) % 1, age = (this.time * 0.17 + i / PUFFS + seed) % 1;
        sprite.visible = true;
        sprite.position.set(x + glow.smoke[0] + age * age * 15 + Math.sin(this.time * 1.1 + i * 2 + seed * 9) * age * 3, y + glow.smoke[1] - age * 30);
        sprite.scale.set(0.42 + age * 1.15);
        sprite.alpha = Math.min(1, age * 8) * (1 - age) * 0.62;
      }
      if (lit > 0.03) for (const [wx, wy, w, h] of glow.windows) {
        const sprite = this.panes[panes] ??= this.add(this.windows, this.halo);
        panes++;
        sprite.visible = true;
        sprite.position.set(x + wx + w / 2, y + wy + h / 2);
        sprite.width = w * 3.6 + 6; sprite.height = h * 3.6 + 6;
        sprite.tint = 0xffb552;
        sprite.alpha = lit * (0.7 + Math.sin(this.time * 2.1 + x + wx) * 0.05);
      }
    }
    for (let i = puffs; i < this.puffs.length; i++) this.puffs[i]!.visible = false;
    for (let i = panes; i < this.panes.length; i++) this.panes[i]!.visible = false;
  }

  private add(to: Container, texture: Texture): Sprite {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    if (to === this.windows) sprite.blendMode = 'add';
    return to.addChild(sprite);
  }

  public dispose(): void {
    this.smoke.destroy({ children: true });
    this.windows.destroy({ children: true });
    this.puff.destroy(true);
  }
}

export const hearthAt = (wx: number, wy: number, left: number, top: number, glow: BuildingGlow): Hearth => ({ x: (wx + left) * TILE_PX, y: (wy + top) * TILE_PX, glow });
