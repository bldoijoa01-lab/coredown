import type { FocusKind } from '../simulation/focus';
import type { PetEntity } from '../simulation/pets';
import type { Climate } from '../simulation/climate';
import type { Outfit } from '../combat/outfit';
import { type PackedStock } from '../items/materialLevel';
import type { Carcass, GatherPick, GatherState } from '../simulation/gathering';
import type { ElevatorState } from '../simulation/underground';
import type { MinerState } from '../simulation/industry';
import type { RaidTypeId } from '../simulation/namedRaids';
import type { FoodBuff, PlanterState, PotState } from '../simulation/farming';
import type { MoveAmount } from '../items/inventory';
import type { SlotRef } from '../simulation/playerState';
import type { Difficulty } from '../config/balance';
import type { Forge, ItemId, ItemStack } from '../items/itemTypes';
import type { TechId } from '../items/researchCatalog';
import type {
  AssemblerState,
  CoreDamagedEvent,
  CoreModuleId,
  CoreProposalState,
  CoreState,
  DeathDropBag,
  EnemyDamagedEvent,
  EnemyEntity,
  EscapeRocketState,
  FurnaceState,
  GameStats,
  GeneratorState,
  GrenadeEntity,
  MineEntity,
  SporeCloud,
  NestEntity,
  PingEvent,
  ChatEvent,
  PlayerDamagedEvent,
  PlayerRevivedEvent,
  PowerAlertEvent,
  ProjectileEntity,
  RocketEvent,
  StructureRepairedEvent,
  TurretState,
  VictorySummary,
} from '../simulation/entities';
import type { NestModifierId } from '../simulation/nestCatalog';
import type { SignalSource } from '../simulation/threatSystem';
import type { RoomJournalEntry, RoomJournalWelcome } from './roomJournal';
import type { RoomBoardCommand, RoomBoardView } from './roomBoard';
import type { CrewAuth, CrewAvatar, CrewRoomView, OpenRoomView } from './crew';
import type { PowerSnapshot } from '../simulation/powerSystem';
import type {
  CorePulseEvent,
  ExplosionEvent,
  GamePhase,
  MeleeSwingEvent,
  RaidReport,
  ShotEvent,
  TileBrokenEvent,
  TileDamagedEvent,
  WaveWarningEvent,
} from '../simulation/gameSimulation';
import type { PlayerInputState, PlayerLifeState } from '../simulation/playerState';
import type { WorldSaveSnapshot } from '../persistence/worldSave';
import type { NightState } from '../simulation/nightRaids';
import type { TileCoord } from '../world/coords';
import type { TileDelta } from '../world/types';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    code += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return code;
}

export type PlayerAction =
  | { type: 'craft'; recipeId: string }
  | { type: 'assemble'; weapon: string; mats: readonly ItemId[]; lvs: readonly number[]; name?: string; extra?: Forge['extra'] }
  | { type: 'process'; process: string; from: ItemId; lv: number; times: number }
  | { type: 'repair_weapon'; slot: number }
  | { type: 'modify'; slot: number; mod: string; lv: number }
  | { type: 'choose_job'; job: string }
  | { type: 'ship_base'; choice: 'here' | 'carry' }
  | { type: 'focus'; kind: FocusKind; slot: number }
  | { type: 'book'; act: string; id: string }
  | { type: 'ability'; act: string; id?: string }
  | { type: 'skip_lesson' }
  | { type: 'enter_training' }
  | { type: 'transfer_to_chest'; playerSlotIndex: number }
  | { type: 'transfer_to_player'; chestSlotIndex: number }
  | { type: 'sort_bag' }
  | { type: 'swap_slots'; indexA: number; indexB: number }
  | { type: 'move_slot'; from: SlotRef; to: SlotRef; amount: MoveAmount }
  | { type: 'select_hotbar'; slotIndex: number }
  | { type: 'toggle_hotbar_set' }
  | { type: 'skip_bleedout' }
  | { type: 'trigger_wave_soon' }
  | { type: 'practice_raid' }
  | { type: 'recover_game_over' }
  | { type: 'load_furnace_fuel'; woodCount: number; coal?: boolean }
  | { type: 'load_furnace_ore'; oreId: ItemId; count: number }
  | { type: 'collect_furnace_output' }
  | { type: 'close_chest' }
  | { type: 'close_modals' }
  | { type: 'approve_core_proposal' }
  | { type: 'reject_core_proposal' }
  | { type: 'ping'; x: number; y: number; kind?: 'help' }
  | { type: 'chat'; text: string }
  | { type: 'upgrade_core' }
  | { type: 'order_building'; buildingId: string; count: number }
  | { type: 'cancel_order'; buildingId: string }
  | { type: 'pick_gather'; itemId: ItemId; how?: GatherPick }
  | { type: 'build'; buildingId: string; x: number; y: number }
  | { type: 'deposit_stock' }
  | { type: 'withdraw_stock'; itemId: ItemId; count: number; lv?: number }
  | { type: 'call_great_raid' }
  | { type: 'travel_outpost'; to: number | null }
  | { type: 'take_off'; index: number }
  | { type: 'recall' }
  | { type: 'trade'; event: number; index: number }
  | { type: 'manage_outpost'; x: number; y: number; op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade' }
  | { type: 'pick_research'; id: string | null }
  | { type: 'upgrade_building'; x: number; y: number }
  | { type: 'tune_building'; x: number; y: number }
  | { type: 'specialize_turret'; x: number; y: number; special: string }
  | { type: 'ride' }
  | { type: 'fortify_core' }
  | { type: 'deposit_ammo'; x: number; y: number }
  | { type: 'vote_card'; index: number }
  | { type: 'reroll_cards' }
  | { type: 'install_core_module'; moduleId: CoreModuleId }
  | { type: 'uninstall_core_module'; moduleId: CoreModuleId }
  | { type: 'activate_emergency_shield' }
  | { type: 'advance_rocket_stage' }
  | { type: 'start_rocket_charging' }
  | { type: 'start_rocket_launch' }
  | { type: 'toggle_board_rocket' }
  | { type: 'set_assembler_recipe'; recipeId: string | null }
  | { type: 'collect_assembler_output' }
  | { type: 'unlock_tech'; techId: TechId };

export type SimEventPacket =
  | { type: 'toast'; message: string; targetPlayerId?: string }
  | { type: 'tile_damaged'; event: TileDamagedEvent }
  | { type: 'tile_broken'; event: TileBrokenEvent }
  | { type: 'melee_swing'; event: MeleeSwingEvent }
  | { type: 'shot'; event: ShotEvent }
  | { type: 'explosion'; event: ExplosionEvent }
  | { type: 'core_pulse'; event: CorePulseEvent }
  | { type: 'wave_warning'; event: WaveWarningEvent }
  | { type: 'enemy_damaged'; event: EnemyDamagedEvent }
  | { type: 'player_damaged'; event: PlayerDamagedEvent }
  | { type: 'structure_repaired'; event: StructureRepairedEvent }
  | { type: 'player_revived'; event: PlayerRevivedEvent }
  | { type: 'ping'; event: PingEvent }
  | { type: 'chat'; event: ChatEvent }
  | { type: 'wave_cleared'; waveNumber: number }
  | { type: 'power_event'; event: PowerAlertEvent }
  | { type: 'rocket_event'; event: RocketEvent }
  | { type: 'core_damaged'; event: CoreDamagedEvent };

export interface SerializedPlayerLiveState {
  readonly visorColor?: string;
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly connected: boolean;
  readonly x: number;
  readonly y: number;
  readonly moveEpoch?: number;
  readonly layer: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly oxygen?: number;
  readonly satiety?: number;
  readonly foodBuff?: FoodBuff | null;
  readonly tools?: readonly ItemId[];
  readonly packForge?: Forge;
  readonly recallCooldown?: number;
  readonly foodBuffTimer?: number;
  readonly climate?: Climate;
  readonly exposure?: number;
  readonly eatTimer?: number;
  readonly gather?: GatherState | null;
  readonly maxOxygen?: number;
  readonly inLowOxygenZone?: boolean;
  readonly lifeState: PlayerLifeState;
  readonly downedTimer: number;
  readonly respawnTimer: number;
  readonly reviveProgress: number;
  readonly invulnTimer: number;
  readonly hurtFlashTimer: number;
  readonly dashTimer: number;
  readonly dashCooldownTimer: number;
  readonly rushTimer?: number;
  readonly slamCooldown?: number;
  readonly rushCooldown?: number;
  readonly parryTimer?: number;
  readonly parryCooldown?: number;
  readonly whirlTimer?: number;
  readonly whirlCooldown?: number;
  readonly starTimer?: number;
  readonly starCooldown?: number;
  readonly riding?: boolean;
  readonly aimAngleRad: number;
  readonly activeHotbarSet: 0 | 1;
  readonly selectedHotbarIndex: number;
  readonly isMoving: boolean;
  readonly respawnCoord: TileCoord;
  readonly openChestCoord: TileCoord | null;
  readonly openFurnaceCoord: TileCoord | null;
  readonly openCoreConsole?: boolean;
  readonly openRocketConsole?: boolean;
  readonly openAssemblerCoord?: TileCoord | null;
  readonly openResearchCoord?: TileCoord | null;
  /** 빈칸은 null. 가방이 커서 빈칸까지 적으면 매번 보내는 양이 는다. */
  readonly inventorySlots?: readonly (ItemStack | null)[];
  /** 팀원에게만: 손에 든 물건과 휘두르는 시간. */
  readonly heldItem?: ItemId;
  readonly outfit?: Outfit;
  readonly swingTimer?: number;
  readonly attackTimer?: number;
}

export interface ThreatPacket {
  readonly signalCircles?: ReadonlyArray<{ x: number; y: number; layer: number; radius: number }>;
  readonly signalSources?: readonly SignalSource[];
  readonly isActive: boolean;
  readonly threatLevel: number;
  readonly elapsedActiveTime: number;
  readonly timeUntilNextWave: number;
  readonly waveNumber: number;
  readonly activityScore: number;
  readonly playerCount: number;
  readonly difficulty: Difficulty;
  readonly isWarningActive: boolean;
  readonly upcomingDirectionRad: number;
  readonly upcomingDirectionLabel: string;
  readonly upcomingEnemyCount: number;
  readonly upcomingNestId?: number | null;
  readonly upcomingNestModifiers?: readonly NestModifierId[];
  readonly upcomingRaid?: RaidTypeId | null;
  readonly warningSeconds?: number;
}

export interface StatePacket {
  readonly latestRaidReport?: RaidReport | null;
  readonly guideFlags?: readonly string[];
  readonly tick: number;
  readonly phase: GamePhase;
  readonly hardcore: boolean;
  readonly coreCoord: TileCoord | null;
  readonly coreState: CoreState | null;
  readonly coreBuildRadius?: number;
  readonly coreProposal: CoreProposalState | null;
  readonly rocketState?: EscapeRocketState | null;
  readonly victorySummary?: VictorySummary | null;
  readonly threat: ThreatPacket;
  readonly stats: GameStats;
  readonly players: readonly SerializedPlayerLiveState[];
  readonly enemies: readonly EnemyEntity[];
  readonly nests?: readonly NestEntity[];
  readonly projectiles: readonly ProjectileEntity[];
  readonly grenades: readonly GrenadeEntity[];
  readonly mines?: readonly MineEntity[];
  readonly pets?: readonly PetEntity[];
  readonly sporeClouds?: readonly SporeCloud[];
  readonly dropBags: readonly DeathDropBag[];
  readonly carcasses?: readonly Carcass[];
  readonly furnaces: readonly FurnaceState[];
  readonly planters?: readonly PlanterState[];
  readonly pots?: readonly PotState[];
  readonly miners?: readonly MinerState[];
  readonly elevator?: ElevatorState | null;
  readonly elevatorContributions?: readonly (readonly [ItemId, number])[];
  readonly assemblers?: readonly AssemblerState[];
  readonly researchStations?: readonly TileCoord[];
  readonly electricLamps?: readonly TileCoord[];
  readonly vibrationSensors?: readonly TileCoord[];
  readonly decoyBeacons?: readonly TileCoord[];
  readonly unlockedTechs?: readonly TechId[];
  readonly stock?: PackedStock;
  readonly turrets: readonly TurretState[];
  readonly generators: readonly GeneratorState[];
  readonly solarPanels?: readonly TileCoord[];
  readonly oxygenGenerators?: readonly TileCoord[];
  readonly geothermalGenerators?: readonly TileCoord[];
  readonly timeOfDay: number;
  readonly day?: number;
  readonly nights?: NightState | null;
  /** 방의 실제 시각(ms). 연구의 남은 시간을 맞춘다. */
  readonly clock?: number;
  readonly captainId?: string | null;
  readonly power: PowerSnapshot;
  readonly openChestSlots?: readonly ItemStack[] | null;
  readonly openChestCoord?: TileCoord | null;
}

export type ClientToHostMessage =
  | { type: 'join'; playerId: string; playerName: string }
  | { type: 'input'; input: PlayerInputState }
  | { type: 'board_command'; command: RoomBoardCommand }
  | { type: 'action'; action: PlayerAction };

export type HostToClientMessage =
  | { type: 'welcome'; roomCode: string; playerId: string; snapshot: WorldSaveSnapshot; serverTick: number; journal?: RoomJournalWelcome; board?: RoomBoardView; crew?: { landing: boolean } }
  | { type: 'crew_rooms'; rooms: readonly CrewRoomView[]; open?: readonly OpenRoomView[] }
  | { type: 'crew_room'; room: CrewRoomView }
  | { type: 'crew_pos'; name: string; avatar: CrewAvatar }
  | { type: 'room_journal'; entry: RoomJournalEntry }
  | { type: 'room_board'; board: RoomBoardView }
  | { type: 'board_result'; error?: string }
  | { type: 'state'; packet: StatePacket }
  | { type: 'tile_deltas'; deltas: readonly TileDelta[] }
  | { type: 'explored_cells'; cells: readonly string[] }
  | { type: 'event'; event: SimEventPacket }
  | { type: 'error'; message: string };

export type SignalMessage =
  | {
      type: 'ws_create';
      playerKey?: string;
      playerId: string;
      playerName: string;
      worldName?: string;
      seed?: number;
      difficulty?: Difficulty;
      hardcore?: boolean;
      initialSnapshot?: WorldSaveSnapshot;
      /** 바로 시작하지 않고, 방 코드로 모일 대기실을 연다. */
      lobby?: boolean;
    }
  | { type: 'crew_list'; auth: CrewAuth }
  | { type: 'crew_create'; auth: CrewAuth; worldName?: string; difficulty?: Difficulty; hardcore?: boolean }
  | { type: 'crew_edit'; auth: CrewAuth; roomCode: string; op: 'invite' | 'remove'; friend: string }
  | { type: 'crew_enter'; auth: CrewAuth; roomCode: string }
  | { type: 'crew_start' }
  | { type: 'crew_move'; avatar: CrewAvatar }
  | { type: 'crew_ping' }
  | { type: 'ws_join'; roomCode: string; playerId: string; playerName: string; playerKey?: string }
  | { type: 'signal_host'; roomCode: string; playerId: string }
  | { type: 'signal_hosted'; roomCode: string }
  | { type: 'signal_join'; roomCode: string; peerId: string; peerName: string }
  | { type: 'signal_offer'; roomCode: string; fromId: string; toId: string; sdp: unknown }
  | { type: 'signal_answer'; roomCode: string; fromId: string; toId: string; sdp: unknown }
  | { type: 'signal_ice'; roomCode: string; fromId: string; toId: string; candidate: unknown }
  | { type: 'signal_peer_left'; roomCode: string; peerId: string }
  | { type: 'signal_error'; message: string };
