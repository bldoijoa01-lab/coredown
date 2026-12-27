import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import { cabinThingAt, ItemCategory, getItemDefinition, type GameSimulation, type TileCoord } from '../../../core';
import { AtmosphereLayer } from '../atmosphereLayer';
import { Clips, PlayerMotion } from '../motion';
import { HeldEquipment } from '../heldEquipment';
import { PixelSpriteAtlas, TILE_PX } from '../pixelSprites';
import { ArrivalShip } from '../arrivalShip';
import { SLOPE, type Stage } from '../../three/stage';
import { MiningFx } from '../miningFx';
import { Aftermath } from '../aftermath';
import { CabinFlight } from '../cabinFlight';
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

  /** 땅·건물·불빛을 그리는 3D 화면. 그 위에 표시와 글자만 2D로 겹친다. */
  protected stage!: Stage;
  /** 움직이는 그림들. 화면에 바로 그리지 않고 `stage`가 3D 땅에 세운다. */
  protected readonly actors = new Container();
  protected readonly worldContainer = new Container();
  protected readonly buildAreaGraphics = new Graphics();
  protected readonly radarGraphics = new Graphics();
  protected readonly hoverGraphics = new Graphics();
  protected readonly gatherGraphics = new Graphics();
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
  protected playerSprite!: Sprite;
  protected heldEquipment!: HeldEquipment;
  protected proposalBannerText!: Text;

  protected readonly remotePlayerVisuals = new Map<string, RemotePlayerVisual>();
  protected readonly enemyVisuals = new Map<number, EnemyVisual>();
  protected readonly petVisuals = new Map<number, PetVisual>();
  protected readonly turretRecoilTimers = new Map<string, number>();
  protected readonly dropBagSprites = new Map<number, Sprite>();
  protected readonly carcassSprites = new Map<number, Sprite>();
  protected readonly nestSprites = new Map<number, Sprite>();
  protected readonly repairDroneSprites: Sprite[] = [];

  protected sim: GameSimulation | null = null;
  protected unsubscribers: Array<() => void> = [];

  protected zoom = 3.6;
  protected targetZoom = 3.6;
  protected readonly crispWorld = new Container();
  /** 느렸던 시간(초)과, 그래서 이번 접속 동안 낮춘 그림의 단계. */
  protected lean = 0;
  protected slowSec = 0;
  protected lastDrawMs = performance.now();
  protected camX = 0.5;
  protected camY = 0.5;
  protected walkAnimTime = 0;
  public readonly flight = new CabinFlight();
  public readonly aftermath = new Aftermath();
  protected animTime = 0;
  protected footstepTimer = 0;
  protected furnaceParticleTimer = 0;
  protected shakeIntensity = 0;
  /** 첫 밤의 숨죽이는 때에는 경고 물결을 그리지 않는다. */
  protected quiet = false;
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
    this.targetZoom = Math.max(this.app.screen.width / 1100, 2.4, Math.min(5.0, this.targetZoom + delta));
  }

  /** 화면에서 누른 자리의 땅(타일). 앞을 막아선 바위나 건물을 누르면 그것을 고른다. */
  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect(), { position, scale } = this.worldContainer;
    const at = this.stage.settle((clientX - rect.left - position.x) / (TILE_PX * scale.x), (clientY - rect.top - position.y) / (TILE_PX * scale.y));
    const sim = this.sim, p = sim?.player;
    if (!sim || !p) return at;
    // 싸우는 동안에는 겨눈 방향이 건물에 끌려가지 않게 땅을 그대로 읽는다.
    const armed = getItemDefinition(p.inventory.getSlot(p.selectedHotbarSlot).id).category === ItemCategory.Weapon;
    if (armed && sim.enemies.some((e) => e.layer === p.layer && Math.hypot(e.x - p.x, e.y - p.y) < 9)) return at;
    const solid = this.stage.solidAt(at.x, at.y);
    if (!solid) return at;
    const size = sim.world.getTile(solid).size, mid = sim.buildingCenter(solid), top = mid.y - (size?.h ?? 1) / 2 + 0.05, bottom = mid.y + (size?.h ?? 1) / 2 - 0.05;
    return { x: Math.max(mid.x - (size?.w ?? 1) / 2 + 0.02, Math.min(mid.x + (size?.w ?? 1) / 2 - 0.02, at.x)), y: Math.max(top, Math.min(bottom, at.y)) };
  }

  /** 타일 좌표가 화면에서 어디인지(CSS px). `high`는 땅에서 뜬 높이(타일). HUD 말풍선이 쓴다. */
  public screenOf(x: number, y: number, high = 0): { x: number; y: number } {
    const { position, scale } = this.worldContainer;
    return { x: position.x + x * TILE_PX * scale.x, y: position.y + (y - this.stage.lift(x, y) - high * SLOPE) * TILE_PX * scale.y };
  }
  /** 그 자리에 선 건물의 꼭대기를 가리키는 화면 자리. */
  public screenAbove(x: number, y: number): { x: number; y: number } {
    const sim = this.sim, at = { x: Math.floor(x), y: Math.floor(y), layer: sim?.player.layer ?? 0 };
    const high = at.layer > 0 && cabinThingAt(at.x, at.y)?.person ? 1.6 : sim?.world.isInBounds(at) ? this.stage.structures.top(sim.world.anchorOf(at) ?? at) : 0;
    return this.screenOf(x, y, high);
  }

  /** 땅의 높낮이만큼 표시를 올려 그릴 픽셀. */
  protected rise(x: number, y: number): number { return this.stage.lift(x, y) * TILE_PX; }

  protected isNearPlayer(coord: TileCoord): boolean {
    const p = this.sim!.player;
    return Math.hypot(coord.x + 0.5 - p.x, coord.y + 0.5 - p.y) <= 4.5;
  }
}
