import { NameTag } from './nameTag';
import { CROPS } from '../../core/simulation/farming';
import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import {
  BALANCE,
  GamePhase,
  GroundType,
  ItemCategory,
  ItemId,
  NEST_ARCHETYPES,
  NEST_MODIFIERS,
  TileObjectType,
  ToolKind,
  getItemDefinition,
  getObjectDefinition,
  getWeaponByItemId,
  isObjectSolid,
  isStackEmpty,
  isStorageObject,
  offsetTile,
  tileKey,
  type CorePulseEvent,
  type EnemyDamagedEvent,
  type ExplosionEvent,
  type GameSimulation,
  type MeleeSwingEvent,
  type PingEvent,
  type PlayerDamagedEvent,
  type PlayerRevivedEvent,
  type ShotEvent,
  type StructureRepairedEvent,
  type TileBrokenEvent,
  type TileCoord,
  type TileDamagedEvent,
} from '../../core';
import { AtmosphereLayer } from './atmosphereLayer';
import { ChunkLayer } from './chunkLayer';
import { GroundTone } from './groundTone';
import { HeldEquipment } from './heldEquipment';
import { ObjectLayer } from './objectLayer';
import type { PlayerState } from '../../core/simulation/playerState';
import { PixelSpriteAtlas, TILE_PX, facingOf } from './pixelSprites';
import { ArrivalShip } from './arrivalShip';
import { MiningFx } from './miningFx';
import { CrashLanding } from './crashLanding';
import { wireCapacityWatts } from '../../core/simulation/powerSystem';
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
}

export class PixiRenderer {
  public app!: Application;
  public canvas!: HTMLCanvasElement;
  public readonly atmosphere = new AtmosphereLayer();
  public showPowerOverlay = false;
  public showSignalOverlay = false;
  public showBuildOverlay = false;
  public showOxygenOverlay = false;

  private readonly worldContainer = new Container();
  private readonly buildAreaGraphics = new Graphics();
  private readonly radarGraphics = new Graphics();
  private readonly hoverGraphics = new Graphics();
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
  private readonly turretBarrelSprites = new Map<string, Sprite>();
  private readonly turretRecoilTimers = new Map<string, number>();
  private readonly dropBagSprites = new Map<number, Sprite>();
  private readonly nestSprites = new Map<number, Sprite>();
  private readonly repairDroneSprites: Sprite[] = [];

  private sim: GameSimulation | null = null;
  private unsubscribers: Array<() => void> = [];

  private zoom = 3.0;
  private targetZoom = 3.0;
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
    this.chunkLayer = new ChunkLayer(sim.world, this.atlas);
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
    this.worldContainer.addChild(this.buildAreaGraphics);
    this.worldContainer.addChild(this.radarGraphics);
    this.worldContainer.addChild(this.hoverGraphics);
    this.worldContainer.addChild(this.powerGraphics);
    this.worldContainer.addChild(this.objectLayer.container);
    this.worldContainer.addChild(this.signalGraphics);
    this.placementGhostSprite = new Sprite();
    this.placementGhostSprite.visible = false;
    this.worldContainer.addChild(this.placementGhostSprite);
    this.worldContainer.addChild(this.atmosphere.worldFxContainer);
    this.worldContainer.addChild(this.entityFxGraphics);
    this.worldContainer.addChild(this.aimGraphics);
    this.worldContainer.addChild(this.hpBarGraphics);
    this.worldContainer.addChild(this.fxContainer);
    this.worldContainer.addChild(this.miningFx.container);

    this.app.stage.addChild(this.worldContainer);
    this.app.stage.addChild(this.atmosphere.screenFxContainer);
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
    this.objectLayer.clear();
    this.clearArrivals();
    this.heldEquipment.reset();
    if (this.playerSprite.parent !== this.objectLayer.container) {
      this.objectLayer.container.addChild(this.playerSprite);
    }
    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.unsubscribers.push(
      sim.world.onTileChanged((delta) => { if (delta.coord.layer === sim.player.layer) this.objectLayer.refreshRocks(delta.coord.x, delta.coord.y); }),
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
      if (this.holdArrivals || !this.arrivalQueue.delete(p.id)) continue;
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
    this.camX += (sim.player.x - this.camX) * lerpFactor;
    this.camY += (sim.player.y - this.camY) * lerpFactor;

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

    this.objectLayer.planterFrame = (wx, wy) => {
      const c = sim.planters.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
      if (!c || !CROPS[c.crop]) return 0;
      return (c.crop === ItemId.Spore ? 3 : 0) + (c.progress >= 1 ? 3 : c.progress >= 0.4 ? 2 : 1);
    };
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
        return Boolean(f && f.fuel > 0 && f.inputCount > 0);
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
        return Boolean(a && a.status === 'working');
      },
    );
    this.drawPowerLinks(sim, heldDef);

    if (this.atmosphere.effectsEnabled) {
      this.spawnFurnaceParticles(sim, dt);
    }

    this.syncArrivals(sim, dt);
    this.syncPlayerVisual(sim, dt);
    this.heldEquipment.update(sim.player.heldItemId, sim.player, this.playerSprite, dt);
    this.syncRemotePlayers(sim, dt);
    this.syncEnemies(sim, dt);
    this.syncNests(sim);
    this.syncTurretBarrels(sim, dt);
    this.syncDropBags(sim);
    this.drawProjectilesAndGrenades(sim);
    this.syncCoreModulesAndShieldVfx(sim);

    this.drawAimAndPreviews(sim, aimWorldX, aimWorldY, hovered, inReach, heldDef);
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
      const hx = hovered.x * TILE_PX, hy = hovered.y * TILE_PX, arm = 4;
      for (const [grow, color, alpha] of [[0.5, 0x0d1520, boxAlpha * 0.5], [0, boxColor, boxAlpha]] as const) {
        for (const [cx, sx] of [[hx, 1], [hx + TILE_PX, -1]] as const) for (const [cy, sy] of [[hy, 1], [hy + TILE_PX, -1]] as const) {
          this.hoverGraphics
            .rect(Math.min(cx, cx + sx * arm) - grow, Math.min(cy, cy + sy) - grow, arm + grow * 2, 1 + grow * 2).fill({ color, alpha })
            .rect(Math.min(cx, cx + sx) - grow, Math.min(cy, cy + sy * arm) - grow, 1 + grow * 2, arm + grow * 2).fill({ color, alpha });
        }
      }
    }

    this.drawBarsAndReviveArcs(sim, dt);

    this.atmosphere.timeOfDay = sim.timeOfDay;
    this.atmosphere.weather = sim.weather;
    this.atmosphere.underground = sim.player.layer < 0;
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
      sim.player.foodBuff === 'stew' || sim.player.inventory.countOf(ItemId.MinerHelmet) > 0
        ? [...this.objectLayer.visibleLights, { worldX: sim.player.x, worldY: sim.player.y, radiusTiles: 8, colorHex: '#9ff5df', bloomHex: 0x6fe8cc, intensity: 0.75, flickerSeed: 1 }]
        : this.objectLayer.visibleLights,
    );

    this.updateFx(dt);
  }

  private drawAimAndPreviews(
    sim: GameSimulation,
    aimWorldX: number,
    aimWorldY: number,
    _hovered: TileCoord,
    _inReach: boolean,
    heldDef: ReturnType<typeof getItemDefinition>,
  ): void {
    this.aimGraphics.clear();
    if (!sim.player.isAlive) return;

    const aimDist = 1.7 * TILE_PX;
    const ax = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * aimDist;
    const ay = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * aimDist;

    // BoltRifle sightline / Shotgun spread cone / FragGrenade & ShockMine previews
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
      } else if (weapon?.kind === 'thrown_explosive') {
        const dx = aimWorldX - sim.player.x;
        const dy = aimWorldY - sim.player.y;
        const dist = Math.min(weapon.range, Math.hypot(dx, dy));
        const tx = (sim.player.x + Math.cos(sim.player.aimAngleRad) * dist) * TILE_PX;
        const ty = (sim.player.y + Math.sin(sim.player.aimAngleRad) * dist) * TILE_PX;
        this.aimGraphics
          .moveTo(sim.player.x * TILE_PX, sim.player.y * TILE_PX)
          .lineTo(tx, ty)
          .stroke({ width: 0.8, color: 0xffa666, alpha: 0.35 });
        this.aimGraphics
          .circle(tx, ty, weapon.blastRadius * TILE_PX)
          .stroke({ width: 1.0, color: 0xff7059, alpha: 0.45 });
      } else if (weapon?.kind === 'place_mine') {
        const dx = aimWorldX - sim.player.x;
        const dy = aimWorldY - sim.player.y;
        const dist = Math.min(weapon.range, Math.hypot(dx, dy));
        const mx = sim.player.x + Math.cos(sim.player.aimAngleRad) * dist;
        const my = sim.player.y + Math.sin(sim.player.aimAngleRad) * dist;
        const tc = { x: Math.floor(mx), y: Math.floor(my), layer: sim.player.layer };
        const tile = sim.world.getTile(tc);
        const valid = tile.ground !== GroundType.Lava && !isObjectSolid(tile.object);
        const tx = mx * TILE_PX;
        const ty = my * TILE_PX;
        const outerCol = valid ? 0xff6e54 : 0xff4444;
        const innerCol = valid ? 0xffb84d : 0xff4444;
        this.aimGraphics
          .moveTo(sim.player.x * TILE_PX, sim.player.y * TILE_PX)
          .lineTo(tx, ty)
          .stroke({ width: 0.8, color: innerCol, alpha: 0.35 });
        this.aimGraphics
          .circle(tx, ty, BALANCE.SHOCK_MINE_TRIGGER_RADIUS * TILE_PX)
          .stroke({ width: 1.0, color: innerCol, alpha: 0.55 });
        this.aimGraphics
          .circle(tx, ty, weapon.blastRadius * TILE_PX)
          .stroke({ width: 1.0, color: outerCol, alpha: 0.42 });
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
      const coreNodeId = sim.coreCoord ? tileKey(sim.coreCoord) : null;
      for (const n of sim.power.nodes.values()) {
        if (n.kind !== 'relay') continue;
        const connectedToCore = coreNodeId ? sim.power.isConnected(n.id, coreNodeId) : false;
        const col = connectedToCore ? 0x58e6ff : 0xff6859;
        this.buildAreaGraphics
          .circle(n.x * TILE_PX, n.y * TILE_PX, BALANCE.RELAY_BUILD_RADIUS * TILE_PX)
          .fill({ color: col, alpha: this.showBuildOverlay ? 0.04 : 0.02 })
          .stroke({ width: 1.2, color: col, alpha: this.showBuildOverlay ? 0.62 : 0.35 });
      }
      if (heldDef.id === ItemId.RelayItem && inReach) {
        this.buildAreaGraphics
          .circle((hovered.x + 0.5) * TILE_PX, (hovered.y + 0.5) * TILE_PX, BALANCE.RELAY_BUILD_RADIUS * TILE_PX)
          .stroke({ width: 1.2, color: 0x7fd1ff, alpha: 0.45 });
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

    // Turret range & chest supply link preview (when placing Turret or hovering existing Turret)
    const hoveringTurret = sim.turrets.has(tileKey(hovered));
    const placingTurret = heldDef.id === ItemId.TurretItem && inReach;
    if (placingTurret || hoveringTurret) {
      const tx = (hovered.x + 0.5) * TILE_PX;
      const ty = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(tx, ty, sim.turretRange * TILE_PX)
        .fill({ color: 0x45e8ff, alpha: 0.05 })
        .stroke({ width: 1.2, color: 0x45e8ff, alpha: 0.45 });

      const sr = BALANCE.TURRET_SUPPLY_RADIUS;
      for (let dy = -sr; dy <= sr; dy++) {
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
      this.miningFx.drawCracks(this.damagedTile.x * TILE_PX, this.damagedTile.y * TILE_PX, this.damagedHp / this.damagedMaxHp);
      this.damagedTimer -= dt;
      const ratio = Math.max(0, Math.min(1, this.damagedHp / this.damagedMaxHp));
      const bx = this.damagedTile.x * TILE_PX + 1;
      const by = this.damagedTile.y * TILE_PX - 7;
      this.hpBarGraphics.rect(bx, by, TILE_PX - 2, 3).fill({ color: 0x000000, alpha: 0.8 });
      this.hpBarGraphics.rect(bx + 1, by + 1, (TILE_PX - 4) * ratio, 1.4).fill({ color: 0xf7c948, alpha: 1 });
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
      const by = (r.coord.y - 1.35) * TILE_PX;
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

    // Turret ammo bar under placed turrets
    const blinkEmpty = (Math.floor(this.animTime * 4) & 1) === 0;
    for (const t of sim.turrets.values()) {
      const ratio = Math.max(0, Math.min(1, t.ammo / Math.max(1, t.maxAmmo)));
      const bx = t.coord.x * TILE_PX + 2;
      const by = t.coord.y * TILE_PX + TILE_PX - 2;
      this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.6).fill({ color: 0x000000, alpha: 0.78 });
      if (t.ammo > 0) {
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, (TILE_PX - 5) * ratio, 1.6)
          .fill({ color: 0x5be8ff, alpha: 0.95 });
      } else if (blinkEmpty) {
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, TILE_PX - 5, 1.6)
          .fill({ color: 0xff4d42, alpha: 0.95 });
      }
    }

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
          const pct = Math.min(1, p.reviveProgress / BALANCE.REVIVE_HOLD_SECONDS);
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
    this.playerSprite.rotation = sim.player.lifeState === 'downed' ? Math.PI * 0.45 : 0;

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
    const facing = p.lifeState === 'downed' ? 'down' : facingOf(p.aimAngleRad);
    const step = p.isMoving ? 1 + (Math.floor(walk / Math.PI) & 1) : 0;
    sprite.texture = this.atlas.getPlayerTexture(p.color, p.visorColor, facing, step);
    sprite.scale.x = facing === 'side' && Math.cos(p.aimAngleRad) < 0 ? -1 : 1;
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
        vis = { sprite: sp, label, held, walk: 0, x: p.x, y: p.y };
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
      vis.sprite.rotation = p.lifeState === 'downed' ? Math.PI * 0.45 : 0;
      vis.sprite.tint =
        p.hurtFlashTimer > 0
          ? 0xff7070
          : p.lifeState === 'downed'
            ? 0x999999
            : p.visorColor ? 0xffffff : parseInt(p.color.slice(1), 16);
      vis.sprite.alpha = p.isDashing ? 0.78 : 1.0;
      vis.held.update(p.heldItemId, p, vis.sprite, dt);

      vis.label.set(p.name, p.visorColor ?? p.color, p.lifeState === 'downed', this.worldContainer.scale.x);
      vis.label.x = vis.x * TILE_PX;
      vis.label.y = vis.y * TILE_PX - 21;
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

  private drawPowerLinks(
    sim: GameSimulation,
    heldDef: ReturnType<typeof getItemDefinition>,
  ): void {
    const g = this.powerGraphics;
    g.clear();
    const powerOverlayOn =
      this.showPowerOverlay ||
      heldDef.toolKind === ToolKind.Wrench ||
      heldDef.id === ItemId.RelayItem ||
      heldDef.id === ItemId.GeneratorItem ||
      heldDef.id === ItemId.SolarPanelItem ||
      heldDef.id === ItemId.GeothermalGeneratorItem ||
      heldDef.id === ItemId.BatteryItem ||
      heldDef.id === ItemId.TurretItem ||
      heldDef.id === ItemId.OxygenGeneratorItem ||
      heldDef.id === ItemId.FuseItem ||
      heldDef.id === ItemId.AssemblerItem ||
      heldDef.id === ItemId.ResearchStationItem ||
      heldDef.id === ItemId.ElectricLampItem ||
      heldDef.id === ItemId.VibrationSensorItem ||
      heldDef.id === ItemId.DecoyBeaconItem || heldDef.id === ItemId.PowerSwitchItem ||
      heldDef.id === ItemId.ElectricFenceItem || heldDef.id === ItemId.DischargeCoilItem;

    for (const link of sim.power.links.values()) {
      const a = sim.power.nodes.get(link.a);
      const b = sim.power.nodes.get(link.b);
      if (!a || !b) continue;
      const cap = wireCapacityWatts(link.tier);
      const load = cap > 0 ? Math.min(1.5, Math.abs(link.flowWatts) / cap) : 0;
      const base =
        link.tier === 'advanced' ? 0x68f0ff : link.tier === 'iron' ? 0xb8c4d0 : 0xd98a4a;
      const color = powerOverlayOn
        ? load > 0.9
          ? 0xff4d4d
          : load > 0.6
            ? 0xffe27a
            : 0x5ef282
        : load > 0.9
          ? 0xff4d4d
          : load > 0.01
            ? 0xffe27a
            : base;
      const wireWidth = powerOverlayOn
        ? link.tier === 'advanced'
          ? 3.5
          : link.tier === 'iron'
            ? 3
            : 2.2
        : link.tier === 'advanced'
          ? 2.5
          : link.tier === 'iron'
            ? 2
            : 1.5;
      g.moveTo(a.x * TILE_PX, a.y * TILE_PX)
        .lineTo(b.x * TILE_PX, b.y * TILE_PX)
        .stroke({
          width: wireWidth,
          color,
          alpha: powerOverlayOn ? 0.95 : 0.78,
        });
      if (link.fuse) {
        const mx = ((a.x + b.x) / 2) * TILE_PX;
        const my = ((a.y + b.y) / 2) * TILE_PX;
        g.rect(mx - 2.5, my - 2.5, 5, 5)
          .fill(0xffe066)
          .stroke({ width: 1, color: 0x101822, alpha: 1 });
      }
    }

    // Violet energy siphon beams from attached 'attracted' enemies
    for (const e of sim.enemies) {
      if (e.layer !== sim.player.layer || e.kind !== 'attracted' || !e.drainingNodeId) continue;
      const node = sim.power.nodes.get(e.drainingNodeId);
      if (!node) continue;
      const jitter = Math.sin(this.animTime * 28 + e.id) * 2.2;
      const mx = ((e.x + node.x) * 0.5) * TILE_PX + jitter;
      const my = ((e.y + node.y) * 0.5) * TILE_PX - jitter;
      g.moveTo(node.x * TILE_PX, node.y * TILE_PX)
        .lineTo(mx, my)
        .lineTo(e.x * TILE_PX, e.y * TILE_PX)
        .stroke({ width: 2.2, color: 0xc96eff, alpha: 0.92 });
      g.moveTo(node.x * TILE_PX, node.y * TILE_PX)
        .lineTo(mx, my)
        .lineTo(e.x * TILE_PX, e.y * TILE_PX)
        .stroke({ width: 0.9, color: 0x7cf7ff, alpha: 0.95 });
    }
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
                : e.kind === 'spore'
                  ? this.atlas.sporeTextures[Math.floor(this.animTime * 3) & 1]
                  : this.atlas.chargerTextures[frame];

      let vis = this.enemyVisuals.get(e.id);
      if (!vis) {
        const sp = new Sprite(tex);
        sp.anchor.set(0.5, 0.82);
        this.objectLayer.container.addChild(sp);
        vis = { sprite: sp, x: e.x, y: e.y, wasBurrowed: Boolean(e.burrowed) };
        this.enemyVisuals.set(e.id, vis);
      }
      if (Math.hypot(e.x - vis.x, e.y - vis.y) > 4) {
        vis.x = e.x;
        vis.y = e.y;
      } else {
        vis.x += (e.x - vis.x) * lerp;
        vis.y += (e.y - vis.y) * lerp;
      }
      if (vis.wasBurrowed && !e.burrowed) {
        this.spawnFootstepDust(vis.x, vis.y, true);
        this.spawnFootstepDust(vis.x + 0.2, vis.y - 0.1, true);
      }
      vis.wasBurrowed = Boolean(e.burrowed);

      vis.sprite.texture = tex;
      vis.sprite.x = vis.x * TILE_PX;
      // 비행형은 땅에서 떠 있고 쪼을 때 내려온다.
      const lift = e.kind === 'flyer' ? 11 + Math.sin(this.animTime * 4 + e.id) * 2 - Math.max(0, e.attackTimer - e.attackCooldown + 0.3) * 30 : 0;
      vis.sprite.y = (vis.y + 0.18) * TILE_PX - lift;
      // 공성 대장은 크고 붉게 보인다.
      const size = e.leader ? 1.7 : 1;
      vis.sprite.scale.set(e.facingX >= 0 ? size : -size, size);
      vis.sprite.zIndex = e.burrowed ? (vis.y - 0.2) * 100 : (vis.y + (lift ? 1.2 : 0.18)) * 100;
      vis.sprite.tint = e.hurtFlashTimer > 0 ? 0xffb3b3 : e.leader ? 0xff9d7a : 0xffffff;
    }

    for (const [id, vis] of this.enemyVisuals) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(vis.sprite);
        vis.sprite.destroy();
        this.enemyVisuals.delete(id);
      }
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
    }
    for (const [id, sp] of this.nestSprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.nestSprites.delete(id);
      }
    }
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

      const kickPx = (recoil / 0.12) * 2.5;
      sp.x = (t.coord.x + 0.5) * TILE_PX - Math.cos(t.aimAngleRad) * kickPx;
      sp.y = (t.coord.y + 0.42) * TILE_PX - Math.sin(t.aimAngleRad) * kickPx;
      sp.rotation = t.aimAngleRad;
      sp.zIndex = (t.coord.y + 0.96) * 100;
    }

    for (const [key, sp] of this.turretBarrelSprites) {
      if (!seen.has(key)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.turretBarrelSprites.delete(key);
        this.turretRecoilTimers.delete(key);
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
      if (e.kind === 'flyer') this.entityFxGraphics.ellipse(ex, ey + 3, 5.5, 2).fill({ color: 0x000000, alpha: 0.3 });
      // 앞판이 막는 쪽을 보여 준다.
      if (e.kind === 'tank' && e.heading !== undefined) {
        const r = 15;
        this.entityFxGraphics.moveTo(ex + Math.cos(e.heading - 0.95) * r, ey - 4 + Math.sin(e.heading - 0.95) * r)
          .arc(ex, ey - 4, r, e.heading - 0.95, e.heading + 0.95).stroke({ width: 2, color: 0xdbe3ea, alpha: 0.5 });
      }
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
    const showWarning = sim.threat.isWarningActive || sim.enemies.length > 0;
    if (!showWarning) return;

    if (sim.threat.isWarningActive) {
      const phase = (this.animTime * 1.1) % 1;
      const r = (1.5 + phase * 6.5) * TILE_PX;
      this.radarGraphics
        .circle(sim.player.x * TILE_PX, sim.player.y * TILE_PX, r)
        .stroke({ width: 1.5, color: 0xff574a, alpha: (1 - phase) * 0.6 });
    }

    let targetAngle = sim.threat.upcomingDirectionRad;
    if (sim.enemies.length > 0) {
      const e = sim.enemies[0];
      targetAngle = Math.atan2(e.y - sim.player.y, e.x - sim.player.x);
    } else {
      // 두 방향에서 오는 밤에는 화살표도 두 개다.
      for (const a of sim.nights?.attacks.slice(1) ?? []) this.drawEdgeArrow(viewW, viewH, a.directionRad, 0xff574a, 0xffe0b2);
    }
    this.drawEdgeArrow(viewW, viewH, targetAngle, 0xff574a, 0xffe0b2);
  }

  private handleMeleeSwing(ev: MeleeSwingEvent): void {
    const g = new Graphics();
    const col = parseInt(ev.color.slice(1), 16);
    const cx = ev.x * TILE_PX;
    const cy = ev.y * TILE_PX;
    const r = ev.range * TILE_PX;

    if (ev.kind === 'thrust') {
      const ex = cx + Math.cos(ev.angleRad) * r;
      const ey = cy + Math.sin(ev.angleRad) * r;
      g.moveTo(cx, cy).lineTo(ex, ey).stroke({ width: 3.5, color: col, alpha: 0.95 });
      g.circle(ex, ey, 3.5).fill({ color: 0xffffff, alpha: 0.9 });
    } else {
      const start = ev.angleRad - ev.arcRad * 0.5;
      const end = ev.angleRad + ev.arcRad * 0.5;
      g.arc(cx, cy, r * 0.85, start, end).stroke({ width: 5, color: col, alpha: 0.85 });
      g.arc(cx, cy, r * 0.92, start, end).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
    }

    this.fxContainer.addChild(g);
    this.meleeVfx.push({ graphic: g, life: 0.16, maxLife: 0.16 });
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
    const isShotgun = ev.weaponId === 'shotgun';
    this.shakeIntensity = Math.max(
      this.shakeIntensity,
      ev.source === 'turret' ? 0.5 : isShotgun ? 1.7 : 0.9,
    );
    const mx = (ev.x + Math.cos(ev.angleRad) * 0.45) * TILE_PX;
    const my = (ev.y + Math.sin(ev.angleRad) * 0.45) * TILE_PX;
    const count = isShotgun ? 8 : 4;
    const spread = isShotgun ? 1.1 : 0.8;
    const pColor = ev.source === 'turret' ? 0xffe37a : isShotgun ? 0xffcf6e : 0x9ef0ff;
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
    });
    t.anchor.set(0.5);
    t.x = x;
    t.y = y;
    this.fxContainer.addChild(t);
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
    const mine = this.isNearPlayer(ev.coord);
    if (mine) this.shakeIntensity = Math.max(this.shakeIntensity, 2.6);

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
        this.fxContainer.removeChild(pop.text);
        pop.text.destroy();
        this.popups.splice(i, 1);
      } else {
        pop.text.y -= 16 * dt;
        pop.text.alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      }
    }
  }

  private clearDynamicSprites(): void {
    for (const vis of this.remotePlayerVisuals.values()) {
      this.objectLayer.container.removeChild(vis.sprite);
      this.objectLayer.container.removeChild(vis.label);
      vis.sprite.destroy();
      vis.held.dispose();
      vis.label.destroy({ children: true });
    }
    this.remotePlayerVisuals.clear();
    for (const vis of this.enemyVisuals.values()) {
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
    this.atmosphere.dispose();
    this.atlas.dispose();
    this.app.destroy(true, { children: true });
  }
}
