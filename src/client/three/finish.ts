import * as THREE from 'three';

const quad = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, depthTest: false, depthWrite: false,
});

/** 작은 화면에 그린 뒤 도트를 키우고, 모서리를 살리고, 위아래를 흐려 미니어처처럼 보이게 한다. */
export class Finish {
  public blur = true;
  public texel = 2;
  /** 한 장에 쓰는 도트의 수. */
  public dots = 5e5;
  public width = 1;
  public height = 1;
  private readonly scene = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
  private readonly soft = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.HalfFloatType, depthBuffer: false });
  private readonly eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly stage = new THREE.Scene().add(this.sheet);
  private readonly common = { uScene: { value: this.scene.texture }, uSoft: { value: this.soft.texture }, uDepth: { value: this.scene.depthTexture }, uSize: { value: new THREE.Vector2() }, uRange: { value: 1 }, uShift: { value: new THREE.Vector2() }, uPane: { value: new THREE.Vector2() }, uTexel: { value: 1 }, uBlur: { value: 1 }, uNight: { value: 0 }, uHero: { value: new THREE.Vector3(-999, -999, 0) } };
  private readonly spread = quad(`
    uniform sampler2D uScene; uniform vec2 uSize; uniform float uBlur; varying vec2 vUv;
    void main() {
      float off = max(0., abs(vUv.y - .48) - .26) / .26, r = 1.8 + off * off * 6. * uBlur;
      vec3 sum = vec3(0.); float all = 0.;
      for (int i = 0; i < 22; i++) {
        float k = (float(i) + .5) / 22., a = float(i) * 2.39996;
        vec3 c = texture2D(uScene, vUv + vec2(cos(a), sin(a)) * sqrt(k) * r / uSize).rgb;
        float w = 1. + max(0., dot(c, vec3(.33)) - .7) * 2.; sum += c * w; all += w;
      }
      gl_FragColor = vec4(sum / all, 1.);
    }`, this.common);
  private readonly last = quad(`
    uniform sampler2D uScene, uSoft, uDepth; uniform vec2 uSize, uShift, uPane; uniform float uTexel; uniform float uRange, uBlur, uNight; uniform vec3 uHero; varying vec2 vUv;
    float deep(vec2 at) { return texture2D(uDepth, at).r * uRange; }
    void main() {
      vec2 uv = (gl_FragCoord.xy - uPane * .5) / uTexel / uSize + .5 + uShift / uSize, at = (floor(uv * uSize) + .5) / uSize, px = 1. / uSize;
      vec3 color = texture2D(uScene, at).rgb;
      // 튀어나온 모서리는 볕을 머금고, 뒤와 떨어진 가장자리는 살짝 어둡다. 도트 한 층의 턱(0.09쯤)에는 걸리지 않게 해 층마다 줄이 생기지 않는다.
      float d = deep(at), l = deep(at - vec2(px.x, 0.)), r = deep(at + vec2(px.x, 0.)), u = deep(at + vec2(0., px.y)), b = deep(at - vec2(0., px.y));
      float bend = max(l + r - 2. * d, u + b - 2. * d), gap = max(max(l, r), max(u, b)) - d, hide = d - min(min(l, r), min(u, b));
      color *= 1. + .34 * smoothstep(.11, .2, bend) * (1. - smoothstep(.25, .6, gap));
      color *= 1. - .28 * smoothstep(.45, 1.1, hide);
      // 뒤와 뚝 떨어진 위·옆 가장자리에만 빛을 걸어, 어두워도 물건과 몸의 모양이 읽히게 한다. 층의 턱은 걸리지 않는다.
      float edge = smoothstep(.3, .7, max(max(l, r), u) - d);
      color += edge * uNight * (color * .35 + vec3(.035, .06, .11));
      color += edge * (1. - smoothstep(16., 26., length((at * uSize - uHero.xy) * vec2(1., .7)))) * step(abs(d - uRange * uHero.z), 1.6) * (color * .3 + vec3(.14, .12, .08));
      vec3 soft = texture2D(uSoft, uv).rgb;
      color = mix(color, soft, smoothstep(.27, .38, abs(vUv.y - .48)) * uBlur);
      color += max(soft - .68, 0.) * (.3 + uNight * .35);
      color = mix(vec3(dot(color, vec3(.3, .59, .11))), color, 1.08);
      color = color / (1. + max(color - .8, 0.) * .55);
      vec2 mid = vUv - .5; color *= 1. - dot(mid, mid) * .55;
      gl_FragColor = vec4(max(color, 0.), 1.);
      #include <colorspace_fragment>
    }`, this.common);

  constructor(private readonly renderer: THREE.WebGLRenderer) { this.sheet.frustumCulled = false; }

  public resize(w: number, h: number): void {
    const real = Math.max(1, this.renderer.getPixelRatio());
    // 어느 화면에서나 도트가 50만 개쯤이라 폰도 PC와 비슷하게 그린다.
    this.texel = Math.max(1, Math.round(Math.sqrt(w * h * real * real / this.dots)));
    // 흔들림과 도트 맞춤에 밀려도 가장자리가 비지 않게 두 줄 더 그린다.
    this.width = Math.ceil(w * real / this.texel) + 2; this.height = Math.ceil(h * real / this.texel) + 2;
    this.scene.setSize(this.width, this.height); this.soft.setSize(this.width, this.height);
    this.common.uSize.value.set(this.width, this.height); this.common.uTexel.value = this.texel; this.renderer.getDrawingBufferSize(this.common.uPane.value);
  }

  public render(scene: THREE.Scene, camera: THREE.OrthographicCamera, shift: THREE.Vector2, night: number, hero: THREE.Vector3): void {
    const { common, renderer } = this;
    common.uRange.value = camera.far - camera.near; common.uShift.value.copy(shift); common.uBlur.value = this.blur ? 1 : 0; common.uNight.value = night; common.uHero.value.copy(hero);
    renderer.setRenderTarget(this.scene); renderer.render(scene, camera);
    this.sheet.material = this.spread; renderer.setRenderTarget(this.soft); renderer.render(this.stage, this.eye);
    this.sheet.material = this.last; renderer.setRenderTarget(null); renderer.render(this.stage, this.eye);
  }
}
