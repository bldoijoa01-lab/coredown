import { FEATURES } from '../config/features';
import { ItemId } from './itemTypes';

/** 끈 규칙에만 쓰이는 물건. 제작 목록과 안내서에서 뺀다. */
export function isParkedItem(id: ItemId): boolean {
  if (!FEATURES.power && [ItemId.GeneratorItem, ItemId.BatteryItem, ItemId.SolarPanelItem, ItemId.GeothermalGeneratorItem, ItemId.PowerSwitchItem, ItemId.FuseItem].includes(id)) return true;
  if (!FEATURES.oxygen && (id === ItemId.OxygenTank || id === ItemId.OxygenGeneratorItem)) return true;
  return !FEATURES.hunger && id === ItemId.Bread;
}
