import type { GatherState } from './gathering';
import { CLAIM_BUDGET } from '../net/movementPrediction';
import { BALANCE } from '../config/balance';
import { Inventory } from '../items/inventory';
import type { Climate } from './climate';
import { outfitOf, type Outfit } from '../combat/outfit';
import type { WeaponDefinition } from '../combat/weaponCatalog';
import { BAG } from '../items/bag';
import { ItemId, type Forge } from '../items/itemTypes';
import type { SkillId } from './skills';
import { SATIETY, type FoodBuff } from './farming';
import type { TileCoord } from '../world/coords';

export const HOTBAR_SLOT_COUNT = 10;
export const HOTBAR_SET_COUNT = 2;
/** 가방 또는 지금 열어 둔 상자의 한 칸. */
export interface SlotRef {
  readonly box: 'bag' | 'chest';
  readonly index: number;
}

export const DEFAULT_INVENTORY_SLOTS = BAG.SLOTS + BAG.PACK; // 0..9 work set, 10..19 combat set, 20.. bag (마지막 PACK칸은 배낭을 멨을 때만)

/** 들어온 순서대로 쓰고, 다 쓰면 처음 색으로 돌아간다. */
export const PLAYER_COLORS = [
  '#ff9933', '#5ee0ff', '#7cf27c', '#f285e8', '#ffe14d', '#ff6b6b',
  '#8f9bff', '#3fd6a5', '#d9a679', '#c77dff', '#e8f3ef', '#b8d94a',
] as const;

export type PlayerLifeState = 'alive' | 'downed' | 'respawning';

export interface PlayerInputState {
  suitColor?: string;
  visorColor?: string;
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  dashPressed: boolean;
  /** 전투 기술(전투 20·30). */
  skillPressed?: SkillId;
  primaryHeld: boolean;
  primaryPressed: boolean;
  interactPressed: boolean;
  interactHeld?: boolean;
  selectedHotbarSlot: number; // 0..9 index within active hotbar set
  toggleHotbarSetPressed?: boolean;
  skipBleedoutPressed?: boolean;
  /** 협동 참가자가 화면에서 먼저 움직인 위치. 서버가 검사한 뒤 받아들인다. */
  claimX?: number;
  claimY?: number;
  /** 어느 강제 이동까지 반영한 위치인지. 서버의 moveEpoch와 다르면 옛 위치라 버린다. */
  claimEpoch?: number;
}

/** 만드는 동안의 입력: 둘러보기만 하고 움직이거나 싸우지 못한다. */
export const stillInput = (input: PlayerInputState): PlayerInputState =>
  ({ ...createEmptyInput(input.selectedHotbarSlot), aimWorldX: input.aimWorldX, aimWorldY: input.aimWorldY, ...(input.claimX === undefined ? {} : { claimX: input.claimX, claimY: input.claimY, claimEpoch: input.claimEpoch }), ...(input.suitColor ? { suitColor: input.suitColor } : {}), ...(input.visorColor ? { visorColor: input.visorColor } : {}) });

export function createEmptyInput(selectedHotbarSlot = 0): PlayerInputState {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 1,
    aimWorldY: 0.5,
    dashPressed: false,
    primaryHeld: false,
    primaryPressed: false,
    interactPressed: false,
    interactHeld: false,
    selectedHotbarSlot,
  };
}

export class PlayerState {
  public readonly id: string;
  public name: string;
  public color: string;
  public visorColor?: string;
  public connected = true;

  public x = 0.5;
  public y = 0.5;
  public layer = 0;
  /** 서버가 이 사람을 강제로 옮길 때마다 는다(부활·승강기·받아들이지 못한 위치). 참가자 화면은 이때만 서버 위치를 따른다. */
  public moveEpoch = 0;
  /** 자기 위치를 직접 보내는 참가자면, 마지막으로 받아들인 뒤 지난 시간(초). */
  public claimAge: number | null = null;
  /** 앞으로 받아들일 수 있는 이동 거리(칸). */
  public claimBudget: number = CLAIM_BUDGET.START;
  /** 보낸 위치가 벽과 겹쳐 받아들이지 못한 시간(초). */
  public claimBlocked = 0;

  public radius = 0.32;
  public moveSpeed: number = BALANCE.PLAYER_MOVE_SPEED;
  public dashSpeed: number = BALANCE.PLAYER_DASH_SPEED;
  public dashDuration: number = BALANCE.PLAYER_DASH_DURATION;
  public dashCooldown: number = BALANCE.PLAYER_DASH_COOLDOWN;
  public reach = 3.5;
  public swingInterval = 0.28;

  public hp: number = BALANCE.PLAYER_MAX_HP;
  public maxHp: number = BALANCE.PLAYER_MAX_HP;
  public oxygen: number = BALANCE.OXYGEN_MAX;
  public maxOxygen: number = BALANCE.OXYGEN_MAX;
  public inLowOxygenZone = false;
  public oxygenDamageTimer = 0;
  public lifeState: PlayerLifeState = 'alive';
  public downedTimer = 0;
  public respawnTimer = 0;
  public reviveProgress = 0;
  public invulnTimer = 0;
  /** 아슬아슬하게 피해 다음 공격이 세지는 남은 시간. 저장하지 않는다. */
  public perfectSeconds = 0;
  public hurtFlashTimer = 0;

  public dashTimer = 0;
  public dashCooldownTimer = 0;
  public dashDirX = 1;
  public dashDirY = 0;
  /** 돌진 베기로 뛰는 남은 시간과, 기술이 다시 될 때까지의 시간. 저장하지 않는다. */
  public rushTimer = 0;
  public slamCooldown = 0;
  public rushCooldown = 0;
  /** 막아내기: 막는 남은 초와 다시 쓰기까지. */
  public parryTimer = 0;
  public parryCooldown = 0;
  /** 회오리: 도는 남은 초와 다시 쓰기까지. 다음에 벨 때까지의 초와 무기를 닳게 했는지는 서버만 쓴다. */
  public whirlTimer = 0;
  public whirlCooldown = 0;
  public whirlNext = 0;
  public whirlWorn = false;
  /** 별 떨구기: 떠 있는 남은 초와 다시 쓰기까지. */
  public starTimer = 0;
  public starCooldown = 0;
  /** 길들인 동물을 타고 있는지. 저장하지 않는다. */
  public riding = false;
  /** 이번 돌진에서 벤 것과 마지막 자리. 참가자의 위치는 늦게 오므로 뛰는 시간보다 조금 더 본다. */
  public rush: { left: number; x: number; y: number; layer: number; hits: Set<number>; weapon: WeaponDefinition | null } | null = null;
  public aimAngleRad = 0;
  public swingCooldownTimer = 0;
  /** 설치에 쓴 클릭이 아직 눌려 있는 상태. 저장하지 않는다. */
  public primaryLocked = false;
  public attackCooldownTimer = 0;
  public activeHotbarSet: 0 | 1 = 0;
  public selectedHotbarIndex = 0;
  public isMoving = false;

  public satiety: number = SATIETY.START;
  public foodBuff: FoodBuff | null = null;
  public foodBuffTimer = 0;
  /** 먹는 중인 음식과 남은 시간. 저장하지 않는다. */
  public eatItem: ItemId = ItemId.None;
  public eatTimer = 0;
  /** 채집 중인 것. 저장하지 않는다. */
  public gather: GatherState | null = null;

  /** 지금 선 곳의 날씨와 버틴 초. 저장하지 않는다. */
  public climate: Climate | null = null;
  public exposure = 0;
  /** 이미 알려 준 날씨. */
  public readonly warned = new Set<Climate>();

  public openChestCoord: TileCoord | null = null;
  public openFurnaceCoord: TileCoord | null = null;
  public openCoreConsole = false;
  /** 마지막으로 맞은 뒤 지난 시간. 회복 수프가 본다. */
  public calmSeconds = 0;
  /** 수호자의 심장이 다시 뛸 때까지 남은 시간. */
  /** 착용한 탐험 도구. 가방에서 빠져 여기에 있다. */
  public tools: ItemId[] = [];
  /** 멘 배낭을 무엇으로 만들었는지. */
  public packForge: Forge | undefined;
  public recallCooldown = 0;
  public heartCooldown = 0;
  public openRocketConsole = false;
  public openAssemblerCoord: TileCoord | null = null;
  public openResearchCoord: TileCoord | null = null;

  public readonly inventory: Inventory;
  /** 협동에서 받은 팀원의 손에 든 물건. 팀원의 가방 내용은 보내지 않으므로 따로 받는다. */
  public sharedHeldItem: ItemId | null = null;
  /** 협동에서 받은 팀원의 옷차림. */
  public sharedOutfit: Outfit | null = null;
  public respawnCoord: TileCoord = { x: 0, y: 0, layer: 0 };

  constructor(
    id = 'player-1',
    name = '개척자 1',
    color: string = PLAYER_COLORS[0],
    giveCoreKit = true,
  ) {
    this.id = id;
    this.name = name;
    this.color = color;
    this.inventory = new Inventory(DEFAULT_INVENTORY_SLOTS, () => BAG.SLOTS + (this.tools.includes(ItemId.Backpack) ? BAG.PACK : 0));
    if (giveCoreKit) {
      this.inventory.addItem(ItemId.CoreKit, 1);
    }
  }

  /** Effective inventory slot index (0..19) matching active set + hotbar index. */
  public get selectedHotbarSlot(): number {
    return this.activeHotbarSet * HOTBAR_SLOT_COUNT + this.selectedHotbarIndex;
  }

  /** 지금 손에 든 물건. */
  public get heldItemId(): ItemId {
    if (this.sharedHeldItem !== null) return this.sharedHeldItem;
    const held = this.inventory.getSlot(this.selectedHotbarSlot);
    return held.count > 0 ? held.id : ItemId.None;
  }

  /** 지금 입은 옷과 멘 배낭. */
  public get outfit(): Outfit {
    return this.sharedOutfit ?? outfitOf(this.inventory.getSlotsSnapshot(), this.tools.includes(ItemId.Backpack), this.packForge, this.climate);
  }

  public set selectedHotbarSlot(slot: number) {
    if (slot >= 0 && slot < HOTBAR_SLOT_COUNT) {
      this.selectedHotbarIndex = slot;
    } else if (slot >= HOTBAR_SLOT_COUNT && slot < HOTBAR_SLOT_COUNT * HOTBAR_SET_COUNT) {
      this.activeHotbarSet = Math.floor(slot / HOTBAR_SLOT_COUNT) as 0 | 1;
      this.selectedHotbarIndex = slot % HOTBAR_SLOT_COUNT;
    }
  }

  public toggleHotbarSet(): void {
    this.activeHotbarSet = this.activeHotbarSet === 0 ? 1 : 0;
  }

  public get isDashing(): boolean {
    return this.dashTimer > 0;
  }

  public get isAlive(): boolean {
    return this.lifeState === 'alive';
  }

  public get currentTileCoord(): TileCoord {
    return {
      x: Math.floor(this.x),
      y: Math.floor(this.y),
      layer: this.layer,
    };
  }
}
