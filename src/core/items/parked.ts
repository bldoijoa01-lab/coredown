import { ItemId } from './itemTypes';


/** 끈 규칙에만 쓰이는 물건. 제작 목록과 안내서에서 뺀다. */
export function isParkedItem(id: ItemId): boolean {
  if ([ItemId.MinerItem, ItemId.GathererItem, ItemId.AmmoFactoryItem].includes(id)) return true;
  if ([ItemId.GeneratorItem, ItemId.BatteryItem, ItemId.SolarPanelItem, ItemId.GeothermalGeneratorItem, ItemId.PowerSwitchItem, ItemId.FuseItem].includes(id)) return true;
  if ((id === ItemId.OxygenTank || id === ItemId.OxygenGeneratorItem)) return true;
  // 건물 목록으로 짓는 규칙에서는 설치 아이템 제작과 안 쓰는 설비가 없다.
  if ([ItemId.WorkbenchItem, ItemId.CookTableItem, ItemId.AlloyFurnaceItem, ItemId.AssemblerItem, ItemId.ResearchStationItem,
    ItemId.RocketPadItem, ItemId.PowerSwitchItem, ItemId.ScannerModuleItem, ItemId.BarrierModuleItem, ItemId.RepairDroneModuleItem,
    ItemId.GrowTrayItem].includes(id)) return true;
  // 총·총알·던지는 무기·지뢰는 없앴다(듀랑고식 무기만). 옛 저장은 불러올 때 바꾼다.
  if ([ItemId.BoltRifle, ItemId.Shotgun, ItemId.PierceRifle, ItemId.BasicAmmo, ItemId.ShotgunAmmo, ItemId.FragGrenade, ItemId.Molotov, ItemId.ShockMine].includes(id)) return true;
  // 구리는 붉은 크리스탈로 바뀌었다. 옛 저장의 구리 주괴는 불러올 때 바꾼다.
  // 개인 장비가 3단계가 되며 크리스탈 검은 빠졌다. 가진 것은 그대로 쓴다.
  return id === ItemId.Bread || id === ItemId.CopperIngot || id === ItemId.CopperSword
    // 크리스탈 도구는 없앴다. 돌 도구 다음은 제작소의 철 도구다.
    || id === ItemId.CopperPickaxe || id === ItemId.CopperAxe || id === ItemId.CopperShovel || id === ItemId.CopperWrench;
}
