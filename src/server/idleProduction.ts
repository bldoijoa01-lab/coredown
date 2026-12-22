import { advanceDrones } from '../core/simulation/droneHangar';
import { GamePhase, type GameSimulation, tileKey } from '../core';
import { advanceFurnace } from '../core/simulation/furnaceProduction';
import { PowerGrid, type PowerComponentStats, wireCapacityWatts } from '../core/simulation/powerSystem';
import type { JournalChange } from '../core/net/roomJournal';

export const IDLE_PRODUCTION_LIMIT_SECONDS = 8 * 60 * 60;

/** Off-screen work is calculated once, never by advancing the actual simulation clock. */
export function settleIdleProduction(sim: GameSimulation, offlineMs: number): Extract<JournalChange, { kind: 'idle_production' }> | undefined {
  if (!Number.isFinite(offlineMs) || sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory) return;
  const seconds = Math.min(IDLE_PRODUCTION_LIMIT_SECONDS, Math.floor(offlineMs / 1000));
  if (seconds < 1) return;

  const drones = sim.hangar ? advanceDrones(sim.hangar, seconds) : 0;

  const crops = sim.settleCrops(seconds);

  let ingots = 0;
  for (const furnace of sim.furnaces.values()) {
    if (furnace.fuel > 0 && furnace.inputCount > 0) ingots += advanceFurnace(furnace, seconds);
  }

  let batteries = 0, chargedWs = 0;
  if ([...sim.power.nodes.values()].some(node => node.kind === 'battery' && node.storedWs < node.capacityWs)) {
    // Only stable sources count while the sun and fuel timers are frozen. Test the
    // saved network in isolation so switching, discharge and wire damage never mutate it.
    const stableCore = sim.coreCoord && tileKey(sim.coreCoord);
    const model = new PowerGrid();
    for (const node of sim.power.nodes.values()) {
      const steady = (node.kind === 'core' && node.id === stableCore) || sim.geothermalGenerators.has(node.id);
      model.addNode({ ...node, supplyWatts: steady ? node.supplyWatts : 0 });
    }
    for (const link of sim.power.links.values()) model.links.set(link.id, { ...link, overloadSeconds: 0 });
    const trips = model.tick(seconds);
    const componentByNode = new Map<string, PowerComponentStats>();
    for (const component of model.getComponents()) for (const id of component.nodeIds) componentByNode.set(id, component);
    const overloaded = new Set<PowerComponentStats | undefined>();
    for (const trip of trips) overloaded.add(componentByNode.get(trip.a));
    for (const link of model.links.values()) {
      if (link.flowWatts > wireCapacityWatts(link.tier) + 1e-6) overloaded.add(componentByNode.get(link.a));
    }
    for (const node of sim.power.nodes.values()) {
      if (node.kind !== 'battery' || overloaded.has(componentByNode.get(node.id))) continue;
      const tested = model.nodes.get(node.id)?.storedWs ?? node.storedWs;
      const charge = Math.min(tested, node.capacityWs) - node.storedWs;
      if (charge <= 1e-6) continue;
      node.storedWs += charge;
      batteries++;
      chargedWs += charge;
    }
  }
  if (ingots || batteries || drones || crops) return { kind: 'idle_production', seconds, ingots, batteries, chargedWs, ...(drones ? { drones } : {}), ...(crops ? { crops } : {}) };
}
