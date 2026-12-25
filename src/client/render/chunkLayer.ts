import { Container, Sprite, Texture } from 'pixi.js';
import {
  CHUNK_SIZE,
  GroundType,
  TileObjectType,
  chunkKey,
  floorMod,
  isObjectSolid,
  tileToChunk,
  type TileCoord,
  type TileDelta,
  type WorldMap,
} from '../../core';
import { drawGround } from './fineNature';
import { DOT } from './easel';
import { landscape, useLandscape } from './landscape';
import { FLOWERS, flowerDrift, flowerKind, meadowTone } from './meadow';
import { ART, hash } from './pixelRefine';
import { TILE_PX, isRockWall, smoothNoise } from './pixelSprites';

const RENDER_CHUNK_RADIUS = 3;
/** 화면에 바로 보이는 둘레. 그 바깥은 프레임마다 조금씩 미리 구워 이동이 끊기지 않는다. */
const NEAR_CHUNK_RADIUS = 2;
const UNLOAD_CHUNK_RADIUS = 5;
/** 땅은 촘촘한 도트로 굽고, 화면에는 타일 크기(TILE_PX)에 맞춰 올린다. */
const DOTS = TILE_PX * ART;
const CHUNK_PX = CHUNK_SIZE * DOTS;

/** 높은 쪽이 낮은 쪽 위로 번진다. 지열 분출구는 제 그림이 있어 뺀다. */
const GROUND_RANK: Partial<Record<GroundType, number>> = {
  [GroundType.Grass]: 5, [GroundType.Dirt]: 4, [GroundType.RockFloor]: 3, [GroundType.VolcanicFloor]: 2, [GroundType.Ice]: 1, [GroundType.Lava]: 0,
};

const GROUND_BY_RANK = [GroundType.Lava, GroundType.Ice, GroundType.VolcanicFloor, GroundType.RockFloor, GroundType.Dirt, GroundType.Grass] as const;
/** 경계가 번지는 깊이(도트). 크기만큼 반복해도 이어지게 미리 구해 둔다. */
const NOISE_SIZE = 320;
const EDGE_REACH = new Float32Array(NOISE_SIZE * NOISE_SIZE);
for (let y = 0; y < NOISE_SIZE; y++) for (let x = 0; x < NOISE_SIZE; x++) EDGE_REACH[y * NOISE_SIZE + x] = 3 + smoothNoise(x / 10, y / 10, 887, NOISE_SIZE / 10) * 9 + smoothNoise(x / 3.2, y / 3.2, 888, NOISE_SIZE / 3.2) * 3;
const COVER = new Int8Array(DOTS * DOTS);

interface BakedChunk {
  readonly key: string;
  readonly chunkX: number;
  readonly chunkY: number;
  readonly layer: number;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: Texture;
  readonly sprite: Sprite;
}

/** 굽는 중인 땅 한 조각. `at`번째 타일부터 남았다. */
interface BakeJob { readonly chunkX: number; readonly chunkY: number; readonly layer: number; readonly canvas: HTMLCanvasElement; readonly ctx: CanvasRenderingContext2D; at: number }
const AHEAD_MS = 3;

export class ChunkLayer {
  public readonly container = new Container();
  private world: WorldMap;
  private readonly baked = new Map<string, BakedChunk>();
  private unsubscribeTile: () => void;
  private lastCenterKey = '';
  private job: BakeJob | null = null;
  private lastAhead = 0;
  private readonly pending: Array<{ chunkX: number; chunkY: number; layer: number }> = [];

  constructor(world: WorldMap) {
    useLandscape(world);
    this.world = world;
    this.unsubscribeTile = world.onTileChanged((delta) => this.onTileChanged(delta));
  }

  public setWorld(world: WorldMap): void {
    this.unsubscribeTile();
    this.clearAll();
    this.world = world;
    useLandscape(world);
    this.lastCenterKey = '';
    this.unsubscribeTile = world.onTileChanged((delta) => this.onTileChanged(delta));
  }

  public updateAround(centerTile: TileCoord): void {
    const center = tileToChunk(centerTile, CHUNK_SIZE);
    const ck = chunkKey(center);
    if (ck === this.lastCenterKey) {
      this.bakeAhead();
      return;
    }
    this.lastCenterKey = ck;
    this.pending.length = 0;
    if (this.job && (this.job.layer !== center.layer || Math.max(Math.abs(this.job.chunkX - center.chunkX), Math.abs(this.job.chunkY - center.chunkY)) > RENDER_CHUNK_RADIUS)) this.job = null;

    for (let cy = center.chunkY - RENDER_CHUNK_RADIUS; cy <= center.chunkY + RENDER_CHUNK_RADIUS; cy++) {
      for (let cx = center.chunkX - RENDER_CHUNK_RADIUS; cx <= center.chunkX + RENDER_CHUNK_RADIUS; cx++) {
        const key = chunkKey({ chunkX: cx, chunkY: cy, layer: center.layer });
        if (this.baked.has(key)) continue;
        if (Math.max(Math.abs(cx - center.chunkX), Math.abs(cy - center.chunkY)) <= NEAR_CHUNK_RADIUS) this.bakeChunk(cx, cy, center.layer);
        else this.pending.push({ chunkX: cx, chunkY: cy, layer: center.layer });
      }
    }

    for (const [key, entry] of this.baked) {
      if (
        entry.layer !== center.layer ||
        Math.abs(entry.chunkX - center.chunkX) > UNLOAD_CHUNK_RADIUS ||
        Math.abs(entry.chunkY - center.chunkY) > UNLOAD_CHUNK_RADIUS
      ) {
        this.container.removeChild(entry.sprite);
        entry.sprite.destroy();
        entry.texture.destroy(true);
        this.baked.delete(key);
      }
    }
  }

  private bakeChunk(chunkX: number, chunkY: number, layer: number): void {
    const job = this.job?.chunkX === chunkX && this.job.chunkY === chunkY && this.job.layer === layer ? this.job : this.startJob(chunkX, chunkY, layer);
    if (this.job === job) this.job = null;
    while (job.at < CHUNK_SIZE * CHUNK_SIZE) this.bakeSome(job);
    this.finishJob(job);
  }

  private startJob(chunkX: number, chunkY: number, layer: number): BakeJob {
    const canvas = document.createElement('canvas');
    canvas.width = CHUNK_PX;
    canvas.height = CHUNK_PX;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    return { chunkX, chunkY, layer, canvas, ctx, at: 0 };
  }

  /** 타일 네 칸씩 굽는다. */
  private bakeSome(job: BakeJob): void {
    const { chunkX, chunkY, layer, ctx } = job, chunk = this.world.getOrCreateChunk({ chunkX, chunkY, layer });
    const from = job.at % CHUNK_SIZE, ly = (job.at - from) / CHUNK_SIZE, wy = chunkY * CHUNK_SIZE + ly;
    job.at += 4;
    for (let lx = from; lx < from + 4; lx++) {
      const wx = chunkX * CHUNK_SIZE + lx;
      if (!this.world.isInBounds({ x: wx, y: wy, layer })) {
        ctx.fillStyle = '#080c14';
        ctx.fillRect(lx * DOTS, ly * DOTS, DOTS, DOTS);
        continue;
      }
      const tile = chunk.getLocal(lx, ly);
      this.drawGroundTile(ctx, lx, ly, wx, wy, layer, tile.ground, tile.object);
    }
  }

  private finishJob({ chunkX, chunkY, layer, canvas, ctx }: BakeJob): void {
    const texture = Texture.from({ resource: canvas, resolution: ART, scaleMode: 'linear' });
    const sprite = new Sprite(texture);
    sprite.x = chunkX * CHUNK_SIZE * TILE_PX;
    sprite.y = chunkY * CHUNK_SIZE * TILE_PX;
    this.container.addChild(sprite);

    const key = chunkKey({ chunkX, chunkY, layer });
    this.baked.set(key, { key, chunkX, chunkY, layer, canvas, ctx, texture, sprite });
  }

  /** 화면 밖의 땅을 프레임마다 조금씩만 굽는다. 폰에서도 걷다가 끊기지 않는다. */
  private bakeAhead(): void {
    // 화면이 느리게 도는 기기에서는 한 번에 조금 더 구워, 걸어가는 속도를 따라잡는다.
    const now = performance.now(), until = now + Math.min(AHEAD_MS * 3, Math.max(AHEAD_MS, (now - this.lastAhead) * 0.15));
    this.lastAhead = now;
    do {
      if (!this.job) {
        const next = this.pending.shift();
        if (!next) return;
        if (this.baked.has(chunkKey(next))) continue;
        this.job = this.startJob(next.chunkX, next.chunkY, next.layer);
      }
      this.bakeSome(this.job);
      if (this.job.at >= CHUNK_SIZE * CHUNK_SIZE) { this.finishJob(this.job); this.job = null; }
    } while (performance.now() < until);
  }

  /** 풀 → 흙 → 바위 → 화산 순서로 위의 땅이 아래 땅으로 불규칙하게 번져, 타일 계단이 보이지 않는다. */
  private drawGroundEdges(ctx: CanvasRenderingContext2D, dx: number, dy: number, wx: number, wy: number, layer: number, ground: GroundType): void {
    const mine = GROUND_RANK[ground];
    if (mine === undefined) return;
    const around: Array<GroundType | null> = [];
    let any = false;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const c = { x: wx + ox, y: wy + oy, layer };
      const g = this.world.isInBounds(c) ? this.world.getTile(c).ground : ground;
      const higher = (GROUND_RANK[g] ?? -1) > mine;
      around.push(higher ? g : null);
      any ||= higher;
    }
    if (!any) return;
    const rank = (i: number): number => { const g = around[i]; return g == null ? -1 : GROUND_RANK[g]!; };
    const nw = rank(0), n = rank(1), ne = rank(2), w = rank(3), e = rank(5), sw = rank(6), so = rank(7), se = rank(8);
    const T = DOTS;
    // 칸마다 가장 높은 땅의 순위(-1은 원래 땅). 매번 새로 만들지 않고 돌려쓴다.
    const cover = COVER.fill(-1);
    const ox = (((wx * T) % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE, oy = (((wy * T) % NOISE_SIZE) + NOISE_SIZE) % NOISE_SIZE;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const reach = EDGE_REACH[(oy + y) * NOISE_SIZE + ox + x]!;
      const l = x + 0.5, r = T - l, t = y + 0.5, b = T - t;
      let best = -1;
      if (w > best && l < reach) best = w;
      if (e > best && r < reach) best = e;
      if (n > best && t < reach) best = n;
      if (so > best && b < reach) best = so;
      // 두 변이 만나는 구석은 둥글게 메우고, 대각선만 닿은 구석은 둥글게 파고든다.
      const wide = reach + 13, sq = reach * reach;
      if (w >= 0 && n >= 0) { if (w > best && l + t < wide) best = w; } else if (nw > best && l * l + t * t < sq) best = nw;
      if (e >= 0 && n >= 0) { if (e > best && r + t < wide) best = e; } else if (ne > best && r * r + t * t < sq) best = ne;
      if (w >= 0 && so >= 0) { if (w > best && l + b < wide) best = w; } else if (sw > best && l * l + b * b < sq) best = sw;
      if (e >= 0 && so >= 0) { if (e > best && r + b < wide) best = e; } else if (se > best && r * r + b * b < sq) best = se;
      cover[y * T + x] = best;
    }
    // 같은 땅이 이어지는 가로 줄을 한 번에 옮긴다.
    for (let y = 0; y < T; y++) for (let x = 0; x < T;) {
      const v = cover[y * T + x]!;
      let end = x + 1;
      while (end < T && cover[y * T + end] === v) end++;
      if (v >= 0) drawGround(ctx, GROUND_BY_RANK[v]!, wx, wy, x, y, end - x, 1, dx + x, dy + y);
      x = end;
    }
    const lava = ground === GroundType.Lava;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = y * T + x;
      if (cover[i]! >= 0) {
        // 위 땅의 아래 가장자리에 선을 그어 도톰해 보인다.
        if (y + 1 < T && cover[i + T]! < 0) { ctx.fillStyle = 'rgba(14, 34, 34, 0.55)'; ctx.fillRect(dx + x, dy + y, 1, 1); }
        continue;
      }
      const above = y > 0 && cover[i - T]! >= 0;
      if (!above && !(y > 1 && cover[i - 2 * T]! >= 0) && !(x > 0 && cover[i - 1]! >= 0) && !(x + 1 < T && cover[i + 1]! >= 0) && !(y + 1 < T && cover[i + T]! >= 0)) continue;
      ctx.fillStyle = lava ? (above ? 'rgba(70, 12, 6, 0.75)' : 'rgba(255, 214, 110, 0.6)') : above ? 'rgba(60, 54, 44, 0.34)' : 'rgba(60, 54, 44, 0.16)';
      ctx.fillRect(dx + x, dy + y, 1, 1);
    }
  }

  private drawGroundTile(
    ctx: CanvasRenderingContext2D,
    lx: number,
    ly: number,
    wx: number,
    wy: number,
    layer: number,
    ground: GroundType,
    obj: TileObjectType,
  ): void {
    const dx = lx * DOTS;
    const dy = ly * DOTS;
    drawGround(ctx, ground, wx, wy, 0, 0, DOTS, DOTS, dx, dy);

    this.drawGroundEdges(ctx, dx, dy, wx, wy, layer, ground);

    // 꽃 무리의 바닥을 채우는 작은 꽃. 풀포기를 끈 낮은 품질에서도 꽃밭이 보인다.
    if (ground === GroundType.Grass && obj === TileObjectType.None) {
      const [thick, red] = flowerDrift(wx + 0.5, wy + 0.5);
      for (let i = 0; i < thick * 4; i++) {
        const snap = (salt: number) => 2 + Math.floor(hash(wx * 16 + i, wy, salt) * (DOTS - 6) / DOT) * DOT, x = dx + snap(971), y = dy + snap(972);
        const [petal, light] = FLOWERS[flowerKind(red, hash(wx * 16 + i, wy, 973), hash(wx * 16 + i, wy, 974))]!;
        ctx.fillStyle = petal; ctx.fillRect(x, y, i % 3 ? DOT : DOT * 2, DOT);
        if (i % 3 === 0) { ctx.fillStyle = light; ctx.fillRect(x, y - DOT, DOT, DOT); }
      }
    }

    // 건널 수 없는 진짜 용암 위로는 굳은 용암 줄기가 지나지 않는다.
    if (layer === 0 && ground !== GroundType.Lava) landscape()?.paint(ctx, wx, wy, dx, dy, meadowTone);

    // Grounded ambient occlusion shadow immediately south of solid walls/trees
    if (!isObjectSolid(obj)) {
      const north = this.world.getTile({ x: wx, y: wy - 1, layer }).object;
      if (
        isRockWall(north) ||
        north === TileObjectType.GlassWall ||
        north === TileObjectType.WoodWall ||
        north === TileObjectType.StoneWallBuilt ||
        north === TileObjectType.Core
      ) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.fillRect(dx, dy, DOTS, 8);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        ctx.fillRect(dx, dy + 8, DOTS, 4);
      }
    }
  }

  private onTileChanged(delta: TileDelta): void {
    // 땅의 가장자리는 둘레 여덟 칸에 걸쳐 있고, 벽 그림자는 바로 아래 칸에, 물가 턱은 두 칸 아래까지 있다.
    if (this.job) this.job.at = 0;
    const touched = new Set<BakedChunk>();
    for (let oy = -1; oy <= 2; oy++) for (let ox = -1; ox <= 1; ox++) {
      const entry = this.redrawTile(delta.coord.x + ox, delta.coord.y + oy, delta.coord.layer);
      if (entry) touched.add(entry);
    }
    for (const entry of touched) entry.texture.source.update();
  }

  private redrawTile(wx: number, wy: number, layer: number): BakedChunk | undefined {
    const cc = tileToChunk({ x: wx, y: wy, layer }, CHUNK_SIZE);
    const entry = this.baked.get(chunkKey(cc));
    if (!entry) {
      return undefined;
    }
    const lx = floorMod(wx, CHUNK_SIZE);
    const ly = floorMod(wy, CHUNK_SIZE);
    const tile = this.world.getTile({ x: wx, y: wy, layer });
    this.drawGroundTile(entry.ctx, lx, ly, wx, wy, layer, tile.ground, tile.object);
    return entry;
  }

  private clearAll(): void {
    for (const entry of this.baked.values()) {
      this.container.removeChild(entry.sprite);
      entry.sprite.destroy();
      entry.texture.destroy(true);
    }
    this.baked.clear();
    this.job = null;
    this.pending.length = 0;
  }

  public dispose(): void {
    this.unsubscribeTile();
    this.clearAll();
    this.container.destroy({ children: true });
  }
}
