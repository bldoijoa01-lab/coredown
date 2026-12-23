import { Container, Texture, TilingSprite } from 'pixi.js';
import { smoothNoise } from './pixelSprites';

const SIZE = 256;
const TONE_SCALE = 4;
const CLOUD_SCALE = 5;

/** 반복해도 이음매가 없는 부드러운 얼룩. paint가 잡음 값(0~1)을 색으로 바꾼다. */
function blotches(salt: number, paint: (v: number) => readonly [number, number, number, number]): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const v = smoothNoise(x / 64, y / 64, salt, 4) * 0.5 + smoothNoise(x / 32, y / 32, salt + 1, 8) * 0.32 + smoothNoise(x / 16, y / 16, salt + 2, 16) * 0.18;
    image.data.set(paint(v), (y * SIZE + x) * 4);
  }
  ctx.putImageData(image, 0, 0);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = 'linear';
  return texture;
}

/** 같은 무늬가 되풀이되어 보이지 않게 땅의 밝기를 넓게 바꾸고, 낮에는 구름 그림자를 흘린다. */
export class GroundTone {
  public readonly container = new Container();
  private readonly tone: TilingSprite;
  private readonly clouds: TilingSprite;
  private drift = 0;
  private cover = 0;

  constructor() {
    this.tone = new TilingSprite({ width: 1, height: 1, texture: blotches(611, (v) => v > 0.5
      ? [255, 226, 130, Math.min(1, (v - 0.5) * 3) * 16]
      : [6, 20, 44, Math.min(1, (0.5 - v) * 3) * 20]) });
    this.clouds = new TilingSprite({ width: 1, height: 1, texture: blotches(733, (v) => [10, 22, 48, Math.max(0, Math.min(1, (v - 0.56) * 34)) * 44]) });
    this.tone.tileScale.set(TONE_SCALE);
    this.clouds.tileScale.set(CLOUD_SCALE);
    this.container.addChild(this.tone, this.clouds);
  }

  /** 카메라 중심과 화면 크기는 월드 픽셀 단위다. */
  public update(dt: number, camX: number, camY: number, viewW: number, viewH: number, cloudy: boolean): void {
    this.drift += dt * 7;
    this.cover += ((cloudy ? 1 : 0) - this.cover) * Math.min(1, dt * 0.8);
    this.clouds.alpha = this.cover;
    this.clouds.visible = this.cover > 0.01;
    const left = camX - viewW / 2 - 64, top = camY - viewH / 2 - 64;
    for (const layer of [this.tone, this.clouds]) {
      layer.position.set(left, top);
      layer.width = viewW + 128;
      layer.height = viewH + 128;
      const move = layer === this.clouds ? this.drift : 0;
      layer.tilePosition.set(move - left, move * 0.4 - top);
    }
  }

  public dispose(): void {
    this.tone.texture.destroy(true);
    this.clouds.texture.destroy(true);
    this.container.destroy({ children: true });
  }
}
