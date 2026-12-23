import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { CHUNK_SIZE, GroundType, TileObjectType, floorMod, tileToChunk, type WorldChunk, type WorldMap } from '../../core';
import { brushed } from './easel';
import { landscape } from './landscape';
import { Brush, TILE_PX, clamp, fineTexture, hash, mix, ramp, rgb, smoothNoise } from './pixelRefine';

/** 풀밭의 얕은 연못. 꾸밈일 뿐이라 걸어서 건너고 건물도 놓을 수 있다. 좌표는 타일이다. */
export interface Pond { readonly x: number; readonly y: number; readonly rx: number; readonly ry: number; readonly seed: number }

/** 이만한 구역마다 연못은 많아야 하나다. */
const CELL = 18;
const TRIES = 40;
/** 기지가 들어설 착륙지 둘레에는 두지 않는다. */
const CLEAR_OF_SPAWN = 13;

/** 시드와 자리로만 정한다. 처음 지형을 보므로 나무를 베거나 건물을 지어도 자리가 바뀌지 않는다. */
export function findPond(world: WorldMap, cx: number, cy: number, original: (chunkX: number, chunkY: number) => WorldChunk): Pond | null {
  const salt = 1200 + (world.seed & 0xffff);
  const clear = (x: number, y: number): boolean => {
    if (!world.isInBounds({ x, y, layer: 0 })) return false;
    const at = tileToChunk({ x, y, layer: 0 }, CHUNK_SIZE);
    const tile = original(at.chunkX, at.chunkY).getLocal(floorMod(x, CHUNK_SIZE), floorMod(y, CHUNK_SIZE));
    if (landscape()?.near(x + 0.5, y + 0.5)) return false;
    return tile.ground === GroundType.Grass && tile.object === TileObjectType.None;
  };
  for (let i = 0; i < TRIES; i++) {
    const pick = (k: number) => hash(cx * 64 + i, cy * 64 + k, salt);
    const rx = (1 - i / TRIES * 0.35) * (2.2 + pick(1) * 1.3), ry = rx * (0.6 + pick(2) * 0.15);
    const x = (cx + 0.2 + pick(3) * 0.6) * CELL, y = (cy + 0.2 + pick(4) * 0.6) * CELL;
    if (Math.hypot(x, y) < CLEAR_OF_SPAWN) continue;
    let ok = true;
    for (let ty = Math.floor(y - ry - 0.3); ok && ty <= y + ry + 0.3; ty++) for (let tx = Math.floor(x - rx - 0.3); tx <= x + rx + 0.3; tx++) {
      if (((tx + 0.5 - x) / (rx + 0.6)) ** 2 + ((ty + 0.5 - y) / (ry + 0.6)) ** 2 <= 1 && !clear(tx, ty)) { ok = false; break; }
    }
    if (ok) return { x, y, rx, ry, seed: Math.floor(pick(5) * 1e6) };
  }
  return null;
}

/** 하늘과 구름이 비치는 물, 자갈 둑, 연잎. */
function paintPond({ rx, ry, seed }: Pond): HTMLCanvasElement {
  const w = Math.ceil((rx + 0.8) * 64), h = Math.ceil((ry + 0.8) * 64), b = new Brush(w, h);
  const water = ['#2f5f78', '#3d7690', '#5591a6', '#7fb1b8', '#c4dccf'].map(rgb), bank = ['#6b5540', '#8f7355', '#b0926c', '#cbb086'].map(rgb);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - w / 2) / 32, ny = (y + 0.5 - h / 2) / 32;
    const d = Math.hypot(nx / rx, ny / ry) + (smoothNoise(x / 18, y / 18, seed) - 0.5) * 0.11, edge = (1 - d) * ry * 32;
    if (edge < -5) continue;
    if (edge < 0) { b.dot(x, y, bank[clamp(Math.floor((edge + 5) / 5 * 2 + hash(x >> 2, y >> 1, seed) * 2), 0, 3)]!); continue; }
    // 위쪽 둑은 물에 그늘을 드리우고, 가운데에는 구름이 비친다.
    const top = edge < clamp(-ny / ry, 0, 1) * 9, cloud = smoothNoise(x / 26, y / 11, seed + 1) * 0.7 + smoothNoise(x / 9, y / 5, seed + 2) * 0.3;
    b.dot(x, y, edge < 1.5 ? water[4]! : top ? water[0]! : edge < 5 ? water[3]! : cloud > 0.66 ? water[4]! : cloud > 0.56 ? water[3]! : cloud > 0.4 ? water[2]! : water[1]!);
  }
  // 둑의 조약돌
  for (let i = 0; i < 26; i++) {
    const a = hash(i, 1, seed) * Math.PI * 2, r = 1.02 + hash(i, 2, seed) * 0.06, x = w / 2 + Math.cos(a) * rx * 32 * r, y = h / 2 + Math.sin(a) * ry * 32 * r, s = 1.6 + hash(i, 3, seed) * 2;
    if (b.filled(x, y)) { b.ball(x, y + 1, s + 1, s, [rgb('#5b5148')], 0); b.ball(x, y, s, s * 0.8, ramp('#a39a90'), 0); }
  }
  for (let i = 0; i < 4; i++) {
    const a = hash(i, 4, seed) * 6.3, x = Math.round(w / 2 + Math.cos(a) * rx * 17), y = Math.round(h / 2 + Math.sin(a) * ry * 17);
    b.ball(x, y + 1, 5, 3, [mix(water[0]!, [0, 0, 0], 0.2)], 0); b.ball(x, y, 5, 3, ['#5c7d34', '#7d9d40', '#a6bf56'].map(rgb), 0); b.rect(x + 1, y - 3, 1, 3, water[1]!);
    if (i === 0) { b.ball(x - 1, y - 2, 2.6, 2, ramp('#f2a5b8'), 0); b.dot(x - 1, y - 3, rgb('#fff3d8')); }
  }
  return b.done();
}

export class PondLayer {
  public readonly container = new Container();
  private readonly shine = new Graphics();
  private readonly found = new Map<string, Pond | null>();
  private readonly chunks = new Map<string, WorldChunk>();
  private readonly sprites = new Map<Pond, { sprite: Sprite; texture: Texture }>();
  private world: WorldMap | null = null;
  private time = 0;

  constructor() {
    this.container.addChild(this.shine);
  }

  public setWorld(world: WorldMap): void {
    if (this.world === world) return;
    this.world = world;
    this.found.clear();
    this.chunks.clear();
    for (const pond of [...this.sprites.keys()]) this.drop(pond);
  }

  /** 물 위인지. 풀포기가 물에서 자라지 않게 한다. */
  public covers(x: number, y: number): boolean {
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const p = this.at(Math.floor(x / CELL) + i, Math.floor(y / CELL) + j);
      if (p && ((x - p.x) / (p.rx + 0.15)) ** 2 + ((y - p.y) / (p.ry + 0.15)) ** 2 < 1) return true;
    }
    return false;
  }

  /** 화면 범위는 타일이다. */
  public update(dt: number, left: number, top: number, right: number, bottom: number, layer: number, walkers: ReadonlyArray<{ readonly x: number; readonly y: number }>): void {
    this.time += dt;
    this.shine.clear();
    this.container.visible = layer === 0;
    if (layer !== 0 || !this.world) return;
    const seen = new Set<Pond>();
    for (let cy = Math.floor(top / CELL) - 1; cy <= Math.floor(bottom / CELL) + 1; cy++) for (let cx = Math.floor(left / CELL) - 1; cx <= Math.floor(right / CELL) + 1; cx++) {
      const pond = this.at(cx, cy);
      if (!pond || pond.x + pond.rx + 1 < left || pond.x - pond.rx - 1 > right || pond.y + pond.ry + 1 < top || pond.y - pond.ry - 1 > bottom) continue;
      seen.add(pond);
      if (!this.sprites.has(pond)) {
        const texture = fineTexture(brushed(paintPond(pond), 4)), sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.position.set(pond.x * TILE_PX, pond.y * TILE_PX);
        this.container.addChildAt(sprite, 0);
        this.sprites.set(pond, { sprite, texture });
      }
      // 물결에 부서지는 햇빛
      for (let i = 0; i < 7; i++) {
        const a = hash(i, 6, pond.seed) * 6.3, r = Math.sqrt(hash(i, 7, pond.seed)) * 0.72, glint = Math.sin(this.time * 1.4 + i * 2.1);
        if (glint > 0) this.shine.rect((pond.x + Math.cos(a) * pond.rx * r) * TILE_PX + Math.sin(this.time * 0.6 + i) * 2, (pond.y + Math.sin(a) * pond.ry * r) * TILE_PX, 2 + glint * 4, 0.5).fill({ color: 0xffffff, alpha: glint * 0.6 });
      }
      // 지나가는 발밑에 번지는 물결
      for (const w of walkers) {
        if (((w.x - pond.x) / pond.rx) ** 2 + ((w.y + 0.3 - pond.y) / pond.ry) ** 2 > 0.92) continue;
        for (let k = 0; k < 2; k++) { const t = (this.time * 0.9 + k / 2) % 1; this.shine.ellipse(w.x * TILE_PX, (w.y + 0.4) * TILE_PX, 4 + t * 8, 1.8 + t * 3.6).stroke({ width: 0.75, color: 0xe6f6f2, alpha: (1 - t) * 0.7 }); }
      }
    }
    for (const pond of [...this.sprites.keys()]) if (!seen.has(pond)) this.drop(pond);
  }

  private at(cx: number, cy: number): Pond | null {
    if (!this.world) return null;
    const key = `${cx},${cy}`;
    let pond = this.found.get(key);
    if (pond === undefined) {
      const world = this.world;
      pond = findPond(world, cx, cy, (chunkX, chunkY) => {
        const id = `${chunkX},${chunkY}`;
        let chunk = this.chunks.get(id);
        if (!chunk) this.chunks.set(id, chunk = world.generator.generateChunk({ chunkX, chunkY, layer: 0 }));
        return chunk;
      });
      this.chunks.clear();
      this.found.set(key, pond);
    }
    return pond;
  }

  private drop(pond: Pond): void {
    const entry = this.sprites.get(pond)!;
    entry.sprite.destroy();
    entry.texture.destroy(true);
    this.sprites.delete(pond);
  }

  public dispose(): void {
    for (const pond of [...this.sprites.keys()]) this.drop(pond);
    this.container.destroy({ children: true });
  }
}
