import { ANIMALS, crackAngles, WILD, isAnimal, wildAct } from '../../core/simulation/wildlife';
import { SKILLS } from '../../core/simulation/skills';
import { wardenName } from '../../core/simulation/underground';
import { isGatherable } from '../../core/simulation/gathering';
import { standsOut } from '../input/gatherWalk';
import { BOSS } from '../../core/simulation/bosses';
import { NameTag } from './nameTag';
import { CROPS } from '../../core/simulation/farming';
import { Application, Container, Graphics, RendererType, Sprite, Text } from 'pixi.js';
import {
  BALANCE,
  GamePhase,
  ItemCategory,
  ItemId,
  NEST_ARCHETYPES,
  NEST_MODIFIERS,
  TileObjectType,
  getItemDefinition,
  getObjectDefinition,
  getWeaponByItemId,
  isStackEmpty,
  isStorageObject,
  offsetTile,
  tileKey,
  type CorePulseEvent,
  type EnemyDamagedEvent,
  type ExplosionEvent,
  type GameSimulation,
  type MeleeSwingEvent,
  CARD_FX,
  type PingEvent,
  type PlayerDamagedEvent,
  type PlayerRevivedEvent,
  type ShotEvent,
  type StructureRepairedEvent,
  type TileBrokenEvent,
  type TileCoord,
  type TileDamagedEvent,
  
  SMELTING, buildingFor, DEFENSE, findBuilding, footprintCenter, type EnemyEntity, buildingForItem, TURRET_STATS, VEIN_ORES } from '../../core';
import { AtmosphereLayer } from './atmosphereLayer';
import { ChunkLayer } from './chunkLayer';
import { GroundTone } from './groundTone';
import { Clips, HIT_SEC, LUNGE_SEC, PlayerMotion, easeOutBack, easeOutCubic, enemyPose, turnToward, type EnemyMotion } from './motion';
import { HeldEquipment } from './heldEquipment';
import { ObjectLayer, type VisibleLight } from './objectLayer';
import type { PlayerState } from '../../core/simulation/playerState';
import { DioramaFilter, HearthLayer } from './diorama';
import { PondLayer } from './ponds';
import { RiverLayer, landscape } from './landscape';
import { CastShadows } from './castShadows';
import { PixelSpriteAtlas, TILE_PX, facingOf } from './pixelSprites';
import { ArrivalShip } from './arrivalShip';
import { MiningFx } from './miningFx';
import { CrashLanding } from './crashLanding';
import { SIGNAL_CHANNELS } from '../ui/signalPresentation';

interface BurstParticle {
  readonly graphic: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface FloatingPopup {
  readonly text: Text;
  life: number;
  maxLife: number;
}

interface RingWaveFx {
  readonly graphic: Graphics;
  x: number;
  y: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
}

interface MeleeVfx {
  readonly graphic: Graphics;
  life: number;
  maxLife: number;
}

interface RemotePlayerVisual {
  readonly sprite: Sprite;
  readonly held: HeldEquipment;
  readonly motion: PlayerMotion;
  walk: number;
  readonly label: NameTag;
  x: number;
  y: number;
}

interface EnemyVisual {
  readonly sprite: Sprite;
  x: number;
  y: number;
  wasBurrowed?: boolean;
  /** 야생 동물의 이름과 레벨. */
  tag?: Container;
  readonly motion: EnemyMotion;
}

const EVENT_COLORS = { cargo: 0xd9a24a, seed: 0xd45cd4, robot: 0x9fd8e8, meteor: 0xff8a4a, bug: 0xffd83a, merchant: 0x4ac27a } as const;

const SLOW_LIMIT_SEC = 4;

/** 채집물의 테두리가 보이기 시작하는 거리(칸). */
const GATHER_GLOW = 5;

/** 맞은 적이 멈춰 있는 시간. */
const HITSTOP_SEC = 0.07;
/** 동물의 이름표가 보이는 거리(칸)와 레벨마다의 색(`styles.css`의 .lv와 같다). */
const LEVEL_TAG_RANGE = 12;
const LEVEL_COLORS = ['#dfe6e2', '#a5cf62', '#7ec8e8', '#c9a2ef', '#ffdb75', '#ff9d6b', '#ff6f91', '#6ff0e0', '#f3f7ff', '#ff7355'] as const;

/** 타고 있을 때 앉은 높이와, 별 떨구기로 뛰어오른 높이. */
const RIDE_LIFT = 9;
const airOf = (p: PlayerState): number => (p.riding ? RIDE_LIFT : 0) + (p.starTimer > 0 ? Math.sin(Math.min(1, p.starTimer / SKILLS.star.seconds) * Math.PI) * 46 : 0);

type PetVisual = Pick<EnemyVisual, 'sprite' | 'x' | 'y' | 'motion'> & { tag: Container };

export class PixiRenderer {
  public app!: Application;
  public canvas!: HTMLCanvasElement;
  public readonly atmosphere = new AtmosphereLayer();
  public showPowerOverlay = false;
  public showSignalOverlay = false;
  public showBuildOverlay = false;
  /** 짓기로 고른 건물과 겨눈 칸. */
  public buildPreview: { buildingId: string; x: number; y: number } | null = null;
  public showOxygenOverlay = false;

  private readonly worldContainer = new Container();
  private readonly buildAreaGraphics = new Graphics();
  private readonly radarGraphics = new Graphics();
  private readonly hoverGraphics = new Graphics();
  private readonly bossGraphics = new Graphics();
  private readonly signalGraphics = new Graphics();
  private readonly powerGraphics = new Graphics();
  private readonly entityFxGraphics = new Graphics();
  private readonly hpBarGraphics = new Graphics();
  private readonly aimGraphics = new Graphics();
  private readonly fxContainer = new Container();
  private readonly screenOverlayGraphics = new Graphics();
  private readonly overlayLabelContainer = new Container();

  private atlas!: PixelSpriteAtlas;
  private chunkLayer!: ChunkLayer;
  private objectLayer!: ObjectLayer;
  private playerSprite!: Sprite;
  private heldEquipment!: HeldEquipment;
  private placementGhostSprite!: Sprite;
  private proposalBannerText!: Text;

  private readonly remotePlayerVisuals = new Map<string, RemotePlayerVisual>();
  private readonly enemyVisuals = new Map<number, EnemyVisual>();
  private readonly petVisuals = new Map<number, PetVisual>();
  private readonly turretBarrelSprites = new Map<string, Sprite>();
  private readonly turretRecoilTimers = new Map<string, number>();
  private readonly dropBagSprites = new Map<number, Sprite>();
  private readonly carcassSprites = new Map<number, Sprite>();
  private readonly nestSprites = new Map<number, Sprite>();
  private readonly repairDroneSprites: Sprite[] = [];

  private sim: GameSimulation | null = null;
  private unsubscribers: Array<() => void> = [];

  private zoom = 3.0;
  private targetZoom = 3.0;
  private readonly castShadows = new CastShadows();
  private readonly ponds = new PondLayer();
  private readonly river = new RiverLayer();
  /** 색감과 깊이 효과를 함께 받는 화면. 글자와 체력바는 또렷해야 해서 `crispWorld`에 따로 둔다. */
  private readonly view = new Container();
  private readonly crispWorld = new Container();
  private hearths!: HearthLayer;
  private diorama: DioramaFilter | null = null;
  private dioramaOn = false;
  /** 깊이 효과를 켠 채 느렸던 시간(초). 오래 느리면 이번 접속 동안 그 효과만 끈다. */
  private slowSec = 0;
  private lastDrawMs = performance.now();
  private camX = 0.5;
  private camY = 0.5;
  private walkAnimTime = 0;
  private animTime = 0;
  private footstepTimer = 0;
  private furnaceParticleTimer = 0;
  private shakeIntensity = 0;
  public shakeEnabled = true;
  public onShipTransform?: (stage: number) => void;
  private landing: CrashLanding | null = null;
  private landingRequest: (() => void) | null = null;
  private hiddenBeforeLanding = false;
  /** 합류 연출: 접속한 사람 목록을 지켜보다가 새 사람이 오면 수송선이 내려온다. */
  private readonly arrivals = new Map<string, ArrivalShip>();
  private readonly arrivalQueue = new Set<string>();
  private knownPlayers = new Set<string>();
  private watchedFor = 0;
  /** 사람별로 마지막에 접속해 있던 시각. 잠깐 끊겼다 돌아온 사람에게는 수송선을 띄우지 않는다. */
  private readonly lastOnline = new Map<string, number>();
  /** 화면을 가린 창이 있으면 도착 연출을 미뤄 둔다. */
  public holdArrivals = false;

  private damagedTile: TileCoord | null = null;
  private damagedHp = 0;
  private damagedMaxHp = 0;
  private damagedTimer = 0;
  private readonly miningFx = new MiningFx();
  private readonly groundTone = new GroundTone();
  /** 빨려 온 자원이 몸에 닿을 때 (연달아 주우면 step이 올라간다). */
  public onLootArrived?: (step: number) => void;
  private lootStep = 0;
  private lootStepTimer = 0;

  private readonly particles: BurstParticle[] = [];
  private readonly popups: FloatingPopup[] = [];
  private readonly ringWaves: RingWaveFx[] = [];
  private readonly meleeVfx: MeleeVfx[] = [];
  private readonly clips = new Clips();
  private readonly playerMotion = new PlayerMotion();
  private ghostTimer = 0;
  /** 방금 쓰러진 적. 그림이 목록에서 빠질 때 쓰러지는 모습을 보여 준다. */
  private readonly dying = new Set<number>();
  private readonly turretAngles = new Map<string, number>();
  private hoveredRelay: { x: number; y: number; layer: number } | null = null;

  public async init(container: HTMLElement, sim: GameSimulation): Promise<void> {
    this.app = new Application();
    await this.app.init({
      resizeTo: container,
      backgroundColor: 0x0d1520,
      antialias: false,
      // 폰은 화면을 축소해 보여 주므로 실제로 보이는 만큼만 그린다.
      resolution: Math.min((window.devicePixelRatio || 1) * Math.min(1, window.visualViewport?.scale ?? 1), 2),
      autoDensity: true,
      roundPixels: true,
    });
    this.canvas = this.app.canvas;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.imageRendering = 'pixelated';
    container.appendChild(this.canvas);

    this.atlas = new PixelSpriteAtlas();
    this.chunkLayer = new ChunkLayer(sim.world);
    this.objectLayer = new ObjectLayer(this.atlas);
    this.objectLayer.onShipTransform = (stage) => this.onShipTransform?.(stage);

    this.playerSprite = new Sprite(this.atlas.playerTexture);
    this.playerSprite.anchor.set(0.5, 0.88);
    this.heldEquipment = new HeldEquipment();
    this.objectLayer.container.addChild(this.playerSprite, this.heldEquipment.sprite);

    this.proposalBannerText = new Text({
      text: '',
      style: {
        fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif',
        fontSize: 12,
        fontWeight: 'bold',
        fill: '#ffe99c',
        stroke: { color: 0x0b1018, width: 3 },
      },
    });
    this.proposalBannerText.anchor.set(0.5);
    this.proposalBannerText.visible = false;
    this.overlayLabelContainer.addChild(this.proposalBannerText);

    this.worldContainer.addChild(this.chunkLayer.container, this.groundTone.container);
    this.worldContainer.addChildAt(this.ponds.container, 1);
    this.worldContainer.addChildAt(this.river.container, 2);
    this.objectLayer.isWater = (x, y) => this.ponds.covers(x, y) || (landscape()?.isWater(x, y) ?? false);
    this.worldContainer.addChild(this.castShadows.container);
    this.worldContainer.addChild(this.buildAreaGraphics);
    this.worldContainer.addChild(this.radarGraphics);
    this.worldContainer.addChild(this.hoverGraphics);
    this.worldContainer.addChild(this.bossGraphics);
    this.worldContainer.addChild(this.powerGraphics);
    this.worldContainer.addChild(this.objectLayer.container);
    this.hearths = new HearthLayer(this.atmosphere.bloomTexture);
    this.worldContainer.addChild(this.hearths.smoke);
    this.worldContainer.addChild(this.signalGraphics);
    this.placementGhostSprite = new Sprite();
    this.placementGhostSprite.visible = false;
    this.worldContainer.addChild(this.placementGhostSprite);
    this.worldContainer.addChild(this.atmosphere.worldFxContainer);
    this.worldContainer.addChild(this.entityFxGraphics);
    this.worldContainer.addChild(this.fxContainer);
    this.worldContainer.addChild(this.miningFx.container);

    this.view.addChild(this.worldContainer, this.atmosphere.screenFxContainer, this.hearths.windows);
    this.crispWorld.addChild(this.aimGraphics, this.hpBarGraphics);
    this.app.stage.addChild(this.view, this.crispWorld);
    if (this.app.renderer.type === RendererType.WEBGL) this.diorama = new DioramaFilter(this.app.renderer.resolution);
    this.view.filterArea = this.app.screen;
    this.app.stage.addChild(this.screenOverlayGraphics);
    this.app.stage.addChild(this.overlayLabelContainer);
    this.bindSimulation(sim);
  }

  /** 다음 화면부터 함선이 떨어지는 연출을 시작한다. 함선이 없는 월드에서는 아무 일도 없다. */
  public playCrashLanding(onTouchdown: () => void): void {
    this.landingRequest = onTouchdown;
  }

  public stopCrashLanding(): void {
    this.landingRequest = null;
    this.landing?.destroy();
    this.landing = null;
  }

  public bindSimulation(sim: GameSimulation): void {
    this.stopCrashLanding();
    this.objectLayer.bigShip = null;
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.clearDynamicSprites();
    if (this.placementGhostSprite) {
      this.placementGhostSprite.visible = false;
    }

    this.sim = sim;
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.damagedTile = null;
    this.damagedTimer = 0;
    this.miningFx.clear();
    this.shakeIntensity = 0;

    this.chunkLayer.setWorld(sim.world);
    this.ponds.setWorld(sim.world);
    this.objectLayer.clear();
    this.clearArrivals();
    this.heldEquipment.reset();
    if (this.playerSprite.parent !== this.objectLayer.container) {
      this.objectLayer.container.addChild(this.playerSprite);
    }
    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.unsubscribers.push(
      sim.world.onTileChanged((delta) => {
        const { x, y, layer } = delta.coord;
        if (layer !== sim.player.layer) return;
        this.objectLayer.refreshRocks(x, y);
        const object = delta.newTile.object;
        if (object === TileObjectType.None || object === TileObjectType.BuildingPart || !this.objectLayer.popIn(x, y)) return;
        if (getObjectDefinition(object).isPlayerBuilt && this.atmosphere.effectsEnabled) this.puffs((x + 0.5) * TILE_PX, (y + 0.95) * TILE_PX, 6, 7, 0xd8d2bd, 0.4);
      }),
      sim.onTileDamaged((ev) => this.handleTileDamaged(ev)),
      sim.onTileBroken((ev) => this.handleTileBroken(ev)),
      sim.onMeleeSwing((ev) => this.handleMeleeSwing(ev)),
      sim.onShot((ev) => this.handleShot(ev)),
      sim.onExplosion((ev) => this.handleExplosion(ev)),
      sim.onCorePulse((ev) => this.handleCorePulse(ev)),
      sim.onEnemyDamaged((ev) => this.handleEnemyDamaged(ev)),
      sim.onPlayerDamaged((ev) => this.handlePlayerDamaged(ev)),
      sim.onStructureRepaired((ev) => this.handleStructureRepaired(ev)),
      sim.onPlayerRevived((ev) => this.handlePlayerRevived(ev)),
      sim.onPing((ev) => this.handlePing(ev)),
      sim.onRocketEvent((ev) => { if (ev.kind === 'stage_complete' && sim.rocketState) this.fireworks(sim.rocketState.coord); }),
    );
  }

  /** 방금 합류한 내 캐릭터처럼, 목록 비교로는 알 수 없는 도착을 직접 연다. */
  public playArrival(playerId: string): void { this.arrivalQueue.add(playerId); }

  public isArriving(playerId: string): boolean {
    return this.arrivalQueue.has(playerId) || !!this.arrivals.get(playerId)?.riding;
  }

  private clearArrivals(): void {
    for (const ship of this.arrivals.values()) ship.destroy();
    this.arrivals.clear();
    this.arrivalQueue.clear();
    this.knownPlayers.clear();
    this.watchedFor = 0;
  }

  private syncArrivals(sim: GameSimulation, dt: number): void {
    const online = sim.getConnectedPlayers();
    this.watchedFor += dt;
    const now = performance.now();
    for (const p of online) {
      const back = now - (this.lastOnline.get(p.id) ?? -Infinity) < 60_000;
      this.lastOnline.set(p.id, now);
      // 방 상태가 다 도착하기 전부터 있던 사람은 새로 온 것이 아니다.
      if (this.watchedFor > 1.5 && !back && !this.knownPlayers.has(p.id) && p.id !== sim.localPlayerId) this.arrivalQueue.add(p.id);
    }
    this.knownPlayers = new Set(online.map((p) => p.id));
    for (const p of online) {
      // 훈련장에 있는 사람은 직업을 고르고 내려올 때 수송선을 보여 준다.
      if (this.holdArrivals || p.layer > 0 || sim.needsTraining(p.id) || !this.arrivalQueue.delete(p.id) || p.layer !== sim.player.layer) continue;
      this.arrivals.get(p.id)?.destroy();
      this.arrivals.set(p.id, new ArrivalShip(this.objectLayer.container,
        { x: p.x * TILE_PX, y: (p.y + 0.15) * TILE_PX }, this.atlas.getPlayerTexture(p.color, p.visorColor)));
    }
    for (const [id, ship] of this.arrivals) {
      ship.update(dt);
      if (!ship.done && this.knownPlayers.has(id)) continue;
      ship.destroy();
      this.arrivals.delete(id);
    }
  }

  public adjustZoom(delta: number): void {
    this.targetZoom = Math.max(1.5, Math.min(5.0, this.targetZoom + delta));
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.worldContainer.x) / (TILE_PX * this.zoom),
      y: (sy - this.worldContainer.y) / (TILE_PX * this.zoom),
    };
  }

  /** 타일 좌표가 화면에서 어디인지(CSS px). HUD 말풍선이 쓴다. */
  public screenOf(x: number, y: number): { x: number; y: number } {
    const scale = this.worldContainer.scale.x;
    return { x: this.worldContainer.x + x * TILE_PX * scale, y: this.worldContainer.y + y * TILE_PX * scale };
  }

  public render(dt: number, aimWorldX: number, aimWorldY: number): void {
    const sim = this.sim;
    if (!sim) return;
    this.animTime += dt;

    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 10);
    const lerpFactor = 1 - Math.exp(-10 * dt);
    // 쓰러져 기다리는 동안에는 살아 있는 동료를 따라가 지켜본다.
    const me = sim.player;
    const watched = me.lifeState === 'downed' && sim.nights && !sim.fastForward && me.reviveProgress <= 0
      ? sim.getConnectedPlayers().find((o) => o.id !== me.id && o.isAlive && o.layer === me.layer) : undefined;
    this.camX += ((watched ?? me).x - this.camX) * lerpFactor;
    this.camY += ((watched ?? me).y - this.camY) * lerpFactor;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeEnabled && this.shakeIntensity > 0.05) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity *= Math.exp(-12 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;
    if (this.landingRequest && this.objectLayer.bigShip) {
      this.landing = new CrashLanding(this.objectLayer.bigShip, this.landingRequest);
      this.landingRequest = null;
      this.worldContainer.addChild(this.landing.container);
    }
    let viewX = this.camX;
    let viewY = this.camY;
    let zoom = this.zoom;
    if (this.landing) {
      const frame = this.landing.update(dt,
        { x: sim.player.x * TILE_PX, y: (sim.player.y + 0.15) * TILE_PX },
        this.atlas.getPlayerTexture(sim.player.color, sim.player.visorColor));
      viewX += (this.landing.center.x - viewX) * frame.focus;
      viewY += (this.landing.center.y - viewY) * frame.focus;
      zoom *= frame.zoomScale;
      if (this.shakeEnabled) {
        shakeX += (Math.random() - 0.5) * frame.shake * 2;
        shakeY += (Math.random() - 0.5) * frame.shake * 2;
      }
      if (this.landing.done) this.stopCrashLanding();
    }
    this.worldContainer.scale.set(zoom);
    this.worldContainer.x = Math.round(viewW * 0.5 - viewX * TILE_PX * zoom + shakeX);
    this.worldContainer.y = Math.round(viewH * 0.5 - viewY * TILE_PX * zoom + shakeY);
    for (const layer of [this.crispWorld, this.hearths.windows]) { layer.scale.set(zoom); layer.position.copyFrom(this.worldContainer.position); }
    // 착륙 연출 중에는 해치에서 걸어 나오는 그림이 캐릭터를 대신한다.
    this.hiddenBeforeLanding = !!this.landing;

    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.groundTone.update(dt, this.camX * TILE_PX, this.camY * TILE_PX, viewW / this.zoom, viewH / this.zoom,
      this.atmosphere.effectsEnabled && sim.player.layer >= 0 && !sim.isNight());

    const halfTilesX = viewW / (2 * TILE_PX * this.zoom);
    const halfTilesY = viewH / (2 * TILE_PX * this.zoom);
    const hovered = sim.getAimedTile(aimWorldX, aimWorldY);
    const inReach = sim.isWithinReach(hovered);
    const held = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    this.objectLayer.walkers = [...sim.getConnectedPlayers(), ...sim.enemies].filter((w) => w.layer === sim.player.layer);
    this.objectLayer.gust = (x, y) => this.groundTone.gust(x, y);
    this.objectLayer.peek = hovered;
    this.ponds.setWorld(sim.world);
    {
      const halfW = viewW / this.zoom / TILE_PX / 2, halfH = viewH / this.zoom / TILE_PX / 2;
      this.ponds.update(dt, this.camX - halfW, this.camY - halfH, this.camX + halfW, this.camY + halfH, sim.player.layer, this.objectLayer.walkers);
      this.river.update(dt, this.camX - halfW, this.camY - halfH, this.camX + halfW, this.camY + halfH, sim.player.layer, this.atmosphere.effectsEnabled, this.objectLayer.walkers);
    }
    this.objectLayer.planterFrame = (wx, wy) => {
      const c = sim.planters.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
      if (!c || !CROPS[c.crop]) return 0;
      return (c.crop === ItemId.Spore ? 3 : 0) + (c.progress >= 1 ? 3 : c.progress >= 0.4 ? 2 : 1);
    };
    // 이어진 용광로·공장은 불이 켜진다.
    const hubs = sim.connectorHubs();
    const hasOre = SMELTING.RECIPES.some(([ore]) => (sim.stock.get(ore) ?? 0) > 0);
    this.objectLayer.update(
      dt,
      sim.world,
      this.camX,
      this.camY,
      sim.player.layer,
      halfTilesX,
      halfTilesY,
      this.atmosphere.effectsEnabled,
      (wx, wy) => {
        const f = sim.furnaces.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
        return Boolean(f && hasOre && sim.isLinked(f.coord, hubs));
      },
      (wx, wy) => {
        const g = sim.generators.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
        return Boolean(g && g.fuelSeconds > 0);
      },
      () => !sim.isNight(),
      (wx, wy) => {
        const k = tileKey({ x: wx, y: wy, layer: sim.player.layer });
        return sim.power.satisfactionOf(k) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
      },
      (wx, wy) => {
        const r = sim.rocketState;
        if (!r || r.coord.x !== wx || r.coord.y !== wy || r.coord.layer !== sim.player.layer) return 0;
        if (r.status === 'launching' || r.status === 'launched') return 7;
        if (r.status === 'charging') return r.powerPaused ? Math.min(5, r.stage) : 6;
        return Math.max(0, Math.min(5, r.stage));
      },
      (wx, wy) => {
        const a = sim.assemblers.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
        return Boolean(a && sim.isLinked(a.coord, hubs));
      },
    );

    if (this.atmosphere.effectsEnabled) {
      this.spawnFurnaceParticles(sim, dt);
    }

    this.syncArrivals(sim, dt);
    this.findWorkers(sim);
    this.syncPlayerVisual(sim, dt);
    this.work(sim.player, this.heldEquipment, this.playerSprite, dt);
    this.heldEquipment.sprite.y -= airOf(sim.player);
    if (this.playerMotion.rolling) this.heldEquipment.sprite.visible = false;
    this.syncRemotePlayers(sim, dt);
    this.syncEnemies(sim, dt);
    this.syncPets(sim, dt);
    this.drawBossWarnings(sim);
    this.syncNests(sim);
    this.syncTurretBarrels(sim, dt);
    this.syncDropBags(sim);
    this.syncCarcasses(sim);
    this.drawProjectilesAndGrenades(sim);
    this.syncCoreModulesAndShieldVfx(sim);

    this.markGatherables(sim, aimWorldX, aimWorldY);
    this.drawAimAndPreviews(sim, hovered, inReach, heldDef);
    this.drawBuildAreaAndLinks(sim, hovered, inReach, heldDef);
    this.drawSignalSources(sim, hovered, halfTilesX, halfTilesY);
    this.drawRadarAndEdgeIndicators(sim, viewW, viewH);

    // Hover tile highlight & translucent placement ghost sprite
    this.hoverGraphics.clear();
    this.placementGhostSprite.visible = false;
    if (sim.player.isAlive && (isStackEmpty(held) || heldDef.category !== ItemCategory.Weapon)) {
      let boxColor = inReach ? 0xffeb57 : 0x8b95a6;
      let boxAlpha = inReach ? 0.85 : 0.36;
      if (!isStackEmpty(held) && heldDef.category === ItemCategory.Placeable) {
        const valid = inReach && sim.canPlaceObjectAt(hovered, heldDef.placesObject);
        if (inReach) {
          boxColor = valid ? 0x52f273 : 0xf24d47;
          boxAlpha = 0.92;
        }
        if (heldDef.placesObject !== TileObjectType.None) {
          const ghostTex = this.atlas.getObjectTexture(heldDef.placesObject, hovered.x, hovered.y, 0);
          if (ghostTex) {
            this.placementGhostSprite.texture = ghostTex;
            this.placementGhostSprite.visible = true;
            if (heldDef.placesObject === TileObjectType.Torch || heldDef.placesObject === TileObjectType.ElectricLamp) {
              this.placementGhostSprite.anchor.set(0.5, 0.9);
              this.placementGhostSprite.x = (hovered.x + 0.5) * TILE_PX;
              this.placementGhostSprite.y = (hovered.y + 0.9) * TILE_PX;
            } else if (heldDef.placesObject === TileObjectType.RocketPad) {
              this.placementGhostSprite.anchor.set(0.5, 0.92);
              this.placementGhostSprite.x = (hovered.x + 0.5) * TILE_PX;
              this.placementGhostSprite.y = (hovered.y + 0.98) * TILE_PX;
            } else {
              this.placementGhostSprite.anchor.set(0.5, 0.82);
              this.placementGhostSprite.x = (hovered.x + 0.5) * TILE_PX;
              this.placementGhostSprite.y = (hovered.y + 1.0) * TILE_PX;
            }
            this.placementGhostSprite.alpha = inReach ? 0.62 : 0.26;
            this.placementGhostSprite.tint = inReach ? (valid ? 0x8dffaa : 0xff6e66) : 0xa0b4cc;
          }
        }
      }
      // 네 귀퉁이만 그려 가리킨 물건을 덜 가린다. 어두운 밑줄로 밝은 땅에서도 보인다.
      const box = this.boxOf(sim, hovered), hx = box.x, hy = box.y, arm = 4;
      for (const [grow, color, alpha] of [[0.5, 0x0d1520, boxAlpha * 0.5], [0, boxColor, boxAlpha]] as const) {
        for (const [cx, sx] of [[hx, 1], [hx + box.w, -1]] as const) for (const [cy, sy] of [[hy, 1], [hy + box.h, -1]] as const) {
          this.hoverGraphics
            .rect(Math.min(cx, cx + sx * arm) - grow, Math.min(cy, cy + sy) - grow, arm + grow * 2, 1 + grow * 2).fill({ color, alpha })
            .rect(Math.min(cx, cx + sx) - grow, Math.min(cy, cy + sy * arm) - grow, 1 + grow * 2, arm + grow * 2).fill({ color, alpha });
        }
      }
    }

    this.drawBarsAndReviveArcs(sim, dt);

    // 훈련장은 늘 맑은 낮이다.
    const indoors = sim.player.layer > 0, time = indoors ? 0.4 : sim.timeOfDay;
    this.atmosphere.timeOfDay = time;
    this.objectLayer.lightScale = sim.hasCard('dim') ? CARD_FX.DIM_LIGHT : 1;
    this.atmosphere.weather = indoors ? 'clear' : sim.weather;
    this.atmosphere.underground = sim.player.layer < 0 || sim.inDarkCave();
    this.atmosphere.update(
      dt,
      viewW,
      viewH,
      this.camX,
      this.camY,
      this.zoom,
      sim.player.x,
      sim.player.y,
      // 버섯 스튜의 밤눈과 광부 헬멧의 머리등: 내 캐릭터 둘레가 밝아진다.
      [...this.objectLayer.visibleLights, ...this.emberLights(sim), ...(sim.player.foodBuff === 'stew' || sim.player.inventory.countOf(ItemId.MinerHelmet) > 0
        ? [{ worldX: sim.player.x, worldY: sim.player.y, radiusTiles: 8, colorHex: '#9ff5df', bloomHex: 0x6fe8cc, intensity: 0.75, flickerSeed: 1 }] : [])],
    );
    if (this.atmosphere.effectsEnabled) {
      this.castShadows.update(this.objectLayer.container, this.objectLayer.visibleLights, time, this.atmosphere.darkness,
        this.atmosphere.overcast, sim.player.layer < 0, this.objectLayer.flat);
    } else this.castShadows.hide();
    const night = this.atmosphere.darkness;
    this.hearths.update(dt, this.objectLayer.hearths, Math.max(night, this.atmosphere.golden * 0.45), this.atmosphere.effectsEnabled);
    const deep = this.diorama !== null && this.atmosphere.quality === 'high' && this.slowSec < SLOW_LIMIT_SEC;
    // `dt`는 느린 화면에서 잘려 들어오므로 실제 시간을 잰다. 다른 창에 다녀온 긴 공백은 0.5초로 친다.
    const now = performance.now(), took = Math.min(0.5, (now - this.lastDrawMs) / 1000);
    this.lastDrawMs = now;
    if (deep) this.slowSec = Math.max(0, this.slowSec + (took > 1 / 32 ? took : -took));
    if (deep !== this.dioramaOn) { this.dioramaOn = deep; this.view.filters = deep ? [this.diorama!] : []; }
    this.diorama?.tune(this.atmosphere.golden, night, sim.player.layer < 0 ? 0 : 1, this.zoom);

    this.updateFx(dt);
  }

  /** 걸어가는 중인 채집물. */
  public gatherGoal: { x: number; y: number } | null = null;

  /** 곁의 채집물에는 옅게, 가리킨 것과 걸어가는 것에는 또렷하게 테두리를 두른다. */
  private markGatherables(sim: GameSimulation, aimX: number, aimY: number): void {
    const p = sim.player, marks = new Map<string, { x: number; y: number; alpha: number }>();
    if (p.lifeState === 'alive' && !p.gather && this.showGatherables) {
      const glow = 0.4 + Math.sin(performance.now() / 420) * 0.08, r = Math.ceil(GATHER_GLOW);
      for (let y = Math.floor(p.y) - r; y <= Math.floor(p.y) + r; y++) for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
        const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
        if (d < GATHER_GLOW && standsOut(sim, x, y, p.layer)) marks.set(`${x},${y}`, { x, y, alpha: glow * Math.min(1, (GATHER_GLOW - d) / 1.5) });
      }
      const aimed = { x: Math.floor(aimX), y: Math.floor(aimY), layer: p.layer };
      const pointed = sim.world.isInBounds(aimed) && isGatherable(sim.world.getTile(aimed).object) ? aimed : this.objectLayer.gatherableAt(aimX, aimY);
      for (const at of [pointed, this.gatherGoal]) if (at) marks.set(`${at.x},${at.y}`, { x: at.x, y: at.y, alpha: 0.95 });
    }
    this.objectLayer.drawHalos([...marks.values()]);
  }

  /** 싸우거나 짓는 동안에는 테두리를 끈다. */
  public showGatherables = true;

  /** 화면의 그 자리에 보이는 채집물의 칸. */
  public gatherableAt(x: number, y: number): { x: number; y: number } | null {
    return this.objectLayer.gatherableAt(x, y);
  }

  private drawAimAndPreviews(
    sim: GameSimulation,
    _hovered: TileCoord,
    _inReach: boolean,
    heldDef: ReturnType<typeof getItemDefinition>,
  ): void {
    this.aimGraphics.clear();
    if (!sim.player.isAlive) return;

    const aimDist = 1.7 * TILE_PX;
    const ax = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * aimDist;
    const ay = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * aimDist;

    // 활의 조준선
    if (heldDef.category === ItemCategory.Weapon) {
      const weapon = getWeaponByItemId(heldDef.id);
      if (weapon?.kind === 'ranged') {
        if ((weapon.pelletCount ?? 1) > 1 && (weapon.spreadRad ?? 0) > 0) {
          const px = sim.player.x * TILE_PX;
          const py = sim.player.y * TILE_PX;
          const halfSpread = (weapon.spreadRad ?? 0) * 0.5;
          const rPx = weapon.range * TILE_PX;
          const a0 = sim.player.aimAngleRad - halfSpread;
          const a1 = sim.player.aimAngleRad + halfSpread;
          this.aimGraphics
            .moveTo(px, py)
            .lineTo(px + Math.cos(a0) * rPx, py + Math.sin(a0) * rPx)
            .moveTo(px, py)
            .lineTo(px + Math.cos(a1) * rPx, py + Math.sin(a1) * rPx)
            .stroke({ width: 0.9, color: 0xffd07a, alpha: 0.36 });
          this.aimGraphics
            .arc(px, py, rPx, a0, a1)
            .stroke({ width: 0.9, color: 0xffd07a, alpha: 0.36 });
        } else {
          const endX = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * Math.min(weapon.range, 9) * TILE_PX;
          const endY = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * Math.min(weapon.range, 9) * TILE_PX;
          this.aimGraphics
            .moveTo(ax, ay)
            .lineTo(endX, endY)
            .stroke({ width: 0.8, color: 0x8ee6ff, alpha: 0.28 });
        }
      }
    }

    // 도구와 물건은 가리킨 칸의 테두리로 충분하다. 무기만 조준점을 보여 준다.
    if (heldDef.category === ItemCategory.Weapon) {
      this.aimGraphics.rect(ax - 1.5, ay - 1.5, 3, 3).fill({ color: 0x15202b, alpha: 0.55 });
      this.aimGraphics.rect(ax - 0.75, ay - 0.75, 1.5, 1.5).fill({ color: 0xffe86e, alpha: 0.95 });
    }
  }

  private drawSignalSources(sim: GameSimulation, hovered: TileCoord, halfX: number, halfY: number): void {
    const gfx = this.signalGraphics;
    gfx.clear();
    if (!this.showSignalOverlay || sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory) return;
    for (const source of sim.threat.signalSources) {
      const { x, y, layer } = source.coord;
      if (layer !== hovered.layer || Math.abs(this.camX - x) > halfX + 1 || Math.abs(this.camY - y) > halfY + 1 ||
          !sim.isWorldExplored(x, y, layer)) continue;
      const px = x * TILE_PX, py = y * TILE_PX;
      if (x === hovered.x && y === hovered.y) {
        gfx.rect(px + 1, py + 1, TILE_PX - 2, TILE_PX - 2).stroke({ color: '#ffedbf', width: 1 });
      }
      gfx.rect(px + 1, py + TILE_PX - 5, TILE_PX - 2, 5).fill({ color: '#101b26', alpha: .92 });
      for (const [i, { key, color }] of SIGNAL_CHANNELS.entries()) {
        if (source[key] > 0) gfx.rect(px + 2 + i * 4, py + TILE_PX - 4, 4, 2).fill(color);
      }
    }
  }

  private drawBuildAreaAndLinks(
    sim: GameSimulation,
    hovered: TileCoord,
    inReach: boolean,
    heldDef: ReturnType<typeof getItemDefinition>,
  ): void {
    const planned = this.buildPreview ? findBuilding(this.buildPreview.buildingId) : inReach ? buildingForItem(heldDef.id) : undefined;
    this.buildAreaGraphics.clear();
    if (this.showSignalOverlay) {
      for (const c of sim.threat.signalCircles) {
        if (c.layer !== sim.player.layer) continue;
        this.buildAreaGraphics.circle(c.x * TILE_PX, c.y * TILE_PX, c.radius * TILE_PX)
          .fill({ color: 0xe0b568, alpha: .06 }).stroke({ color: 0xffcd81, alpha: .72, width: 1.5 });
      }
      for (const n of sim.nests) {
        if (n.layer !== sim.player.layer || !(n.agitation || n.signalWarning !== undefined)) continue;
        this.buildAreaGraphics.circle(n.x * TILE_PX, n.y * TILE_PX, (n.radius + 1) * TILE_PX)
          .stroke({ color: 0xff866c, alpha: .85, width: 2 });
      }
    }

    const buildOverlayOn =
      this.showBuildOverlay ||
      this.buildPreview !== null ||
      heldDef.id === ItemId.CoreKit ||
      heldDef.id === ItemId.RelayItem ||
      heldDef.category === ItemCategory.Placeable ||
      sim.coreProposal !== null;

    const oxygenOverlayOn =
      this.showOxygenOverlay ||
      heldDef.id === ItemId.OxygenGeneratorItem ||
      heldDef.id === ItemId.OxygenTank ||
      sim.player.inLowOxygenZone;

    if (buildOverlayOn) {
      if (sim.coreCoord) {
        const cx = (sim.coreCoord.x + 0.5) * TILE_PX;
        const cy = (sim.coreCoord.y + 0.5) * TILE_PX;
        this.buildAreaGraphics
          .circle(cx, cy, sim.coreBuildRadius * TILE_PX)
          .fill({ color: 0x4be0ff, alpha: this.showBuildOverlay ? 0.05 : 0.02 })
          .stroke({ width: 1.5, color: 0x4be0ff, alpha: this.showBuildOverlay ? 0.65 : 0.42 });
      }
      {
        const hubs = sim.connectorHubs();
        // 코어와 이어진 연결기의 연결 거리. 끊긴 연결기는 붉게 둔다.
        for (const n of sim.power.nodes.values()) {
          if (n.kind !== 'relay' && n.kind !== 'core') continue;
          const linked = hubs.some((h) => h.x === n.x && h.y === n.y);
          this.buildAreaGraphics.circle(n.x * TILE_PX, n.y * TILE_PX, sim.connectRadius * TILE_PX)
            .fill({ color: linked ? 0x58e6ff : 0xff6859, alpha: 0.05 }).stroke({ width: 1.2, color: linked ? 0x58e6ff : 0xff6859, alpha: 0.55 });
        }
      }
      
    }

    if (oxygenOverlayOn) {
      for (const [key, coord] of sim.oxygenGenerators) {
        const powered = sim.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
        const col = powered ? 0x4df0ff : 0xff6b59;
        this.buildAreaGraphics
          .circle((coord.x + 0.5) * TILE_PX, (coord.y + 0.5) * TILE_PX, BALANCE.OXYGEN_GENERATOR_RADIUS * TILE_PX)
          .fill({ color: col, alpha: powered ? 0.08 : 0.04 })
          .stroke({ width: 1.6, color: col, alpha: powered ? 0.72 : 0.5 });
      }
      if (heldDef.id === ItemId.OxygenGeneratorItem && inReach) {
        this.buildAreaGraphics
          .circle((hovered.x + 0.5) * TILE_PX, (hovered.y + 0.5) * TILE_PX, BALANCE.OXYGEN_GENERATOR_RADIUS * TILE_PX)
          .stroke({ width: 1.4, color: 0x5ef2ff, alpha: 0.5 });
      }
    }

    if (!sim.coreCoord && sim.coreProposal) {
      const px = (sim.coreProposal.coord.x + 0.5) * TILE_PX;
      const py = (sim.coreProposal.coord.y + 0.5) * TILE_PX;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4);
      this.buildAreaGraphics
        .circle(px, py, sim.coreProposal.okRadius * TILE_PX)
        .fill({ color: 0xffe066, alpha: 0.05 + pulse * 0.03 })
        .stroke({ width: 1.8, color: 0xffe066, alpha: 0.65 + pulse * 0.25 });
      // Candidate beacon flag marker
      this.buildAreaGraphics
        .circle(px, py, 5)
        .fill({ color: 0xffe066, alpha: 0.92 })
        .stroke({ width: 1.5, color: 0x101822, alpha: 1 });
      this.buildAreaGraphics
        .moveTo(px, py - 2)
        .lineTo(px, py - 14)
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.95 });
      this.buildAreaGraphics
        .poly([px, py - 14, px + 8, py - 11, px, py - 8])
        .fill({ color: 0x45e8ff, alpha: 0.95 });
    } else if (!sim.coreCoord && heldDef.id === ItemId.CoreKit && inReach) {
      const px = (hovered.x + 0.5) * TILE_PX;
      const py = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(px, py, sim.coreBuildRadius * TILE_PX)
        .stroke({ width: 1.2, color: 0x58e6ff, alpha: 0.32 });
    }

    if (sim.shieldUp && sim.coreCoord && sim.coreCoord.layer === sim.player.layer) {
      this.buildAreaGraphics
        .circle((sim.coreCoord.x + 0.5) * TILE_PX, (sim.coreCoord.y + 0.5) * TILE_PX, DEFENSE.SHIELD_RADIUS * TILE_PX)
        .fill({ color: 0x58c8ff, alpha: 0.14 })
        .stroke({ width: 3, color: 0x9fe4ff, alpha: 0.85 });
    }

    // 광맥은 손이 닿지 않는 거리에 있어도 미리 보여 준다.
    if (this.buildPreview?.buildingId === 'miner' || buildingForItem(heldDef.id)?.id === 'miner') this.drawMinerFaces(sim);

    // Turret range & chest supply link preview (when placing Turret or hovering existing Turret)
    this.hoveredRelay = sim.world.isInBounds(hovered) ? hovered : null;
    const hoveringTurret = sim.turrets.has(tileKey(hovered));
    const placingTurret = !!planned && (planned.id === 'turret' || (planned.kind ?? '') in TURRET_STATS);
    if (placingTurret || hoveringTurret) {
      const offset = footprintCenter(planned?.size);
      const mid = hoveringTurret ? sim.buildingCenter(hovered) : { x: hovered.x + offset.x, y: hovered.y + offset.y };
      const planRange = sim.turretRange * TURRET_STATS[(planned?.kind ?? 'arrow') as keyof typeof TURRET_STATS]?.range / TURRET_STATS.arrow.range;
      const tx = mid.x * TILE_PX;
      const ty = mid.y * TILE_PX;
      this.buildAreaGraphics
        .circle(tx, ty, (hoveringTurret ? sim.turretRangeAt(hovered) : planRange) * TILE_PX)
        .fill({ color: 0x45e8ff, alpha: 0.05 })
        .stroke({ width: 1.2, color: 0x45e8ff, alpha: 0.45 });

      // 탄약을 끄면 상자와 잇는 선도 없다.
      const sr = -1;
      for (let dy = -sr; sr >= 0 && dy <= sr; dy++) {
        for (let dx = -sr; dx <= sr; dx++) {
          const nc = offsetTile(hovered, dx, dy);
          if (isStorageObject(sim.world.getTile(nc).object)) {
            this.buildAreaGraphics
              .moveTo(tx, ty)
              .lineTo((nc.x + 0.5) * TILE_PX, (nc.y + 0.5) * TILE_PX)
              .stroke({ width: 1.6, color: 0x62f58a, alpha: 0.85 });
          }
        }
      }
    }

    // Stage 7: Assembler radius-2 I/O supply links & box preview
    const hoveringAssembler = sim.assemblers.has(tileKey(hovered));
    const placingAssembler = heldDef.id === ItemId.AssemblerItem && inReach;
    if (placingAssembler || hoveringAssembler) {
      const ax = (hovered.x + 0.5) * TILE_PX;
      const ay = (hovered.y + 0.5) * TILE_PX;
      const ar = BALANCE.ASSEMBLER_IO_RADIUS;
      this.buildAreaGraphics
        .rect((hovered.x - ar) * TILE_PX, (hovered.y - ar) * TILE_PX, (ar * 2 + 1) * TILE_PX, (ar * 2 + 1) * TILE_PX)
        .fill({ color: 0xffce54, alpha: 0.04 })
        .stroke({ width: 1.1, color: 0xffce54, alpha: 0.52 });
      for (let dy = -ar; dy <= ar; dy++) {
        for (let dx = -ar; dx <= ar; dx++) {
          const nc = offsetTile(hovered, dx, dy);
          if (isStorageObject(sim.world.getTile(nc).object)) {
            this.buildAreaGraphics
              .moveTo(ax, ay)
              .lineTo((nc.x + 0.5) * TILE_PX, (nc.y + 0.5) * TILE_PX)
              .stroke({ width: 1.6, color: 0x62f58a, alpha: 0.85 });
          }
        }
      }
    }

    // Stage 7: Vibration Sensor 12t detection & 6t forced-surface rings
    const hoveringSensor = sim.vibrationSensors.has(tileKey(hovered));
    const placingSensor = heldDef.id === ItemId.VibrationSensorItem && inReach;
    if (placingSensor || hoveringSensor) {
      const sx = (hovered.x + 0.5) * TILE_PX;
      const sy = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(sx, sy, BALANCE.VIBRATION_SENSOR_RADIUS * TILE_PX)
        .fill({ color: 0xffd54a, alpha: 0.04 })
        .stroke({ width: 1.2, color: 0xffd54a, alpha: 0.45 });
      this.buildAreaGraphics
        .circle(sx, sy, BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS * TILE_PX)
        .stroke({ width: 1.3, color: 0xffb03b, alpha: 0.65 });
    }

    // Stage 7: Decoy Beacon 16t violet lure ring
    const hoveringDecoy = sim.decoyBeacons.has(tileKey(hovered));
    const placingDecoy = heldDef.id === ItemId.DecoyBeaconItem && inReach;
    if (placingDecoy || hoveringDecoy) {
      const dx = (hovered.x + 0.5) * TILE_PX;
      const dy = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(dx, dy, BALANCE.DECOY_BEACON_LURE_RADIUS * TILE_PX)
        .fill({ color: 0xe066ff, alpha: 0.04 })
        .stroke({ width: 1.2, color: 0xe066ff, alpha: 0.5 });
    }

    // Stage 7: Electric Lamp 10t light radius ring
    const hoveringLamp = sim.world.getTile(hovered).object === TileObjectType.ElectricLamp;
    const placingLamp = heldDef.id === ItemId.ElectricLampItem && inReach;
    if (placingLamp || hoveringLamp) {
      const lx = (hovered.x + 0.5) * TILE_PX;
      const ly = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(lx, ly, BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS * TILE_PX)
        .fill({ color: 0xdcf4ff, alpha: 0.04 })
        .stroke({ width: 1.1, color: 0xdcf4ff, alpha: 0.45 });
    }

    // v0.7: Discharge Coil 4t friendly-fire blast radius ring
    const hoveringCoil = sim.world.getTile(hovered).object === TileObjectType.DischargeCoil;
    const placingCoil = heldDef.id === ItemId.DischargeCoilItem && inReach;
    if (placingCoil || hoveringCoil) {
      const cx = (hovered.x + 0.5) * TILE_PX;
      const cy = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(cx, cy, BALANCE.COIL_SHOCK_RADIUS * TILE_PX)
        .fill({ color: 0xdec6ff, alpha: 0.05 })
        .stroke({ width: 1.2, color: 0xdec6ff, alpha: 0.55 });
    }
  }

  private drawBarsAndReviveArcs(sim: GameSimulation, dt: number): void {
    this.hpBarGraphics.clear();

    this.objectLayer.updateJolts(dt);
    this.lootStepTimer -= dt;
    if (this.lootStepTimer <= 0) this.lootStep = 0;
    if (this.miningFx.update(dt, sim.player.x * TILE_PX, (sim.player.y - 0.35) * TILE_PX) > 0) {
      this.onLootArrived?.(this.lootStep++);
      this.lootStepTimer = 0.5;
    }
    if (this.damagedTimer <= 0) this.miningFx.clearCracks();
    if (this.damagedTimer > 0 && this.damagedTile && this.damagedMaxHp > 0) {
      const box = this.boxOf(sim, this.damagedTile);
      this.miningFx.drawCracks(box.x + (box.w - TILE_PX) / 2, box.y + (box.h - TILE_PX) / 2, this.damagedHp / this.damagedMaxHp);
      this.damagedTimer -= dt;
      const ratio = Math.max(0, Math.min(1, this.damagedHp / this.damagedMaxHp));
      const bx = box.x + 1;
      const by = box.y - 7;
      this.hpBarGraphics.rect(bx, by, box.w - 2, 3).fill({ color: 0x000000, alpha: 0.8 });
      this.hpBarGraphics.rect(bx + 1, by + 1, (box.w - 4) * ratio, 1.4).fill({ color: 0xf7c948, alpha: 1 });
    }

    for (const e of sim.enemies) {
      if (e.layer === sim.player.layer && e.hp < e.maxHp) {
        const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const bx = e.x * TILE_PX - 7;
        const by = e.y * TILE_PX - 14;
        this.hpBarGraphics.rect(bx, by, 14, 2.5).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics.rect(bx + 0.5, by + 0.5, 13 * ratio, 1.5).fill({ color: 0xff5252, alpha: 1 });
      }
    }

    for (const n of sim.nests) {
      if (n.layer !== sim.player.layer) continue;
      const topY = n.y * TILE_PX - (n.sizeTier === 'large' ? 20 : n.sizeTier === 'medium' ? 16 : 13);
      if (n.hp < n.maxHp) {
        const w = n.sizeTier === 'large' ? 26 : 20;
        const ratio = Math.max(0, Math.min(1, n.hp / Math.max(1, n.maxHp)));
        const bx = n.x * TILE_PX - w * 0.5;
        this.hpBarGraphics.rect(bx, topY, w, 3).fill({ color: 0x000000, alpha: 0.82 });
        this.hpBarGraphics.rect(bx + 0.5, topY + 0.5, (w - 1) * ratio, 2).fill({ color: 0xff5cd6, alpha: 1 });
      }
      if (n.modifiers.length > 0) {
        const pipStartX = n.x * TILE_PX - (n.modifiers.length * 4 - 1) * 0.5;
        const pipY = topY - 4;
        for (let i = 0; i < n.modifiers.length; i++) {
          const col = parseInt(NEST_MODIFIERS[n.modifiers[i]].color.slice(1), 16);
          this.hpBarGraphics
            .rect(pipStartX + i * 4, pipY, 3, 3)
            .fill({ color: col, alpha: 0.95 })
            .stroke({ width: 0.6, color: 0x0b1018, alpha: 0.9 });
        }
      }
    }

    // Escape Rocket HP & Charging progress bars
    if (sim.rocketState && sim.rocketState.coord.layer === sim.player.layer) {
      const r = sim.rocketState;
      const w = 28;
      const bx = (r.coord.x + 0.5) * TILE_PX - w * 0.5;
      const by = (r.coord.y - (sim.world.getTile(r.coord).size ? 4.6 : 1.35)) * TILE_PX;
      const hpRatio = Math.max(0, Math.min(1, r.hp / Math.max(1, r.maxHp)));
      this.hpBarGraphics.rect(bx, by, w, 3.2).fill({ color: 0x000000, alpha: 0.82 });
      this.hpBarGraphics.rect(bx + 0.5, by + 0.5, (w - 1) * hpRatio, 2.2).fill({ color: 0xffd447, alpha: 0.96 });
      if (r.status === 'charging' || r.status === 'ready_to_launch' || r.status === 'launching') {
        const cRatio = Math.max(0, Math.min(1, r.chargeSeconds / Math.max(1, r.chargeTargetSeconds)));
        const cy = by + 4;
        this.hpBarGraphics.rect(bx, cy, w, 2.6).fill({ color: 0x000000, alpha: 0.82 });
        this.hpBarGraphics
          .rect(bx + 0.5, cy + 0.5, (w - 1) * cRatio, 1.6)
          .fill({ color: r.powerPaused ? 0xff9f43 : 0x4be8ff, alpha: 0.96 });
      }
    }

    if (this.buildPreview) {
      const { buildingId, x, y } = this.buildPreview;
      const ok = !sim.buildProblem(buildingId, { x, y, layer: sim.player.layer });
      const color = ok ? 0x7dff9a : 0xff5a4d;
      const size = findBuilding(buildingId)?.size;
      const mid = footprintCenter(size), w = size?.w ?? 1, h = size?.h ?? 1;
      this.hpBarGraphics.rect((x + mid.x - w / 2) * TILE_PX, (y + mid.y - h / 2) * TILE_PX, w * TILE_PX, h * TILE_PX).fill({ color, alpha: 0.25 }).stroke({ width: 1.5, color, alpha: 0.95 });
      if (buildingId === 'connector') this.hpBarGraphics.circle((x + .5) * TILE_PX, (y + .5) * TILE_PX, sim.connectRadius * TILE_PX).stroke({ width: 1.2, color, alpha: 0.6 });
    }
    {
      // 끊긴 설비는 어두워지고 붉은 점이 깜빡인다. 줄이 꽉 찬 포탑은 주황 점이다.
      const hubs = sim.connectorHubs();
      const full = sim.overloadedTurrets(hubs);
      const blink = (Math.floor(this.animTime * 3) & 1) === 0;
      for (const coord of [...sim.turrets.values(), ...sim.miners.values(), ...sim.furnaces.values(), ...sim.assemblers.values()].map((s) => s.coord)) {
        if (coord.layer !== sim.player.layer) continue;
        const cut = !sim.isLinked(coord, hubs);
        if (!cut && !full.has(tileKey(coord))) continue;
        const box = this.boxOf(sim, coord);
        this.hpBarGraphics.rect(box.x, box.y, box.w, box.h).fill({ color: 0x05080c, alpha: 0.5 });
        if (blink) this.hpBarGraphics.circle(box.x + box.w / 2, box.y - 3, 4).fill({ color: cut ? 0xff4d42 : 0xffa53a }).stroke({ width: 1, color: 0x2a0a08 });
      }
      // 창고가 가득 차 멈춘 채굴기·채집기 위에 가끔 글자를 띄운다.
      if (this.animTime - this.fullNoticeAt > 1.6) {
        this.fullNoticeAt = this.animTime;
        for (const m of sim.miners.values()) {
          if (m.coord.layer === sim.player.layer && sim.isLinked(m.coord, hubs) && sim.minerFull(m)) this.spawnFloatingText((m.coord.x + .5) * TILE_PX, m.coord.y * TILE_PX - 4, '창고 가득', '#ffd25a', 1.5);
        }
      }
      for (const [key, mod] of Object.entries(sim.nights?.mods ?? {})) {
        const [x, y, layer] = key.split(',').map(Number) as [number, number, number];
        if (mod.kind === 'armored' && layer === sim.player.layer) this.hpBarGraphics.rect(x * TILE_PX + 1, y * TILE_PX + 1, TILE_PX - 2, TILE_PX - 2).stroke({ width: 2.5, color: 0xb8b8c8, alpha: 0.9 });
      }
      // 추락선의 격벽과 상자(파수꾼이 있으면 흐리다), 동굴의 광맥.
      for (const m of sim.player.layer === 0 ? sim.siteMarks : []) {
        const x = m.x * TILE_PX, y = m.y * TILE_PX, g = this.hpBarGraphics;
        const alpha = m.locked ? 0.45 : 1;
        if (m.kind === 'trap') {
          // 바닥의 가시. 눈여겨보면 피할 수 있다.
          for (const [ox, oy] of [[-5, 2], [0, -3], [5, 3]] as const) g.poly([x + ox - 2.5, y + oy + 3, x + ox, y + oy - 3, x + ox + 2.5, y + oy + 3]).fill({ color: 0x9a8f86, alpha: 0.75 }).stroke({ width: 1, color: 0x3a2420, alpha: 0.7 });
        } else if (m.kind === 'stash') {
          g.circle(x, y, TILE_PX * 0.75).stroke({ width: 1.5, color: 0xffd76a, alpha: alpha * 0.6 });
          g.roundRect(x - 7, y - 6, 14, 13, 4).fill({ color: 0xb98a4a, alpha }).stroke({ width: 2, color: 0x3a2a12 });
          g.rect(x - 7, y - 1, 14, 2).fill({ color: 0x3a2a12, alpha });
        } else if (m.kind === 'vein') {
          g.poly([x - 9, y + 6, x - 5, y - 5, x - 1, y + 2, x + 2, y - 10, x + 6, y, x + 9, y + 6]).fill(0xd8ccff).stroke({ width: 1.5, color: 0x5a4a9a });
          g.circle(x, y - 2, TILE_PX * 0.8).stroke({ width: 1.5, color: 0xf4f0ff, alpha: 0.45 });
        } else if (m.kind === 'hatch') {
          g.rect(x - 7, y - 7, 14, 14).fill({ color: 0xffa23a, alpha }).stroke({ width: 2, color: 0x3a2a12 });
          g.rect(x - 1, y - 5, 2, 10).fill({ color: 0x3a2a12, alpha });
        } else {
          g.circle(x, y, TILE_PX * 0.7).stroke({ width: 1.5, color: 0x6fd6ff, alpha: alpha * 0.6 });
          g.rect(x - 8, y - 6, 16, 12).fill({ color: 0x6fd6ff, alpha }).stroke({ width: 2, color: 0x12303a });
          g.rect(x - 8, y - 1, 16, 2).fill({ color: 0x12303a, alpha });
        }
      }
      // 낮 사건은 색이 다른 표식으로 그린다.
      for (const e of sim.player.layer === 0 ? sim.dayEvents : []) {
        const x = e.x * TILE_PX, y = e.y * TILE_PX, g = this.hpBarGraphics;
        const color = EVENT_COLORS[e.kind];
        g.circle(x, y, TILE_PX * 0.75).stroke({ width: 1.5, color, alpha: 0.5 });
        if (e.kind === 'cargo') g.rect(x - 8, y - 6, 16, 12).fill(color).stroke({ width: 2, color: 0x3a2a12 });
        else if (e.kind === 'seed') g.circle(x, y, 7).fill(color).circle(x, y, 3).fill(0x2a0a2a);
        else if (e.kind === 'robot') g.rect(x - 6, y - 7, 12, 13).fill(color).rect(x - 4, y - 4, 3, 3).rect(x + 1, y - 4, 3, 3).fill(0x10202a);
        else if (e.kind === 'meteor') g.poly([x - 8, y + 4, x - 4, y - 6, x + 5, y - 7, x + 9, y + 3, x + 1, y + 8]).fill(0x5a4a55).circle(x, y, 3).fill(color);
        else if (e.kind === 'bug') g.ellipse(x, y, 7, 5).fill(color).circle(x + 7, y, 2.5).fill(color);
        else g.circle(x, y - 6, 4).fill(0xf0c9a0).rect(x - 6, y - 2, 12, 12).fill(color);
      }
      // 연결기를 가리키면, 끊길 때 멈추는 건물을 미리 보여 준다.
      if (this.hoveredRelay && sim.world.getTile(this.hoveredRelay).object === TileObjectType.Relay) {
        for (const { x, y, w, h } of sim.dependentsOf(this.hoveredRelay).map((at) => this.boxOf(sim, at))) this.hpBarGraphics.rect(x, y, w, h).stroke({ width: 2, color: 0xffd25a, alpha: 0.95 });
      }
    }

    // Turret ammo bar under placed turrets
    const blinkEmpty = (Math.floor(this.animTime * 4) & 1) === 0;
    

    // Active Furnace smelt progress bars
    for (const f of sim.furnaces.values()) {
      if (f.coord.layer !== sim.player.layer) continue;
      if (f.fuel > 0 && f.inputCount > 0) {
        const ratio = Math.max(0, Math.min(1, f.progress / Math.max(0.1, BALANCE.FURNACE_SMELT_SECONDS)));
        const bx = f.coord.x * TILE_PX + 2;
        const by = f.coord.y * TILE_PX + TILE_PX - 2;
        this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.4).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, (TILE_PX - 5) * ratio, 1.4)
          .fill({ color: 0xffa63d, alpha: 0.95 });
      }
    }

    // Active Assembler progress & warning bars
    for (const a of sim.assemblers.values()) {
      if (a.coord.layer !== sim.player.layer || a.recipeId === null) continue;
      const bx = a.coord.x * TILE_PX + 2;
      const by = a.coord.y * TILE_PX + TILE_PX - 2;
      if (a.status === 'working') {
        const ratio = Math.max(0, Math.min(1, a.progress / Math.max(0.1, a.craftSeconds)));
        this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.4).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, (TILE_PX - 5) * ratio, 1.4)
          .fill({ color: 0x62f58a, alpha: 0.95 });
      } else if ((a.status === 'no_power' || a.status === 'output_full') && blinkEmpty) {
        this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.4).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, TILE_PX - 5, 1.4)
          .fill({ color: a.status === 'no_power' ? 0xff6b59 : 0xffd54a, alpha: 0.95 });
      }
    }

    // Remote teammate mini HP bars & downed revive progress arc
    for (const p of sim.getConnectedPlayers()) {
      if (p.id !== sim.localPlayerId && p.layer === sim.player.layer && p.lifeState !== 'respawning') {
        const bx = p.x * TILE_PX - 7;
        const by = p.y * TILE_PX - 19;
        const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
        this.hpBarGraphics.rect(bx, by, 14, 2.6).fill({ color: 0x000000, alpha: 0.75 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, 13 * ratio, 1.6)
          .fill({ color: parseInt(p.color.slice(1), 16), alpha: 1 });
      }

      if (p.lifeState === 'downed') {
        const px = p.x * TILE_PX;
        const py = p.y * TILE_PX;
        const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 6);
        this.hpBarGraphics
          .circle(px, py, 10)
          .stroke({ width: 1.4, color: 0xff6b63, alpha: pulse });
        if (p.reviveProgress > 0) {
          const pct = Math.min(1, p.reviveProgress / sim.reviveSeconds);
          this.hpBarGraphics
            .arc(px, py, 12, -Math.PI * 0.5, -Math.PI * 0.5 + pct * Math.PI * 2)
            .stroke({ width: 2.2, color: 0x62f58a, alpha: 1 });
        }
      }
    }

    if (sim.coreState && (sim.coreState.hp < sim.coreState.maxHp || sim.coreState.lastDamagedTimer > 0)) {
      const ratio = Math.max(0, Math.min(1, sim.coreState.hp / sim.coreState.maxHp));
      const bx = sim.coreState.coord.x * TILE_PX - 2;
      const by = sim.coreState.coord.y * TILE_PX - 10;
      this.hpBarGraphics.rect(bx, by, 20, 3.5).fill({ color: 0x000000, alpha: 0.82 });
      this.hpBarGraphics.rect(bx + 1, by + 1, 18 * ratio, 1.6).fill({ color: 0x45dcff, alpha: 1 });
    }
  }

  private spawnFurnaceParticles(sim: GameSimulation, dt: number): void {
    this.furnaceParticleTimer -= dt;
    if (this.furnaceParticleTimer > 0) return;
    this.furnaceParticleTimer = 0.22;

    for (const f of sim.furnaces.values()) {
      if (f.fuel > 0 && f.inputCount > 0) {
        const g = new Graphics();
        const isEmber = Math.random() < 0.55;
        const sz = isEmber ? 1.4 : 2.2;
        g.rect(-sz * 0.5, -sz * 0.5, sz, sz).fill({
          color: isEmber ? 0xffa63d : 0xc8d0da,
          alpha: isEmber ? 0.9 : 0.42,
        });
        g.x = (f.coord.x + 0.5 + (Math.random() - 0.5) * 0.35) * TILE_PX;
        g.y = (f.coord.y + 0.15) * TILE_PX;
        this.fxContainer.addChild(g);
        this.particles.push({
          graphic: g,
          vx: (Math.random() - 0.5) * 6,
          vy: isEmber ? -16 - Math.random() * 10 : -11 - Math.random() * 6,
          life: isEmber ? 0.48 : 0.72,
          maxLife: isEmber ? 0.48 : 0.72,
          gravity: -4,
        });
      }
    }
  }

  private syncPlayerVisual(sim: GameSimulation, dt: number): void {
    if (sim.player.isMoving) {
      this.walkAnimTime += dt * (sim.player.isDashing ? 22 : 12);
      if (this.atmosphere.effectsEnabled) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.spawnFootstepDust(sim.player.x, sim.player.y, sim.player.isDashing);
          this.footstepTimer = sim.player.isDashing ? 0.045 : 0.16;
        }
      }
    } else {
      this.walkAnimTime = 0;
      this.footstepTimer = 0.05;
    }

    const bob = sim.player.isMoving ? -Math.abs(Math.sin(this.walkAnimTime)) * 1.1 : 0;
    this.playerSprite.visible = sim.player.lifeState !== 'respawning' && !this.hiddenBeforeLanding && !this.landingRequest && !this.isArriving(sim.localPlayerId);
    this.dressPlayer(this.playerSprite, sim.player, this.walkAnimTime);
    this.playerSprite.x = sim.player.x * TILE_PX;
    this.playerSprite.y = (sim.player.y + 0.15) * TILE_PX + bob;
    this.playerSprite.zIndex = (sim.player.y + 0.15) * 100;
    this.playerMotion.apply(this.playerSprite, sim.player, this.animTime, this.walkAnimTime, dt);
    this.playerSprite.y -= airOf(sim.player);
    if (sim.player.isDashing || sim.player.rushTimer > 0) this.spawnAfterimage(this.playerSprite, dt);

    if (sim.player.hurtFlashTimer > 0) {
      this.playerSprite.tint = 0xff7070;
    } else if (sim.player.isDashing) {
      this.playerSprite.tint = 0x8cf2ff;
    } else if (sim.player.lifeState === 'downed') {
      this.playerSprite.tint = 0x999999;
    } else {
      this.playerSprite.tint = 0xffffff;
    }
    this.playerSprite.alpha = sim.player.isDashing ? 0.8 : 1.0;
  }

  /** 조준하는 쪽을 보고, 걸을 때는 발을 번갈아 내딛는다. */
  private dressPlayer(sprite: Sprite, p: PlayerState, walk: number): void {
    const aim = this.workers.get(p.id)?.angle ?? p.aimAngleRad;
    const facing = p.lifeState === 'downed' ? 'down' : facingOf(aim);
    const step = p.isMoving ? 1 + (Math.floor(walk / Math.PI) & 1) : 0;
    sprite.texture = this.atlas.getPlayerTexture(p.color, p.visorColor, facing, step, p.outfit);
    sprite.scale.x = facing === 'side' && Math.cos(aim) < 0 ? -1 : 1;
  }

  /** 제작소 곁에 서서 일을 거드는 사람과 그 방향. */
  private readonly workers = new Map<string, { angle: number; x: number; y: number }>();
  /** 망치가 닿을 때마다. mine은 내 캐릭터인지. */
  public onHammer: ((mine: boolean, at: { readonly x: number; readonly y: number }) => void) | null = null;

  private findWorkers(sim: GameSimulation): void {
    this.workers.clear();
    for (const job of sim.workJobs()) {
      const { x, y } = sim.buildingCenter(job.at);
      for (const p of job.helpers) {
        // 움직이거나 싸우거나 캐거나 먹는 동안에는 하던 일을 그대로 보여 준다.
        if (p.isMoving || p.isDashing || p.gather || p.eatTimer > 0 || p.attackCooldownTimer > 0 || p.swingCooldownTimer > 0 || this.workers.has(p.id)) continue;
        this.workers.set(p.id, { angle: Math.atan2(y - p.y, x - p.x), x, y });
      }
    }
  }

  private work(p: PlayerState, held: HeldEquipment, body: Sprite, dt: number): void {
    const job = this.workers.get(p.id);
    if (!held.update(p.heldItemId, p, body, dt, job?.angle) || !job) return;
    // 튀는 불꽃은 망치 끝이 닿은 자리에서.
    if (this.atmosphere.effectsEnabled) this.miningFx.burst((p.x + (job.x - p.x) * 0.55) * TILE_PX, (p.y + (job.y - p.y) * 0.55 - 0.3) * TILE_PX, p.x * TILE_PX, p.y * TILE_PX, 0xffc65c, 5, 0.7);
    this.onHammer?.(p.id === this.sim?.localPlayerId, { x: job.x, y: job.y });
  }

  private spawnAfterimage(body: Sprite, dt: number): void {
    this.ghostTimer -= dt;
    if (this.ghostTimer > 0 || !body.visible || !this.atmosphere.effectsEnabled) return;
    this.ghostTimer = 0.035;
    const ghost = new Sprite(body.texture);
    ghost.anchor.copyFrom(body.anchor);
    ghost.position.copyFrom(body.position);
    ghost.scale.copyFrom(body.scale);
    ghost.rotation = body.rotation;
    ghost.tint = 0x6fe9ff;
    ghost.zIndex = body.zIndex - 0.5;
    this.objectLayer.container.addChild(ghost);
    this.clips.play(ghost, 0.24, (t) => { ghost.alpha = 0.42 * (1 - t); });
  }

  private syncRemotePlayers(sim: GameSimulation, dt: number): void {
    const seen = new Set<string>();
    const lerp = 1 - Math.exp(-14 * dt);

    for (const p of sim.getConnectedPlayers()) {
      if (p.id === sim.localPlayerId || p.layer !== sim.player.layer) continue;
      seen.add(p.id);
      let vis = this.remotePlayerVisuals.get(p.id);
      if (!vis) {
        const sp = new Sprite(this.atlas.playerTexture);
        sp.anchor.set(0.5, 0.88);
        const label = new NameTag();
        this.objectLayer.container.addChild(sp);
        this.objectLayer.container.addChild(label);
        const held = new HeldEquipment();
        this.objectLayer.container.addChild(held.sprite);
        vis = { sprite: sp, label, held, motion: new PlayerMotion(), walk: 0, x: p.x, y: p.y };
        this.remotePlayerVisuals.set(p.id, vis);
      }

      if (Math.hypot(p.x - vis.x, p.y - vis.y) > 4) {
        vis.x = p.x;
        vis.y = p.y;
      } else {
        vis.x += (p.x - vis.x) * lerp;
        vis.y += (p.y - vis.y) * lerp;
      }

      const visible = p.lifeState !== 'respawning' && !this.isArriving(p.id);
      vis.sprite.visible = visible;
      vis.walk = p.isMoving ? vis.walk + dt * (p.isDashing ? 22 : 12) : 0;
      this.dressPlayer(vis.sprite, p, vis.walk);
      vis.label.visible = visible;
      vis.sprite.x = vis.x * TILE_PX;
      vis.sprite.y = (vis.y + 0.15) * TILE_PX - (p.isMoving ? Math.abs(Math.sin(vis.walk)) * 1.1 : 0);
      vis.sprite.zIndex = (vis.y + 0.15) * 100;
      vis.motion.apply(vis.sprite, p, this.animTime, vis.walk, dt);
      vis.sprite.y -= airOf(p);
      vis.sprite.tint =
        p.hurtFlashTimer > 0
          ? 0xff7070
          : p.lifeState === 'downed'
            ? 0x999999
            : p.visorColor ? 0xffffff : parseInt(p.color.slice(1), 16);
      vis.sprite.alpha = p.isDashing || p.rushTimer > 0 ? 0.78 : 1.0;
      this.work(p, vis.held, vis.sprite, dt);
      vis.held.sprite.y -= airOf(p);
      if (vis.motion.rolling) vis.held.sprite.visible = false;

      vis.label.set(sim.nights ? `Lv.${sim.playerLevel(p.id)} ${p.name}` : p.name, p.visorColor ?? p.color, p.lifeState === 'downed', this.worldContainer.scale.x);
      vis.label.x = vis.x * TILE_PX;
      vis.label.y = vis.y * TILE_PX - 21 - (p.riding ? RIDE_LIFT : 0);
      vis.label.zIndex = (vis.y + 0.5) * 100 + 20;
    }

    for (const [id, vis] of this.remotePlayerVisuals) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(vis.sprite);
        this.objectLayer.container.removeChild(vis.label);
        vis.sprite.destroy();
        vis.held.dispose();
        vis.label.destroy({ children: true });
        this.remotePlayerVisuals.delete(id);
      }
    }
  }


  /** 용암아귀와 달아오른 자리는 스스로 빛나, 어두운 지하에서도 예고가 보인다. */
  private emberLights(sim: GameSimulation): VisibleLight[] {
    const glow = (x: number, y: number, radiusTiles: number, seed: number): VisibleLight => ({ worldX: x, worldY: y, radiusTiles, colorHex: '#ff9a5a', bloomHex: 0xff5a2c, intensity: 0.8, flickerSeed: seed });
    return sim.enemies.flatMap((e) => e.kind !== 'magmaw' || e.layer !== sim.player.layer || Math.hypot(e.x - sim.player.x, e.y - sim.player.y) > 24 ? []
      : [glow(e.x, e.y - 0.3, e.warden ? 7 : 3.6, e.id), ...(e.prowl === 'aim' ? e.spots ?? [] : []).map((s, i) => glow(s.x, s.y, 2.4, e.id + i))]);
  }

  /** 보스의 큰 공격이 닿을 곳을 바닥에 빨갛게 미리 보여 준다. */
  private drawBossWarnings(sim: GameSimulation): void {
    const g = this.bossGraphics;
    g.clear();
    const pulse = 0.42 + 0.2 * Math.sin(this.animTime * 14);
    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer || e.burrowed) continue;
      this.drawEnemyMark(g, e);
      // 큰 놈은 때리기 직전에 발밑이 붉어진다.
      if (!e.boss && (e.leader || e.den || e.kind === 'tank' || (e.kind === 'rockback' && e.angrySeconds)) && e.attackTimer > 0 && e.attackTimer < 0.45) {
        const r = (e.radius + 0.7) * TILE_PX;
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r).fill({ color: 0xff3b30, alpha: pulse * 0.7 }).stroke({ width: 2, color: 0xfff2c2, alpha: 0.95 });
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r * (e.attackTimer / 0.45)).stroke({ width: 1.5, color: 0xff3b30, alpha: 1 });
      }
      const act = wildAct(e);
      if (act === 'pound' && e.prowl === 'aim') {
        // 굴곰이 내려찍을 자리. 원이 다 차면 찍는다.
        const r = WILD.POUND_RANGE * (e.warden ? 1.35 : 1) * TILE_PX, full = 1 - Math.max(0, Math.min(1, (e.prowlLeft ?? 0) / WILD.REAR_SECONDS));
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r).fill({ color: 0xff3b30, alpha: pulse * 0.45 }).stroke({ width: 2, color: 0xfff2c2, alpha: 0.9 });
        g.circle(e.x * TILE_PX, e.y * TILE_PX, r * full).fill({ color: 0xff3b30, alpha: 0.28 });
      } else if (act === 'burst') {
        // 불기둥이 솟을 자리. 원이 다 차면 터진다.
        const aim = e.prowl === 'aim', left = Math.max(0, e.prowlLeft ?? 0), full = 1 - Math.min(1, left / WILD.BURST_AIM), fade = aim ? 0 : Math.max(0, 1 - (WILD.BURST_REST * (e.warden && e.hp < e.maxHp / 2 ? WILD.KEEPER_HURRY : 1) - left) / 0.45), r = WILD.BURST_RADIUS * TILE_PX;
        if (e.prowl === 'aim' || (e.prowl === 'rest' && fade > 0)) for (const s of e.spots ?? []) {
          const x = s.x * TILE_PX, y = s.y * TILE_PX;
          if (aim) {
            g.circle(x, y, r).fill({ color: 0xff3b30, alpha: pulse * 0.5 }).stroke({ width: 1.5, color: 0xfff2c2, alpha: 0.9 });
            g.circle(x, y, r * full).fill({ color: 0xff7a2a, alpha: 0.4 });
          } else {
            g.circle(x, y, r).fill({ color: 0xff5a1e, alpha: 0.4 * fade });
            for (const [dx, w, h] of [[-9, 6, 18], [6, 7, 24], [-3, 9, 34]] as const) {
              const top = Math.round(h * Math.min(1, fade * 1.6));
              g.rect(Math.round(x + dx), Math.round(y - top), w, top + 4).fill({ color: 0xff7a2a, alpha: 0.9 }).rect(Math.round(x + dx + 2), Math.round(y - top * 0.8), w - 4, top * 0.8 + 3).fill({ color: 0xffe08a, alpha: 0.95 });
            }
          }
        }
      } else if (act === 'crack' && e.heading !== undefined && (e.prowl === 'aim' || e.prowl === 'rest')) {
        // 얼음이 갈라질 줄. 노리는 동안 차오르고, 터지면 얼음 가시가 솟았다 스러진다.
        const aim = e.prowl === 'aim', left = Math.max(0, e.prowlLeft ?? 0), full = aim ? 1 - Math.min(1, left / WILD.CRACK_AIM) : 1, burst = aim ? 0 : Math.max(0, 1 - (WILD.CRACK_REST - left) / 0.55);
        if (aim || burst > 0) for (const angle of crackAngles(e.heading, !!e.warden)) {
          const x = e.x * TILE_PX, y = e.y * TILE_PX, far = (this.sim?.crackReach(e, angle) ?? WILD.CRACK_LENGTH) * TILE_PX, ux = Math.cos(angle), uy = Math.sin(angle);
          if (aim) {
            g.moveTo(x, y).lineTo(x + ux * far, y + uy * far).stroke({ width: WILD.CRACK_WIDTH * 2 * TILE_PX, color: 0xff3b30, alpha: pulse * 0.45 });
            g.moveTo(x, y).lineTo(x + ux * far * full, y + uy * far * full).stroke({ width: WILD.CRACK_WIDTH * 1.2 * TILE_PX, color: 0xff3b30, alpha: 0.32 });
          } else for (let d = 10; d < far; d += 9) {
            const side = ((d / 9) & 1 ? 1 : -1) * 3, px = Math.round(x + ux * d - uy * side), py = Math.round(y + uy * d + ux * side), h = (7 + (d % 5)) * Math.min(1, burst * 2.2);
            g.poly([px - 3.5, py + 2, px, py - h, px + 3.5, py + 2]).fill({ color: 0x8fe4ff, alpha: 0.9 }).poly([px - 3.5, py + 2, px, py - h, px, py + 2]).fill({ color: 0xf0fdff, alpha: 0.95 });
          }
        }
      } else if (e.prowl === 'aim' && e.heading !== undefined) {
        // 불갈기가 달려갈 길.
        const x = e.x * TILE_PX, y = e.y * TILE_PX, length = WILD.DASH_SPEED * WILD.DASH_SECONDS * TILE_PX;
        g.moveTo(x, y).lineTo(x + Math.cos(e.heading) * length, y + Math.sin(e.heading) * length).stroke({ width: 1.1 * TILE_PX, color: 0xff3b30, alpha: pulse * 0.8 });
      }
      if (!e.boss) continue;
      const x = e.x * TILE_PX, y = e.y * TILE_PX;
      if (e.bossPhase === 'aim' && (e.bossPattern === 'storm' || e.bossPattern === 'colossus')) {
        const radius = (e.bossPattern === 'storm' ? BOSS.GUST_RADIUS : BOSS.SLAM_RADIUS) * TILE_PX;
        g.circle(x, y, radius).fill({ color: 0xff3b30, alpha: pulse }).stroke({ width: 4, color: 0xff3b30, alpha: 1 });
        g.circle(x, y, radius - 3).stroke({ width: 1.5, color: 0xfff2c2, alpha: 0.95 });
      } else if (e.bossPhase === 'aim') {
        const length = BOSS.CHARGE_DISTANCE * TILE_PX;
        g.moveTo(x, y).lineTo(x + (e.bossX ?? 0) * length, y + (e.bossY ?? 0) * length)
          .stroke({ width: BOSS.CHARGE_HIT * 1.6 * TILE_PX, color: 0xff3b30, alpha: pulse });
      } else if (e.bossPhase === 'dig') {
        g.circle((e.bossX ?? e.x) * TILE_PX, (e.bossY ?? e.y) * TILE_PX, BOSS.QUEEN_HIT * TILE_PX)
          .fill({ color: 0xff3b30, alpha: pulse }).stroke({ width: 4, color: 0xfff2c2, alpha: 0.95 });
      }
    }
  }

  /** 멀리서 모양이 헷갈리는 적은 머리 위 표식으로 가른다. 돌격형·비행형은 모양으로 알 수 있어 없다. */
  private drawEnemyMark(g: Graphics, e: EnemyEntity): void {
    if (e.rare) {
      // 빛나는 개체는 머리 위에서 별이 깜빡인다.
      const x = e.x * TILE_PX, y = e.y * TILE_PX - 20, r = 3 + Math.sin(this.animTime * 6 + e.id) * 1.5;
      g.poly([x, y - r * 1.6, x + r * 0.45, y - r * 0.45, x + r * 1.6, y, x + r * 0.45, y + r * 0.45, x, y + r * 1.6, x - r * 0.45, y + r * 0.45, x - r * 1.6, y, x - r * 0.45, y - r * 0.45]).fill({ color: 0xfff3a0 }).stroke({ width: 1, color: 0x6a4a00, alpha: 0.8 });
      return;
    }
    if (e.lesson && e.lesson === this.sim?.player.id) {
      // 배우기의 연습 상대: 노란 화살표가 까딱인다.
      const x = e.x * TILE_PX, y = e.y * TILE_PX - 19 + Math.sin(this.animTime * 5) * 1.5;
      g.poly([x - 5, y - 6, x + 5, y - 6, x, y + 1]).fill({ color: 0xffd76a }).stroke({ width: 1.2, color: 0x10131a, alpha: 0.95 });
      return;
    }
    if (e.boss || e.wild) return;
    const x = e.x * TILE_PX, y = e.y * TILE_PX - 17 * (e.leader || e.den ? 1.6 : 1);
    const outline = { width: 1.2, color: 0x10131a, alpha: 0.95 };
    if (e.kind === 'burrower') g.poly([x - 3.5, y - 3, x + 3.5, y - 3, x, y + 3.5]).fill({ color: 0xd9984a }).stroke(outline);
    else if (e.kind === 'attracted') g.poly([x, y - 4.5, x + 3.5, y, x, y + 4.5, x - 3.5, y]).fill({ color: 0xffe14d }).stroke(outline);
    else if (e.kind === 'spore') g.circle(x, y, 3.4).fill({ color: 0x74e05a }).stroke(outline);
    else if (e.kind === 'tank') g.rect(x - 3.5, y - 3.5, 7, 7).fill({ color: 0xd7dee8 }).stroke(outline);
  }

  private syncEnemies(sim: GameSimulation, dt: number): void {
    const frame = Math.floor(this.animTime * 7) & 1;
    const seen = new Set<number>();
    const lerp = 1 - Math.exp(-16 * dt);

    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer) continue;
      seen.add(e.id);
      const tex =
        e.kind === 'burrower'
          ? e.burrowed
            ? this.atlas.burrowerMoundTextures[frame]
            : this.atlas.burrowerTextures[frame]
          : e.kind === 'attracted'
            ? this.atlas.attractedTextures[frame]
            : e.kind === 'flyer'
              ? this.atlas.flyerTextures[Math.floor(this.animTime * 11 + e.id) & 1]
              : e.kind === 'tank'
                ? this.atlas.tankTextures[Math.floor(this.animTime * 3) & 1]
                : isAnimal(e.kind)
                  ? this.atlas.animalTextures[e.kind][e.kind === 'rockback' || (e.kind === 'grazer' && !e.angrySeconds) ? Math.floor(this.animTime * 3) & 1 : frame]
                : e.kind === 'spore'
                  ? this.atlas.sporeTextures[Math.floor(this.animTime * 3) & 1]
                  : this.atlas.chargerTextures[frame];

      let vis = this.enemyVisuals.get(e.id);
      if (!vis) {
        const sp = new Sprite(tex);
        sp.anchor.set(0.5, 0.82);
        this.objectLayer.container.addChild(sp);
        vis = { sprite: sp, x: e.x, y: e.y, wasBurrowed: Boolean(e.burrowed), motion: { speed: 0, velX: 0, lunge: 0, hit: 0, age: 0, lastAttack: e.attackTimer } };
        this.enemyVisuals.set(e.id, vis);
      }
      const m = vis.motion;
      const fromX = vis.x, fromY = vis.y;
      // 맞은 직후 아주 잠깐 제자리에 멈춰 손맛을 준다.
      const frozen = m.hit > HIT_SEC - HITSTOP_SEC;
      if (frozen) { /* 그대로 둔다 */ } else if (Math.hypot(e.x - vis.x, e.y - vis.y) > 4) {
        vis.x = e.x;
        vis.y = e.y;
      } else {
        vis.x += (e.x - vis.x) * lerp;
        vis.y += (e.y - vis.y) * lerp;
      }
      if (dt > 0) {
        const smooth = 1 - Math.exp(-10 * dt);
        m.speed += (Math.min(8, Math.hypot(vis.x - fromX, vis.y - fromY) / dt) - m.speed) * smooth;
        m.velX += (Math.max(-8, Math.min(8, (vis.x - fromX) / dt)) - m.velX) * smooth;
      }
      if (e.attackTimer > m.lastAttack + 0.05) m.lunge = LUNGE_SEC;
      m.lastAttack = e.attackTimer;
      m.lunge = Math.max(0, m.lunge - dt);
      m.hit = Math.max(0, m.hit - dt);
      m.age += dt;
      if (vis.wasBurrowed && !e.burrowed) {
        m.age = 0;
        this.spawnFootstepDust(vis.x, vis.y, true);
        this.spawnFootstepDust(vis.x + 0.2, vis.y - 0.1, true);
      }
      vis.wasBurrowed = Boolean(e.burrowed);

      vis.sprite.texture = tex;
      const facing = e.facingX >= 0 ? 1 : -1;
      const pose = enemyPose(e.kind, e.id, this.animTime, facing, m);
      vis.sprite.x = vis.x * TILE_PX + pose.x;
      vis.sprite.rotation = e.burrowed ? 0 : pose.rot;
      // 비행형은 땅에서 떠 있고 쪼을 때 내려온다.
      const lift = e.kind === 'flyer' ? 11 + Math.sin(this.animTime * 4 + e.id) * 2 - Math.max(0, e.attackTimer - e.attackCooldown + 0.3) * 30 : 0;
      vis.sprite.y = (vis.y + 0.18) * TILE_PX - lift + pose.y;
      // 공성 대장은 크고 붉게 보인다.
      const size = e.hive ? 3.6 : e.den ? 2.2 : e.warden ? 1.7 : e.boss === 'mother' ? 3.2 : e.boss ? 2.4 : e.leader ? 1.7 : e.rare ? 1.35 : 1;
      vis.sprite.scale.set(facing * size * pose.sx, size * pose.sy);
      if (e.lv && isAnimal(e.kind) && !vis.tag) { vis.tag = this.animalTag(e.warden ? wardenName(e.kind) : `${e.rare ? '빛나는 ' : ''}${ANIMALS[e.kind].name}`, e.lv); this.crispWorld.addChild(vis.tag); }
      if (vis.tag) {
        vis.tag.visible = Math.hypot(e.x - sim.player.x, e.y - sim.player.y) <= LEVEL_TAG_RANGE;
        vis.tag.position.set(vis.x * TILE_PX, vis.y * TILE_PX + (e.kind === 'rockback' ? 11 : 5) + (e.rare ? 2 : 0));
      }
      vis.sprite.zIndex = e.burrowed ? (vis.y - 0.2) * 100 : (vis.y + (lift ? 1.2 : 0.18)) * 100;
      vis.sprite.tint = frozen ? 0xff6a6a : e.hurtFlashTimer > 0 ? 0xffb3b3 : e.burnSeconds ? 0xffb070 : e.chillSeconds ? 0x9fd8ff : e.bossPhase === 'stun' || e.bossPhase === 'land' ? 0xfff08a : e.boss === 'queen' ? 0xc99bff : e.boss === 'storm' ? 0x8fd8ff : e.boss === 'colossus' ? 0xb8c4d0 : e.boss === 'mother' ? 0xff6ad5 : e.boss ? 0xff7a5c : e.leader ? 0xff9d7a : e.rare ? 0xffe27a : 0xffffff;
    }

    for (const [id, vis] of this.enemyVisuals) {
      if (!seen.has(id)) {
        this.enemyVisuals.delete(id);
        vis.tag?.destroy({ children: true });
        if (this.dying.has(id)) this.playEnemyDeath(vis);
        else vis.sprite.destroy();
      }
    }
    this.dying.clear();
  }

  /** 길들인 동물. 이름 앞에 하트를 붙여 야생과 가른다. */
  private syncPets(sim: GameSimulation, dt: number): void {
    const lerp = 1 - Math.exp(-14 * dt), frame = Math.floor(this.animTime * 7) & 1;
    for (const pet of sim.pets) {
      if (pet.layer !== sim.player.layer) continue;
      let vis = this.petVisuals.get(pet.id);
      if (!vis) {
        const sprite = new Sprite(this.atlas.animalTextures[pet.kind][0]);
        sprite.anchor.set(0.5, 0.82);
        this.objectLayer.container.addChild(sprite);
        const tag = this.animalTag(`♥ ${ANIMALS[pet.kind].name}`, pet.lv);
        this.crispWorld.addChild(tag);
        vis = { sprite, tag, x: pet.x, y: pet.y, motion: { speed: 0, velX: 0, lunge: 0, hit: 0, age: 1, lastAttack: 0 } };
        this.petVisuals.set(pet.id, vis);
      }
      const m = vis.motion, fromX = vis.x, fromY = vis.y;
      if (Math.hypot(pet.x - vis.x, pet.y - vis.y) > 4) { vis.x = pet.x; vis.y = pet.y; } else { vis.x += (pet.x - vis.x) * lerp; vis.y += (pet.y - vis.y) * lerp; }
      // 타고 있으면 주인의 그림과 꼭 붙어 움직인다.
      const rider = sim.getPlayer(pet.owner), ridden = !!rider?.riding, seat = !ridden ? undefined : pet.owner === sim.localPlayerId ? rider : this.remotePlayerVisuals.get(pet.owner);
      if (seat) { vis.x = seat.x; vis.y = seat.y; }
      if (dt > 0) { m.speed += (Math.min(8, Math.hypot(vis.x - fromX, vis.y - fromY) / dt) - m.speed) * (1 - Math.exp(-10 * dt)); m.velX = 0; }
      if (pet.attackTimer > m.lastAttack + 0.05) m.lunge = LUNGE_SEC;
      m.lastAttack = pet.attackTimer;
      m.lunge = Math.max(0, m.lunge - dt);
      m.age += dt;
      const facing = pet.facingX >= 0 ? 1 : -1, pose = enemyPose(pet.kind, pet.id, this.animTime, facing, m), size = ridden ? 1 : 0.8;
      vis.sprite.texture = this.atlas.animalTextures[pet.kind][m.speed > 0.4 ? frame : 0]!;
      vis.sprite.position.set(vis.x * TILE_PX + pose.x, (vis.y + 0.18) * TILE_PX + pose.y);
      vis.sprite.rotation = pose.rot;
      vis.sprite.scale.set(facing * size * pose.sx, size * pose.sy);
      vis.sprite.zIndex = (vis.y + (ridden ? 0.14 : 0.18)) * 100;
      vis.tag.visible = !ridden;
      vis.tag.position.set(vis.x * TILE_PX, vis.y * TILE_PX + 5);
    }
    for (const [id, vis] of this.petVisuals) if (!sim.pets.some((o) => o.id === id && o.layer === sim.player.layer)) this.dropPet(id, vis);
  }

  private dropPet(id: number, vis: PetVisual): void {
    vis.sprite.destroy();
    vis.tag.destroy({ children: true });
    this.petVisuals.delete(id);
  }

  /** 야생 동물 발아래의 이름과 레벨. */
  private animalTag(name: string, lv: number): Container {
    const tag = new Container();
    const word = (text: string, fill: string): Text => new Text({
      text,
      style: { fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif', fontSize: 5, fontWeight: 'bold', fill, stroke: { color: 0x0b1018, width: 1.6, join: 'round' } },
      resolution: this.app.renderer.resolution * Math.max(1, this.zoom, this.targetZoom),
      roundPixels: true,
    });
    const label = word(name, '#f4f1e6'), level = word(`Lv${lv}`, LEVEL_COLORS[lv - 1]!), gap = 1;
    const left = -(label.width + gap + level.width) / 2;
    label.position.x = left;
    level.position.x = left + label.width + gap;
    tag.addChild(label, level);
    return tag;
  }

  /** 뒤로 튕겨 넘어진 뒤 가라앉으며 사라진다. */
  private playEnemyDeath(vis: EnemyVisual): void {
    const sp = vis.sprite;
    const side = sp.scale.x < 0 ? -1 : 1;
    const size = Math.abs(sp.scale.y);
    const x = sp.x, y = sp.y;
    const ground = (vis.y + 0.18) * TILE_PX;
    const startRot = sp.rotation;
    sp.zIndex = (vis.y - 0.1) * 100;
    let landed = false;
    this.clips.play(sp, size > 1.4 ? 0.85 : 0.6, (t) => {
      const fly = Math.min(1, t / 0.45);
      sp.x = x - side * easeOutCubic(fly) * 11;
      sp.y = y + (ground - y) * fly * fly - Math.sin(fly * Math.PI) * 7;
      sp.rotation = startRot - side * easeOutCubic(fly) * 1.5;
      sp.tint = t < 0.12 ? 0xff8a7a : 0xa79aa6;
      const sink = Math.max(0, (t - 0.55) / 0.45);
      sp.scale.set(side * size * (1 + sink * 0.12), size * (1 - sink * 0.4));
      sp.alpha = 1 - sink;
      if (fly >= 1 && !landed) {
        landed = true;
        if (this.atmosphere.effectsEnabled) this.puffs(sp.x, ground, size > 1.4 ? 8 : 4, 6 * size, 0xb9a9b8, 0.32);
      }
    });
  }

  /** 바닥에서 옆으로 퍼지며 커지는 먼지. */
  private puffs(x: number, y: number, count: number, spread: number, color: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const g = new Graphics().circle(0, 0, 2).fill({ color });
      const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const reach = spread * (0.8 + Math.random() * 0.5), rise = 1 + Math.random() * 4, big = 0.8 + Math.random() * 0.7;
      this.fxContainer.addChild(g);
      this.clips.play(g, life * (0.8 + Math.random() * 0.4), (t) => {
        const k = easeOutCubic(t);
        g.position.set(x + side * reach * (0.5 + k * 0.7), y - rise * k);
        g.scale.set(big * (0.5 + k));
        g.alpha = 0.55 * (1 - t);
      });
    }
  }

  private syncNests(sim: GameSimulation): void {
    const frame = Math.floor(this.animTime * 3) & 1;
    const seen = new Set<number>();
    for (const n of sim.nests) {
      if (n.layer !== sim.player.layer) continue;
      seen.add(n.id);
      const tex = this.atlas.nestTextures[n.sizeTier][frame];
      let sp = this.nestSprites.get(n.id);
      if (!sp) {
        sp = new Sprite(tex);
        sp.anchor.set(0.5, 0.72);
        this.objectLayer.container.addChild(sp);
        this.nestSprites.set(n.id, sp);
      }
      sp.texture = tex;
      sp.x = n.x * TILE_PX;
      sp.y = (n.y + 0.2) * TILE_PX;
      sp.zIndex = (n.y + 0.1) * 100;
      const archTint = parseInt(NEST_ARCHETYPES[n.archetypeId].accentColor.slice(1), 16);
      sp.tint = n.hurtFlashTimer > 0 ? 0xffb3b3 : n.archetypeId === 'plains_nest' ? 0xffffff : archTint;
      sp.alpha = n.modifiers.includes('cloaked') ? 0.5 : 1.0;
      // 살아 있는 것처럼 천천히 부풀고, 맞으면 움찔한다.
      const swell = n.hurtFlashTimer > 0 ? 0.07 : Math.sin(this.animTime * 1.7 + n.id) * 0.022;
      sp.scale.set(1 + swell, 1 - swell);
    }
    for (const [id, sp] of this.nestSprites) {
      if (!seen.has(id)) {
        this.nestSprites.delete(id);
        if (sim.nests.some((n) => n.id === id)) sp.destroy();
        else this.crumble(sp, 0.7);
      }
    }
  }

  /** 제자리에서 주저앉으며 무너진다. */
  private crumble(sp: Sprite, life: number): void {
    const x = sp.x;
    if (this.atmosphere.effectsEnabled) this.puffs(x, sp.y - 2, life > 0.5 ? 10 : 5, life > 0.5 ? 15 : 8, 0xbdb4a4, 0.42);
    this.clips.play(sp, life, (t) => {
      sp.x = x + Math.sin(t * 40) * (1 - t) * 1.4;
      sp.scale.set(1 + t * 0.22, 1 - t * t * 0.85);
      sp.alpha = 1 - t * t;
    });
  }

  /** 캐던 사람 반대쪽으로 나무가 쓰러진다. */
  private topple(sp: Sprite, away: number): void {
    const lean = sp.skew.x;
    let landed = false;
    this.clips.play(sp, 0.95, (t) => {
      const fall = Math.min(1, t / 0.6);
      sp.skew.x = lean * (1 - fall);
      sp.rotation = away * 1.48 * (fall ** 2.6 - (fall >= 1 ? Math.sin((t - 0.6) * 16) * 0.05 * (1 - t) : 0));
      sp.alpha = t < 0.72 ? 1 : (1 - t) / 0.28;
      if (fall >= 1 && !landed) {
        landed = true;
        if (this.atmosphere.effectsEnabled) this.puffs(sp.x + away * 14, sp.y, 7, 13, 0xcfd8bb, 0.45);
      }
    });
  }

  private syncCoreModulesAndShieldVfx(sim: GameSimulation): void {
    const core = sim.coreState;
    const coreCoord = sim.coreCoord;
    const drones = core?.repairDrones ?? [];
    while (this.repairDroneSprites.length < drones.length) {
      const sp = new Sprite(this.atlas.repairDroneTexture);
      sp.anchor.set(0.5, 0.5);
      this.objectLayer.container.addChild(sp);
      this.repairDroneSprites.push(sp);
    }
    while (this.repairDroneSprites.length > drones.length) {
      const sp = this.repairDroneSprites.pop()!;
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }

    if (!core || !coreCoord) return;
    const cx = (coreCoord.x + 0.5) * TILE_PX;
    const cy = (coreCoord.y + 0.5) * TILE_PX;

    if (sim.hasPoweredModule('barrier') && core.barrierHp > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 2.5);
      this.entityFxGraphics
        .circle(cx, cy, BALANCE.BARRIER_MODULE_RADIUS * TILE_PX)
        .fill({ color: 0x45caff, alpha: 0.04 + pulse * 0.025 })
        .stroke({ width: 1.8, color: 0x68d4ff, alpha: 0.45 + pulse * 0.25 });
    }

    if (core.emergencyShieldActiveTimer > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 10);
      this.entityFxGraphics
        .circle(cx, cy, BALANCE.CORE_EMERGENCY_SHIELD_RADIUS * TILE_PX)
        .fill({ color: 0xffe066, alpha: 0.1 + pulse * 0.06 })
        .stroke({ width: 2.6, color: pulse > 0.5 ? 0xffe875 : 0x5ef2ff, alpha: 0.92 });
    }

    for (let i = 0; i < drones.length; i++) {
      const d = drones[i];
      const sp = this.repairDroneSprites[i];
      const bob = Math.sin(this.animTime * 5 + i * 2) * 1.6;
      sp.x = d.x * TILE_PX;
      sp.y = d.y * TILE_PX - 6 + bob;
      sp.zIndex = (d.y + 1.2) * 100;
      if (d.targetCoord) {
        this.entityFxGraphics
          .moveTo(sp.x, sp.y)
          .lineTo((d.targetCoord.x + 0.5) * TILE_PX, (d.targetCoord.y + 0.5) * TILE_PX)
          .stroke({ width: 1.4, color: 0x6ef59a, alpha: 0.85 });
      }
    }

    if (sim.rocketState && sim.rocketState.coord.layer === sim.player.layer) {
      const r = sim.rocketState;
      const rx = (r.coord.x + 0.5) * TILE_PX;
      const ry = (r.coord.y + 0.5) * TILE_PX;
      if (r.status === 'charging') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 6);
        this.entityFxGraphics
          .circle(rx, ry, (r.powerPaused ? 1.4 : 2.1 + pulse * 0.35) * TILE_PX)
          .fill({ color: r.powerPaused ? 0xff9f43 : 0x4be8ff, alpha: r.powerPaused ? 0.04 : 0.06 + pulse * 0.04 })
          .stroke({ width: 1.6, color: r.powerPaused ? 0xff9f43 : 0x6ef0ff, alpha: 0.5 + pulse * 0.35 });
      } else if (r.status === 'ready_to_launch') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4);
        this.entityFxGraphics
          .circle(rx, ry, 2.2 * TILE_PX)
          .stroke({ width: 1.4, color: 0xffe066, alpha: 0.35 + pulse * 0.3 });
      } else if (r.status === 'launching' || r.status === 'launched') {
        const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 18);
        this.entityFxGraphics
          .circle(rx, ry + 4, (2.2 + pulse * 0.65) * TILE_PX)
          .fill({ color: 0xff8b24, alpha: 0.14 + pulse * 0.08 })
          .stroke({ width: 2.2, color: 0xffd447, alpha: 0.8 });
        if (r.status === 'launching') {
          this.shakeIntensity = Math.max(this.shakeIntensity, r.launchCountdown <= 5 ? 2.4 : 1.1);
        }
      }
    }
  }

  /** 건물이 차지하는 땅(픽셀). */
  private boxOf(sim: GameSimulation, coord: TileCoord): { x: number; y: number; w: number; h: number } {
    const size = sim.world.getTile(coord).size;
    const w = size?.w ?? 1, h = size?.h ?? 1, mid = sim.buildingCenter(coord);
    return { x: (mid.x - w / 2) * TILE_PX, y: (mid.y - h / 2) * TILE_PX, w: w * TILE_PX, h: h * TILE_PX };
  }

  private syncTurretBarrels(sim: GameSimulation, dt: number): void {
    const seen = new Set<string>();
    for (const [key, t] of sim.turrets) {
      seen.add(key);
      let sp = this.turretBarrelSprites.get(key);
      if (!sp) {
        sp = new Sprite(this.atlas.turretBarrelTexture);
        sp.anchor.set(0.32, 0.5);
        this.objectLayer.container.addChild(sp);
        this.turretBarrelSprites.set(key, sp);
      }
      const recoil = Math.max(0, (this.turretRecoilTimers.get(key) ?? 0) - dt);
      if (recoil > 0) this.turretRecoilTimers.set(key, recoil);
      else this.turretRecoilTimers.delete(key);

      // 포신은 부드럽게 돌고, 쏘는 순간에는 쏜 쪽을 정확히 본다.
      const angle = recoil > 0 ? t.aimAngleRad : turnToward(this.turretAngles.get(key) ?? t.aimAngleRad, t.aimAngleRad, 1 - Math.exp(-16 * dt));
      this.turretAngles.set(key, angle);
      const kickPx = (recoil / 0.12) * 2.5;
      // 큰 포탑은 포신도 크고, 저격 탑은 꼭대기에 단다.
      const size = sim.world.getTile(t.coord).size;
      const mid = sim.buildingCenter(t.coord), lift = size ? (size.w > 1 ? (size.h > size.w ? 1.4 : 0.2) : 1.8) : 0.08;
      sp.x = mid.x * TILE_PX - Math.cos(angle) * kickPx;
      sp.y = (mid.y - lift) * TILE_PX - Math.sin(angle) * kickPx;
      sp.rotation = angle;
      const mod = sim.buildingMod(t.coord);
      sp.tint = (mod?.kind && buildingFor(TileObjectType.Turret, mod.kind)?.tint) || 0xffffff;
      const grow = this.objectLayer.popScaleAt(t.coord.x, t.coord.y) * (1 + .08 * ((mod?.level ?? 1) - 1));
      if (size && size.w === 1) sp.scale.set(grow * 1.6, grow); else sp.scale.set(grow * (size ? 1.7 : 1));
      sp.zIndex = (t.coord.y + 0.96) * 100;
    }

    for (const [key, sp] of this.turretBarrelSprites) {
      if (!seen.has(key)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.turretBarrelSprites.delete(key);
        this.turretRecoilTimers.delete(key);
        this.turretAngles.delete(key);
      }
    }
  }

  /** 사체: 적의 그림을 눕혀 어둡게 그린다. */
  private syncCarcasses(sim: GameSimulation): void {
    const seen = new Set<number>();
    for (const c of sim.carcasses) {
      if (c.layer !== sim.player.layer) continue;
      seen.add(c.id);
      let sp = this.carcassSprites.get(c.id);
      if (!sp) {
        const frames = c.kind === 'burrower' ? this.atlas.burrowerTextures : c.kind === 'attracted' ? this.atlas.attractedTextures
          : c.kind === 'flyer' ? this.atlas.flyerTextures : c.kind === 'tank' ? this.atlas.tankTextures
            : c.kind === 'spore' ? this.atlas.sporeTextures : isAnimal(c.kind) ? this.atlas.animalTextures[c.kind] : this.atlas.chargerTextures;
        sp = new Sprite(frames[0]);
        sp.anchor.set(0.5, 0.5);
        sp.rotation = Math.PI / 2;
        sp.tint = 0x8a8a9a;
        if (c.leader) sp.scale.set(1.6);
        this.objectLayer.container.addChild(sp);
        this.carcassSprites.set(c.id, sp);
      }
      sp.x = c.x * TILE_PX;
      sp.y = c.y * TILE_PX;
      sp.zIndex = c.y * 100 - 40;
      sp.alpha = Math.min(1, c.left / 15);
    }
    for (const [id, sp] of this.carcassSprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.carcassSprites.delete(id);
      }
    }
  }

  private syncDropBags(sim: GameSimulation): void {
    const seen = new Set<number>();
    const bob = Math.sin(this.animTime * 4) * 1.4;
    for (const bag of sim.dropBags) {
      if (bag.layer !== sim.player.layer) continue;
      seen.add(bag.id);
      let sp = this.dropBagSprites.get(bag.id);
      if (!sp) {
        sp = new Sprite(this.atlas.dropBagTexture);
        sp.anchor.set(0.5, 0.78);
        this.objectLayer.container.addChild(sp);
        this.dropBagSprites.set(bag.id, sp);
      }
      sp.x = bag.x * TILE_PX;
      sp.y = bag.y * TILE_PX + bob;
      sp.zIndex = bag.y * 100;
    }
    for (const [id, sp] of this.dropBagSprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.dropBagSprites.delete(id);
      }
    }
  }

  private drawProjectilesAndGrenades(sim: GameSimulation): void {
    this.entityFxGraphics.clear();

    for (const bag of sim.dropBags) {
      if (bag.layer !== sim.player.layer) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 5);
      this.entityFxGraphics
        .circle(bag.x * TILE_PX, bag.y * TILE_PX, 7 + pulse * 3)
        .stroke({ width: 1, color: 0xffe066, alpha: 0.75 });
    }

    for (const p of sim.projectiles) {
      if (p.layer !== sim.player.layer) continue;
      const col = parseInt(p.color.slice(1), 16);
      const px = p.x * TILE_PX;
      const py = p.y * TILE_PX;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 0) {
        const ux = p.vx / speed, uy = p.vy / speed;
        this.entityFxGraphics
          .poly([px - uy * 1.7, py + ux * 1.7, px + uy * 1.7, py - ux * 1.7, px - ux * 15, py - uy * 15]).fill({ color: col, alpha: 0.4 })
          .poly([px - uy * 0.9, py + ux * 0.9, px + uy * 0.9, py - ux * 0.9, px - ux * 8, py - uy * 8]).fill({ color: 0xffffff, alpha: 0.6 });
      }
      this.entityFxGraphics.circle(px, py, 2.8).fill({ color: col, alpha: 0.35 });
      this.entityFxGraphics.circle(px, py, 1.4).fill({ color: 0xffffff, alpha: 1 });
    }

    for (const g of sim.grenades) {
      const t = 1 - Math.max(0, g.fuseTimer / g.maxFuse);
      const arcH = Math.sin(t * Math.PI) * 18;
      const blink = Math.floor(this.animTime * 14) & 1;

      this.entityFxGraphics
        .circle(g.targetX * TILE_PX, g.targetY * TILE_PX, g.blastRadius * TILE_PX)
        .stroke({ width: 1, color: 0xff6e54, alpha: blink ? 0.55 : 0.25 });

      this.entityFxGraphics.circle(g.x * TILE_PX, g.y * TILE_PX, 2.5).fill({ color: 0x000000, alpha: 0.3 });
      this.entityFxGraphics.circle(g.x * TILE_PX, g.y * TILE_PX - arcH, 2.8).fill({ color: 0x3b424d });
      this.entityFxGraphics
        .circle(g.x * TILE_PX, g.y * TILE_PX - arcH, 1.4)
        .fill({ color: blink ? 0xffe066 : 0xff5240 });
    }

    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer) continue;
      const vis = this.enemyVisuals.get(e.id);
      const ex = (vis?.x ?? e.x) * TILE_PX;
      const ey = (vis?.y ?? e.y) * TILE_PX;
      if (e.burnSeconds && !e.burrowed) {
        for (let k = 0; k < 3; k++) {
          const t = (this.animTime * 1.8 + k / 3 + e.id * 0.17) % 1;
          this.entityFxGraphics.rect(ex - 5 + k * 4, ey - 11 - t * 9, 2, 3).fill({ color: k % 2 ? 0xffe066 : 0xff7a3c, alpha: 1 - t });
        }
      }
      if (e.markSeconds) this.entityFxGraphics.poly([ex - 4, ey - 22, ex + 4, ey - 22, ex, ey - 16]).fill({ color: 0xffd659, alpha: 0.95 });
      if (e.kind === 'flyer') this.entityFxGraphics.ellipse(ex, ey + 3, 5.5, 2).fill({ color: 0x000000, alpha: 0.3 });
      // 앞판이 막는 쪽을 보여 준다.
      if ((e.kind === 'tank' || (e.kind === 'rockback' && e.angrySeconds)) && e.heading !== undefined) {
        const r = 15;
        this.entityFxGraphics.moveTo(ex + Math.cos(e.heading - 0.95) * r, ey - 4 + Math.sin(e.heading - 0.95) * r)
          .arc(ex, ey - 4, r, e.heading - 0.95, e.heading + 0.95).stroke({ width: 2, color: 0xdbe3ea, alpha: 0.5 });
      }
    }

    // 별 떨구기가 떨어질 자리.
    for (const p of sim.getConnectedPlayers()) {
      if (p.starTimer <= 0 || p.layer !== sim.player.layer) continue;
      const px = p.x * TILE_PX, py = (p.y + 0.2) * TILE_PX, full = 1 - p.starTimer / SKILLS.star.seconds, r = SKILLS.star.radius * TILE_PX;
      this.entityFxGraphics.ellipse(px, py, r, r * 0.82).fill({ color: 0xffd06a, alpha: 0.1 }).stroke({ width: 1.5, color: 0xfff2c2, alpha: 0.8 });
      this.entityFxGraphics.ellipse(px, py, r * full, r * 0.82 * full).fill({ color: 0xffb03c, alpha: 0.2 });
    }

    // 막아내는 동안 둘레에 둥근 막이 선다.
    for (const p of sim.getConnectedPlayers()) {
      if (p.parryTimer <= 0 || p.layer !== sim.player.layer) continue;
      const px = p.x * TILE_PX, py = p.y * TILE_PX - 6, turn = this.animTime * 9;
      this.entityFxGraphics.circle(px, py, 15).fill({ color: 0xffd06a, alpha: 0.16 }).stroke({ width: 1.2, color: 0xfff2c2, alpha: 0.75 });
      for (const a of [0, Math.PI]) this.entityFxGraphics.moveTo(px + Math.cos(turn + a) * 15, py + Math.sin(turn + a) * 15).arc(px, py, 15, turn + a, turn + a + 1.1).stroke({ width: 2.4, color: 0xffffff, alpha: 0.95 });
    }

    for (const c of sim.sporeClouds) {
      if (c.layer !== sim.player.layer) continue;
      const cx = c.x * TILE_PX;
      const cy = c.y * TILE_PX;
      const r = BALANCE.SPORE_CLOUD_RADIUS * TILE_PX;
      if (c.fly > 0) {
        const t = 1 - c.fly / BALANCE.SPORE_FLY_SECONDS;
        this.entityFxGraphics.circle(cx, cy, r).fill({ color: 0xb8e35a, alpha: 0.1 }).stroke({ width: 1.2, color: 0xd8f07a, alpha: 0.85 });
        this.entityFxGraphics.circle((c.fromX + (c.x - c.fromX) * t) * TILE_PX, (c.fromY + (c.y - c.fromY) * t) * TILE_PX - Math.sin(t * Math.PI) * 24, 3.4)
          .fill({ color: 0xb8e35a }).stroke({ width: 1, color: 0x3d4c2a });
        continue;
      }
      const fade = Math.min(1, c.life / 1.2);
      this.entityFxGraphics.circle(cx, cy, r).fill({ color: 0x7f9c2c, alpha: 0.22 * fade });
      for (let i = 0; i < 6; i++) {
        const a = this.animTime * 0.5 + i * 1.05 + c.id;
        const d = r * (0.45 + 0.2 * Math.sin(this.animTime + i * 2));
        this.entityFxGraphics.circle(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, r * 0.38).fill({ color: i % 2 ? 0xa9c94a : 0x8aa838, alpha: 0.26 * fade });
      }
    }

    // Stage 7: Shock Mines
    for (const m of sim.mines) {
      if (m.layer !== sim.player.layer) continue;
      const mx = m.x * TILE_PX;
      const my = m.y * TILE_PX;
      const blink = Math.floor(this.animTime * (m.armed ? 6 : 12)) & 1;
      if (m.armed) {
        this.entityFxGraphics
          .circle(mx, my, m.triggerRadius * TILE_PX)
          .stroke({ width: 0.9, color: 0xff804d, alpha: 0.25 + blink * 0.15 });
      }
      this.entityFxGraphics.circle(mx, my, 3.6).fill({ color: 0x2b3440 }).stroke({ width: 1, color: 0x0b0e14 });
      this.entityFxGraphics.circle(mx, my, 1.5).fill({ color: m.armed ? (blink ? 0xff4d3d : 0x802020) : 0xffe066 });
    }

    // Stage 7: Powered Vibration Sensor seismic pulse & detected burrower brackets
    for (const [key, sc] of sim.vibrationSensors) {
      if (sc.layer !== sim.player.layer) continue;
      if (sim.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const phase = (this.animTime * 0.7 + (sc.x * 0.13 + sc.y * 0.17)) % 1;
      const r = (1.0 + phase * (BALANCE.VIBRATION_SENSOR_RADIUS - 1.0)) * TILE_PX;
      this.entityFxGraphics
        .circle((sc.x + 0.5) * TILE_PX, (sc.y + 0.5) * TILE_PX, r)
        .stroke({ width: 1.2, color: 0xffd54a, alpha: (1 - phase) * 0.34 });
    }
    for (const e of sim.enemies) {
      if (!e.detectedBySensor || e.layer !== sim.player.layer) continue;
      const ex = e.x * TILE_PX;
      const ey = e.y * TILE_PX;
      const d = 6;
      const b = 2.5;
      this.entityFxGraphics
        .moveTo(ex - d, ey - d + b).lineTo(ex - d, ey - d).lineTo(ex - d + b, ey - d)
        .moveTo(ex + d - b, ey - d).lineTo(ex + d, ey - d).lineTo(ex + d, ey - d + b)
        .moveTo(ex - d, ey + d - b).lineTo(ex - d, ey + d).lineTo(ex - d + b, ey + d)
        .moveTo(ex + d - b, ey + d).lineTo(ex + d, ey + d).lineTo(ex + d, ey + d - b)
        .stroke({ width: 1.2, color: 0xffd54a, alpha: 0.92 });
    }

    // Stage 7: Powered Decoy Beacon lure wave
    for (const [key, dc] of sim.decoyBeacons) {
      if (dc.layer !== sim.player.layer) continue;
      if (sim.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const phase = (this.animTime * 0.85 + (dc.x * 0.19 + dc.y * 0.11)) % 1;
      const r = (1.2 + phase * 4.5) * TILE_PX;
      this.entityFxGraphics
        .circle((dc.x + 0.5) * TILE_PX, (dc.y + 0.5) * TILE_PX, r)
        .stroke({ width: 1.3, color: 0xe066ff, alpha: (1 - phase) * 0.42 });
    }
  }

  private drawEdgeArrow(
    viewW: number,
    viewH: number,
    targetAngle: number,
    fillColor: number,
    strokeColor: number,
  ): { cx: number; cy: number } {
    const radiusX = Math.max(80, viewW * 0.5 - 64);
    const radiusY = Math.max(80, viewH * 0.5 - 92);
    const cx = viewW * 0.5 + Math.cos(targetAngle) * Math.min(radiusX, 340);
    const cy = viewH * 0.5 + Math.sin(targetAngle) * Math.min(radiusY, 210);
    const tipX = cx + Math.cos(targetAngle) * 14;
    const tipY = cy + Math.sin(targetAngle) * 14;
    const leftX = cx + Math.cos(targetAngle + 2.4) * 11;
    const leftY = cy + Math.sin(targetAngle + 2.4) * 11;
    const rightX = cx + Math.cos(targetAngle - 2.4) * 11;
    const rightY = cy + Math.sin(targetAngle - 2.4) * 11;
    const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 8);
    this.screenOverlayGraphics
      .poly([tipX, tipY, leftX, leftY, rightX, rightY])
      .fill({ color: fillColor, alpha: pulse })
      .stroke({ width: 2, color: strokeColor, alpha: pulse });
    return { cx, cy };
  }

  private drawRadarAndEdgeIndicators(sim: GameSimulation, viewW: number, viewH: number): void {
    this.radarGraphics.clear();
    this.screenOverlayGraphics.clear();
    this.proposalBannerText.visible = false;

    // Co-op Core Proposal direction arrow if outside OK radius
    if (sim.coreProposal) {
      const dx = sim.coreProposal.coord.x + 0.5 - sim.player.x;
      const dy = sim.coreProposal.coord.y + 0.5 - sim.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > sim.coreProposal.okRadius) {
        const ang = Math.atan2(dy, dx);
        const pos = this.drawEdgeArrow(viewW, viewH, ang, 0xffe066, 0x101822);
        this.proposalBannerText.visible = true;
        this.proposalBannerText.text = `후보 ${Math.ceil(dist)}타일`;
        this.proposalBannerText.x = pos.cx;
        this.proposalBannerText.y = pos.cy - 20;
      }
    }

    // Off-screen downed teammate rescue arrow
    for (const p of sim.getConnectedPlayers()) {
      if (p.id !== sim.localPlayerId && p.lifeState === 'downed') {
        const dx = p.x - sim.player.x;
        const dy = p.y - sim.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          this.drawEdgeArrow(viewW, viewH, Math.atan2(dy, dx), 0x62f58a, 0x0b1018);
        }
      }
    }

    // Wave warning pulse & enemy direction arrow
    const foes = sim.enemies.filter((e) => !e.wild);
    const showWarning = sim.threat.isWarningActive || foes.length > 0;
    if (!showWarning) return;

    if (sim.threat.isWarningActive) {
      const phase = (this.animTime * 1.1) % 1;
      const r = (1.5 + phase * 6.5) * TILE_PX;
      this.radarGraphics
        .circle(sim.player.x * TILE_PX, sim.player.y * TILE_PX, r)
        .stroke({ width: 1.5, color: 0xff574a, alpha: (1 - phase) * 0.6 });
    }

    let targetAngle = sim.threat.upcomingDirectionRad;
    if (foes.length > 0) {
      const e = foes[0]!;
      targetAngle = Math.atan2(e.y - sim.player.y, e.x - sim.player.x);
    } else {
      // 두 방향에서 오는 밤에는 화살표도 두 개다.
      for (const a of sim.nights?.attacks.slice(1) ?? []) this.drawEdgeArrow(viewW, viewH, a.directionRad, 0xff574a, 0xffe0b2);
    }
    this.drawEdgeArrow(viewW, viewH, targetAngle, 0xff574a, 0xffe0b2);
  }

  private handleMeleeSwing(ev: MeleeSwingEvent): void {
    if (ev.skill === 'slam' || ev.skill === 'parry' || ev.skill === 'star') { this.slamWave(ev); return; }
    if (ev.skill === 'steam') { this.steamCone(ev); return; }
    const g = new Graphics();
    const col = parseInt(ev.color.slice(1), 16);
    const cx = ev.x * TILE_PX;
    const cy = ev.y * TILE_PX;
    const r = ev.range * TILE_PX;
    this.fxContainer.addChild(g);

    if (ev.kind === 'thrust') {
      const ux = Math.cos(ev.angleRad), uy = Math.sin(ev.angleRad);
      this.clips.play(g, 0.18, (t) => {
        const tip = r * (0.45 + 0.55 * easeOutCubic(Math.min(1, t * 2.2)));
        const tail = r * (0.2 + 0.7 * t);
        const w = 2.6 * (1 - t);
        g.clear()
          .poly([cx + ux * tail, cy + uy * tail, cx + ux * (tip - 5) - uy * w, cy + uy * (tip - 5) + ux * w, cx + ux * tip, cy + uy * tip, cx + ux * (tip - 5) + uy * w, cy + uy * (tip - 5) - ux * w])
          .fill({ color: col, alpha: 0.95 * (1 - t * t) })
          .moveTo(cx + ux * tail, cy + uy * tail).lineTo(cx + ux * tip, cy + uy * tip).stroke({ width: 1.2 * (1 - t), color: 0xffffff, alpha: 0.9 * (1 - t) });
      });
      return;
    }
    // 손에 든 날과 같은 쪽으로 휘두른 자국이 따라간다. 꼬리로 갈수록 가늘다.
    const side = Math.cos(ev.angleRad) < 0 ? -1 : 1;
    const from = ev.angleRad - side * ev.arcRad * 0.5;
    this.clips.play(g, 0.22, (t) => {
      const head = easeOutCubic(Math.min(1, t * 1.7));
      const tail = Math.max(0, (t - 0.25) / 0.75) ** 1.4;
      const outer: number[] = [], inner: number[] = [];
      for (let i = 0; i <= 12; i++) {
        const k = i / 12;
        const a = from + side * ev.arcRad * (tail + (head - tail) * k);
        const thick = r * 0.34 * Math.sin(Math.min(1, k * 1.15) * Math.PI * 0.5) * (1 - t * 0.6);
        outer.push(cx + Math.cos(a) * r * 0.96, cy + Math.sin(a) * r * 0.96);
        inner.unshift(cx + Math.cos(a) * (r * 0.96 - thick), cy + Math.sin(a) * (r * 0.96 - thick));
      }
      g.clear();
      if (head - tail < 0.02) return;
      g.poly([...outer, ...inner]).fill({ color: col, alpha: 0.6 * (1 - t * t) });
      g.moveTo(outer[0]!, outer[1]!);
      for (let i = 2; i < outer.length; i += 2) g.lineTo(outer[i]!, outer[i + 1]!);
      g.stroke({ width: 1.4, color: 0xffffff, alpha: 0.9 * (1 - t) });
    });
  }

  /** 내려찍기: 땅이 둥글게 울리고 흙먼지가 밀려난다. */
  /** 증기 포탑이 앞으로 뿜는 김. */
  private steamCone(ev: MeleeSwingEvent): void {
    const x = ev.x * TILE_PX, y = ev.y * TILE_PX - 10, reach = ev.range * TILE_PX, g = new Graphics();
    this.fxContainer.addChild(g);
    const puffs = Array.from({ length: this.atmosphere.effectsEnabled ? 22 : 9 }, (_, i) => ({ a: ev.angleRad + (((i * 7) % 22) / 21 - 0.5) * ev.arcRad, far: 0.45 + ((i * 5) % 11) / 20, size: 2.5 + (i % 4) }));
    this.clips.play(g, 0.5, (t) => {
      g.clear();
      const out = easeOutCubic(t);
      for (const p of puffs) {
        const s = Math.round(p.size * (0.6 + out)), px = Math.round(x + Math.cos(p.a) * reach * p.far * out * 1.05), py = Math.round(y + (Math.sin(p.a) * reach * p.far * out + 10 * out) - t * 5);
        g.rect(px - s, py - s, s * 2, s * 2).fill({ color: p.size > 4 ? 0xffffff : 0xd6e4ea, alpha: 0.6 * (1 - t) });
      }
    });
  }

  private slamWave(ev: MeleeSwingEvent): void {
    const x = ev.x * TILE_PX, y = (ev.y + 0.2) * TILE_PX, reach = ev.range * TILE_PX, color = parseInt(ev.color.slice(1), 16);
    const player = this.sim?.player;
    if (player && Math.hypot(ev.x - player.x, ev.y - player.y) < 8) this.shakeIntensity = Math.max(this.shakeIntensity, ev.skill === 'star' ? 8 : 4);
    const g = new Graphics();
    this.fxContainer.addChild(g);
    const puffs = this.atmosphere.effectsEnabled ? Array.from({ length: 14 }, (_, i) => ({ a: (i / 14) * Math.PI * 2 + (i % 3) * 0.12, far: 0.72 + (i % 4) * 0.09, size: 1.6 + (i % 3) * 0.7 })) : [];
    this.clips.play(g, 0.42, (t) => {
      const r = reach * easeOutCubic(t), fade = 1 - t;
      g.clear().ellipse(x, y, r, r * 0.82).fill({ color: 0xffe2a0, alpha: 0.2 * fade * fade })
        .ellipse(x, y, r, r * 0.82).stroke({ width: 1 + 4 * fade, color, alpha: 0.85 * fade })
        .ellipse(x, y, r * 0.8, r * 0.65).stroke({ width: 1 + fade, color: 0xffffff, alpha: 0.7 * fade });
      for (const p of puffs) {
        const px = Math.round(x + Math.cos(p.a) * r * p.far), py = Math.round(y + Math.sin(p.a) * r * p.far * 0.82 - Math.sin(t * Math.PI) * 5);
        g.rect(px - p.size, py - p.size, p.size * 2, p.size * 2).fill({ color: 0xcdb48c, alpha: 0.8 * fade });
      }
    });
  }

  private handleShot(ev: ShotEvent): void {
    const player = this.sim?.player;
    if (ev.source === 'player' && player) {
      if (Math.hypot(ev.x - player.x, ev.y - player.y) < 0.01) this.heldEquipment.kick();
      else for (const vis of this.remotePlayerVisuals.values()) if (Math.hypot(ev.x - vis.x, ev.y - vis.y) < 0.8) { vis.held.kick(); break; }
    }
    if (ev.source === 'turret' && ev.turretCoord) {
      this.turretRecoilTimers.set(tileKey(ev.turretCoord), 0.12);
    }
    // 활은 섬광 없이 손만 움직인다.
    if (ev.weaponId === 'bow' || ev.weaponId === 'crossbow' || ev.weaponId === 'burst_rifle') return;
    this.shakeIntensity = Math.max(
      this.shakeIntensity,
      ev.source === 'turret' ? 0.5 : 0.9,
    );
    const mx = (ev.x + Math.cos(ev.angleRad) * 0.45) * TILE_PX;
    const my = (ev.y + Math.sin(ev.angleRad) * 0.45) * TILE_PX;
    const flash = new Graphics();
    const big = ev.source === 'turret' ? 0.9 : 1;
    flash.poly([0, -2.2, 3, -1.4, 6, -4.2, 6.5, -1.2, 12, 0, 6.5, 1.2, 6, 4.2, 3, 1.4, 0, 2.2]).fill({ color: ev.source === 'turret' ? 0xffc94d : 0x7fe3ff, alpha: 0.9 });
    flash.poly([0, -1.2, 4, -0.9, 8, 0, 4, 0.9, 0, 1.2]).fill({ color: 0xffffff });
    flash.position.set((ev.x + Math.cos(ev.angleRad) * 0.8) * TILE_PX, (ev.y + Math.sin(ev.angleRad) * 0.8) * TILE_PX - 2.5);
    flash.rotation = ev.angleRad;
    this.fxContainer.addChild(flash);
    this.clips.play(flash, 0.08, (t) => { flash.scale.set(big * (0.8 + t * 0.5), big * (1 - t * 0.7)); flash.alpha = 1 - t * 0.6; });
    const count = 4;
    const spread = 0.8;
    const pColor = ev.source === 'turret' ? 0xffe37a : 0x9ef0ff;
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      g.rect(-1.2, -1.2, 2.4, 2.4).fill({ color: pColor });
      g.x = mx;
      g.y = my;
      this.fxContainer.addChild(g);
      const ang = ev.angleRad + (Math.random() - 0.5) * spread;
      const spd = 24 + Math.random() * 28;
      this.particles.push({
        graphic: g,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.14,
        maxLife: 0.14,
        gravity: 0,
      });
    }
  }

  private handleEnemyDamaged(ev: EnemyDamagedEvent): void {
    this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 12, ev.blocked ? `막힘 -${ev.damage}` : `-${ev.damage}`, ev.blocked ? '#c3cad2' : '#ffb366', 0.65);
    const hitVis = this.enemyVisuals.get(ev.enemyId);
    if (hitVis) hitVis.motion.hit = HIT_SEC;
    if (this.isNearPlayer({ x: Math.floor(ev.x), y: Math.floor(ev.y), layer: this.sim!.player.layer })) {
      this.shakeIntensity = Math.max(this.shakeIntensity, Math.min(4, 1 + ev.damage / 18) + (ev.killed ? 1.2 : 0));
    }
    if (ev.killed) this.dying.add(ev.enemyId);
    const spark = new Graphics();
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * (0.25 + i * 0.5), c = Math.cos(a), n = Math.sin(a);
      spark.poly([c * 7, n * 7, -n * 1.3, c * 1.3, n * 1.3, -c * 1.3]);
    }
    spark.fill({ color: ev.blocked ? 0xc9d6e4 : 0xfff3c0 });
    spark.position.set(ev.x * TILE_PX + (Math.random() - 0.5) * 5, ev.y * TILE_PX - 5 + (Math.random() - 0.5) * 4);
    spark.rotation = Math.random() * Math.PI;
    this.fxContainer.addChild(spark);
    this.clips.play(spark, 0.13, (t) => { spark.scale.set(ev.killed ? 1.5 - t : 1 - t * 0.7); spark.alpha = 1 - t * t; });
    if (ev.arcFrom) {
      const g = new Graphics();
      const x0 = ev.arcFrom.x * TILE_PX, y0 = ev.arcFrom.y * TILE_PX - 6;
      const x1 = ev.x * TILE_PX, y1 = ev.y * TILE_PX - 6;
      g.moveTo(x0, y0);
      for (let i = 1; i < 4; i++) g.lineTo(x0 + (x1 - x0) * i / 4 + (Math.random() - 0.5) * 9, y0 + (y1 - y0) * i / 4 + (Math.random() - 0.5) * 9);
      g.lineTo(x1, y1).stroke({ width: 2, color: 0x9ad8ff, alpha: 0.95 });
      this.fxContainer.addChild(g);
      this.meleeVfx.push({ graphic: g, life: 0.2, maxLife: 0.2 });
    }
    if (ev.killed) {
      this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 21, '처치!', '#ffe066', 0.85);
      for (let i = 0; i < 10; i++) {
        const g = new Graphics();
        g.rect(-1.5, -1.5, 3, 3).fill({ color: i % 2 === 0 ? 0xff4d6d : 0x9d4edd });
        g.x = ev.x * TILE_PX;
        g.y = ev.y * TILE_PX;
        this.fxContainer.addChild(g);
        const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.3;
        const spd = 22 + Math.random() * 34;
        this.particles.push({
          graphic: g,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 6,
          life: 0.38,
          maxLife: 0.38,
          gravity: 55,
        });
      }
    }
  }

  private handlePlayerDamaged(ev: PlayerDamagedEvent): void {
    if (this.sim && ev.playerId === this.sim.localPlayerId) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 2.8);
    }
    this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 16, `-${ev.damage}`, '#ff5c5c', 0.8);
  }

  private handleStructureRepaired(ev: StructureRepairedEvent): void {
    const cx = (ev.coord.x + 0.5) * TILE_PX;
    const cy = (ev.coord.y + 0.3) * TILE_PX;
    this.spawnFloatingText(cx, cy - 8, `+${ev.amount}`, '#62f58a', 0.85);
    for (let i = 0; i < 6; i++) {
      const g = new Graphics();
      g.rect(-1.2, -1.2, 2.4, 2.4).fill({ color: 0x62f58a });
      g.x = cx + (Math.random() - 0.5) * 8;
      g.y = cy;
      this.fxContainer.addChild(g);
      this.particles.push({
        graphic: g,
        vx: (Math.random() - 0.5) * 14,
        vy: -16 - Math.random() * 14,
        life: 0.35,
        maxLife: 0.35,
        gravity: 0,
      });
    }
  }

  private handlePlayerRevived(ev: PlayerRevivedEvent): void {
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: 2.5 * TILE_PX,
      color: 0x62f58a,
      life: 0.45,
      maxLife: 0.45,
    });
    this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 18, '구조 완료!', '#62f58a', 1.1);
  }

  /** 채굴기를 들면 둘레 광맥의 네 면을 보여 준다. 초록은 놓을 수 있는 칸. */
  private drawMinerFaces(sim: GameSimulation): void {
    const at = { x: Math.floor(sim.player.x), y: Math.floor(sim.player.y), layer: sim.player.layer };
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -16; dx <= 16; dx++) {
        const vein = { x: at.x + dx, y: at.y + dy, layer: at.layer };
        if (!sim.world.isInBounds(vein) || VEIN_ORES[sim.world.getTile(vein).object] === undefined) continue;
        for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const face = { x: vein.x + sx, y: vein.y + sy, layer: vein.layer };
          if (!sim.world.isInBounds(face) || sim.world.getTile(face).object !== TileObjectType.None) continue;
          this.buildAreaGraphics
            .rect(face.x * TILE_PX + 2, face.y * TILE_PX + 2, TILE_PX - 4, TILE_PX - 4)
            .fill({ color: 0x62f58a, alpha: 0.18 })
            .stroke({ width: 1.2, color: 0x62f58a, alpha: 0.9 });
        }
      }
    }
  }

  /** 로켓 부품 하나가 끝나면 불꽃이 연달아 터진다. */
  private fireworks(at: TileCoord): void {
    const colors = [0xffd76a, 0xff6ad5, 0x6fd6ff, 0x62f58a, 0xff8a5a];
    for (let i = 0; i < 14; i++) {
      const g = new Graphics();
      this.fxContainer.addChild(g);
      this.ringWaves.push({ graphic: g, x: (at.x + 0.5 + (Math.random() - 0.5) * 7) * TILE_PX, y: (at.y - 1.5 + (Math.random() - 0.5) * 5) * TILE_PX,
        maxRadius: (0.8 + Math.random() * 1.6) * TILE_PX, color: colors[i % colors.length]!, life: 0.5 + i * 0.09, maxLife: 0.5 + i * 0.09 });
    }
    this.shakeIntensity = Math.max(this.shakeIntensity, 3);
  }

  private handlePing(ev: PingEvent): void {
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: 2.4 * TILE_PX,
      color: parseInt(ev.color.slice(1), 16),
      life: 0.8,
      maxLife: 0.8,
    });
    if (ev.kind === 'help') this.spawnFloatingText(ev.x * TILE_PX, ev.y * TILE_PX - 14, '도와줘!', '#ff8a6a', 3);
  }

  private handleExplosion(ev: ExplosionEvent): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, 6.2);
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: ev.radius * TILE_PX,
      color: 0xff7838,
      life: 0.42,
      maxLife: 0.42,
    });

    const ex = ev.x * TILE_PX, ey = ev.y * TILE_PX, blast = ev.radius * TILE_PX;
    const flash = new Graphics().circle(0, 0, blast * 0.62).fill({ color: 0xfff2c2 });
    flash.position.set(ex, ey);
    this.fxContainer.addChild(flash);
    this.clips.play(flash, 0.12, (t) => { flash.scale.set(0.6 + easeOutCubic(t) * 0.5); flash.alpha = 0.9 * (1 - t); });
    // 불덩이가 부풀며 연기로 식는다.
    for (let i = 0; i < 9; i++) {
      const puff = new Graphics().circle(0, 0, 5).fill({ color: 0xffffff });
      const a = (Math.PI * 2 * i) / 9 + Math.random() * 0.5, reach = blast * (0.25 + Math.random() * 0.45), size = 0.7 + Math.random() * 0.6;
      this.fxContainer.addChild(puff);
      this.clips.play(puff, 0.5 + Math.random() * 0.3, (t) => {
        const k = easeOutCubic(t);
        puff.position.set(ex + Math.cos(a) * reach * k, ey + Math.sin(a) * reach * k * 0.8 - t * 9);
        puff.scale.set(size * (0.6 + k * 0.9));
        puff.tint = t < 0.16 ? 0xffe27a : t < 0.32 ? 0xff8a3a : t < 0.5 ? 0x9a5240 : 0x4d4a50;
        puff.alpha = t < 0.3 ? 0.95 : 0.8 * (1 - t) / 0.7;
      });
    }

    for (let i = 0; i < 16; i++) {
      const p = new Graphics();
      p.rect(-1.8, -1.8, 3.6, 3.6).fill({ color: i % 2 === 0 ? 0xffdd59 : 0xff6233 });
      p.x = ev.x * TILE_PX;
      p.y = ev.y * TILE_PX;
      this.fxContainer.addChild(p);
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 28 + Math.random() * 48;
      this.particles.push({
        graphic: p,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        life: 0.42,
        maxLife: 0.42,
        gravity: 40,
      });
    }
  }

  private handleCorePulse(ev: CorePulseEvent): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, 3.8);
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: (ev.coord.x + 0.5) * TILE_PX,
      y: (ev.coord.y + 0.5) * TILE_PX,
      maxRadius: ev.radius * TILE_PX,
      color: 0x45e8ff,
      life: 0.45,
      maxLife: 0.45,
    });
  }

  private fullNoticeAt = 0;

  private spawnFloatingText(x: number, y: number, label: string, color: string, duration = 0.85): void {
    const t = new Text({
      text: label,
      style: {
        fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif',
        fontSize: 8,
        fontWeight: 'bold',
        fill: color,
        stroke: { color: 0x0b1018, width: 2 },
      },
      // 카메라가 확대하는 만큼 미리 크게 그려 두어야 글자가 뭉개지지 않는다.
      resolution: this.app.renderer.resolution * Math.max(1, this.zoom, this.targetZoom),
      roundPixels: true,
    });
    t.anchor.set(0.5);
    t.x = x;
    t.y = y;
    this.crispWorld.addChild(t);
    t.scale.set(0.4);
    this.popups.push({ text: t, life: duration, maxLife: duration });
  }

  private spawnFootstepDust(worldX: number, worldY: number, isDashing: boolean): void {
    const g = new Graphics();
    const color = isDashing ? 0x99f0ff : 0xd9e8c8;
    const sz = isDashing ? 2.4 : 1.7;
    g.rect(-sz * 0.5, -sz * 0.5, sz, sz).fill({ color, alpha: isDashing ? 0.72 : 0.48 });
    g.x = worldX * TILE_PX + (Math.random() - 0.5) * 4;
    g.y = (worldY + 0.16) * TILE_PX + (Math.random() - 0.5) * 2;
    this.fxContainer.addChild(g);
    this.particles.push({
      graphic: g,
      vx: (Math.random() - 0.5) * 10,
      vy: -6 - Math.random() * 8,
      life: isDashing ? 0.28 : 0.22,
      maxLife: isDashing ? 0.28 : 0.22,
      gravity: 0,
    });
  }

  private handleTileDamaged(ev: TileDamagedEvent): void {
    if (ev.hp <= 0 || ev.maxHp <= 0) {
      this.damagedTimer = 0;
      this.damagedTile = null;
      return;
    }
    this.damagedTile = ev.coord;
    this.damagedHp = ev.hp;
    this.damagedMaxHp = ev.maxHp;
    this.damagedTimer = 1.6;

    const sim = this.sim;
    if (!sim || ev.coord.layer !== sim.player.layer) return;
    const def = getObjectDefinition(sim.world.getTile(ev.coord).object);
    this.objectLayer.jolt(ev.coord.x, ev.coord.y);
    this.miningFx.burst((ev.coord.x + 0.5) * TILE_PX, (ev.coord.y + 0.45) * TILE_PX,
      sim.player.x * TILE_PX, sim.player.y * TILE_PX, this.dropColor(def.primaryDrop), 5, 1.2);
    if (this.isNearPlayer(ev.coord)) this.shakeIntensity = Math.max(this.shakeIntensity, 0.9);
  }

  private handleTileBroken(ev: TileBrokenEvent): void {
    const sim = this.sim;
    if (!sim || ev.coord.layer !== sim.player.layer) return;
    const cx = (ev.coord.x + 0.5) * TILE_PX;
    const cy = (ev.coord.y + 0.5) * TILE_PX;
    const def = getObjectDefinition(ev.objectType);
    this.miningFx.burst(cx, cy, sim.player.x * TILE_PX, sim.player.y * TILE_PX, this.dropColor(def.primaryDrop), 18, 2.2);
    if (this.damagedTile && this.damagedTile.x === ev.coord.x && this.damagedTile.y === ev.coord.y) this.damagedTimer = 0;
    const fallen = ev.partial ? null : this.objectLayer.takeSprite(ev.coord.x, ev.coord.y, ev.objectType);
    if (fallen) {
      const tree = ev.objectType === TileObjectType.AlienTree || ev.objectType === TileObjectType.GlowTree || ev.objectType === TileObjectType.CrystalTree;
      if (tree) this.topple(fallen, cx < sim.player.x * TILE_PX ? -1 : 1);
      else this.crumble(fallen, 0.24);
    }
    const mine = this.isNearPlayer(ev.coord);
    const jackpot = ev.objectType === TileObjectType.GlitterRock;
    if (jackpot) for (const color of [0xffd23f, 0xfffbe0, 0xff4d72]) this.miningFx.burst(cx, cy, cx, cy + 1, color, 24, 3.4);
    if (mine) this.shakeIntensity = Math.max(this.shakeIntensity, jackpot ? 6 : 2.6);

    ev.drops.forEach((drop, idx) => {
      const itemDef = getItemDefinition(drop.id);
      // 빨려 오는 연출은 곁에서 캔 사람에게만 보인다.
      if (mine) this.miningFx.drop(drop.id, drop.count, cx, cy);
      this.spawnFloatingText(cx, cy - 8 - idx * 9, `+${drop.count} ${itemDef.displayName}`, itemDef.color, 1.1);
    });
  }

  private dropColor(id: ItemId): number {
    return id === ItemId.None ? 0xf0c954 : parseInt(getItemDefinition(id).color.slice(1), 16);
  }

  private isNearPlayer(coord: TileCoord): boolean {
    const p = this.sim!.player;
    return Math.hypot(coord.x + 0.5 - p.x, coord.y + 0.5 - p.y) <= 4.5;
  }

  private updateFx(dt: number): void {
    this.clips.update(dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxContainer.removeChild(p.graphic);
        p.graphic.destroy();
        this.particles.splice(i, 1);
      } else {
        p.graphic.x += p.vx * dt;
        p.graphic.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.graphic.alpha = p.life / p.maxLife;
      }
    }

    for (let i = this.meleeVfx.length - 1; i >= 0; i--) {
      const m = this.meleeVfx[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.fxContainer.removeChild(m.graphic);
        m.graphic.destroy();
        this.meleeVfx.splice(i, 1);
      } else {
        m.graphic.alpha = m.life / m.maxLife;
      }
    }

    for (let i = this.ringWaves.length - 1; i >= 0; i--) {
      const rw = this.ringWaves[i];
      rw.life -= dt;
      if (rw.life <= 0) {
        this.fxContainer.removeChild(rw.graphic);
        rw.graphic.destroy();
        this.ringWaves.splice(i, 1);
      } else {
        const progress = 1 - rw.life / rw.maxLife;
        rw.graphic.clear();
        rw.graphic
          .circle(rw.x, rw.y, Math.max(2, rw.maxRadius * progress))
          .fill({ color: rw.color, alpha: (1 - progress) * 0.16 })
          .stroke({ width: 2.5, color: rw.color, alpha: (1 - progress) * 0.9 });
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.crispWorld.removeChild(pop.text);
        pop.text.destroy();
        this.popups.splice(i, 1);
      } else {
        // 톡 커졌다가 제자리를 찾고, 갈수록 느리게 떠오른다.
        const age = pop.maxLife - pop.life;
        pop.text.y -= (8 + 34 * Math.exp(-age * 7)) * dt;
        pop.text.scale.set(age < 0.16 ? 0.4 + 0.6 * easeOutBack(age / 0.16) : 1);
        pop.text.alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      }
    }
  }

  private clearDynamicSprites(): void {
    this.clips.clear();
    this.dying.clear();
    this.turretAngles.clear();
    for (const vis of this.remotePlayerVisuals.values()) {
      this.objectLayer.container.removeChild(vis.sprite);
      this.objectLayer.container.removeChild(vis.label);
      vis.sprite.destroy();
      vis.held.dispose();
      vis.label.destroy({ children: true });
    }
    this.remotePlayerVisuals.clear();
    for (const [id, vis] of this.petVisuals) this.dropPet(id, vis);
    for (const vis of this.enemyVisuals.values()) {
      vis.tag?.destroy({ children: true });
      this.objectLayer.container.removeChild(vis.sprite);
      vis.sprite.destroy();
    }
    this.enemyVisuals.clear();
    for (const sp of this.turretBarrelSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.turretBarrelSprites.clear();
    this.turretRecoilTimers.clear();
    for (const sp of this.dropBagSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.dropBagSprites.clear();
    for (const sp of this.nestSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.nestSprites.clear();
    for (const sp of this.repairDroneSprites) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.repairDroneSprites.length = 0;
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.clearDynamicSprites();
    this.chunkLayer.dispose();
    this.heldEquipment.dispose();
    this.groundTone.dispose();
    this.objectLayer.dispose();
    this.castShadows.dispose();
    this.ponds.dispose();
    this.river.dispose();
    this.hearths.dispose();
    this.diorama?.destroy();
    this.atmosphere.dispose();
    this.atlas.dispose();
    this.app.destroy(true, { children: true });
  }
}
