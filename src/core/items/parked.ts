import { FEATURES } from '../config/features';
import { ItemId } from './itemTypes';


/** 끈 규칙에만 쓰이는 물건. 제작 목록과 안내서에서 뺀다. */
export function isParkedItem(id: ItemId): boolean {
  if (!FEATURES.power && [ItemId.GeneratorItem, ItemId.BatteryItem, ItemId.SolarPanelItem, ItemId.GeothermalGeneratorItem, ItemId.PowerSwitchItem, ItemId.FuseItem].includes(id)) return true;
  if (!FEATURES.oxygen && (id === ItemId.OxygenTank || id === ItemId.OxygenGeneratorItem)) return true;
  // 건물 목록으로 짓는 규칙에서는 설치 아이템 제작과 안 쓰는 설비가 없다.
  if (FEATURES.teamBuild && [ItemId.WorkbenchItem, ItemId.CookTableItem, ItemId.AlloyFurnaceItem, ItemId.AssemblerItem, ItemId.ResearchStationItem,
    ItemId.RocketPadItem, ItemId.PowerSwitchItem, ItemId.ScannerModuleItem, ItemId.BarrierModuleItem, ItemId.RepairDroneModuleItem,
    ItemId.GrowTrayItem].includes(id)) return true;
  return !FEATURES.hunger && id === ItemId.Bread;
}
