import { FEATURES } from '../../core/config/features';
import { BALANCE, ItemId, getItemDefinition } from '../../core';
import { TRAY_WATTS } from '../../core/simulation/farming';
import { MINER_WATTS } from '../../core/simulation/industry';

/** 재료마다 가장 먼저 알려 줄 쓰임. 제작법과 어긋나면 테스트가 알려 준다. */
export const BEST_USES: Partial<Record<ItemId, readonly (ItemId | string)[]>> = {
  [ItemId.CopperIngot]: [ItemId.TurretItem, ItemId.GeneratorItem, ItemId.SolarPanelItem],
  [ItemId.IronIngot]: ['코어 Lv2', ItemId.SolarPanelItem, ItemId.IronPickaxe],
  [ItemId.MechanicalPart]: [ItemId.Shotgun, ItemId.ElectricFenceItem, ItemId.MinerItem],
  [ItemId.NestCrystal]: ['코어 Lv2', '코어 Lv3', ItemId.BarrierModuleItem],
  [ItemId.RareIngot]: ['코어 Lv3', ItemId.GeothermalGeneratorItem],
  [ItemId.GlowWood]: [ItemId.ElectricLampItem, ItemId.DecoyBeaconItem],
  [ItemId.Bronze]: [ItemId.MinerItem, ItemId.BronzePickaxe],
  [ItemId.SteelPlate]: [ItemId.MinerHelmet],
  [ItemId.Glass]: [ItemId.MinerHelmet, ItemId.GlassWallItem],
  [ItemId.TinOre]: [ItemId.Bronze],
  [ItemId.Coal]: ['용광로 연료', ItemId.Bronze, ItemId.SteelPlate],
  [ItemId.Quartz]: [ItemId.Glass],
  [ItemId.CopperOre]: ['용광로에서 구리 주괴'],
  [ItemId.IronOre]: ['용광로에서 철 주괴'],
  [ItemId.RareOre]: ['용광로에서 희귀 주괴'],
};

/** "포탑 · 발전기 · 코어 Lv2" 꼴. 알려 줄 게 없는 물건은 빈 문자열. */
export const materialUse = (id: ItemId): string =>
  (BEST_USES[id] ?? []).map((use) => (typeof use === 'string' ? use : getItemDefinition(use).displayName.replace(/\s*\(.*\)$/, ''))).join(' · ');

/** 처음 손에 넣으면 쓰임을 팁으로 알려 줄 귀한 재료. 앞에 있을수록 먼저 알린다. */
export const TIP_MATERIALS: readonly ItemId[] = [
  ItemId.RareIngot, ItemId.NestCrystal, ItemId.MechanicalPart, ItemId.IronIngot, ItemId.CopperIngot,
  ItemId.Bronze, ItemId.SteelPlate, ItemId.GlowWood, ItemId.Coal, ItemId.TinOre, ItemId.Quartz,
];

/** 놓으면 전기를 쓰는 설비와 쓰는 양. */
export const POWER_USE: Partial<Record<ItemId, number>> = !FEATURES.power ? {} : {
  [ItemId.TurretItem]: BALANCE.POWER_TURRET_WATTS,
  [ItemId.ElectricFenceItem]: BALANCE.POWER_FENCE_WATTS,
  [ItemId.DischargeCoilItem]: BALANCE.POWER_COIL_WATTS,
  [ItemId.AssemblerItem]: BALANCE.POWER_ASSEMBLER_WATTS,
  [ItemId.ResearchStationItem]: BALANCE.POWER_RESEARCH_STATION_WATTS,
  [ItemId.OxygenGeneratorItem]: BALANCE.POWER_OXYGEN_GENERATOR_WATTS,
  [ItemId.ElectricLampItem]: BALANCE.POWER_ELECTRIC_LAMP_WATTS,
  [ItemId.VibrationSensorItem]: BALANCE.POWER_VIBRATION_SENSOR_WATTS,
  [ItemId.DecoyBeaconItem]: BALANCE.POWER_DECOY_BEACON_WATTS,
  [ItemId.RelayItem]: BALANCE.POWER_RELAY_WATTS,
  [ItemId.MinerItem]: MINER_WATTS,
  [ItemId.GrowTrayItem]: TRAY_WATTS,
};
/** 전기를 만드는 설비. */
export const POWER_MAKE: Partial<Record<ItemId, number>> = !FEATURES.power ? {} : {
  [ItemId.GeneratorItem]: BALANCE.POWER_GENERATOR_WATTS,
  [ItemId.SolarPanelItem]: BALANCE.POWER_SOLAR_DAY_WATTS,
  [ItemId.GeothermalGeneratorItem]: BALANCE.POWER_GEOTHERMAL_WATTS,
};
