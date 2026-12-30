import type { OnHit } from '../combat/weaponCatalog';
import type { BossKind, BossPattern } from './bosses';
import type { RaidTypeId } from './namedRaids';
import type { CoreLevel } from '../config/balance';
import type { ItemId, ItemStack } from '../items/itemTypes';
import type { TileCoord } from '../world/coords';
import type { NestArchetypeId, NestModifierId, NestSizeTier } from './nestCatalog';

export type EnemyKind = 'charger' | 'burrower' | 'attracted' | 'flyer' | 'tank' | 'spore' | WildKind;
/** 야생 동물(`wildlife.ts`). */
export type WildKind = 'grazer' | 'beast' | 'rockback' | 'spitter' | 'firemane' | 'cavebear' | 'frosthorn' | 'magmaw';

export type CoreModuleId = 'scanner' | 'barrier' | 'repair_drone';

export interface RepairDroneVisual {
  x: number;
  y: number;
  targetCoord: TileCoord | null;
}

export interface NestEntity {
  agitation?: number;
  signalWarning?: number;
  signalCooldown?: number;
  signalTarget?: TileCoord;
  /** 무너진 전초기지 자리에 생긴 날. */
  born?: number;
  readonly id: number;
  archetypeId: NestArchetypeId;
  sizeTier: NestSizeTier;
  readonly coord: TileCoord;
  x: number;
  y: number;
  layer: number;
  hp: number;
  maxHp: number;
  radius: number;
  modifiers: NestModifierId[];
  wavesDispatched: number;
  breedTimer: number;
  alarmWavesTriggered: number;
  alarmCooldownTimer: number;
  patrolSpawned: boolean;
  discovered: boolean;
  lastDamagedTimer: number;
  hurtFlashTimer: number;
}

/** 잡은 방식: 날붙이·주먹, 총, 폭발. */
export type HuntHow = 'melee' | 'shot' | 'blast';

export interface EnemyEntity {
  /** 가시 함정에 다시 다치기까지. */
  spikeSeconds?: number;
  shockSeconds?: number;
  shockStun?: boolean;
  /** 불타는 남은 초. */
  burnSeconds?: number;
  /** 다음 불 피해까지. */
  burnTick?: number;
  /** 냉기탄으로 느려진 남은 초. */
  chillSeconds?: number;
  /** 지휘관이 찍은 표시가 남은 초. */
  markSeconds?: number;
  raidTarget?: TileCoord;
  nightRoamer?: boolean;
  /** 아침 볕에 타는 중. */
  sunlit?: boolean;
  /** 연습 습격 개체. */
  practice?: boolean;
  readonly id: number;
  kind: EnemyKind; // 보스만 겉모습에 맞춰 바꾼다.
  x: number;
  y: number;
  layer: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  attackDamage: number;
  attackCooldown: number;
  attackTimer: number;
  hurtFlashTimer: number;
  /** 마지막으로 때린 것이 사람인지. 그럴 때만 사체가 남는다. */
  hunted?: boolean;
  /** 마지막으로 때린 사람. 밤 결산에서 센다. */
  lastBy?: string;
  /** 사람이 마지막으로 때린 방식. 사체에서 나오는 것이 달라진다. */
  how?: HuntHow;
  /** 빛나는 희귀 개체. 더 질기고 좋은 것을 남긴다. */
  rare?: boolean;
  /** 야생 동물. 습격 수에 들지 않도록 `isNestGuard`도 함께 켠다. */
  wild?: boolean;
  /** 지하 2~4층의 주인(굴 주인·호수 주인·심장지기, 종류로 가른다). */
  warden?: boolean;
  /** 야생 동물의 레벨. 기지에서 먼 곳일수록 높다. */
  lv?: number;
  /** 불갈기가 지금 하는 일과 남은 초. 방향은 `heading`이다. */
  prowl?: 'aim' | 'dash' | 'rest';
  prowlLeft?: number;
  /** 심장지기가 지금 쓰는 공격과, 불기둥이 솟을 자리. */
  act?: 'burst' | 'crack' | 'pound';
  spots?: { readonly x: number; readonly y: number }[];
  /** 배우기의 연습 상대: 이 사람만 쫓는다. `wild`도 함께 켠다. */
  lesson?: string;
  /** 맞아서 달아나거나(초식) 화난(맹수) 남은 초. */
  angrySeconds?: number;
  poisonSeconds?: number;
  poisonTick?: number;
  poisonDps?: number;
  /** 보스와 지금 하는 일. */
  boss?: BossKind;
  bossPattern?: BossPattern;
  /** 30번째 밤부터 되돌아온 보스. */
  bossReturns?: boolean;
  /** 지금까지 쓴 패턴 수. */
  bossTurn?: number;
  bossPhase?: 'walk' | 'aim' | 'charge' | 'stun' | 'dig' | 'rest' | 'land';
  bossTimer?: number;
  /** 돌진 방향, 또는 솟는 자리. */
  bossX?: number;
  bossY?: number;
  bossHit?: boolean;
  brood?: number;
  facingX: number;
  burrowed?: boolean;
  drainingNodeId?: string | null;
  modifiers?: NestModifierId[];
  lastDamagedTimer?: number;
  homeNestId?: number | null;
  isNestGuard?: boolean;
  /** 괴수 굴의 주인. 쓰러뜨리면 굴이 빈다. */
  den?: boolean;
  /** 거대 둥지의 여왕. 모체의 패턴을 쓰되 둥지를 떠나지 않는다. */
  hive?: boolean;
  detectedBySensor?: boolean;
  /** 이름 붙은 습격으로 온 개체. */
  raid?: RaidTypeId;
  /** 공성 행렬의 대장. */
  leader?: boolean;
  /** 중장갑이 바라보는 방향. 이쪽에서 맞으면 거의 안 다친다. */
  heading?: number;
  /** 원정지 파수꾼이 지키는 자리. */
  guardAt?: { readonly x: number; readonly y: number; readonly key: string };
}

/** 버섯 좀비가 던진 포자. 땅에 닿으면(fly 0) 독구름이 된다. */
export interface SporeCloud {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly layer: number;
  readonly fromX: number;
  readonly fromY: number;
  /** 날아가는 남은 시간. */
  fly: number;
  life: number;
  /** 적지 않으면 포자 구름의 피해. */
  readonly damage?: number;
}

export interface MineEntity {
  readonly id: number;
  x: number;
  y: number;
  layer: number;
  armTimer: number;
  armed: boolean;
  triggerRadius: number;
  blastRadius: number;
  damage: number;
  knockback: number;
  ownerPlayerId?: string;
  /** 함정 재장전으로 이미 한 번 터졌다. */
  rearmed?: boolean;
}

export type AssemblerStatus = 'idle' | 'no_power' | 'waiting_input' | 'output_full' | 'working';

export interface AssemblerState {
  readonly coord: TileCoord;
  recipeId: string | null;
  progress: number;
  craftSeconds: number;
  outputId: ItemId;
  outputCount: number;
  outputMaxStack: number;
  status: AssemblerStatus;
}

export interface ProjectileEntity {
  /** 박격포 탄: 가다가 맞지 않고 이 거리를 다 가면 터진다. */
  lobbed?: boolean;
  readonly id: number;
  readonly source: 'player' | 'turret';
  x: number;
  y: number;
  layer: number;
  vx: number;
  vy: number;
  damage: number;
  knockback: number;
  remainingDistance: number;
  color: string;
  ownerPlayerId?: string;
  /** 맞은 자리에서 터지는 탄. */
  burst?: { readonly radius: number; readonly damage: number };
  /** 앞으로 더 뚫을 수 있는 적 수와 이미 맞힌 적. */
  pierce?: number;
  hitIds?: number[];
  rifle?: boolean;
  /** 포탑 탄의 성질. */
  splash?: number;
  burn?: number;
  chill?: number;
  armorPierce?: boolean;
  flyerMult?: number;
  /** 재료 특성 무기의 효과. */
  onHit?: OnHit;
  chain?: { readonly targets: number; readonly radius: number; readonly damage: number };
}

export interface GrenadeEntity {
  readonly id: number;
  x: number;
  y: number;
  layer: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  fuseTimer: number;
  maxFuse: number;
  damage: number;
  blastRadius: number;
  knockback: number;
  ownerPlayerId?: string;
  /** 적만 다치는 폭발. */
  safe?: boolean;
  /** 터진 자리의 적을 이만큼 태운다. */
  burn?: number;
}

export interface TurretState {
  /** 레이저가 같은 적을 지진 횟수. */
  ramp?: number;
  rampTarget?: number;
  readonly coord: TileCoord;
  ammo: number;
  maxAmmo: number;
  fireTimer: number;
  aimAngleRad: number;
  targetEnemyId: number | null;
}

export interface GeneratorState {
  readonly coord: TileCoord;
  /** 남은 연료 시간(초). 나무 1개 = 20초. */
  fuelSeconds: number;
}

export interface FurnaceState {
  readonly coord: TileCoord;
  fuel: number; // remaining smelts (1 Wood = 2 smelts)
  inputOre: ItemId;
  inputCount: number;
  outputIngot: ItemId;
  outputCount: number;
  progress: number;
}

export interface DeathDropBag {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly layer: number;
  items: ItemStack[];
}

export interface CoreState {
  readonly coord: TileCoord;
  hp: number;
  maxHp: number;
  pulseTimer: number;
  pulseInterval: number;
  lastDamagedTimer: number;
  level: CoreLevel;
  modules: CoreModuleId[];
  barrierHp: number;
  barrierMaxHp: number;
  barrierRegenDelayTimer: number;
  emergencyShieldCooldown: number;
  emergencyShieldActiveTimer: number;
  repairDrones?: RepairDroneVisual[];
}

export interface GameStats {
  survivedSeconds: number;
  enemiesKilled: number;
  wavesCleared: number;
  structuresBuilt: number;
  nestsDestroyed?: number;
}

export interface CoreProposalState {
  readonly coord: TileCoord;
  readonly proposerId: string;
  approvals: string[];
  readonly okRadius: number;
}

export interface EnemyDamagedEvent {
  readonly enemyId: number;
  readonly x: number;
  readonly y: number;
  readonly damage: number;
  readonly killed: boolean;
  readonly remainingHp: number;
  /** 중장갑의 앞판에 막힌 공격. */
  readonly blocked?: boolean;
  /** 번개가 튀어 온 자리. */
  readonly arcFrom?: { readonly x: number; readonly y: number };
}

export interface PlayerDamagedEvent {
  readonly playerId: string;
  readonly x: number;
  readonly y: number;
  readonly damage: number;
}

export interface StructureRepairedEvent {
  readonly coord: TileCoord;
  readonly amount: number;
  readonly hp: number;
  readonly maxHp: number;
}

export interface PlayerRevivedEvent {
  readonly targetId: string;
  readonly reviverId: string;
  readonly x: number;
  readonly y: number;
}

export interface ChatEvent {
  readonly playerId: string;
  readonly name: string;
  readonly color: string;
  readonly text: string;
}

export interface PingEvent {
  /** 'help'는 도와달라는 핑. 없으면 '여기 봐'. */
  readonly kind?: 'help';
  readonly playerId: string;
  readonly x: number;
  readonly y: number;
  readonly color: string;
}

export type RocketStatus = 'assembling' | 'charging' | 'ready_to_launch' | 'launching' | 'launched';

export interface EscapeRocketState {
  readonly coord: TileCoord;
  hp: number;
  maxHp: number;
  stage: number;
  status: RocketStatus;
  chargeSeconds: number;
  chargeTargetSeconds: number;
  chargeWaveTimer: number;
  launchCountdown: number;
  boardedPlayerIds: string[];
  /** 연결이 끊겨 조립이나 발사 준비가 멈췄다. */
  powerPaused: boolean;
  /** 지금 부품에 자원이 들어가는 중. */
  filling?: boolean;
  /** 지금 부품에 넣은 자원. */
  paid?: Partial<Record<ItemId, number>>;
  /** 발사에 동의한 사람. */
  votes?: string[];
}

export interface VictorySummary {
  readonly escapedPlayerIds: readonly string[];
  readonly escapedPlayerNames: readonly string[];
  readonly leftBehindPlayerIds: readonly string[];
  readonly leftBehindPlayerNames: readonly string[];
  readonly survivedSeconds: number;
  readonly enemiesKilled: number;
  readonly wavesCleared: number;
  readonly structuresBuilt: number;
  readonly nestsDestroyed: number;
  readonly hardcore: boolean;
}

export interface PowerAlertEvent {
  readonly kind: 'overload' | 'fuse';
  readonly linkId: string;
}

export interface RocketEvent {
  readonly kind:
    | 'stage_complete'
    | 'charge_start'
    | 'charge_complete'
    | 'countdown_tick'
    | 'launch_start'
    | 'launched'
    | 'regressed';
  readonly stage?: number;
  readonly countdownSec?: number;
}

export interface CoreDamagedEvent {
  readonly coord: TileCoord;
  readonly remainingHp: number;
  readonly maxHp: number;
  readonly shielded: boolean;
}
