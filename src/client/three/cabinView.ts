import * as THREE from 'three';
import { BULKHEADS, CABIN, cabinPart, TileObjectType as O } from '../../core';
import { blockSheet } from './blocks';
import { WALL } from './cabinModels';
import { modelOf } from './models';
import { cabinShapes } from './structures';
import { shared, solid } from './shade';

const PLAIN = solid({ blocks: blockSheet }), LIT = solid({ blocks: blockSheet, glow: 0.7, see: false });
/** 이만큼 다가가면 문이 열린다. */
const NEAR = 1.9;

/** 구조선에서 움직이는 것: 창밖의 우주와 칸 사이 문. */
export class CabinView {
  public readonly group = new THREE.Group();
  /** 문이 열리거나 닫히기 시작할 때. */
  public onDoor: ((x: number, open: boolean) => void) | null = null;
  /** 아직 쌓지 않은 모양. 눈을 뜨기 전에 조금씩 쌓아 두면 걸어갈 때 벽이 뒤늦게 나타나지 않는다. */
  private readonly ahead = cabinShapes();
  private readonly pots: THREE.Group[] = [];
  private readonly doors: { readonly x: number; readonly panels: readonly THREE.Group[]; open: number; wanted: boolean }[] = [];
  /** 뜯겨 나가면 유리와 창빛은 사라지고 문은 벽과 함께 날아간다. */
  public tear(pose: (x: number, z: number, out: THREE.Matrix4) => THREE.Matrix4): void {
    for (const mesh of this.panes) mesh.visible = false;
    for (const pot of this.pots) { pot.updateMatrix(); pot.matrixAutoUpdate = false; pot.matrix.premultiply(pose(pot.position.x, pot.position.z, new THREE.Matrix4())); pot.matrixWorldNeedsUpdate = true; }
    for (const door of this.doors) for (const panel of door.panels) { panel.updateMatrix(); panel.matrixAutoUpdate = false; panel.matrix.premultiply(pose(door.x + 0.5, panel.position.z, new THREE.Matrix4())); panel.matrixWorldNeedsUpdate = true; }
  }
  private readonly panes: THREE.Mesh[] = [];
  private readonly view = { uEye: { value: 0 }, uRun: { value: 0 }, uFall: { value: 0 }, uTime: shared.uTime };

  constructor() {
    const { SILL, HEAD, FRONT } = WALL, z = CABIN.y - CABIN.HALF_H + 0.5 + FRONT - 0.2, spots: number[] = [];
    for (const x of CABIN.WINDOWS) spots.push(x, SILL, z, x + 1, SILL, z, x + 1, HEAD, z, x, SILL, z, x + 1, HEAD, z, x, HEAD, z);
    const glass = new THREE.BufferGeometry(); glass.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
    const mesh = new THREE.Mesh(glass, new THREE.ShaderMaterial({
      uniforms: this.view,
      vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec3 vAt; uniform float uEye, uRun, uFall, uTime;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
        void main() {
          // 도트에 맞춰 찍는다.
          vec2 at = floor(vAt.xy / .05) * .05;
          vec3 tone = mix(vec3(.012, .02, .05), vec3(.03, .05, .11), smoothstep(.6, 1.9, at.y));
          // 별은 세 겹으로 뒤로 흐른다. 가까운 것은 길게 늘어진다.
          for (int k = 0; k < 3; k++) {
            float near = float(k) * .5 + .4, wide = .3 + near * (.5 + uFall * 1.5);
            vec2 p = vec2((at.x + uRun * near) / wide, at.y / .1 + float(k) * 17.); vec2 cell = floor(p);
            if (rnd(cell) > .93 && fract(p.x) < .16 + near * .2 + uFall * .4) tone = mix(vec3(.55, .7, .95), vec3(1.2), near * .7);
          }
          // 내려가야 할 행성. 걸어도 조금만 밀린다.
          vec2 mid = vec2(uEye * .9 + 2.6, -6.6 + uFall * 1.1), off = at - mid; float far = length(off), edge = 8.1;
          if (far < edge) {
            vec2 land = vec2(off.x * .8 + uRun * .03, off.y * 1.7); float n = soft(land * 1.3) * .65 + soft(land * 3.1) * .35;
            tone = n > .6 ? vec3(.36, .3, .5) : n > .46 ? vec3(.2, .42, .3) : vec3(.07, .2, .34);
            if (soft(land * vec2(1.1, 3.) + 9.) > .66) tone = mix(tone, vec3(.75, .85, .95), .6);
            tone *= .5 + .75 * smoothstep(edge - 1.6, edge, far);
          } else tone += vec3(.2, .5, .75) * pow(max(0., 1. - (far - edge) / .5), 2.) * .8;
          // 떨어질 때는 창밖이 불길로 덮인다.
          if (uFall > .3) {
            float lick = soft(vec2(at.x * 2.6, at.y * 1.2 - uTime * 7.)) + (1.9 - at.y) * .2;
            tone = mix(tone, lick > .85 ? vec3(1.7, 1.1, .4) : lick > .55 ? vec3(1.4, .5, .12) : vec3(.6, .14, .05), clamp((uFall - .3) * 1.4, 0., .92));
          }
          // 유리에 비친 빗금.
          if (mod(at.x + at.y * .6, 3.) < .16) tone += .05;
          gl_FragColor = vec4(tone, 1.);
        }`,
    }));
    mesh.frustumCulled = false;
    const beams = this.beams(); this.panes.push(mesh, beams);
    this.group.add(mesh, beams);
    const { body, lit } = modelOf(O.CabinDoor, 'panel', 1, 1, 0);
    for (const x of BULKHEADS) {
      const panels = [0, 1].map((k) => { const g = new THREE.Group(); g.add(new THREE.Mesh(body, PLAIN), new THREE.Mesh(lit!, LIT)); g.position.set(x + 0.5, 0, CABIN.y + k + 0.5); this.group.add(g); return g; });
      this.doors.push({ x, panels, open: 0, wanted: false });
    }
    // 저 별의 흙을 담은 화단. 위에 자란 것은 `scatter.ts`가 심는다.
    const pot = modelOf(O.CabinProp, 'planter', 1, 1, 0);
    for (let x = CABIN.LEFT; x <= CABIN.RIGHT; x++) for (let dy = -CABIN.HALF_H; dy <= CABIN.HALF_H; dy++) if (cabinPart(x, dy)?.what === 'plant') {
      const set = new THREE.Group(); set.add(new THREE.Mesh(pot.body, PLAIN), new THREE.Mesh(pot.lit!, LIT)); set.position.set(x + 0.5, 0, CABIN.y + dy + 0.5);
      this.group.add(set); this.pots.push(set);
    }
  }

  /** 창으로 비스듬히 드는 빛: 바닥에 떨어진 창 모양과, 먼지가 떠다니는 빛줄기. */
  private beams(): THREE.Mesh {
    const z = CABIN.y - CABIN.HALF_H + 1, at: number[] = [], uv: number[] = [], kind: number[] = [], lean = 1.5, long = 4.6;
    const quad = (x: number, y0: number, z0: number, y1: number, z1: number, k: number): void => {
      const a = [x, y0, z0], b = [x + 1, y0, z0], c = [x + 1 + lean, y1, z1], d = [x + lean, y1, z1];
      at.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); for (let n = 0; n < 6; n++) kind.push(k);
    };
    for (const x of CABIN.WINDOWS) { quad(x, 0.03, z + 0.1, 0.03, z + long, 0); quad(x, WALL.HEAD, z - 0.1, 0.05, z + long, 1); }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shape.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
      uniforms: this.view, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute float aKind; varying vec3 vAt; varying vec2 vUv; varying float vKind; void main() { vAt = position; vUv = uv; vKind = aKind; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec3 vAt; varying vec2 vUv; varying float vKind; uniform float uFall, uTime;
        float rnd(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main() {
          float side = smoothstep(0., .1, vUv.x) * smoothstep(1., .9, vUv.x), k;
          if (vKind < .5) {
            // 도트 단위로 성기게 풀리는 가장자리.
            vec2 dot = floor(vAt.xz * 16.);
            k = side * smoothstep(0., .16, vUv.y) * smoothstep(1., .45, vUv.y);
            k = floor(k * 4. + rnd(dot) * .8) / 4. * .16;
          } else {
            float haze = .75 + .25 * sin(vAt.x * 1.7 + uTime * .22) * sin(vAt.z * 1.3 - uTime * .16);
            k = side * smoothstep(1., .1, vUv.y) * .055 * haze;
          }
          float flick = 1. + uFall * .5 * sin(uTime * 23. + vAt.x);
          vec3 tone = mix(vec3(.62, .82, 1.), vec3(1.5, .55, .16), smoothstep(.25, .8, uFall));
          gl_FragColor = vec4(tone * k * flick, 1.);
        }`,
    }));
    mesh.frustumCulled = false; mesh.renderOrder = 3;
    return mesh;
  }

  /** `fall`은 떨어지는 정도(0~1), `speed`는 창밖이 흐르는 빠르기(칸/초). */
  public update(dt: number, player: { readonly x: number; readonly y: number }, eye: number, speed: number, fall: number, height: number): void {
    const { uEye, uRun, uFall } = this.view;
    uEye.value = eye; uRun.value = (uRun.value + dt * speed) % 5000; uFall.value += (fall - uFall.value) * (1 - Math.exp(-1.6 * dt));
    this.group.position.y = height;
    for (const from = performance.now(); this.ahead.length && performance.now() - from < 7;) { const { object, kind } = this.ahead.pop()!; modelOf(object, kind, 1, 1, 0); }
    for (const door of this.doors) {
      const wanted = Math.abs(player.x - door.x - 0.5) < NEAR && Math.abs(player.y - CABIN.y - 1) < 2.2;
      if (wanted !== door.wanted) { door.wanted = wanted; this.onDoor?.(door.x, wanted); }
      door.open += Math.sign(Number(wanted) - door.open) * Math.min(Math.abs(Number(wanted) - door.open), dt * 4.5);
      const slide = door.open * door.open * (3 - 2 * door.open);
      // 두 짝이 위아래로 갈라진다. 앞쪽 짝은 낮은 벽 아래로 가라앉는다.
      door.panels[0]!.position.z = CABIN.y + 0.5 - slide * 0.98;
      door.panels[1]!.position.y = -slide * 1.46;
    }
  }
}
