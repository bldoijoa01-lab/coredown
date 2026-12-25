import { isWildPlant } from '../../core/world/types';
import { isGatherable } from '../../core/simulation/gathering';
import { HALO_PAD, haloOf } from './halo';
import { Container, Sprite, type Texture } from 'pixi.js';
import { GroundType, TileObjectType, isCrashLayout, footprintCenter, type TileSize, type WorldMap } from '../../core';
import { ART_BASE, bigBuildingTexture, buildingGlow } from './buildingArt';
import { hearthAt, type Hearth } from './diorama';
import { mossy, strawy } from './barrens';
import { TUFT, fineTuft } from './fineNature';
import { WAVE_FRAMES } from './forest';
import { landscape } from './landscape';
import { flowerDrift, flowerKind, meadowTone } from './meadow';
import { hash, smoothNoise } from './pixelRefine';
import { POP_SEC, popScale } from './motion';
import { PixelSpriteAtlas, ROCK_LINK, TILE_PX, isRockWall, toNearestTexture } from './pixelSprites';

export interface VisibleLight {
  readonly worldX: number;
  readonly worldY: number;
  readonly radiusTiles: number;
  readonly colorHex: string;
  readonly bloomHex: number;
  readonly intensity: number;
  readonly flickerSeed: number;
}

interface ActiveObjectSprite {
  readonly sprite: Sprite;
  readonly wx: number;
  readonly wy: number;
  readonly type: TileObjectType;
  /** 그림의 가로 한가운데(타일). */
  readonly midX: number;
  readonly size?: TileSize;
  /** 바위가 이웃과 이어진 모양. 옆이 바뀔 때만 다시 센다. */
  rock?: Texture;
}

export class ObjectLayer {
  /** 텃밭 그림 번호. 렌더러가 시뮬레이션에 연결한다. */
  public planterFrame: (wx: number, wy: number) => number = () => 0;
  public readonly container = new Container();
  private readonly atlas: PixelSpriteAtlas;
  private readonly sprites = new Map<string, ActiveObjectSprite>();
  /** 방금 맞은 물체의 남은 흔들림 시간. */
  private readonly jolts = new Map<string, number>();

  private readonly halos: Sprite[] = [];

  /** 화면에서 그 자리에 보이는 채집물. 나무는 줄기 위의 잎을 눌러도 고른다. 겹치면 앞의 것이다. */
  public gatherableAt(x: number, y: number): { x: number; y: number } | null {
    let best: ActiveObjectSprite | null = null;
    for (const entry of this.sprites.values()) {
      if (!isGatherable(entry.type) || isRockWall(entry.type)) continue;
      const w = entry.sprite.width / TILE_PX * 0.35, h = entry.sprite.height / TILE_PX * 0.85;
      if (Math.abs(x - entry.wx - 0.5) > Math.max(0.5, w) || y > entry.wy + 1 || y < entry.wy + 1 - Math.max(1, h)) continue;
      if (!best || entry.wy > best.wy) best = entry;
    }
    return best && { x: best.wx, y: best.wy };
  }

  private newHalo(): Sprite {
    const sprite = this.container.addChild(new Sprite());
    this.halos.push(sprite);
    // 테두리는 그림자를 드리우지 않는다.
    this.flat.add(sprite);
    return sprite;
  }

  /** 캘 수 있는 것에 은은한 테두리를 두른다. */
  public drawHalos(marks: readonly { x: number; y: number; alpha: number }[]): void {
    let used = 0;
    for (const mark of marks) {
      const entry = this.sprites.get(`${mark.x},${mark.y}`);
      const halo = entry && haloOf(entry.sprite.texture);
      if (!entry || !halo) continue;
      const sp = this.halos[used] ?? this.newHalo();
      const s = entry.sprite, size = s.texture;
      sp.texture = halo;
      sp.anchor.set((s.anchor.x * size.width + HALO_PAD) / halo.width, (s.anchor.y * size.height + HALO_PAD) / halo.height);
      sp.position.copyFrom(s.position); sp.scale.copyFrom(s.scale); sp.skew.copyFrom(s.skew);
      sp.zIndex = s.zIndex + 0.001;
      sp.alpha = mark.alpha;
      sp.visible = true;
      used++;
    }
    for (let i = used; i < this.halos.length; i++) this.halos[i]!.visible = false;
  }

  /** 타일이 바뀌면 둘레 바위의 이어진 모양을 다시 고른다. */
  public refreshRocks(x: number, y: number): void {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const entry = this.sprites.get(`${x + dx},${y + dy}`);
      if (entry) entry.rock = undefined;
    }
  }

  private rockTexture(world: WorldMap, type: TileObjectType, wx: number, wy: number, layer: number): Texture {
    const L = ROCK_LINK;
    const rock = (dx: number, dy: number, bit: number) => (isRockWall(world.getTile({ x: wx + dx, y: wy + dy, layer }).object) ? bit : 0);
    return this.atlas.getRockTexture(type, wx, wy,
      rock(0, -1, L.N) | rock(1, 0, L.E) | rock(0, 1, L.S) | rock(-1, 0, L.W) | rock(1, -1, L.NE) | rock(1, 1, L.SE) | rock(-1, 1, L.SW) | rock(-1, -1, L.NW));
  }

  public jolt(x: number, y: number): void {
    this.jolts.set(`${x},${y}`, 0.18);
  }

  public updateJolts(dt: number): void {
    for (const [key, left] of this.jolts) {
      const entry = this.sprites.get(key);
      const next = left - dt;
      if (entry) {
        const shake = next > 0 ? Math.sin(next * 90) * 2.4 * (next / 0.18) : 0;
        entry.sprite.x = entry.midX * TILE_PX + shake;
        entry.sprite.tint = next > 0.11 ? 0xffd9a0 : 0xffffff;
      }
      if (next > 0 && entry) this.jolts.set(key, next); else this.jolts.delete(key);
    }
  }

  /** 방금 놓인 물체가 튀어나온 뒤 지난 시간. */
  private readonly pops = new Map<string, number>();

  /** 빈 자리에 새로 생겼거나 짓던 것이 완성됐을 때만 튀어나오게 한다. */
  public popIn(x: number, y: number): boolean {
    const old = this.sprites.get(`${x},${y}`)?.type;
    if (old !== undefined) return false;
    this.pops.set(`${x},${y}`, 0);
    return true;
  }

  public popScaleAt(x: number, y: number): number {
    const age = this.pops.get(`${x},${y}`);
    return age === undefined ? 1 : popScale(age).y;
  }

  /** 부서진 물체의 그림을 넘겨받는다. 무너지는 모습을 보여 준 뒤 받은 쪽이 지운다. */
  public takeSprite(x: number, y: number, type: TileObjectType): Sprite | null {
    const key = `${x},${y}`;
    const entry = this.sprites.get(key);
    if (!entry || entry.type !== type || entry.sprite === this.bigShip) return null;
    this.sprites.delete(key);
    this.jolts.delete(key);
    this.pops.delete(key);
    entry.sprite.tint = 0xffffff;
    entry.sprite.scale.set(1);
    entry.sprite.x = entry.sprite.anchor.x === 0 ? entry.sprite.x : entry.midX * TILE_PX;
    return entry.sprite;
  }

  private updatePops(dt: number): void {
    for (const [key, age] of this.pops) {
      const next = age + dt;
      const scale = popScale(next);
      this.sprites.get(key)?.sprite.scale.set(scale.x, scale.y);
      if (next >= POP_SEC) this.pops.delete(key); else this.pops.set(key, next);
    }
  }
  private readonly lights: VisibleLight[] = [];
  /** 빈 풀밭의 풀포기. 꾸밈일 뿐이라 캐거나 막히지 않는다. */
  private readonly tufts = new Map<string, Sprite>();
  private readonly tuftTextures = Array.from({ length: TUFT.count }, (_, i) => toNearestTexture(fineTuft(i)));
  /** 굴뚝과 창문이 있는 건물. */
  public readonly hearths: Hearth[] = [];
  /** 그림자를 드리우지 않는 그림(풀포기). */
  public readonly flat = new Set<unknown>();
  /** 풀을 밟고 지나가는 사람과 적의 자리(타일). 렌더러가 매 프레임 넣는다. */
  public walkers: ReadonlyArray<{ readonly x: number; readonly y: number }> = [];

  /** 바람 물결이 그 자리를 지나는 때(`GroundTone.gust`). 렌더러가 잇는다. */
  public gust: (x: number, y: number) => number = () => 0;
  /** 겨눈 타일. 나무에 가려진 것을 겨누면 그 나무를 비쳐 보이게 한다. */
  public peek: { readonly x: number; readonly y: number } | null = null;

  /** 풀은 물결이 지나갈 때 눕고, 그 밖에는 조금씩만 흔들린다. */
  private wind(x: number, y: number): number {
    const crest = Math.max(0, 1 - Math.abs(this.gust(x, y) - 0.5) * 5);
    return Math.sin(this.animTime * 2.3 + x * 0.7 + y * 0.4) * (0.03 + crest * 0.06) + crest * 0.3;
  }

  /** 물결이 지나가는 동안의 나무 그림 번호. 0은 고요한 그림이다. */
  private waveFrame(x: number, y: number): number {
    const at = (this.gust(x + 0.5, y - 1) - 0.34) / 0.32;
    return at < 0 || at >= 1 ? 0 : 1 + Math.floor(at * (WAVE_FRAMES - 1));
  }

  /** 우거진 가지 뒤에 사람·적이나 겨눈 것이 있으면 나무가 비친다. */
  private hides(wx: number, wy: number, tall: number): boolean {
    const behind = (x: number, y: number) => y < wy + 0.7 && y > wy + 1.1 - tall && Math.abs(x - wx - 0.5) < 1.5;
    const p = this.peek;
    return this.walkers.some((w) => behind(w.x, w.y)) || (!!p && p.y < wy && behind(p.x + 0.5, p.y + 0.5));
  }

  /** 물 위인지(타일). 연못에는 풀이 자라지 않는다. */
  public isWater: (x: number, y: number) => boolean = () => false;

  /** 풀포기가 나는 자리(비트마다 하나). 자리는 바뀌지 않으므로 칸마다 한 번만 정한다. */
  private readonly sown = new Map<string, number>();
  private sownFor: unknown = null;

  /** 흙·바위·화산 바닥에 나는 것. */
  private barrenTuft(ground: GroundType, x: number, y: number, pick: number, which: number): number {
    const one = (n: number) => Math.floor(which * n);
    if (ground === GroundType.VolcanicFloor) return pick < 0.35 ? TUFT.snag + one(2) : pick < 0.72 ? TUFT.cinder + one(2) : TUFT.pebble + one(3);
    if (ground === GroundType.RockFloor) return mossy(x, y) > 0.6 ? TUFT.grass + one(3) : pick < 0.62 ? TUFT.pebble + one(3) : pick < 0.8 ? TUFT.scrub + one(2) : TUFT.straw + one(3);
    return pick < 0.2 ? TUFT.scrub + one(2) : pick < 0.32 ? TUFT.pebble + one(3) : TUFT.straw + one(3);
  }

  /** 자리의 빛깔(`meadow.ts`)에 맞는 풀이 자란다: 꽃 무리, 그늘의 덤불, 볕의 키 큰 풀, 나머지는 풀포기. */
  private growTufts(wx: number, wy: number, ground: GroundType, seen: Set<string>): void {
    if (this.sownFor !== landscape() || this.sown.size > 6000) { this.sown.clear(); this.sownFor = landscape(); }
    const tile = `${wx},${wy}`;
    let spots = this.sown.get(tile);
    if (spots === 0) return;
    if (spots === undefined) {
      // 강가에는 고사리가 우거진다.
      const lush = (landscape()?.flow(wx + 0.5, wy + 0.5) ?? -9) > -1.6 ? 0.35 : 0;
      const [bloom] = flowerDrift(wx + 0.5, wy + 0.5);
      const grass = ground === GroundType.Grass, thick = grass ? (bloom > 0 ? 0.42 : 0.2) + lush : 0.05 + (ground === GroundType.Dirt ? strawy(wx, wy) : ground === GroundType.RockFloor ? mossy(wx, wy) : 0.3) * 0.16;
      spots = 0;
      for (let i = 0; i < 3; i++) if (hash(wx * 4 + i, wy, 952) <= thick - i * 0.08) spots |= 1 << i;
      // 빛버섯이 돋을 자리와 굳은 용암 줄기는 밤에 은은하게 빛난다.
      const land = landscape();
      if (land && (land.burnt(wx + 0.5, wy + 0.5) ? hash(wx, wy, 962) < 0.3 && land.flow(wx + 0.5, wy + 0.5) > 0.3 : grass && land.glowing(wx, wy) > 0.5 && hash(wx, wy, 962) < (lush ? 0.2 : 0.05))) spots |= grass ? 9 : 8;
      this.sown.set(tile, spots);
    }
    if (spots & 8 && this.lights.length < 40) this.lights.push(ground === GroundType.Grass
      ? { worldX: wx + 0.5, worldY: wy + 0.5, radiusTiles: 2.4, colorHex: '#a98cff', bloomHex: 0x9a7cff, intensity: 0.5, flickerSeed: wx * 13 + wy * 5 }
      : { worldX: wx + 0.5, worldY: wy + 0.5, radiusTiles: 2.2, colorHex: '#ff6a2a', bloomHex: 0xff6b24, intensity: 0.5, flickerSeed: wx * 13 + wy * 5 });
    for (let i = 0; i < 3; i++) {
      if (!(spots & (1 << i))) continue;
      const roll = (salt: number) => hash(wx * 4 + i, wy, salt);
      const key = `${wx},${wy},${i}`;
      seen.add(key);
      let sprite = this.tufts.get(key);
      if (!sprite) {
        const pick = roll(953), px = wx + 0.1 + roll(954) * 0.8, py = wy + 0.25 + roll(955) * 0.8;
        if (this.isWater(px, py) || landscape()?.isFace(px, py)) { this.sown.set(tile, spots &= ~(1 << i)); seen.delete(key); continue; }
        const [bloom, red] = flowerDrift(wx + 0.5, wy + 0.5), tone = meadowTone(px, py), reeds = smoothNoise(wx / 3.5, wy / 2.5, 956);
        const land = landscape(), bank = land ? land.flow(px, py) : -9;
        const kind = ground !== GroundType.Grass ? this.barrenTuft(ground, wx + 0.5, wy + 0.5, pick, roll(959))
          : i === 0 && spots & 8 ? TUFT.shroom + Math.floor(roll(959) * 3)
          : land && land.glowing(px, py) > 0.5 && pick < 0.45 ? TUFT.sprout + (roll(959) > 0.5 ? 1 : 0)
          : bank > -1.1 && roll(960) < 0.7 ? TUFT.fern + (roll(959) > 0.5 ? 1 : 0)
          : roll(957) < bloom * 0.85 ? TUFT.flower + flowerKind(red, pick, roll(958)) * 2 + (roll(959) > 0.5 ? 1 : 0)
          : i === 0 && tone < 0.5 && pick < 0.34 ? TUFT.shrub + Math.floor(roll(959) * 3)
          : reeds > 0.6 && pick < 0.6 ? TUFT.reed + Math.floor(roll(959) * 3)
          : TUFT.grass + (tone > 0.5 ? 3 : 0) + Math.floor(roll(959) * 3);
        sprite = new Sprite(this.tuftTextures[kind]!);
        sprite.label = kind >= TUFT.pebble && kind !== TUFT.sprout && kind !== TUFT.sprout + 1 ? 'still' : kind >= TUFT.shrub && kind < TUFT.straw || kind === TUFT.scrub || kind === TUFT.scrub + 1 ? 'bush' : 'grass';
        sprite.anchor.set(0.5, 0.92);
        sprite.position.set(px * TILE_PX, py * TILE_PX);
        sprite.scale.set(pick > 0.5 ? 1 : -1, 1);
        sprite.zIndex = sprite.y / TILE_PX * 100;
        this.container.addChild(sprite);
        this.tufts.set(key, sprite);
        this.flat.add(sprite);
      }
      const x = sprite.x / TILE_PX, y = sprite.y / TILE_PX;
      if (sprite.label === 'still') continue;
      let lean = this.wind(x, y);
      // 바람을 받아 누운 풀은 햇빛에 반짝인다.
      const shine = Math.round(222 + Math.max(0, Math.min(1, lean * 4)) * 33);
      sprite.tint = (shine << 16) | (shine << 8) | shine;
      for (const w of this.walkers) {
        const d = Math.hypot(x - w.x, y - w.y);
        if (d < 0.8) lean += Math.sign(x - w.x || 1) * (0.8 - d) * 1.1;
      }
      // 덤불은 뿌리가 깊어 조금만 기운다.
      const most = sprite.label === 'bush' ? 0.14 : 0.9;
      if (most < 0.9) lean *= 0.45;
      sprite.skew.x = -Math.max(-most, Math.min(most, lean)) * Math.sign(sprite.scale.x);
    }
  }

  private dropTuft(key: string, sprite: Sprite): void {
    this.flat.delete(sprite);
    sprite.destroy();
    this.tufts.delete(key);
  }

  /** '꺼진 불' 카드가 있으면 불빛이 좁아진다. */
  public lightScale = 1;
  private animTime = 0;
  private transformAt: number | null = null;
  private transformStage = -1;
  /** 함선이 기지로 접히는 단계마다 불린다(효과음용). */
  onShipTransform?: (stage: number) => void;
  /** 화면에 있는 추락 함선 그림. 착륙 연출이 빌려 쓴다. */
  bigShip: Sprite | null = null;

  constructor(atlas: PixelSpriteAtlas) {
    this.atlas = atlas;
    this.container.sortableChildren = true;
  }

  public get visibleLights(): readonly VisibleLight[] {
    return this.lightScale === 1 ? this.lights : this.lights.map((l) => ({ ...l, radiusTiles: l.radiusTiles * this.lightScale }));
  }

  public update(
    dt: number,
    world: WorldMap,
    camX: number,
    camY: number,
    layer: number,
    halfTilesX: number,
    halfTilesY: number,
    effectsEnabled: boolean,
    isFurnaceLit?: (wx: number, wy: number) => boolean,
    isGeneratorLit?: (wx: number, wy: number) => boolean,
    isSolarLit?: (wx: number, wy: number) => boolean,
    isOxygenLit?: (wx: number, wy: number) => boolean,
    getRocketFrame?: (wx: number, wy: number) => number,
    isAssemblerLit?: (wx: number, wy: number) => boolean,
  ): void {
    this.animTime += dt;
    const animFrame = Math.floor(this.animTime * 5) & 1;

    const minX = Math.floor(camX - halfTilesX) - 4;
    const maxX = Math.ceil(camX + halfTilesX) + 4;
    const minY = Math.floor(camY - halfTilesY) - 2;
    const maxY = Math.ceil(camY + halfTilesY) + 5;

    const seen = new Set<string>();
    const grown = new Set<string>();
    this.lights.length = 0;
    this.hearths.length = 0;

    for (let wy = minY; wy <= maxY; wy++) {
      for (let wx = minX; wx <= maxX; wx++) {
        if (!world.isInBounds({ x: wx, y: wy, layer })) {
          continue;
        }
        const tile = world.getTile({ x: wx, y: wy, layer });

        // Collect ground-level thermal lights (lava & geothermal vents)
        if (tile.ground === GroundType.Lava) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.5,
            radiusTiles: 2.6,
            colorHex: '#ff5e1f',
            bloomHex: 0xff6b24,
            intensity: 0.72,
            flickerSeed: wx * 13 + wy * 7,
          });
        } else if (tile.ground === GroundType.GeothermalVent) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.5,
            radiusTiles: 3.4,
            colorHex: '#ff8a2b',
            bloomHex: 0xff9b38,
            intensity: 0.85,
            flickerSeed: wx * 17 + wy * 11,
          });
        }

        if (tile.object === TileObjectType.None || tile.object === TileObjectType.BuildingPart) {
          if (effectsEnabled && tile.object === TileObjectType.None && layer === 0 && tile.ground !== GroundType.Lava && tile.ground !== GroundType.GeothermalVent) this.growTufts(wx, wy, tile.ground, grown);
          continue;
        }

        const key = `${wx},${wy}`;
        seen.add(key);

        let entry = this.sprites.get(key);
        const objFrame =
          tile.object === TileObjectType.Furnace
            ? (isFurnaceLit && isFurnaceLit(wx, wy) ? 1 : 0)
            : tile.object === TileObjectType.Generator
              ? (isGeneratorLit && isGeneratorLit(wx, wy) ? 1 : 0)
              : tile.object === TileObjectType.SolarPanel
                ? (isSolarLit && isSolarLit(wx, wy) ? 1 : 0)
                : tile.object === TileObjectType.OxygenGenerator ||
                    tile.object === TileObjectType.ResearchStation ||
                    tile.object === TileObjectType.ElectricLamp ||
                    tile.object === TileObjectType.VibrationSensor ||
                    tile.object === TileObjectType.DecoyBeacon || tile.object === TileObjectType.PowerSwitch ||
                    tile.object === TileObjectType.ElectricFence || tile.object === TileObjectType.DischargeCoil
                  ? (isOxygenLit && isOxygenLit(wx, wy) ? 1 : 0)
                  : tile.object === TileObjectType.Assembler
                    ? (isAssemblerLit && isAssemblerLit(wx, wy) ? 1 : 0)
                    : tile.object === TileObjectType.RocketPad
                      ? (getRocketFrame ? getRocketFrame(wx, wy) : 0)
                      : tile.object === TileObjectType.Planter
                        ? this.planterFrame(wx, wy)
                        : animFrame;
        const bigWreck = (tile.object === TileObjectType.ShipWreck || tile.object === TileObjectType.SurveyedWreck ||
          tile.object === TileObjectType.RestoredWreck) && world.getTile({ x: wx - 1, y: wy, layer }).object === TileObjectType.WreckHull;
        const shipBase = tile.object === TileObjectType.Core && isCrashLayout(world.generator.layout);
        // 방금까지 함선이던 자리가 기지가 되면 접히는 과정을 보여 준다.
        if (shipBase && entry && (entry.type === TileObjectType.ShipWreck || entry.type === TileObjectType.SurveyedWreck)) {
          this.transformAt = this.animTime;
          this.transformStage = -1;
        }
        let stage = 3;
        if (shipBase && this.transformAt !== null) {
          stage = Math.min(3, Math.floor((this.animTime - this.transformAt) / 0.55));
          if (stage !== this.transformStage) { this.transformStage = stage; this.onShipTransform?.(stage); }
          if (stage >= 3) this.transformAt = null;
        }
        const isRock = tile.object !== TileObjectType.Bedrock && isRockWall(tile.object);
        const rock = isRock ? (entry?.type === tile.object && entry.rock) || this.rockTexture(world, tile.object, wx, wy, layer) : undefined;
        const size = tile.size;
        const mid = footprintCenter(size);
        const midX = wx + mid.x;
        const firstLight = this.lights.length;
        const big = size ? bigBuildingTexture(tile.object, size, objFrame) : null;
        const glow = size ? buildingGlow(tile.object, size, objFrame) : null;
        if (glow) this.hearths.push(hearthAt(wx, wy, mid.x - size!.w / 2, 1 - size!.h, glow));
        const tex = big ? big : rock ? rock : shipBase ? this.atlas.getShipBaseTexture(stage)
          : bigWreck ? this.atlas.getCrashedShipTexture(tile.object) : this.atlas.getObjectTexture(tile.object, wx, wy, objFrame);
        if (!tex) {
          continue;
        }

        if (bigWreck && entry) this.bigShip = entry.sprite;
        if (!entry) {
          const sp = new Sprite(tex);
          this.configureSpritePlacement(sp, tile.object, wx, wy, size);
          this.container.addChild(sp);
          entry = { sprite: sp, wx, wy, midX, size, type: tile.object, rock };
          this.sprites.set(key, entry);
        } else if (entry.type !== tile.object || entry.size?.w !== size?.w || entry.size?.h !== size?.h) {
          entry.sprite.texture = tex;
          this.configureSpritePlacement(entry.sprite, tile.object, wx, wy, size);
          entry = { sprite: entry.sprite, wx, wy, midX, size, type: tile.object, rock };
          this.sprites.set(key, entry);
        } else if (big ||
          tile.object === TileObjectType.Torch ||
          tile.object === TileObjectType.Core ||
          tile.object === TileObjectType.Furnace ||
          tile.object === TileObjectType.Relay ||
          tile.object === TileObjectType.Generator ||
          tile.object === TileObjectType.SolarPanel ||
          tile.object === TileObjectType.OxygenGenerator ||
          tile.object === TileObjectType.GeothermalGenerator ||
          tile.object === TileObjectType.RocketPad ||
          tile.object === TileObjectType.Assembler ||
          tile.object === TileObjectType.ResearchStation ||
          tile.object === TileObjectType.ElectricLamp ||
          tile.object === TileObjectType.VibrationSensor ||
          tile.object === TileObjectType.DecoyBeacon || tile.object === TileObjectType.PowerSwitch ||
          tile.object === TileObjectType.ElectricFence || tile.object === TileObjectType.DischargeCoil ||
          tile.object === TileObjectType.Planter || tile.object === TileObjectType.AutoMiner
        ) {
          entry.sprite.texture = tex;
        }

        if (rock && entry.rock !== rock) {
          entry.rock = rock;
          entry.sprite.texture = rock;
        }
        // 반짝이는 바위는 깜빡여 멀리서도 눈에 띈다.
        entry.sprite.tint = tile.object === TileObjectType.GlitterRock && effectsEnabled && Math.sin(this.animTime * 5 + wx + wy) < 0 ? 0xc8c8c8 : 0xffffff;
        if (shipBase) {
          entry.sprite.texture = tex;
          // 단계가 바뀌는 순간마다 덜컥거린다.
          const since = this.transformAt === null ? 1 : (this.animTime - this.transformAt) % 0.55;
          entry.sprite.x = (wx + 0.5) * TILE_PX + (since < 0.16 ? Math.sin(since * 110) * 2 : 0);
        }

        const leafy = tile.object === TileObjectType.AlienTree || tile.object === TileObjectType.GlowTree;
        if (leafy) entry.sprite.texture = this.atlas.getObjectTexture(tile.object, wx, wy, effectsEnabled ? this.waveFrame(wx, wy) : 0)!;
        if (leafy || tile.object === TileObjectType.CrystalTree) entry.sprite.alpha += ((this.hides(wx, wy, entry.sprite.texture.height / TILE_PX) ? 0.42 : 1) - entry.sprite.alpha) * Math.min(1, dt * 9);
        else entry.sprite.alpha = 1;

        // Organic gentle breeze sway on trees and wildflower grass tufts
        if (
          effectsEnabled &&
          (leafy || tile.object === TileObjectType.AlienGrass)
        ) {
          // 나무는 줄기째 눕지 않고 잎 덩어리만 물결친다.
          entry.sprite.skew.x = -this.wind(wx, wy) * (leafy ? 0.05 : 0.9);
        } else {
          entry.sprite.skew.x = 0;
        }

        // Collect object lights
        if (tile.object === TileObjectType.Torch) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.25,
            radiusTiles: 4.8,
            colorHex: '#ffaa44',
            bloomHex: 0xffa63d,
            intensity: 0.96,
            flickerSeed: wx * 31 + wy * 19,
          });
        } else if (tile.object === TileObjectType.Furnace && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.45,
            radiusTiles: 4.2,
            colorHex: '#ff8a38',
            bloomHex: 0xff7b29,
            intensity: 0.9,
            flickerSeed: wx * 23 + wy * 41,
          });
        } else if (tile.object === TileObjectType.Core) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.35,
            radiusTiles: 7.4,
            colorHex: '#4be8ff',
            bloomHex: 0x38d9ff,
            intensity: 1.0,
            flickerSeed: 0,
          });
        } else if (tile.object === TileObjectType.ShipWreck || tile.object === TileObjectType.SurveyedWreck) {
          this.lights.push({ worldX: wx + 0.5, worldY: wy - 0.5, radiusTiles: 4.2, colorHex: '#ff9a52', bloomHex: 0xff8a3c, intensity: 0.7, flickerSeed: wx * 7 + wy * 3 });
        } else if (tile.object === TileObjectType.RestoredWreck) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.35,
            radiusTiles: 5.5,
            colorHex: '#ffd98a',
            bloomHex: 0xffd27a,
            intensity: 0.9,
            flickerSeed: 0,
          });
        } else if (tile.object === TileObjectType.GlowTree) {
          const red = landscape() !== null && landscape()!.glowing(wx, wy) <= 0.5;
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.2,
            radiusTiles: 3.6,
            colorHex: red ? '#ffb45e' : '#40f2e4',
            bloomHex: red ? 0xffa24a : 0x45f5e8,
            intensity: 0.72,
            flickerSeed: wx * 11 + wy * 23,
          });
        } else if (tile.object === TileObjectType.Workbench) {
          this.lights.push({
            worldX: wx + 0.75,
            worldY: wy + 0.35,
            radiusTiles: 2.6,
            colorHex: '#ffca6b',
            bloomHex: 0xffc864,
            intensity: 0.62,
            flickerSeed: wx * 5 + wy * 29,
          });
        } else if (tile.object === TileObjectType.OxygenGenerator && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.4,
            radiusTiles: 4.5,
            colorHex: '#5ef2ff',
            bloomHex: 0x3be3ff,
            intensity: 0.85,
            flickerSeed: wx * 19 + wy * 13,
          });
        } else if (tile.object === TileObjectType.ElectricLamp && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.25,
            radiusTiles: 10.0,
            colorHex: '#eef8ff',
            bloomHex: 0xcbeeff,
            intensity: 1.0,
            flickerSeed: 0,
          });
        } else if (tile.object === TileObjectType.ResearchStation && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.3,
            radiusTiles: 3.8,
            colorHex: '#5ef2ff',
            bloomHex: 0x3be3ff,
            intensity: 0.78,
            flickerSeed: wx * 7 + wy * 31,
          });
        } else if (tile.object === TileObjectType.Assembler && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.4,
            radiusTiles: 3.2,
            colorHex: '#ffbe55',
            bloomHex: 0xffa63d,
            intensity: 0.72,
            flickerSeed: wx * 11 + wy * 19,
          });
        } else if (tile.object === TileObjectType.VibrationSensor && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.4,
            radiusTiles: 3.0,
            colorHex: '#ffd54a',
            bloomHex: 0xffc83d,
            intensity: 0.65,
            flickerSeed: wx * 29 + wy * 7,
          });
        } else if (tile.object === TileObjectType.DecoyBeacon && objFrame === 1) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.3,
            radiusTiles: 4.6,
            colorHex: '#e066ff',
            bloomHex: 0xc952ff,
            intensity: 0.88,
            flickerSeed: wx * 17 + wy * 23,
          });
        } else if (tile.object === TileObjectType.GeothermalGenerator) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.45,
            radiusTiles: 5.2,
            colorHex: '#ff9038',
            bloomHex: 0xff7b29,
            intensity: 0.94,
            flickerSeed: wx * 37 + wy * 11,
          });
        } else if (layer < 0 && (tile.object === TileObjectType.WildMushroom || tile.object === TileObjectType.Elevator || tile.object === TileObjectType.DeepShaft)) {
          this.lights.push({
            worldX: wx + 0.5, worldY: wy + 0.4, radiusTiles: tile.object === TileObjectType.WildMushroom ? 2.8 : 5,
            colorHex: '#8ff0e0', bloomHex: 0x5fe0d0, intensity: 0.7, flickerSeed: wx * 7 + wy * 17,
          });
        } else if (tile.object === TileObjectType.GlitterRock) {
          this.lights.push({
            worldX: wx + 0.5, worldY: wy + 0.4, radiusTiles: 3, colorHex: '#ffd76a', bloomHex: 0xffd23f, intensity: 0.85, flickerSeed: wx * 19 + wy * 5,
          });
        } else if (tile.object === TileObjectType.BlackIronWall) {
          this.lights.push({
            worldX: wx + 0.5, worldY: wy + 0.45, radiusTiles: 2.2, colorHex: '#7fa2ff', bloomHex: 0x5d86ff, intensity: 0.6, flickerSeed: wx * 23 + wy * 11,
          });
        } else if (tile.object === TileObjectType.FrostIronWall) {
          this.lights.push({
            worldX: wx + 0.5, worldY: wy + 0.45, radiusTiles: 2.6, colorHex: '#b8f2ff', bloomHex: 0x8fe4ff, intensity: 0.7, flickerSeed: wx * 23 + wy * 11,
          });
        } else if (tile.object === TileObjectType.HeartStoneWall) {
          this.lights.push({
            worldX: wx + 0.5, worldY: wy + 0.45, radiusTiles: 3, colorHex: '#ff9a5a', bloomHex: 0xff5a2c, intensity: 0.8, flickerSeed: wx * 23 + wy * 11,
          });
        } else if (tile.object === TileObjectType.RareOreWall) {
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.45,
            radiusTiles: 2.4,
            colorHex: '#c682ff',
            bloomHex: 0xb06cff,
            intensity: 0.65,
            flickerSeed: wx * 13 + wy * 29,
          });
        } else if (tile.object === TileObjectType.RocketPad && objFrame >= 6) {
          const isLaunching = objFrame === 7;
          this.lights.push({
            worldX: wx + 0.5,
            worldY: wy + 0.2,
            radiusTiles: isLaunching ? 9.0 : 6.4,
            colorHex: isLaunching ? '#ffaa38' : '#4be8ff',
            bloomHex: isLaunching ? 0xff8b24 : 0x38d9ff,
            intensity: isLaunching ? 1.0 : 0.88,
            flickerSeed: wx * 7 + wy * 17,
          });
        }
        // 큰 건물의 불빛은 건물 한가운데에서 조금 더 넓게 퍼진다.
        for (let i = firstLight; size && i < this.lights.length; i++) {
          const light = this.lights[i]!;
          this.lights[i] = { ...light, worldX: midX, worldY: wy + mid.y, radiusTiles: light.radiusTiles + 0.6 };
        }
      }
    }

    for (const [key, entry] of this.sprites) {
      if (!seen.has(key)) {
        this.container.removeChild(entry.sprite);
        entry.sprite.destroy();
        this.sprites.delete(key);
      }
    }
    for (const [key, sprite] of this.tufts) if (!grown.has(key)) this.dropTuft(key, sprite);
    this.updatePops(dt);
  }

  private configureSpritePlacement(
    sp: Sprite,
    type: TileObjectType,
    wx: number,
    wy: number,
    size?: TileSize,
  ): void {
    if (size) {
      sp.anchor.set(0.5, 1);
      sp.x = (wx + footprintCenter(size).x) * TILE_PX;
      sp.y = (wy + 1) * TILE_PX + ART_BASE;
      sp.zIndex = (wy + 0.82) * 100;
      return;
    }
    const isTree =
      type === TileObjectType.AlienTree ||
      type === TileObjectType.GlowTree ||
      type === TileObjectType.CrystalTree;
    const isGroundProp = type === TileObjectType.AlienGrass || type === TileObjectType.Planter || type === TileObjectType.GrowTray || type === TileObjectType.Pipe || isWildPlant(type);

    if (type === TileObjectType.CargoBulkhead) {
      // 벽 칸의 왼쪽 아래를 타일에 맞춘다. 그림자는 오른쪽으로 삐져나온다.
      sp.anchor.set(0, 1);
      sp.x = wx * TILE_PX;
      sp.y = (wy + 1.0) * TILE_PX + 2;
      sp.zIndex = (wy + 0.82) * 100 + wx * 0.01;
    } else if (isTree) {
      sp.anchor.set(0.5, 0.9);
      sp.x = (wx + 0.5) * TILE_PX;
      sp.y = (wy + 0.95) * TILE_PX;
      sp.zIndex = (wy + 0.92) * 100;
    } else if (isGroundProp) {
      sp.anchor.set(0.5, 0.92);
      sp.x = (wx + 0.5) * TILE_PX;
      sp.y = (wy + 0.92) * TILE_PX;
      sp.zIndex = (wy + 0.25) * 100;
    } else if (type === TileObjectType.Torch || type === TileObjectType.ElectricLamp) {
      sp.anchor.set(0.5, 0.9);
      sp.x = (wx + 0.5) * TILE_PX;
      sp.y = (wy + 0.9) * TILE_PX;
      sp.zIndex = (wy + 0.85) * 100;
    } else if (type === TileObjectType.RocketPad) {
      sp.anchor.set(0.5, 0.92);
      sp.x = (wx + 0.5) * TILE_PX;
      sp.y = (wy + 0.98) * TILE_PX;
      sp.zIndex = (wy + 0.95) * 100;
    } else {
      // Overhanging 3/4 walls, workbench, chest, core
      sp.anchor.set(0.5, 0.82);
      sp.x = (wx + 0.5) * TILE_PX;
      sp.y = (wy + 1.0) * TILE_PX;
      sp.zIndex = (wy + 0.82) * 100;
    }
  }

  public clear(): void {
    for (const entry of this.sprites.values()) {
      this.container.removeChild(entry.sprite);
      entry.sprite.destroy();
    }
    this.sprites.clear();
    for (const [key, sprite] of this.tufts) this.dropTuft(key, sprite);
    this.pops.clear();
    this.jolts.clear();
    this.lights.length = 0;
  }

  public dispose(): void {
    this.clear();
    this.container.destroy({ children: true });
    for (const texture of this.tuftTextures) texture.destroy(true);
  }
}
