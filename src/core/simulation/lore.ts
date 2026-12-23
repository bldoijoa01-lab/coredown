import { FEATURES } from '../config/features';
import { ItemId } from '../items/itemTypes';
import { TileObjectType } from '../world/types';
import type { EnemyKind } from './entities';
import { GamePhase, type GameSimulation } from './gameSimulation';
import { SATIETY } from './farming';
import type { SignalSiteKind } from './antenna';

/** 안내서의 전설·수첩을 여는 조건. 팀이 함께 열며 guideFlags에 `lore:<id>`로 남는다. */
type Condition = (sim: GameSimulation) => boolean;

const flag = (name: string): Condition => (s) => s.guideFlags.has(name);
const placed = (type: TileObjectType): Condition => flag(`placed:${type}`);
const holds = (...ids: ItemId[]): Condition => (s) => ids.some((id) =>
  [...s.players.values()].some((p) => p.inventory.countOf(id) > 0) ||
  [...s.chests.values()].some((c) => c.countOf(id) > 0) ||
  [...s.furnaces.values()].some((f) => f.outputIngot === id && f.outputCount > 0));
const met = (kind: EnemyKind): Condition => (s) => s.enemies.some((e) => e.kind === kind);
const nearSignal = (kind: SignalSiteKind): Condition => (s) => {
  const site = s.antenna?.signal;
  return !!site && site.kind === kind && s.getConnectedPlayers().some((p) => Math.hypot(p.x - site.x, p.y - site.y) <= 8);
};

export const LORE: Readonly<Record<string, Condition>> = {
  'first-day': (s) => !!s.coreCoord,
  'day-night': flag('night'),
  signal: (s) => s.guideFlags.has('nest-signal') || s.stats.wavesCleared >= 1,
  downed: (s) => [...s.players.values()].some((p) => !p.isAlive),
  satiety: (s) => [...s.players.values()].some((p) => p.satiety >= SATIETY.FULL_AT),
  core: (s) => !!s.coreCoord,
  wood: holds(ItemId.Wood),
  fiber: holds(ItemId.Fiber),
  stone: holds(ItemId.Stone),
  copper: holds(ItemId.CopperOre, ItemId.CopperIngot),
  iron: holds(ItemId.IronOre, ItemId.IronIngot),
  rare: holds(ItemId.RareOre, ItemId.RareIngot),
  crystal: holds(ItemId.NestCrystal),
  wrench: holds(ItemId.StoneWrench, ItemId.CopperWrench, ItemId.IronWrench),
  ammo: holds(ItemId.BasicAmmo, ItemId.ShotgunAmmo),
  mine: holds(ItemId.ShockMine),
  workbench: flag('built:workbench'),
  furnace: flag('built:furnace'),
  geothermal: (s) => s.guideFlags.has('found:vent') || s.geothermalGenerators.size > 0,
  switch: flag('switch-used'),
  decoy: placed(TileObjectType.DecoyBeacon),
  grain: holds(ItemId.Grain),
  mushroom: holds(ItemId.Mushroom),
  stew: holds(ItemId.Stew),
  pot: holds(ItemId.PotItem),
  charger: (s) => s.stats.wavesCleared >= 1 || met('charger')(s),
  burrower: (s) => s.guideFlags.has('raid-seen:tunnel') || met('burrower')(s),
  attracted: met('attracted'),
  flyer: met('flyer'),
  tank: met('tank'),
  spore: met('spore'),
  'raid-swoop': flag('raid-seen:swoop'),
  'raid-breach': flag('raid-seen:breach'),
  'raid-miasma': flag('raid-seen:miasma'),
  'raid-rush': flag('raid-seen:rush'),
  'raid-tunnel': flag('raid-seen:tunnel'),
  'raid-blackout': flag('raid-seen:blackout'),
  'raid-siege': flag('raid-seen:siege'),
  'site-cargo': (s) => s.guideFlags.has('found:cargo') || nearSignal('hold')(s),
  'site-greenhouse': nearSignal('greenhouse'),
  'site-mine': nearSignal('mine'),
  'site-wreck': flag('found:wreck'),
  ending: (s) => s.phase === GamePhase.Victory,
  coal: holds(ItemId.Coal),
  tin: holds(ItemId.TinOre),
  quartz: holds(ItemId.Quartz),
  'page-1': () => true,
  'page-2': (s) => s.generators.size > 0 || (!FEATURES.power && s.furnaces.size > 0),
  'page-3': holds(ItemId.Grain, ItemId.Mushroom),
  'page-4': (s) => s.stats.wavesCleared >= 1,
  'page-5': (s) => s.guideFlags.has('found:cargo') || nearSignal('hold')(s),
  'page-6': nearSignal('greenhouse'),
  'page-7': nearSignal('mine'),
  'page-8': (s) => !!s.elevator?.open,
  // 9~12쪽은 그 장소를 구현할 때 연다.
  'page-9': () => false,
  'page-10': () => false,
  'page-11': () => false,
  'page-12': () => false,
  'page-13': (s) => s.phase === GamePhase.Victory,
};

export const loreFlag = (id: string): string => `lore:${id}`;

export function evaluateLore(sim: GameSimulation): void {
  for (const [id, done] of Object.entries(LORE)) {
    const key = loreFlag(id);
    if (!sim.guideFlags.has(key) && done(sim)) sim.guideFlags.add(key);
  }
}
