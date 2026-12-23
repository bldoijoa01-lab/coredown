import { Container, Texture, TilingSprite } from 'pixi.js';
import { smoothNoise } from './pixelSprites';

const SIZE = 256;
const TONE_SCALE = 4;
const CLOUD_SCALE = 5;

function bake(size: number, paint: (x: number, y: number) => readonly [number, number, number, number]): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) image.data.set(paint(x, y), (y * size + x) * 4);
  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'linear';
  return texture;
}

/** 반복해도 이음매가 없는 부드러운 얼룩. paint가 잡음 값(0~1)을 색으로 바꾼다. */
function blotches(salt: number, paint: (v: number) => readonly [number, number, number, number]): Texture {
  return bake(SIZE, (x, y) => paint(smoothNoise(x / 64, y / 64, salt, 4) * 0.5 + smoothNoise(x / 32, y / 32, salt + 1, 8) * 0.32 + smoothNoise(x / 16, y / 16, salt + 2, 16) * 0.18));
}

/** 언덕의 볕과 그늘. 높낮이를 정해 두고 왼쪽 위에서 비춘 빛으로 비탈을 칠한다(땅은 실제로 평평하다). */
function hills(): Texture {
  const size = SIZE * 2, high = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    high[y * size + x] = smoothNoise(x / 32, y / 32, 612, 16) * 26 + smoothNoise(x / 16, y / 16, 613, 32) * 6;
  }
  return bake(size, (x, y) => {
    const at = (i: number, j: number) => high[((y + j + size) % size) * size + (x + i + size) % size]!;
    const slope = ((at(2, 0) - at(-2, 0)) * 0.7 + (at(0, 2) - at(0, -2))) / 4;
    // 만화처럼 볕과 그늘을 두 단계씩 나누고 경계만 살짝 푼다.
    const raw = Math.abs(slope) * 1.3, step = (from: number) => Math.max(0, Math.min(1, (raw - from) * 9)), v = Math.sign(slope) * (step(0.22) * 0.5 + step(0.62) * 0.5);
    return v > 0 ? [255, 238, 150, v * 58] : [34, 58, 62, -v * 84];
  });
}

/** 땅에 언덕의 볕과 그늘을 깔고, 바람 자락과 구름 그림자를 흘린다. */
export class GroundTone {
  public readonly container = new Container();
  private readonly tone: TilingSprite;
  private readonly clouds: TilingSprite;
  /** 풀밭을 쓸고 지나가는 밝은 바람 자락. */
  private readonly gusts: TilingSprite;
  private drift = 0;
  private cover = 0;

  constructor() {
    this.tone = new TilingSprite({ width: 1, height: 1, texture: hills() });
    this.gusts = new TilingSprite({ width: 1, height: 1, texture: bake(SIZE, (x, y) => {
      const band = smoothNoise(x / 32, y / 32, 823, 8);
      const ripple = Math.sin((x * 2 + y * 3) / SIZE * Math.PI * 2 * 3 + band * 7);
      return [255, 250, 190, Math.max(0, ripple - 0.72) / 0.28 * Math.max(0, band - 0.3) * 58];
    }) });
    this.clouds = new TilingSprite({ width: 1, height: 1, texture: blotches(733, (v) => [22, 44, 66, Math.max(0, Math.min(1, (v - 0.55) * 30)) * 58]) });
    this.tone.tileScale.set(TONE_SCALE);
    this.clouds.tileScale.set(CLOUD_SCALE);
    this.gusts.tileScale.set(1.6);
    this.container.addChild(this.tone, this.gusts, this.clouds);
  }

  /** 카메라 중심과 화면 크기는 월드 픽셀 단위다. */
  public update(dt: number, camX: number, camY: number, viewW: number, viewH: number, cloudy: boolean): void {
    this.drift += dt * 7;
    this.cover += ((cloudy ? 1 : 0) - this.cover) * Math.min(1, dt * 0.8);
    this.clouds.alpha = this.cover;
    this.clouds.visible = this.cover > 0.01;
    const left = camX - viewW / 2 - 64, top = camY - viewH / 2 - 64;
    for (const layer of [this.tone, this.gusts, this.clouds]) {
      layer.position.set(left, top);
      layer.width = viewW + 128;
      layer.height = viewH + 128;
      const move = layer === this.clouds ? this.drift : layer === this.gusts ? this.drift * 5 : 0;
      layer.tilePosition.set(move - left, move * 0.4 - top);
    }
  }

  public dispose(): void {
    this.tone.texture.destroy(true);
    this.clouds.texture.destroy(true);
    this.gusts.texture.destroy(true);
    this.container.destroy({ children: true });
  }
}
