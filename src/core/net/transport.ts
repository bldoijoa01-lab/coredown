import { CraftResult } from '../items/craftingSystem';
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
  requestCloseChest(): void;
  tick(dt: number): void;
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
    this.sim.player.selectedHotbarSlot = slotIndex;
    this.latestInput.selectedHotbarSlot = slotIndex;
  }

  public requestCloseChest(): void {
    this.sim.closeChest();
  }

  public tick(dt: number): void {
    this.sim.tick(dt, this.latestInput);
    // Clear edge-triggered flags after each simulation tick.
    this.latestInput.dashPressed = false;
    this.latestInput.primaryPressed = false;
    this.latestInput.interactPressed = false;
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
