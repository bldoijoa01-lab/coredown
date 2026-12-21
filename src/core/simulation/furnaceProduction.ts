import { BALANCE } from '../config/balance';
import { ItemId } from '../items/itemTypes';
import type { FurnaceState } from './entities';

/** Advances only the furnace batch, without running any other simulation. */
export function advanceFurnace(f: FurnaceState, seconds: number): number {
  if (f.fuel <= 0 || f.inputCount <= 0 || f.inputOre === ItemId.None) {
    f.progress = 0;
    return 0;
  }
  const ingot = f.inputOre === ItemId.CopperOre ? ItemId.CopperIngot
    : f.inputOre === ItemId.IronOre ? ItemId.IronIngot
      : f.inputOre === ItemId.RareOre ? ItemId.RareIngot : ItemId.None;
  if (ingot === ItemId.None || (f.outputCount > 0 && f.outputIngot !== ingot)) return 0;
  const progress = f.progress + seconds;
  const made = Math.min(Math.floor(progress / BALANCE.FURNACE_SMELT_SECONDS), f.fuel, f.inputCount);
  f.progress = progress - made * BALANCE.FURNACE_SMELT_SECONDS;
  if (made <= 0) return 0;
  f.inputCount -= made;
  f.fuel -= made;
  f.outputIngot = ingot;
  f.outputCount += made;
  if (f.inputCount === 0) f.inputOre = ItemId.None;
  if (f.inputCount === 0 || f.fuel === 0) f.progress = 0;
  return made;
}
