import { Container, Texture, TilingSprite } from 'pixi.js';
import { TILE_PX, smoothNoise } from './pixelSprites';

const SIZE = 256;
const TONE_SCALE = 4;
const CLOUD_SCALE = 5;
/** 바람 물결의 폭과 빠르기. 나무와 풀도 이 물결을 따라 흔들린다. */
const GUST_SCALE = 4, GUST_SPEED = 5, GUSTS = 2;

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
    const v = Math.max(-1, Math.min(1, slope * 1.2));
    return v > 0 ? [255, 226, 130, v * 22] : [8, 40, 60, -v * 34];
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
      // 도트가 보이도록 두 단계로만 나누고, 물결의 앞뒤는 들쭉날쭉하다.
      const ripple = Math.sin((x * 2 + y * 3) / SIZE * Math.PI * 2 * GUSTS + (smoothNoise(x / 8, y / 8, 823, 32) - 0.5) * 1.6);
      return [226, 224, 130, ripple > 0.9 ? 30 : ripple > 0.76 ? 15 : 0];
    }) });
    this.clouds = new TilingSprite({ width: 1, height: 1, texture: blotches(733, (v) => [8, 52, 72, Math.max(0, Math.min(1, (v - 0.52) * 9)) * 78]) });
    this.tone.tileScale.set(TONE_SCALE);
    this.clouds.tileScale.set(CLOUD_SCALE);
    this.gusts.tileScale.set(GUST_SCALE);
    this.gusts.texture.source.scaleMode = 'nearest';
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
      const move = layer === this.clouds ? this.drift : layer === this.gusts ? this.drift * GUST_SPEED : 0;
      layer.tilePosition.set(move - left, move * 0.4 - top);
    }
  }

  /** 바람 물결이 그 자리(타일)를 지나는 때. 0~1로 되풀이하고 0.5에 물마루가 온다. 땅의 밝은 자락과 같은 물결이다. */
  public gust(x: number, y: number): number {
    const move = this.drift * GUST_SPEED, px = x * TILE_PX - move, py = y * TILE_PX - move * 0.4;
    const turn = 0.75 - (px * 2 + py * 3) / (SIZE * GUST_SCALE) * GUSTS;
    return turn - Math.floor(turn);
  }

  public dispose(): void {
    this.tone.texture.destroy(true);
    this.clouds.texture.destroy(true);
    this.gusts.texture.destroy(true);
    this.container.destroy({ children: true });
  }
}
