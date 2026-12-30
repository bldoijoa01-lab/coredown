import type { FocusKind } from '../simulation/focus';
import type { AbilityId } from '../simulation/abilities';
import type { ResearchId } from '../simulation/research';
import type { MoveAmount } from '../items/inventory';
import type { SlotRef } from '../simulation/playerState';
import { CraftResult } from '../items/craftingSystem';
import type { Forge, ItemId } from '../items/itemTypes';
import type { GatherPick } from '../simulation/gathering';
import type { TechId } from '../items/researchCatalog';
import { deserializeSimulation, type WorldSaveSnapshot } from '../persistence/worldSave';
import { GameSimulation, type GameSimulationOptions } from '../simulation/gameSimulation';
import type { CoreModuleId } from '../simulation/entities';
import { createEmptyInput, type PlayerInputState } from '../simulation/playerState';

export type TransportMode = 'local' | 'webrtc' | 'websocket';
export type ConnectionState = 'connected' | 'connecting' | 'disconnected';

export interface IGameTransport {
  readonly mode: TransportMode;
  readonly roomCode: string | null;
  readonly localPlayerId: string;
  readonly connectionState: ConnectionState;
  getPlayerCount(): number;
  sendInput(input: PlayerInputState): void;
  requestCraft(recipeId: string): CraftResult;
  requestAssemble(type: string, mats: readonly ItemId[], lvs: readonly number[], name?: string, extra?: Forge['extra']): void;
  requestChooseJob(job: string): void;
  /** 함선에 기지를 켜거나 코어를 꺼낸다. */
  requestShipBase(choice: 'here' | 'carry'): void;
  /** 코어 특화를 고르거나(빈 칸) 바꾼다. */
  requestFocus(kind: FocusKind, slot: number): void;
  requestBook(act: 'learn' | 'forget', id: string): void;
  requestAbility(act: 'add' | 'reset', id?: AbilityId): void;
  requestSkipLesson(): void;
  /** 처음 온 사람이 구조선에 탄다. */
  requestTraining(): void;
  requestProcess(process: string, from: ItemId, lv: number, times: number): void;
  requestRepairWeapon(slot: number): void;
  requestModify(slot: number, mod: string, lv: number): void;
  requestTransferToChest(playerSlotIndex: number): number;
  requestTransferToPlayer(chestSlotIndex: number): number;
  requestSwapSlots(indexA: number, indexB: number): void;
  requestSortBag(): void;
  requestMoveSlot(from: SlotRef, to: SlotRef, amount: MoveAmount): void;
  requestSelectHotbar(slotIndex: number): void;
  requestToggleHotbarSet(): void;
  requestSkipBleedout(): void;
  requestTriggerWaveSoon(): void;
  requestPracticeRaid(): void;
  requestRecoverFromGameOver(): void;
  requestLoadFurnaceFuel(count?: number, coal?: boolean): boolean;
  requestLoadFurnaceOre(oreId: ItemId, count?: number): boolean;
  requestCollectFurnaceOutput(): number;
  requestCloseChest(): void;
  requestCloseModals(): void;
  requestApproveCoreProposal(): void;
  requestRejectCoreProposal(): void;
  requestPing(x: number, y: number, kind?: 'help'): void;
  requestChat(text: string): void;
  requestUpgradeCore(): void;
  requestOrderBuilding(buildingId: string, count: number): void;
  requestCancelOrder(buildingId: string): void;
  requestPickGather(itemId: ItemId, how?: GatherPick): void;
  requestBuild(buildingId: string, x: number, y: number): void;
  requestDepositStock(): void;
  requestWithdrawStock(itemId: ItemId, count: number, lv?: number): void;
  requestCallGreatRaid(): void;
  requestTravelOutpost(to: number | null): void;
  requestTakeOff(index: number): void;
  requestRecall(): void;
  requestTrade(event: number, index: number): void;
  requestManageOutpost(x: number, y: number, op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade'): void;
  requestPickResearch(id: ResearchId | null): void;
  requestUpgradeBuilding(x: number, y: number): void;
  /** 함정·포탑 손보기(건설 10·25). */
  requestTuneBuilding(x: number, y: number): void;
  /** 포탑 특화를 고른다. */
  requestSpecialize(x: number, y: number, special: string): void;
  /** 길들인 동물에 타거나 내린다. */
  requestRide(): void;
  /** 코어 강화(건설 30). */
  requestFortifyCore(): void;
  requestDepositAmmo(x: number, y: number): void;
  requestVoteCard(index: number): void;
  requestRerollCards(): void;
  requestInstallCoreModule(moduleId: CoreModuleId): void;
  requestUninstallCoreModule(moduleId: CoreModuleId): void;
  requestActivateEmergencyShield(): void;
  requestAdvanceRocketStage(): void;
  requestStartRocketCharging(): void;
  requestStartRocketLaunch(): void;
  requestToggleBoardRocket(): void;
  requestSetAssemblerRecipe(recipeId: string | null): void;
  requestCollectAssemblerOutput(): number;
  requestUnlockTech(techId: TechId): void;
  tick(dt: number, isNight?: boolean): void;
  getSimulation(): GameSimulation;
  resetSeed(seed: number, options?: GameSimulationOptions): GameSimulation;
  loadSnapshot(snapshot: WorldSaveSnapshot): GameSimulation;
  dispose(): void;
}

export class LocalTransport implements IGameTransport {
  public readonly mode: TransportMode = 'local';
  public readonly roomCode: string | null = null;
  public readonly connectionState: ConnectionState = 'connected';
  private sim: GameSimulation;
  private latestInput: PlayerInputState = createEmptyInput(0);

  constructor(seed: number, worldRadius = 256, options: GameSimulationOptions = {}) {
    this.sim = new GameSimulation(seed, worldRadius, options);
  }

  public get localPlayerId(): string {
    return this.sim.localPlayerId;
  }

  public getPlayerCount(): number {
    return this.sim.getConnectedPlayers().length;
  }

  public sendInput(input: PlayerInputState): void {
    this.latestInput = { ...input };
  }

  public requestAssemble(type: string, mats: readonly ItemId[], lvs: readonly number[], name?: string, extra?: Forge['extra']): void {
    this.sim.tryAssemble(type, mats, lvs, undefined, name, extra);
  }
  public requestTraining(): void {
    this.sim.enterTraining();
  }
  public requestSkipLesson(): void {
    this.sim.skipLesson();
  }
  public requestAbility(act: 'add' | 'reset', id?: AbilityId): void {
    this.sim.tryAbility(act, id);
  }

  public requestBook(act: 'learn' | 'forget', id: string): void {
    this.sim.tryBook(act, id);
  }
  public requestFocus(kind: FocusKind, slot: number): void {
    this.sim.tryFocus(kind, slot);
  }
  public requestShipBase(choice: 'here' | 'carry'): void {
    this.sim.tryShipBase(choice);
  }
  public requestChooseJob(job: string): void {
    this.sim.tryChooseJob(job);
  }
  public requestProcess(process: string, from: ItemId, lv: number, times: number): void {
    this.sim.tryProcess(process, from, lv, times);
  }
  public requestRepairWeapon(slot: number): void {
    this.sim.tryRepairWeapon(slot);
  }
  public requestModify(slot: number, mod: string, lv: number): void {
    this.sim.tryModify(slot, mod, lv);
  }

  public requestCraft(recipeId: string): CraftResult {
    return this.sim.tryCraft(recipeId);
  }

  public requestTransferToChest(playerSlotIndex: number): number {
    return this.sim.tryTransferPlayerToChest(playerSlotIndex);
  }

  public requestTransferToPlayer(chestSlotIndex: number): number {
    return this.sim.tryTransferChestToPlayer(chestSlotIndex);
  }

  public requestMoveSlot(from: SlotRef, to: SlotRef, amount: MoveAmount): void {
    this.sim.tryMoveSlot(from, to, amount);
  }

  public requestSortBag(): void {
    this.sim.player.inventory.sortBag();
  }
  public requestSwapSlots(indexA: number, indexB: number): void {
    this.sim.player.inventory.swapSlots(indexA, indexB);
  }

  public requestSelectHotbar(slotIndex: number): void {
    this.sim.player.selectedHotbarIndex = slotIndex;
    this.latestInput.selectedHotbarSlot = slotIndex;
  }

  public requestToggleHotbarSet(): void {
    this.sim.player.toggleHotbarSet();
  }

  public requestSkipBleedout(): void {
    this.sim.skipBleedout();
  }

  public requestTriggerWaveSoon(): void {
    this.sim.threat.triggerWaveSoon(3);
  }

  public requestPracticeRaid(): void {
    this.sim.startPracticeRaid();
  }

  public requestRecoverFromGameOver(): void {
    this.sim.recoverFromGameOver();
  }

  public requestLoadFurnaceFuel(count = 1, coal = false): boolean {
    return this.sim.tryLoadFurnaceFuel(count, undefined, coal);
  }

  public requestLoadFurnaceOre(oreId: ItemId, count = 1): boolean {
    return this.sim.tryLoadFurnaceOre(oreId, count);
  }

  public requestCollectFurnaceOutput(): number {
    return this.sim.tryCollectFurnaceOutput();
  }

  public requestCloseChest(): void {
    this.sim.closeChest();
  }

  public requestCloseModals(): void {
    this.sim.closeModals();
  }

  public requestApproveCoreProposal(): void {
    this.sim.approveCoreProposal();
  }

  public requestRejectCoreProposal(): void {
    this.sim.rejectCoreProposal();
  }

  public requestChat(text: string): void {
    this.sim.sendChat(text);
  }

  public requestPing(x: number, y: number, kind?: 'help'): void {
    this.sim.emitPing(x, y, undefined, kind);
  }

  public requestVoteCard(index: number): void {
    this.sim.voteCard(index);
  }

  public requestRerollCards(): void {
    this.sim.rerollCards();
  }

  public requestOrderBuilding(buildingId: string, count: number): void {
    this.sim.orderBuilding(buildingId, count);
  }

  public requestCancelOrder(buildingId: string): void {
    this.sim.cancelOrder(buildingId);
  }

  public requestPickGather(itemId: ItemId, how?: GatherPick): void {
    this.sim.pickGather(itemId, undefined, how);
  }

  public requestUpgradeCore(): void {
    this.sim.tryUpgradeCore();
  }

  public requestBuild(buildingId: string, x: number, y: number): void {
    this.sim.tryBuild(buildingId, x, y);
  }

  public requestTuneBuilding(x: number, y: number): void {
    this.sim.tryTune(x, y);
  }

  public requestSpecialize(x: number, y: number, special: string): void {
    this.sim.trySpecialize(x, y, special);
  }

  public requestRide(): void {
    this.sim.tryRide();
  }

  public requestFortifyCore(): void {
    this.sim.tryFortifyCore();
  }

  public requestUpgradeBuilding(x: number, y: number): void {
    this.sim.upgradeBuilding(x, y);
  }

  public requestDepositAmmo(x: number, y: number): void {
    this.sim.depositAmmo(x, y);
  }

  public requestPickResearch(id: ResearchId | null): void {
    this.sim.pickResearch(id);
  }

  public requestTrade(event: number, index: number): void {
    this.sim.trade(event, index);
  }

  public requestTakeOff(index: number): void {
    this.sim.takeOffTool(index);
  }

  public requestRecall(): void {
    this.sim.recallBase();
  }

  public requestTravelOutpost(to: number | null): void {
    this.sim.travelOutpost(to);
  }

  public requestManageOutpost(x: number, y: number, op: 'mine' | 'fort' | 'link' | 'collect' | 'upgrade'): void {
    this.sim.manageOutpost(x, y, op);
  }

  public requestCallGreatRaid(): void {
    this.sim.callGreatRaid();
  }

  public requestDepositStock(): void {
    this.sim.depositStock();
  }

  public requestWithdrawStock(itemId: ItemId, count: number, lv?: number): void {
    this.sim.withdrawStock(itemId, count, undefined, lv);
  }

  public requestInstallCoreModule(moduleId: CoreModuleId): void {
    this.sim.tryInstallCoreModule(moduleId);
  }

  public requestUninstallCoreModule(moduleId: CoreModuleId): void {
    this.sim.tryUninstallCoreModule(moduleId);
  }

  public requestActivateEmergencyShield(): void {
    this.sim.tryActivateEmergencyShield();
  }

  public requestAdvanceRocketStage(): void {
    this.sim.tryAdvanceRocketStage();
  }

  public requestStartRocketCharging(): void {
    this.sim.tryStartRocketCharging();
  }

  public requestStartRocketLaunch(): void {
    this.sim.tryStartRocketLaunch();
  }

  public requestToggleBoardRocket(): void {
    this.sim.tryToggleBoardRocket();
  }

  public requestSetAssemblerRecipe(recipeId: string | null): void {
    this.sim.trySetAssemblerRecipe(recipeId);
  }

  public requestCollectAssemblerOutput(): number {
    return this.sim.tryCollectAssemblerOutput();
  }

  public requestUnlockTech(techId: TechId): void {
    this.sim.tryUnlockTech(techId);
  }

  public tick(dt: number, isNight = false): void {
    this.sim.tick(dt, this.latestInput, isNight);
    this.latestInput.dashPressed = false;
    delete this.latestInput.skillPressed;
    this.latestInput.primaryPressed = false;
    this.latestInput.interactPressed = false;
    this.latestInput.toggleHotbarSetPressed = false;
    this.latestInput.skipBleedoutPressed = false;
  }

  public getSimulation(): GameSimulation {
    return this.sim;
  }

  public resetSeed(
    seed: number,
    options?: GameSimulationOptions,
  ): GameSimulation {
    this.sim = new GameSimulation(seed, this.sim.world.worldRadius, {
      worldLayout: options?.worldLayout,
      difficulty: options?.difficulty ?? this.sim.difficulty,
      hardcore: options?.hardcore ?? this.sim.hardcore,
      localPlayerId: options?.localPlayerId ?? this.sim.localPlayerId,
      localPlayerName: options?.localPlayerName ?? this.sim.player.name,
    });
    this.latestInput.selectedHotbarSlot = 0;
    return this.sim;
  }

  public loadSnapshot(snapshot: WorldSaveSnapshot): GameSimulation {
    this.sim = deserializeSimulation(snapshot, this.sim.localPlayerId, this.sim.player.name);
    this.latestInput.selectedHotbarSlot = this.sim.player.selectedHotbarIndex;
    return this.sim;
  }

  public dispose(): void {
    // Nothing to clean up in local mode.
  }
}
