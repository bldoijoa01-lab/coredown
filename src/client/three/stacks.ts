import * as THREE from 'three';
import { hash, smoothNoise } from '../render/pixelRefine';
import { lamplit, peek, pixelMap } from './shade';

/**
 * 도트 그림을 층층이 쌓아 만든 입체(스프라이트 스태킹). 물건을 가로로 저민 그림을 아래부터 한 장씩 겹치므로,
 * 옆면도 층마다의 도트가 보인다. 그림마다 도트가 향한 쪽을 함께 적어 두어 해와 불빛을 제대로 받는다.
 */
export const STACKS = ['cragA', 'cragB', 'cragC', 'slabA', 'slabB', 'slabC', 'mass', 'rockA', 'rockB', 'rockC', 'crystal'] as const;
export type StackKind = typeof STACKS[number];

/** 타일 한 칸의 도트 수와 그림 한 장의 한 변. */
export const DOT = 16, CELL = 20;
const WIDE = 512, ROW = Math.floor(WIDE / CELL);

type V3 = readonly [number, number, number];
interface Face { readonly n: V3; readonly o: number }
interface Block { readonly mid: V3; readonly faces: readonly Face[]; readonly tone: number }
/** 도트 하나: 밝기와 향한 쪽. 비었으면 null. */
export type Dot = { readonly tone: number; readonly n: V3 } | null;
interface Model { readonly low: number; readonly high: number; readonly layers: number; dot(x: number, y: number, z: number): Dot }

const unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** 여러 면으로 깎인 돌덩이 하나. `r`은 가로 반지름, `h`는 윗면의 높이. */
function chunk(salt: number, mid: V3, r: number, h: number, sides: number, tone = 1, steep = 0.2): Block {
  const k = (n: number): number => hash(n, salt, 88), faces: Face[] = [], from = k(0) * 6.28;
  for (let i = 0; i < sides; i++) { const a = from + (i + (k(i + 1) - 0.5) * 0.5) / sides * 6.283; faces.push({ n: unit(Math.cos(a), steep * (0.4 + k(i + 20) * 1.2), Math.sin(a)), o: r * (0.86 + k(i + 40) * 0.24) }); }
  // 어깨를 비스듬히 쳐 내고, 윗면은 한쪽으로 조금 기운다.
  for (let i = 0; i < 3; i++) { const a = from + (i + k(i + 60) * 0.6) * 2.1; faces.push({ n: unit(Math.cos(a), 1.05, Math.sin(a)), o: (r + h) * (0.6 + k(i + 70) * 0.1) }); }
  faces.push({ n: unit((k(80) - 0.5) * 0.34, 1, (k(81) - 0.5) * 0.34), o: h });
  return { mid, faces, tone };
}

/** 돌덩이를 모아 놓은 모양. 맞닿은 틈은 어둡고, 모서리는 닳아 밝다. */
function boulders(blocks: readonly Block[], low: number, high: number, layers: number, salt: number): Model {
  return { low, high, layers, dot(x, y, z) {
    let best = -9, next = -9, edge = 0, block = blocks[0]!, face = block.faces[0]!;
    for (const b of blocks) {
      let d = 9, second = 9, by = b.faces[0]!;
      for (const f of b.faces) { const gap = f.o - (x - b.mid[0]) * f.n[0] - (y - b.mid[1]) * f.n[1] - (z - b.mid[2]) * f.n[2]; if (gap < d) { second = d; d = gap; by = f; } else if (gap < second) second = gap; }
      if (d > best) { next = best; best = d; block = b; face = by; edge = second - d; } else if (d > next) next = d;
    }
    if (best <= 0) return null;
    const i = Math.round(x * DOT), k = Math.round(z * DOT), j = Math.round(y * DOT);
    let tone = block.tone * (0.94 + smoothNoise(i / 3 + salt * 7, (k + j * 1.7) / 3, 89) * 0.12);
    if (best - next < 0.05 && next > -0.02) tone *= 0.62;
    else if (edge < 0.035 && face.n[1] > 0.25 && face.n[1] < 1) tone *= 1.2;
    else if (hash(i, k * 31 + j, salt) > 0.93) tone *= 0.82;
    return { tone, n: face.n };
  } };
}

const at = (x: number, y: number, z: number): V3 => [x, y, z];
/** 바위산 한 칸의 몸통: 이웃 칸과 맞물리도록 밑은 칸을 넘친다. */
const cliff = (salt: number, more: readonly Block[]): Model => { const m = boulders([chunk(salt, at(0, 0, 0), 0.6, 0.6, 9, 0.9, 0.1), ...more], -0.3, 1.24, 20, salt); return { ...m, dot: (x, y, z) => Math.max(Math.abs(x), Math.abs(z)) > 0.57 ? null : m.dot(x, y, z) }; };
/** 바위산 안쪽: 칸을 꽉 채운 너럭바위. */
const slab = (salt: number, more: readonly Block[]): Model => boulders([{ mid: [0, 0, 0], tone: 0.92, faces: [{ n: [1, 0, 0], o: 0.61 }, { n: [-1, 0, 0], o: 0.61 }, { n: [0, 0, 1], o: 0.61 }, { n: [0, 0, -1], o: 0.61 }, { n: [0, 1, 0], o: 0.8 }] }, ...more], 0.12, 1.12, 13, salt);

/** 비스듬히 뻗은 결정 기둥들. */
const SPIKES = [[0, 0, 0.17, 0.98, 0.1, 0.03], [0.26, 0.12, 0.13, 0.62, 0.24, 0.1], [-0.24, 0.14, 0.14, 0.7, -0.24, 0.08], [0.05, 0.28, 0.1, 0.44, 0.05, 0.22]] as const;
const crystal: Model = { low: 0, high: 1, layers: 16, dot(x, y, z) {
  let found: Dot = null, near = 0;
  for (const [cx, cz, r, h, lx, lz] of SPIKES) {
    const t = y / h, wide = t > 0.62 ? r * (1 - (t - 0.62) / 0.38) : r * (0.8 + t * 0.3);
    if (t > 1) continue;
    for (let k = 0, deep = 9, by = 0; k < 6; k++) {
      const a = k * 1.0472 + 0.3, gap = wide - (x - cx - lx * t) * Math.cos(a) - (z - cz - lz * t) * Math.sin(a);
      if (gap < deep) { deep = gap; by = a; }
      if (k === 5 && deep > near) { near = deep; found = { tone: (0.72 + t * 0.42) * (Math.abs(((by * 3) % 2) - 1) > 0.5 ? 1.12 : 0.9) * (deep > wide * 0.72 ? 1.25 : 1), n: unit(Math.cos(by), t > 0.62 ? 0.8 : 0.1, Math.sin(by)) }; }
    }
  }
  return found;
} };

export const MODELS: Readonly<Record<StackKind, Model>> = {
  cragA: cliff(3, [chunk(31, at(-0.14, 0, -0.1), 0.4, 1.06, 6), chunk(32, at(0.26, 0, 0.16), 0.33, 0.84, 6, 1.06), chunk(33, at(-0.22, 0, 0.34), 0.25, 0.6, 5, 0.96)]),
  cragB: cliff(5, [chunk(51, at(0.12, 0, -0.14), 0.42, 0.94, 7), chunk(52, at(-0.3, 0, 0.12), 0.28, 1.16, 5, 1.05), chunk(53, at(0.28, 0, 0.32), 0.26, 0.56, 5, 0.94)]),
  cragC: cliff(7, [chunk(71, at(0, 0, 0), 0.5, 0.88, 7, 1.02), chunk(72, at(0.2, 0, -0.24), 0.26, 1.2, 5, 0.96), chunk(73, at(-0.3, 0, 0.3), 0.22, 0.7, 5, 1.05)]),
  slabA: slab(11, [chunk(111, at(-0.16, 0, -0.1), 0.38, 0.98, 6), chunk(112, at(0.3, 0, 0.24), 0.24, 0.9, 5, 1.05)]),
  slabB: slab(13, [chunk(131, at(0.18, 0, -0.18), 0.32, 1.06, 6, 1.04), chunk(132, at(-0.26, 0, 0.22), 0.26, 0.88, 5)]),
  slabC: { ...slab(23, []), high: 0.79, layers: 9 },
  mass: boulders([{ mid: [0, 0, 0], tone: 1, faces: [{ n: [0, 1, 0], o: 1 }] }, chunk(151, at(0.1, 0, -0.1), 0.4, 1.1, 6, 1.1)], 0.94, 1.1, 3, 15),
  rockA: boulders([chunk(171, at(-0.06, 0, -0.03), 0.31, 0.5, 6), chunk(172, at(0.27, 0, 0.14), 0.18, 0.26, 5, 0.94), chunk(173, at(-0.2, 0, 0.28), 0.14, 0.18, 5, 1.04)], -0.08, 0.56, 10, 17),
  rockB: boulders([chunk(191, at(0, 0, 0), 0.36, 0.42, 7), chunk(192, at(-0.3, 0, 0.16), 0.16, 0.24, 5, 1.05)], -0.08, 0.5, 9, 19),
  rockC: boulders([chunk(211, at(0.08, 0, -0.06), 0.25, 0.66, 5), chunk(212, at(-0.17, 0, 0.08), 0.22, 0.36, 6, 0.95)], -0.08, 0.72, 12, 21),
  crystal,
};

const cells = (): Map<StackKind, number> => { const first = new Map<StackKind, number>(); let n = 0; for (const kind of STACKS) { first.set(kind, n); n += MODELS[kind].layers; } return first; };
/** 층의 높이. 칸 수가 정해져 있어 늘여 심으면 층 사이가 벌어진다. */
const rise = (m: Model, k: number): number => m.low + (m.high - m.low) * k / (m.layers - 1);

let sheets: { readonly paint: THREE.Texture; readonly facing: THREE.Texture } | null = null;
/** 모든 층의 그림과, 도트마다 향한 쪽을 적은 그림. */
function stackSheets(): NonNullable<typeof sheets> {
  if (sheets) return sheets;
  const draw = (): { ctx: CanvasRenderingContext2D; image: ImageData } => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = WIDE; const ctx = canvas.getContext('2d')!; return { ctx, image: ctx.createImageData(WIDE, WIDE) }; };
  const paint = draw(), facing = draw(), first = cells();
  for (const kind of STACKS) for (let k = 0, m = MODELS[kind]; k < m.layers; k++) for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
    const dot = m.dot((i + 0.5 - CELL / 2) / DOT, rise(m, k), (j + 0.5 - CELL / 2) / DOT), cell = first.get(kind)! + k, to = ((Math.floor(cell / ROW) * CELL + j) * WIDE + (cell % ROW) * CELL + i) * 4;
    if (!dot) continue;
    const v = Math.min(255, dot.tone * 200);
    paint.image.data.set([v, v, v, 255], to); facing.image.data.set([...dot.n.map((c) => c * 127 + 128), 255], to);
  }
  for (const s of [paint, facing]) s.ctx.putImageData(s.image, 0, 0);
  const make = (canvas: HTMLCanvasElement): THREE.Texture => { const t = pixelMap(canvas); t.flipY = false; t.colorSpace = THREE.NoColorSpace; return t; };
  return sheets = { paint: make(paint.ctx.canvas), facing: make(facing.ctx.canvas) };
}

/** 위의 두 층에 덮여 어느 쪽에서도 보이지 않는 속의 네모(0~1). 둘레 네 도트는 비스듬히 보이므로 남긴다. */
function covered(m: Model, k: number): readonly [number, number, number, number] | null {
  if (k > m.layers - 3) return null;
  const full = (x0: number, z0: number, x1: number, z1: number): boolean => {
    for (const up of [k + 1, k + 2]) for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) if (!m.dot((i + 0.5 - CELL / 2) / DOT, rise(m, up), (j + 0.5 - CELL / 2) / DOT)) return false;
    return true;
  };
  for (let r = CELL / 2; r > 5; r--) { const a = CELL / 2 - r, b = CELL / 2 + r; if (full(a, a, b, b)) { const s = (a + 4) / CELL, e = (b - 4) / CELL; return [s, s, e, e]; } }
  return null;
}

/** 한 종류의 층을 위에서부터 늘어놓은 판. 위층이 먼저 그려져 가려진 도트는 칠하지 않는다. */
export function stackShape(kind: StackKind): THREE.BufferGeometry {
  const m = MODELS[kind], first = cells().get(kind)!, half = CELL / DOT / 2, spots: number[] = [], uvs: number[] = [], normals: number[] = [], tints: number[] = [], index: number[] = [], layer: number[] = [];
  for (let k = m.layers - 1; k >= 0; k--) {
    const y = rise(m, k), cell = first + k, u = (cell % ROW) * CELL / WIDE, v = Math.floor(cell / ROW) * CELL / WIDE, s = CELL / WIDE;
    // 밑동은 그늘져 어둡다.
    const deep = kind === 'crystal' ? 1 : 0.62 + 0.38 * Math.min(1, Math.max(0, y / 0.4));
    const core = covered(m, k), strips = core ? [[0, 0, 1, core[1]], [0, core[3], 1, 1], [0, core[1], core[0], core[3]], [core[2], core[1], 1, core[3]]] : [[0, 0, 1, 1]];
    for (const [x0, z0, x1, z1] of strips as number[][]) {
      const n = spots.length / 3;
      for (const [i, j] of [[x0, z0], [x0, z1], [x1, z1], [x1, z0]] as [number, number][]) { spots.push((i * 2 - 1) * half, y, (j * 2 - 1) * half); uvs.push(u + i * s, v + j * s); normals.push(0, 1, 0); tints.push(deep, deep, deep); layer.push(k); }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }
  const shape = new THREE.BufferGeometry(), set = (name: string, data: number[], size: number) => shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
  set('position', spots, 3); set('uv', uvs, 2); set('normal', normals, 3); set('color', tints, 3); set('aLayer', layer, 1); shape.setIndex(index);
  return shape;
}

/** 쌓은 그림의 재질. `rocky`면 옆면에 지층이 이어지고, 볕을 받는 윗면에 이끼가 낀다. `glow`는 스스로 내는 빛이다. */
export function stacked({ rocky = false, glow = 0 }: { readonly rocky?: boolean; readonly glow?: number }): THREE.MeshLambertMaterial {
  const { paint, facing } = stackSheets(), material = new THREE.MeshLambertMaterial({ map: paint, alphaTest: 0.5, vertexColors: true, color: new THREE.Color().setScalar(255 / 200) });
  material.onBeforeCompile = (shader) => {
    lamplit(shader); shader.uniforms.uFacing = { value: facing };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uJolt; varying vec4 vTurn; varying float vTall;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec2 root = instanceMatrix[3].xz; vTurn = vec4(normalize(instanceMatrix[0].xyz).xz, normalize(instanceMatrix[2].xyz).xz); vTall = (instanceMatrix * vec4(transformed, 1.)).y;
      if (uJolt.z > 0. && all(lessThan(abs(root - uJolt.xy), vec2(.52)))) transformed.x += sin(uTime * 90.) * uJolt.z * (.04 + max(position.y, 0.) * .05);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFacing; varying vec4 vTurn; varying float vTall;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 lean = texture2D(uFacing, vMapUv).xyz * 2. - 1.; vec3 facing = normalize(vec3(vTurn.xy * lean.x + vTurn.zw * lean.z, lean.y).xzy);
        ${rocky ? `vec2 spot = (floor(vLampAt * ${DOT}.) + .5) / ${DOT}.;
        float bed = vTall * 9. + sin(spot.x * .9) * .8 + sin(spot.y * 1.3 + spot.x * .4) * .6, band = fract(sin(floor(bed) * 12.99) * 43758.5);
        diffuseColor.rgb *= mix(1., .8 + band * .34, (1. - smoothstep(.45, .8, facing.y)) * .8);
        // 너럭바위의 윗면은 칸을 가로질러 얼룩지고 금이 간다.
        if (facing.y > .97) {
          vec2 wave = spot + vec2(sin(spot.y * 1.9), sin(spot.x * 1.7)) * .55 + vec2(sin(spot.y * 5.3), cos(spot.x * 4.7)) * .12;
          vec2 slabAt = wave * vec2(.42, .5); slabAt.x += floor(slabAt.y) * .37; vec2 rim = min(fract(slabAt), 1. - fract(slabAt)) / vec2(.42, .5);
          diffuseColor.rgb *= min(rim.x, rim.y) < .05 ? .6 : min(rim.x, rim.y) < .12 ? 1.12 : .92 + .16 * fract(sin(dot(floor(slabAt), vec2(41.3, 17.7))) * 4375.5);
        }
        // 흙빛 바위에만 이끼가 낀다. 지하의 보랏빛 돌과 화산의 검은 돌은 맨살이다.
        float damp = sin(spot.x * 1.1 + sin(spot.y * .7) * 1.6) + sin(spot.y * 1.7 - spot.x * .6) + (fract(sin(dot(floor(spot * ${DOT}.), vec2(12.9898, 78.233))) * 43758.5453) - .5) * 1.3;
        if (vColor.r > vColor.b * 2. && facing.y > .55 && damp > .75) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16, .27, .06) * (.7 + dot(diffuseColor.rgb, vec3(.8))), damp > 1.15 ? .85 : .45);` : ''}`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize((viewMatrix * vec4(facing, 0.)).xyz); vec3 nonPerturbedNormal = normal;');
    if (glow) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`);
    else peek(shader);
  };
  material.customProgramCacheKey = () => `stack${rocky}${glow}`;
  return material;
}

/** 그림자를 드리울 때는 층을 조금 낮추고 좁혀, 제 층끼리 그늘져 줄무늬가 생기지 않게 한다. 세 층에 하나만 그려도 빈틈이 없다. */
export function stackShadow(): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial({ map: stackSheets().paint, alphaTest: 0.5, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLayer;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.xz *= .86; transformed.y -= .17;\n if (mod(aLayer, 3.) > .5) transformed = vec3(0., -9., 0.);'); };
  return material;
}
