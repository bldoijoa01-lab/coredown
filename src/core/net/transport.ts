import { CraftResult } from '../items/craftingSystem';
import type { ItemId } from '../items/itemTypes';
import { GameSimulation } from '../simulation/gameSimulation';
import type { PlayerInputState } from '../simulation/playerState';

export type TransportMode = 'local' | 'webrtc' | 'websocket';

export interface IGameTransport {
  readonly mode: TransportMode;
  sendInput(input: PlayerInputState): void;
  requestCraft(recipeId: string): CraftResult;
  requestTransferToChest(playerSlotIndex: number): number;
  requestTransferToPlayer(chestSlotIndex: number): number;
  requestSwapSlots(indexA: number, indexB: number): void;
  requestSelectHotbar(slotIndex: number): void;
  requestToggleHotbarSet(): void;
  requestSkipBleedout(): void;
  requestTriggerWaveSoon(): void;
  requestRecoverFromGameOver(): void;
  requestLoadFurnaceFuel(woodCount?: number): boolean;
  requestLoadFurnaceOre(oreId: ItemId, count?: number): boolean;
  requestCollectFurnaceOutput(): number;
  requestCloseChest(): void;
  requestCloseModals(): void;
  tick(dt: number, isNight?: boolean): void;
  getSimulation(): GameSimulation;
  resetSeed(seed: number): GameSimulation;
}

export class LocalTransport implements IGameTransport {
  public readonly mode: TransportMode = 'local';
  private sim: GameSimulation;
  private latestInput: PlayerInputState = {
    moveX: 0,
    moveY: 0,
    aimWorldX: 1,
    aimWorldY: 0.5,
    dashPressed: false,
    primaryHeld: false,
    primaryPressed: false,
    interactPressed: false,
    selectedHotbarSlot: 0,
  };

  constructor(seed: number, worldRadius = 256) {
    this.sim = new GameSimulation(seed, worldRadius);
  }

  public sendInput(input: PlayerInputState): void {
    this.latestInput = { ...input };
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

  public requestRecoverFromGameOver(): void {
    this.sim.recoverFromGameOver();
  }

  public requestLoadFurnaceFuel(woodCount = 1): boolean {
    return this.sim.tryLoadFurnaceFuel(woodCount);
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

  public tick(dt: number, isNight = false): void {
    this.sim.tick(dt, this.latestInput, isNight);
    this.latestInput.dashPressed = false;
    this.latestInput.primaryPressed = false;
    this.latestInput.interactPressed = false;
    this.latestInput.toggleHotbarSetPressed = false;
    this.latestInput.skipBleedoutPressed = false;
  }

  public getSimulation(): GameSimulation {
    return this.sim;
  }

  public resetSeed(seed: number): GameSimulation {
    this.sim = new GameSimulation(seed, this.sim.world.worldRadius);
    this.latestInput.selectedHotbarSlot = 0;
    return this.sim;
  }
}
