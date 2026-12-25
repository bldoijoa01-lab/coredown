import * as THREE from 'three';
import { pulse, type Lamp } from './lamps';
import { RISEN, TILT, shared } from './shade';

/** 불꽃이 이는 자리. `fire`는 너울거리는 불, `ember`는 떠오르는 불티, `mote`는 천천히 도는 빛 알갱이. */
export interface Fire { readonly x: number; readonly y: number; readonly z: number; readonly size: number; readonly kind: 'fire' | 'ember' | 'mote'; readonly color: string }
/** 빛나는 자리의 후광. */
export interface Halo { readonly x: number; readonly y: number; readonly z: number; readonly size: number; readonly lamp: Pick<Lamp, 'color' | 'power' | 'seed' | 'fire'> }

const BITS = 1400, HALOS = 160, KIND = { fire: 0, ember: 1, mote: 2 } as const, EACH = { fire: 17, ember: 4, mote: 6 } as const;
const tint = new THREE.Color(), attribute = (size: number, count: number): THREE.InstancedBufferAttribute => { const a = new THREE.InstancedBufferAttribute(new Float32Array(size * count), size); a.setUsage(THREE.DynamicDrawUsage); return a; };

/**
 * 불꽃과 불티, 불빛의 후광. 알갱이의 움직임은 시각만으로 정해지므로 하나씩 기억하지 않고 한 번에 그린다.
 */
export class Fires {
  public readonly group = new THREE.Group();
  private readonly bits = new THREE.InstancedBufferGeometry();
  private readonly glows = new THREE.InstancedBufferGeometry();
  private readonly from = attribute(4, BITS);
  private readonly how = attribute(3, BITS);
  private readonly tone = attribute(3, BITS);
  private readonly spot = attribute(4, HALOS);
  private readonly shine = attribute(3, HALOS);
  constructor() {
    const box = new THREE.BoxGeometry(1, 1, 1), sheet = new THREE.PlaneGeometry(1, 1);
    this.bits.index = box.index; this.bits.setAttribute('position', box.getAttribute('position')); this.bits.setAttribute('aFrom', this.from); this.bits.setAttribute('aHow', this.how); this.bits.setAttribute('aTone', this.tone);
    this.glows.index = sheet.index; this.glows.setAttribute('position', sheet.getAttribute('position')); this.glows.setAttribute('aSpot', this.spot); this.glows.setAttribute('aShine', this.shine);
    const bits = new THREE.Mesh(this.bits, new THREE.ShaderMaterial({
      uniforms: { uTime: shared.uTime },
      vertexShader: `
        attribute vec4 aFrom; attribute vec3 aHow, aTone; uniform float uTime; varying vec3 vTone;
        void main() {
          float seed = aHow.x, kind = aHow.y, one = aHow.z, size = aFrom.w, spin = seed * 6.283;
          vec3 at = aFrom.xyz; float big;
          if (kind < .5) {
            // 밑은 넓고 희고, 위로 갈수록 가늘고 붉다.
            float t = fract(uTime * (1.5 + one * .7) + seed), ring = (1. - t) * sqrt(one) * .11 * size;
            at += vec3(cos(spin) * ring + sin(uTime * 6. + aFrom.x * 3. + t * 4.) * .05 * t * size, t * (.5 - one * .2) * size, sin(spin) * ring);
            big = size * mix(.15, .035, t) * smoothstep(0., .12, t);
            vTone = t < .3 ? vec3(2.1, 1.75, .85) : t < .62 ? vec3(1.9, .95, .2) : vec3(1.35, .34, .08);
          } else if (kind < 1.5) {
            float t = fract(uTime * (.32 + one * .3) + seed);
            at += vec3(cos(spin) * .16 * size + sin(uTime * 2.4 + spin) * .14 * t + t * .3, t * (1. + one) * size, sin(spin) * .12 * size);
            big = .055 * (1. - t * t) * smoothstep(0., .1, t) * step(.25, fract(uTime * 5. * one + seed) + .5 - t * .5);
            vTone = aTone * mix(2.2, 1., t);
          } else {
            float t = fract(uTime * (.12 + one * .1) + seed), turn = spin + uTime * .7;
            at += vec3(cos(turn) * (.35 + one * .4) * size, t * 1.3 * size, sin(turn) * (.35 + one * .4) * size);
            big = .06 * sin(t * 3.1416);
            vTone = aTone * 1.7;
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(at + position * big, 1.);
        }`,
      fragmentShader: 'varying vec3 vTone; void main() { gl_FragColor = vec4(vTone, 1.); }',
    })), glows = new THREE.Mesh(this.glows, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec4 aSpot; attribute vec3 aShine; varying vec2 vAt; varying vec3 vShine;
        void main() { vAt = position.xy * 2.; vShine = aShine;
          // 카메라를 마주 보고, 제 물건에 묻히지 않게 앞으로 나온다.
          vec3 at = aSpot.xyz + vec3(position.x, position.y * ${RISEN.toFixed(4)}, -position.y * ${TILT.toFixed(4)}) * aSpot.w + vec3(0., ${TILT.toFixed(4)}, ${RISEN.toFixed(4)}) * .9;
          gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`,
      fragmentShader: 'varying vec2 vAt; varying vec3 vShine; void main() { float k = max(0., 1. - length(vAt)); gl_FragColor = vec4(vShine * (k * k * .55 + pow(k, 6.) * .5), 1.); }',
    }));
    bits.frustumCulled = glows.frustumCulled = false; glows.renderOrder = 5;
    this.group.add(bits, glows);
  }

  /** `strong`은 후광의 짙기(밤에 짙다). `few`면 불티를 덜 그린다. */
  public draw(fires: readonly Fire[], halos: readonly Halo[], strong: number, few: boolean): void {
    let n = 0;
    for (const f of fires) {
      const count = few ? Math.ceil(EACH[f.kind] * 0.6) : EACH[f.kind]; tint.set(f.color);
      for (let k = 0; k < count && n < BITS; k++, n++) {
        const spark = f.kind === 'fire' && k >= count - 3, seed = (k * 0.618 + f.x * 0.37 + f.z * 0.73) % 1, one = (k * 0.755 + f.x * 0.19) % 1;
        this.from.setXYZW(n, f.x, f.y + (spark ? 0.2 : 0), f.z, f.size); this.how.setXYZ(n, Math.abs(seed), spark ? KIND.ember : KIND[f.kind], Math.abs(one)); this.tone.setXYZ(n, tint.r, tint.g, tint.b);
      }
    }
    this.bits.instanceCount = n;
    n = 0;
    for (const h of halos) {
      if (n >= HALOS) break;
      const k = strong * h.lamp.power * pulse(h.lamp, shared.uTime.value) ** 2; tint.set(h.lamp.color);
      this.spot.setXYZW(n, h.x, h.y, h.z, h.size); this.shine.setXYZ(n++, tint.r * k, tint.g * k, tint.b * k);
    }
    this.glows.instanceCount = n;
    for (const a of [this.from, this.how, this.tone, this.spot, this.shine]) a.needsUpdate = true;
  }
}
