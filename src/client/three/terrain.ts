import * as THREE from 'three';
import { DODAM, GroundType, TRAINING, TileObjectType, cabinPart, carAt, type CarId, type WorldMap } from '../../core';
import { drawGround } from '../render/fineNature';
import type { Landscape } from '../render/landscape';
import { clamp, hash, smoothNoise } from '../render/pixelRefine';
import { earthy, pixelMap, shared, CLOUD, LAMP_SPAN } from './shade';

/** 땅을 나눠 만드는 크기(타일)와 타일 한 칸의 세로 조각 수. */
export const CHUNK = 16;
const CUT = 4, SIDE = CHUNK * CUT, DOTS = 16;
/** 언덕의 높이, 강바닥의 깊이, 땅에서 물까지(타일). */
const RISE = 0.42, DEPTH = 0.85, WATER = 0.24;

export const ease = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** 땅의 꾸밈 가운데 여기서 읽는 것. */
export type Scenery = Pick<Landscape, 'rises' | 'burnt' | 'flow' | 'rock' | 'grove' | 'gold' | 'drift'>;
/** 강과 언덕이 없던 예전 배치의 월드. */
const PLAIN: Scenery = { rises: () => [-9, -9], burnt: () => false, flow: () => -9, rock: () => 'stone', grove: () => 'green', gold: () => 0, drift: () => [0, 0] };

/** 시드로 정한 강·언덕을 높낮이로 읽는다. 규칙은 평평한 그대로다. */
export class Ground {
  /** 지하와 시작 이야기의 땅은 평평하고 강이 없다. */
  public readonly land: Scenery;
  constructor(private readonly world: WorldMap, land: Landscape | null, public readonly layer: number) { this.land = land ?? PLAIN; }
  public get level(): boolean { return this.layer !== 0; }

  /** 도담의 관제실이 앉은 자리. 강이나 언덕 위에 놓여도 이 둘레만 물이 비켜 가고 평평하다. */
  public pad: { readonly x: number; readonly y: number } | null = null;
  /** 켜진 코어의 칸. 그 둘레는 판석을 깔아 건물이 땅에 묻히지 않는다. */
  public yard: { readonly x: number; readonly y: number } | null = null;
  /** 마당 안이면 1에 가깝고 가장자리에서 0으로 풀린다. */
  public paved(x: number, y: number): number {
    if (!this.yard || this.level) return 0;
    const far = Math.hypot(x - this.yard.x - 0.5, y - this.yard.y - 0.5);
    return far > YARD + 1 ? 0 : 1 - ease(YARD - 1.6, YARD, far + (smoothNoise(x * 1.3, y * 1.3, 91) - 0.5) * 1.6);
  }

  private onPad(x: number, y: number): number {
    if (!this.pad || Math.abs(x - this.pad.x) > 9 || Math.abs(y - this.pad.y) > 9) return 0;
    return 1 - ease(0.3, 2, Math.max(Math.abs(x - this.pad.x - 0.5) - DODAM.HALF_W - 0.5, Math.abs(y - this.pad.y - 1) - DODAM.HALF_H - 1, 0));
  }

  /** 관제실 안. 꾸밈 풀과 꽃을 두지 않는다. */
  public indoors(x: number, y: number): boolean { return !!this.pad && Math.abs(x - this.pad.x) <= DODAM.HALF_W && Math.abs(y - this.pad.y) <= DODAM.HALF_H; }

  private slope(x: number, y: number): number {
    const [up, down] = this.land.rises(x, y);
    return (ease(-0.14, 0.14, up) - ease(-0.14, 0.14, down)) * RISE;
  }
  public step(x: number, y: number): number {
    if (this.level) return 0;
    const flat = this.onPad(x, y);
    return flat ? this.slope(x, y) * (1 - flat) + this.slope(this.pad!.x + 0.5, this.pad!.y + 0.5) * flat : this.slope(x, y);
  }

  /** 강 안쪽이면 양수. 화산에서는 물 대신 굳은 용암이라 마른 땅으로 본다. */
  public flow(x: number, y: number): number { return this.level || this.land.burnt(x, y) ? -9 : this.land.flow(x, y) - this.onPad(x, y) * 9; }

  /** 나무나 건물이 물에 서면 그 둘레만 솟는다(0~1). */
  private island(x: number, y: number): number {
    let most = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const tx = Math.floor(x) + i, ty = Math.floor(y) + j; if (!this.world.isInBounds({ x: tx, y: ty, layer: 0 })) continue;
      const object = this.world.getTile({ x: tx, y: ty, layer: 0 }).object;
      if (object === TileObjectType.None || object === TileObjectType.AlienGrass) continue;
      most = Math.max(most, 1 - ease(0.45, 1, Math.max(Math.abs(x - tx - 0.5), Math.abs(y - ty - 0.5)) + (hash(tx, ty, 7) - 0.5) * 0.2));
    }
    return most;
  }

  public height(x: number, y: number): number {
    if (this.level) return 0;
    const flow = this.flow(x, y), step = this.step(x, y);
    return flow < -0.5 ? step : step - ease(-0.5, 0.9, flow) * DEPTH * (1 - this.island(x, y));
  }

  /** 사람과 적이 서는 높이. 물에서는 무릎까지 잠긴다. */
  public stand(x: number, y: number): number { return this.level ? 0 : Math.max(this.height(x, y), this.flow(x, y) > -0.5 ? this.surface(x, y) - 0.34 : -99); }

  public surface(x: number, y: number): number { return this.step(x, y) - WATER; }
}

/** 물: 흐름을 따라 늘어진 물결, 기슭과 돌 둘레의 거품, 볕에 튀는 반짝임. */
export const water = new THREE.ShaderMaterial({
  transparent: true,
  lights: true,
  uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...shared, uSun: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `
    #include <common>
    #include <shadowmap_pars_vertex>
    attribute vec4 aFlow; varying vec4 vFlow; varying vec3 vAt;
    void main() { vFlow = aFlow; vec4 at = modelMatrix * vec4(position, 1.); vAt = at.xyz;
      vec4 worldPosition = at; vec3 transformedNormal = normalMatrix * vec3(0., 1., 0.);
      #include <shadowmap_vertex>
      gl_Position = projectionMatrix * viewMatrix * at; }`,
  fragmentShader: `
    #include <common>
    #include <packing>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
    uniform float uTime, uLampPower; uniform vec3 uSun; uniform sampler2D uLamps; uniform vec2 uLampAt; varying vec4 vFlow; varying vec3 vAt;
    ${CLOUD}
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      vec2 at = floor(vAt.xz * 24.) / 24., dir = normalize(vFlow.yz + vec2(1e-4));
      vec2 run = vec2(dot(at, vec2(-dir.y, dir.x)), dot(at, dir));
      float bank = vFlow.x, fall = vFlow.w;
      float ripple = noise(vec2(run.x * 5. + noise(at * 2.) * 2., run.y * 1.7 - uTime * 1.5)), fine = noise(vec2(run.x * 11., run.y * 3.4 - uTime * 2.3));
      vec3 color = mix(vec3(.10, .42, .36), vec3(.02, .20, .23), smoothstep(-.1, 1.5, bank));
      color += vec3(.05, .17, .13) * step(.56, ripple) + vec3(.12, .26, .20) * step(.77, ripple * .6 + fine * .4);
      float foam = step(bank + .30, noise(at * 5. + uTime * .35) * .42) + step(.66, fine) * smoothstep(.1, .5, fall) + step(.35, fall) * step(.4, ripple);
      color = mix(color, vec3(.80, .95, .86), clamp(foam, 0., 1.) * .8);
      float spark = hash(floor(vAt.xz * 16.)), blink = sin(uTime * (1.5 + spark * 3.) + spark * 90.);
      color += vec3(1., .97, .8) * step(.982, spark) * step(.55, blink) * 1.1;
      color *= mix(.55, 1., min(getShadowMask(), cloudAt(vAt.xz)));
      // 물가의 불빛이 비쳐, 물결 따라 내 쪽으로 길게 부서진다.
      float dash = noise(vec2(at.x * 4.2 + uTime * .3, at.y * 8.5 - uTime * .9)) * .7 + noise(vec2(at.x * 1.3 - uTime * .2, at.y * 3.1)) * .3;
      vec3 glint = vec3(0.);
      for (int i = 0; i < 4; i++) { float far = float(i) * .8; glint += texture2D(uLamps, (at + vec2((dash - .5) * (.6 + far * .7), -far) - uLampAt) / ${LAMP_SPAN.toFixed(1)} + .5).rgb * (1. - float(i) * .2); }
      glint = min(glint, vec3(1.6)) * uLampPower * (.06 + .09 * step(.54, dash) + .22 * step(.68, dash) + min(foam, 1.) * .12);
      gl_FragColor = vec4(color * uSun + glint, mix(.80, .95, clamp(foam, 0., 1.)));
      #include <colorspace_fragment>
    }`,
});

const SAND = [[222, 178, 92], [201, 152, 74], [168, 121, 63]] as const, FACE = { stone: [[150, 104, 66], [116, 78, 56]], deep: [[112, 102, 128], [88, 80, 104]], basalt: [[84, 62, 56], [62, 46, 44]] } as const;
const GROUND_EDGE = 0.9;
/** 기지 코어 둘레에 돌을 깐 마당의 반지름(칸). */
export const YARD = 5.5;

/** 객실 아래로 내려다보이는 행성. */
const PLANET = { x: 9, y: -69, r: 9.5 };
function planetDots(ctx: CanvasRenderingContext2D, wx: number, wy: number, px: number, py: number): void {
  if (Math.hypot(wx + 0.5 - PLANET.x, wy + 0.5 - PLANET.y) > PLANET.r + 2) return;
  for (let j = 0; j < DOTS; j++) for (let i = 0; i < DOTS; i++) {
    const x = (wx + (i + 0.5) / DOTS - PLANET.x) / PLANET.r, y = (wy + (j + 0.5) / DOTS - PLANET.y) / PLANET.r, d = Math.hypot(x, y);
    if (d > 1.05) continue;
    if (d > 1) { ctx.fillStyle = 'rgba(110,220,200,.28)'; ctx.fillRect(px + i, py + j, 1, 1); continue; }
    const bend = 1 / Math.sqrt(Math.max(0.12, 1.1 - d * d)), u = x * bend * 3 + 40, v = y * bend * 3 + 40;
    const soil = smoothNoise(u, v, 81) * 0.62 + smoothNoise(u * 3, v * 3, 82) * 0.38, cloud = smoothNoise(u * 1.4, v * 4, 83) * 0.7 + smoothNoise(u * 4, v * 9, 84) * 0.3;
    const base = cloud > 0.68 ? [196, 228, 214] : soil > 0.62 ? [150, 128, 76] : soil > 0.5 ? [70, 138, 92] : soil > 0.46 ? [72, 156, 140] : [25, 78, 98];
    const light = 0.2 + Math.round(clamp(0.62 - x * 0.55 - y * 0.5, 0, 1) * 6) / 6 * 0.9;
    ctx.fillStyle = `rgb(${base.map((c) => Math.min(255, Math.round(c * light))).join(',')})`; ctx.fillRect(px + i, py + j, 1, 1);
  }
}

/** 타일마다 2D와 같은 땅 그림을 옮기고, 기슭의 모래와 턱의 흙을 덧칠한다. */
function* paint(world: WorldMap, ground: Ground, cx: number, cy: number): Generator<void, THREE.CanvasTexture> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CHUNK * DOTS;
  const ctx = canvas.getContext('2d')!, layer = ground.layer, at = (x: number, y: number): GroundType => { const to = { x: Math.floor(x), y: Math.floor(y), layer }; return world.isInBounds(to) ? world.getTile(to).ground : GroundType.RockFloor; };
  ctx.imageSmoothingEnabled = false;
  /** 용암 칸 안의 한 점에서 가장 가까운 뭍의 종류와 거리. */
  const shore = (x: number, y: number): [GroundType, number] => {
    let side = GroundType.Lava, gap = 9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const lx = Math.floor(x) + i, ly = Math.floor(y) + j, land = at(lx, ly); if (land === GroundType.Lava) continue;
      const far = Math.hypot(Math.max(lx - x, x - lx - 1, 0), Math.max(ly - y, y - ly - 1, 0));
      if (far < gap) { gap = far; side = land; }
    }
    return [side, gap];
  };
  for (let ty = 0; ty < CHUNK; ty++, yield) for (let tx = 0; tx < CHUNK; tx++) {
    const wx = cx * CHUNK + tx, wy = cy * CHUNK + ty, own = at(wx, wy);
    if (!world.isInBounds({ x: wx, y: wy, layer })) { ctx.fillStyle = '#0a0f16'; ctx.fillRect(tx * DOTS, ty * DOTS, DOTS, DOTS); continue; }
    if (layer > 0 && wy < TRAINING.SPACE) {
      const dy = wy - TRAINING.CABIN.y;
      if (cabinPart(wx, dy)) { cabinFloor(ctx, wx, dy, tx * DOTS, ty * DOTS); continue; }
      // 창밖은 우주이고, 아래로 가야 할 행성이 보인다.
      ctx.fillStyle = '#03060d'; ctx.fillRect(tx * DOTS, ty * DOTS, DOTS, DOTS);
      for (let k = 0; k < 2; k++) if (hash(wx, wy, 41 + k) < 0.4) { ctx.fillStyle = k ? '#ffffff' : '#5f7f9a'; ctx.fillRect(tx * DOTS + Math.floor(hash(wx, wy, 43 + k) * 15), ty * DOTS + Math.floor(hash(wx, wy, 45 + k) * 15), 1, 1); }
      planetDots(ctx, wx, wy, tx * DOTS, ty * DOTS);
      continue;
    }
    const lawn = new Set<number>(own === GroundType.Grass ? Array.from({ length: 64 }, (_, k) => k) : []);
    ctx.save(); ctx.scale(DOTS / 32, DOTS / 32);
    drawGround(ctx, own, wx, wy, 0, 0, 32, 32, tx * 32, ty * 32);
    if ([[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([i, j]) => at(wx + i!, wy + j!) !== own)) {
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
        const x = wx + (i + 0.5) / 8, y = wy + (j + 0.5) / 8;
        const other = at(x + (smoothNoise(x * 1.6, y * 1.6, 31) - 0.5) * GROUND_EDGE * 2, y + (smoothNoise(x * 1.6, y * 1.6, 32) - 0.5) * GROUND_EDGE * 2);
        if (own === GroundType.Lava) {
          // 용암은 제 칸을 넘지 않고, 굳은 바위가 들쭉날쭉 파고든다. 닿는 자리는 검게 식었다.
          const [side, gap] = shore(x, y);
          if (gap < 0.5) {
            const bite = gap - smoothNoise(x * 2.4, y * 2.4, 35) * 0.42 - hash(x * 8, y * 8, 36) * 0.06;
            if (bite < 0) drawGround(ctx, side, wx, wy, i * 4, j * 4, 4, 4, tx * 32 + i * 4, ty * 32 + j * 4);
            else if (bite < 0.13) { ctx.fillStyle = bite < 0.06 ? '#2a1412' : '#5e1f16'; ctx.fillRect(tx * 32 + i * 4, ty * 32 + j * 4, 4, 4); }
          }
          continue;
        }
        if (other === own || other === GroundType.Lava) continue;
        drawGround(ctx, other, wx, wy, i * 4, j * 4, 4, 4, tx * 32 + i * 4, ty * 32 + j * 4);
        if (other === GroundType.Grass) lawn.add(j * 8 + i); else lawn.delete(j * 8 + i);
      }
    }
    ctx.restore();
    // 그늘은 3D가 만들므로 풀밭 그림에 이미 칠해 둔 어두운 자락은 밝혀 둔다.
    ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = '#6a8438';
    if (lawn.size === 64) ctx.fillRect(tx * DOTS, ty * DOTS, DOTS, DOTS);
    else for (const k of lawn) ctx.fillRect(tx * DOTS + (k % 8) * 2, ty * DOTS + (k >> 3) * 2, 2, 2);
    ctx.globalCompositeOperation = 'source-over';
    if (!layer) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const x = wx + (i + 0.5) / 8, y = wy + (j + 0.5) / 8, rough = hash(x * 8, y * 8, 33), flow = ground.flow(x, y), [up, down] = ground.land.rises(x, y);
      const wet = flow > -0.42 + smoothNoise(x * 2, y * 2, 34) * 0.3, face = Math.min(Math.abs(up), Math.abs(down)) < 0.17;
      if (!wet && !face) continue;
      const [r, g, b] = wet ? SAND[flow > 0.3 ? 2 : rough < 0.25 ? 1 : 0]! : FACE[ground.land.rock(x - 0.5, y - 0.5)][rough < 0.25 ? 1 : 0]!;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(tx * DOTS + i * 2, ty * DOTS + j * 2, 2, 2);
    }
    // 판석: 한 장은 가로 한 칸 남짓이고 줄마다 어긋난다. 가장자리로 갈수록 이 빠진 듯 드문드문해진다.
    if (ground.paved(wx + 0.5, wy + 0.5) > 0 || ground.paved(wx, wy) > 0 || ground.paved(wx + 1, wy + 1) > 0) for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      const x = wx + (i + 0.5) / 8, y = wy + (j + 0.5) / 8, inside = ground.paved(x, y);
      if (inside <= 0 || own === GroundType.Lava || ground.flow(x, y) > -0.45) continue;
      const bent = y * 1.25 + (smoothNoise(x * 1.1, y * 1.1, 96) - 0.5) * 0.45, row = Math.floor(bent), u = x * 0.95 + hash(row, 0, 92) + (smoothNoise(x * 1.7, y * 1.7, 97) - 0.5) * 0.35, stone = Math.floor(u);
      if (hash(stone, row, 93) > inside * 1.25) continue;
      const seam = u - stone < 0.1 || bent - row < 0.13, tone = hash(stone, row, 94), grit = hash(x * 8, y * 8, 95);
      const [r, g, b] = seam ? [126, 112, 82] : tone < 0.33 ? [160, 148, 116] : tone < 0.66 ? [151, 141, 112] : [168, 153, 118];
      ctx.fillStyle = `rgb(${r - (grit < 0.18 ? 12 : 0)},${g - (grit < 0.18 ? 12 : 0)},${b - (grit < 0.18 ? 12 : 0)})`;
      ctx.fillRect(tx * DOTS + i * 2, ty * DOTS + j * 2, 2, 2);
    }
  }
  return pixelMap(canvas);
}

/** 칸마다의 바닥: 바탕 둘, 이음매, 점. 통로는 따로 칠한다. */
/** 칸마다의 바닥: 판 둘, 이음매, 밝은 자리. */
const DECKS: Record<CarId | 'aisle', readonly [string, string, string, string]> = {
  cargo: ['#57544a', '#504d44', '#2c2a25', '#7d7866'], seats: ['#4a4038', '#463c35', '#372f2a', '#5b4f45'], galley: ['#a59a86', '#5d5a52', '#403c36', '#c4b9a2'],
  gear: ['#515559', '#4a4e52', '#2b2e31', '#74797d'], bridge: ['#30353d', '#2b3037', '#1b1f25', '#4a525e'], aisle: ['#43464a', '#3d4044', '#1f2225', '#6b7075'],
};
function cabinFloor(ctx: CanvasRenderingContext2D, x: number, dy: number, px: number, py: number): void {
  const aisle = dy === 0 || dy === 1, car = carAt(x)?.id, edge = !car, floor = aisle || edge ? 'aisle' : car, [a, b, seam, light] = DECKS[floor];
  for (let j = 0; j < DOTS; j++) for (let i = 0; i < DOTS; i++) {
    const gx = x * DOTS + i, gy = (dy + 8) * DOTS + j, worn = smoothNoise(gx / 26, gy / 15, 61), speck = hash(gx, gy, 62);
    let tone = a;
    if (floor === 'seats') tone = (gx + gy) % 2 ? a : speck > 0.86 ? light : b; // 카펫의 올
    else if (floor === 'galley') tone = ((gx >> 3) + (gy >> 3)) & 1 ? a : b; // 두 색 타일
    else if (floor === 'cargo') { const u = ((gx % 8) + 8) % 8, v = ((gy % 8) + 8) % 8; tone = (u + v === 4 && u > 0 && u < 4) || (u - v === 2 && u > 4) ? light : gx >> 5 & 1 ? a : b; } // 미끄럼막이 무늬
    else if (floor === 'aisle') tone = gy % 4 === 0 || ((gx % 4) + 4) % 4 === 0 ? a : (gx >> 2) + (gy >> 2) & 1 ? '#2b2e32' : '#26292c'; // 아래가 비치는 발판
    else tone = (Math.floor(gx / 32) + Math.floor(gy / 32)) & 1 ? a : b;
    // 큰 판의 이음매와 나사.
    const mx = ((gx % 32) + 32) % 32, my = gy % 32;
    if (floor !== 'seats' && floor !== 'galley' && (mx === 0 || (my === 0 && !aisle))) tone = seam;
    else if ((floor === 'gear' || floor === 'bridge' || floor === 'cargo') && (mx === 3 || mx === 29) && (my === 3 || my === 29)) tone = light;
    if (floor === 'bridge' && (my === 16 || mx === 16) && speck > 0.12) tone = '#3f6f78'; // 바닥에 심은 길잡이 선
    ctx.fillStyle = tone; ctx.fillRect(px + i, py + j, 1, 1);
    // 밟혀서 닳은 자리와 기름때.
    if (worn > 0.62 && speck > 0.55) { ctx.fillStyle = '#ffffff12'; ctx.fillRect(px + i, py + j, 1, 1); } else if (worn < 0.36 && speck > 0.25) { ctx.fillStyle = '#0000002e'; ctx.fillRect(px + i, py + j, 1, 1); }
  }
  // 통로 가장자리의 쇠띠와 띄엄띄엄 켜진 발밑 등.
  if (aisle) { const y = py + (dy ? DOTS - 2 : 0); ctx.fillStyle = '#7d6a48'; ctx.fillRect(px, y, DOTS, 2); ctx.fillStyle = '#20150a'; ctx.fillRect(px, y + (dy ? 0 : 1), DOTS, 1); if (!(x & 1)) { ctx.fillStyle = '#ffe2a0'; ctx.fillRect(px + 7, y + (dy ? 1 : 0), 3, 1); } }
  // 문 앞의 빗금.
  const door = [1, -1].find((k) => aisle && !carAt(x + k));
  if (door) for (let j = 0; j < DOTS; j++) for (let i = 0; i < 4; i++) { ctx.fillStyle = (i + j + dy * DOTS) % 8 < 4 ? '#b58a34' : '#26241f'; ctx.fillRect(px + (door > 0 ? DOTS - 4 + i : i), py + j, 1, 1); }
}

export interface GroundPiece { readonly land: THREE.Mesh; readonly river: THREE.Mesh | null; dispose(): void }

/** 오래 걸리므로 줄마다 쉬어 간다. 부르는 쪽이 프레임마다 조금씩 이어 간다. */
export function* buildGround(world: WorldMap, ground: Ground, cx: number, cy: number): Generator<void, GroundPiece> {
  const W = SIDE + 3, high = new Float32Array(W * W), ox = cx * CHUNK, oy = cy * CHUNK;
  for (let j = 0; j < W; j++, yield) for (let i = 0; i < W; i++) high[j * W + i] = ground.height(ox + (i - 1) / CUT, oy + (j - 1) / CUT);
  const N = SIDE + 1, position = new Float32Array(N * N * 3), normal = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), flow = new Float32Array(N * N * 4), top = new Float32Array(N * N * 3), index: number[] = [], wet: number[] = [];
  const n = new THREE.Vector3();
  let river = false;
  for (let j = 0; j < N; j++, yield) for (let i = 0; i < N; i++) {
    const k = j * N + i, h = (j + 1) * W + i + 1, x = i / CUT, y = j / CUT, bank = ground.flow(ox + x, oy + y);
    position.set([x, high[h]!, y], k * 3);
    n.set((high[h - 1]! - high[h + 1]!) * CUT / 2, 1, (high[h - W]! - high[h + W]!) * CUT / 2).normalize().toArray(normal, k * 3);
    uv.set([i / SIDE, 1 - j / SIDE], k * 2);
    if (bank > -1.2) {
      const [dx, dy] = ground.land.drift(ox + x, oy + y), here = ground.surface(ox + x, oy + y);
      flow.set([bank, dx, dy, Math.min(1, Math.abs(ground.step(ox + x + dx * 0.2, oy + y + dy * 0.2) - ground.step(ox + x - dx * 0.2, oy + y - dy * 0.2)) * 2.5)], k * 4);
      top.set([x, here, y], k * 3); river = true;
    } else { flow[k * 4] = -9; top.set([x, high[h]! - 1, y], k * 3); }
  }
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
    index.push(a, c, b, b, c, d);
    if (river && [a, b, c, d].every((k) => flow[k * 4]! > -1.2) && [a, b, c, d].some((k) => top[k * 3 + 1]! > position[k * 3 + 1]!)) wet.push(a, c, b, b, c, d);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.BufferAttribute(position, 3));
  shape.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  shape.setIndex(index);
  const map = yield* paint(world, ground, cx, cy), material = new THREE.MeshLambertMaterial({ map }), land = new THREE.Mesh(shape, material);
  material.onBeforeCompile = earthy; material.customProgramCacheKey = () => 'ground';
  land.position.set(ox, 0, oy); land.receiveShadow = true;
  let stream: THREE.Mesh | null = null;
  if (wet.length) {
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.BufferAttribute(top, 3));
    sheet.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
    sheet.setIndex(wet);
    stream = new THREE.Mesh(sheet, water); stream.receiveShadow = true; stream.position.copy(land.position);
  }
  return { land, river: stream, dispose: () => { shape.dispose(); map.dispose(); material.dispose(); stream?.geometry.dispose(); } };
}
