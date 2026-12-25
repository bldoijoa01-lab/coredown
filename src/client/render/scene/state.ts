import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import { type GameSimulation, type TileCoord } from '../../../core';
import { AtmosphereLayer } from '../atmosphereLayer';
import { ChunkLayer } from '../chunkLayer';
import { GroundTone } from '../groundTone';
import { Clips, PlayerMotion } from '../motion';
import { HeldEquipment } from '../heldEquipment';
import { ObjectLayer } from '../objectLayer';
import { DioramaFilter, HearthLayer } from '../diorama';
import { PondLayer } from '../ponds';
import { RiverLayer } from '../landscape';
import { CastShadows } from '../castShadows';
import { PixelSpriteAtlas, TILE_PX } from '../pixelSprites';
import { ArrivalShip } from '../arrivalShip';
import { MiningFx } from '../miningFx';
import { CrashLanding } from '../crashLanding';
import {
  type BurstParticle,
  type FloatingPopup,
  type RingWaveFx,
  type MeleeVfx,
  type RemotePlayerVisual,
  type EnemyVisual,
  type PetVisual,
} from './shared';

/** 화면의 상태와 카메라. 필드는 전부 여기에 둔다. */
export abstract class SceneState {
  public app!: Application;
  public canvas!: HTMLCanvasElement;
  public readonly atmosphere = new AtmosphereLayer();
  public showPowerOverlay = false;
  public showSignalOverlay = false;
  public showBuildOverlay = false;
  /** 짓기로 고른 건물과 겨눈 칸. */
  public buildPreview: { buildingId: string; x: number; y: number } | null = null;
  public showOxygenOverlay = false;

  protected readonly worldContainer = new Container();
  protected readonly buildAreaGraphics = new Graphics();
  protected readonly radarGraphics = new Graphics();
  protected readonly hoverGraphics = new Graphics();
  protected readonly bossGraphics = new Graphics();
  protected readonly signalGraphics = new Graphics();
  protected readonly powerGraphics = new Graphics();
  protected readonly entityFxGraphics = new Graphics();
  protected readonly hpBarGraphics = new Graphics();
  protected readonly aimGraphics = new Graphics();
  protected readonly fxContainer = new Container();
  protected readonly screenOverlayGraphics = new Graphics();
  protected readonly overlayLabelContainer = new Container();

  protected atlas!: PixelSpriteAtlas;
  protected chunkLayer!: ChunkLayer;
  protected objectLayer!: ObjectLayer;
  protected playerSprite!: Sprite;
  protected heldEquipment!: HeldEquipment;
  protected placementGhostSprite!: Sprite;
  protected proposalBannerText!: Text;

  protected readonly remotePlayerVisuals = new Map<string, RemotePlayerVisual>();
  protected readonly enemyVisuals = new Map<number, EnemyVisual>();
  protected readonly petVisuals = new Map<number, PetVisual>();
  protected readonly turretBarrelSprites = new Map<string, Sprite>();
  protected readonly turretRecoilTimers = new Map<string, number>();
  protected readonly dropBagSprites = new Map<number, Sprite>();
  protected readonly carcassSprites = new Map<number, Sprite>();
  protected readonly nestSprites = new Map<number, Sprite>();
  protected readonly repairDroneSprites: Sprite[] = [];

  protected sim: GameSimulation | null = null;
  protected unsubscribers: Array<() => void> = [];

  protected zoom = 3.0;
  protected targetZoom = 3.0;
  protected readonly castShadows = new CastShadows();
  protected readonly ponds = new PondLayer();
  protected readonly river = new RiverLayer();
  /** 색감과 깊이 효과를 함께 받는 화면. 글자와 체력바는 또렷해야 해서 `crispWorld`에 따로 둔다. */
  protected readonly view = new Container();
  protected readonly crispWorld = new Container();
  protected hearths!: HearthLayer;
  protected diorama: DioramaFilter | null = null;
  protected dioramaOn = false;
  /** 깊이 효과를 켠 채 느렸던 시간(초). 오래 느리면 이번 접속 동안 그 효과만 끈다. */
  protected slowSec = 0;
  protected lastDrawMs = performance.now();
  protected camX = 0.5;
  protected camY = 0.5;
  protected walkAnimTime = 0;
  protected animTime = 0;
  protected footstepTimer = 0;
  protected furnaceParticleTimer = 0;
  protected shakeIntensity = 0;
  public shakeEnabled = true;
  public onShipTransform?: (stage: number) => void;
  protected landing: CrashLanding | null = null;
  protected landingRequest: (() => void) | null = null;
  protected hiddenBeforeLanding = false;
  /** 합류 연출: 접속한 사람 목록을 지켜보다가 새 사람이 오면 수송선이 내려온다. */
  protected readonly arrivals = new Map<string, ArrivalShip>();
  protected readonly arrivalQueue = new Set<string>();
  protected knownPlayers = new Set<string>();
  protected watchedFor = 0;
  /** 사람별로 마지막에 접속해 있던 시각. 잠깐 끊겼다 돌아온 사람에게는 수송선을 띄우지 않는다. */
  protected readonly lastOnline = new Map<string, number>();
  /** 화면을 가린 창이 있으면 도착 연출을 미뤄 둔다. */
  public holdArrivals = false;

  protected damagedTile: TileCoord | null = null;
  protected damagedHp = 0;
  protected damagedMaxHp = 0;
  protected damagedTimer = 0;
  protected readonly miningFx = new MiningFx();
  protected readonly groundTone = new GroundTone();
  /** 빨려 온 자원이 몸에 닿을 때 (연달아 주우면 step이 올라간다). */
  public onLootArrived?: (step: number) => void;
  protected lootStep = 0;
  protected lootStepTimer = 0;

  protected readonly particles: BurstParticle[] = [];
  protected readonly popups: FloatingPopup[] = [];
  protected readonly ringWaves: RingWaveFx[] = [];
  protected readonly meleeVfx: MeleeVfx[] = [];
  protected readonly clips = new Clips();
  protected readonly playerMotion = new PlayerMotion();
  protected ghostTimer = 0;
  /** 방금 쓰러진 적. 그림이 목록에서 빠질 때 쓰러지는 모습을 보여 준다. */
  protected readonly dying = new Set<number>();
  protected readonly turretAngles = new Map<string, number>();
  protected hoveredRelay: { x: number; y: number; layer: number } | null = null;

  /** 걸어가는 중인 채집물. */
  public gatherGoal: { x: number; y: number } | null = null;

  /** 싸우거나 짓는 동안에는 테두리를 끈다. */
  public showGatherables = true;

  /** 제작소 곁에 서서 일을 거드는 사람과 그 방향. */
  protected readonly workers = new Map<string, { angle: number; x: number; y: number }>();
  /** 망치가 닿을 때마다. mine은 내 캐릭터인지. */
  public onHammer: ((mine: boolean, at: { readonly x: number; readonly y: number }) => void) | null = null;

  protected fullNoticeAt = 0;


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

  protected isNearPlayer(coord: TileCoord): boolean {
    const p = this.sim!.player;
    return Math.hypot(coord.x + 0.5 - p.x, coord.y + 0.5 - p.y) <= 4.5;
  }
}
