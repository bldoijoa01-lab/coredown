import { SURVIVAL_FX } from '../skills';
import { CAT_XP } from '../skillCats';
import { ABILITY_FX } from '../abilities';
import { FLOORS, HEART, LAKE } from '../underground';
import { shelterTotal } from '../../combat/forge';
import { BALANCE } from '../../config/balance';
import { ItemId } from '../../items/itemTypes';
import { BiomeType, TileObjectType } from '../../world/types';
import { CLIMATE, CLIMATES, CLIMATE_OF, type Climate } from '../climate';
import { withParticle } from '../bosses';
import type { SporeCloud } from '../entities';
import { PlayerState } from '../playerState';
import { SimGathering } from './gathering';

/** 지역의 날씨. */
export abstract class SimClimate extends SimGathering {
  /** 구역 기반 산소: 화산/깊은 암석 지대만 저산소 구역으로 판정한다. */
  public isLowOxygenBiome(biome: BiomeType): boolean {
    return biome === BiomeType.VolcanicZone || biome === BiomeType.DeepRocks;
  }

  public isInPoweredOxygenZone(x: number, y: number, layer: number): boolean {
    const rSq = BALANCE.OXYGEN_GENERATOR_RADIUS * BALANCE.OXYGEN_GENERATOR_RADIUS;
    for (const [key, coord] of this.oxygenGenerators) {
      if (coord.layer !== layer) continue;
      if (this.power.satisfactionOf(key) < BALANCE.POWER_MIN_OPERATING_SATISFACTION) continue;
      const dx = x - (coord.x + 0.5);
      const dy = y - (coord.y + 0.5);
      if (dx * dx + dy * dy <= rSq) return true;
    }
    return false;
  }

  protected isInSporeCloud(p: PlayerState): boolean {
    return this.sporeCloudsOn(p).length > 0;
  }

  protected sporeCloudsOn(p: PlayerState): SporeCloud[] {
    return this.sporeClouds.filter((c) => c.fly <= 0 && c.layer === p.layer && Math.hypot(p.x - c.x, p.y - c.y) <= BALANCE.SPORE_CLOUD_RADIUS);
  }

  /** 그 자리의 날씨. 코어와 전초기지 둘레, 지하 1·2층과 훈련장에는 없다. */
  public climateAt(x: number, y: number, layer = 0): Climate | null {
    // 얼음 호수는 갱도와 횃불 곁만 따뜻하다.
    if (layer === LAKE.LAYER) {
      const ice = this.iceShaftAt(), reach = LAKE.WARM_TORCH;
      if (ice && Math.hypot(x - ice.x - 0.5, y - ice.y - 0.5) <= LAKE.WARM_SHAFT) return null;
      for (let ty = Math.floor(y) - reach; ty <= Math.floor(y) + reach; ty++) for (let tx = Math.floor(x) - reach; tx <= Math.floor(x) + reach; tx++) {
        if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) <= reach && this.world.getTile({ x: tx, y: ty, layer }).object === TileObjectType.Torch) return null;
      }
      return 'cold';
    }
    // 행성의 심장은 갱도 곁만 식어 있다.
    if (layer === HEART.LAYER) {
      const shaft = this.shaftOf(FLOORS[2]!);
      return shaft && Math.hypot(x - shaft.x - 0.5, y - shaft.y - 0.5) <= HEART.COOL_SHAFT ? null : 'heat';
    }
    if (layer !== 0) return null;
    const at = { x: Math.floor(x), y: Math.floor(y), layer }, kind = CLIMATE_OF[this.world.getTile(at).biome] ?? null, core = this.coreCoord;
    if (!kind || (core && Math.hypot(core.x - at.x, core.y - at.y) <= CLIMATE.CORE_SAFE) || this.outpostAt(at)) return null;
    return kind;
  }
  /** 입은 옷이 지금 날씨를 막는 비율(0~1). 이끼 방독면은 독기를 다 막는다. */
  public shelterFor(p: PlayerState): number {
    if (!p.climate) return 1;
    if (p.climate === 'toxin' && p.inventory.countOf(ItemId.SporeMask) > 0) return 1;
    return shelterTotal(p.inventory.getSlotsSnapshot(), p.climate);
  }

  /** 지하, 날씨 속, 원정지 곁에 있는지. 훈련장은 아니다. */
  protected isAfield(p: PlayerState): boolean {
    if (p.layer > 0) return false;
    return p.layer < 0 || !!p.climate || (this.nights?.sites ?? []).some((s) => Math.hypot(p.x - s.x - 0.5, p.y - s.y - 0.5) <= CAT_XP.SITE_RADIUS);
  }

  protected tickClimate(p: PlayerState, dt: number): void {
    const before = p.climate;
    p.climate = this.climateAt(p.x, p.y, p.layer);
    if (this.isAfield(p)) this.train(p, 'survival', CAT_XP.SURVIVE * dt);
    const bare = 1 - this.shelterFor(p), hold = CLIMATE.HOLD_SECONDS;
    if (!p.climate || bare <= 0) { p.exposure = Math.max(0, p.exposure - CLIMATE.RECOVER * dt); return; }
    const c = CLIMATES[p.climate], was = p.exposure;
    if (before !== p.climate && !p.warned.has(p.climate)) {
      p.warned.add(p.climate);
      this.emitToast(`${c.icon} ${c.place}의 ${c.name} — 오래 있으면 체력이 줄어요. ${c.wear}으로 만든 옷이 막아 줘요.`, p.id);
    }
    p.exposure = Math.min(hold, was + bare * (1 - ABILITY_FX.STA_CLIMATE * this.ability('sta', p.id)) / (1 + this.perk('survival', 1, p.id)) / (this.hasUnlock('survival', SURVIVAL_FX.WEATHER_AT, p.id) ? SURVIVAL_FX.WEATHER : 1) * dt);
    if (p.exposure < hold) return;
    if (was < hold) this.emitToast(`${c.icon} ${withParticle(c.name, '을', '를')} 더 버티기 힘들어요! 이곳을 벗어나세요.`, p.id);
    // 쉬어도 낫지 않지만 이것만으로 쓰러지지는 않는다. 채집은 끊지 않는다.
    p.calmSeconds = 0;
    const lost = Math.min(CLIMATE.DRAIN * bare * dt, Math.max(0, p.hp - p.maxHp * CLIMATE.FLOOR));
    p.hp -= lost;
    if (p.gather) p.gather.hp -= lost;
  }

  protected updateOxygenFor(p: PlayerState, dt: number): void {
    const mask = p.inventory.countOf(ItemId.SporeMask) > 0;
    p.oxygen = p.maxOxygen;
p.inLowOxygenZone = false;
p.oxygenDamageTimer = !mask && this.isInSporeCloud(p) ? p.oxygenDamageTimer + dt : 0;
while (p.oxygenDamageTimer >= BALANCE.OXYGEN_ZERO_DAMAGE_INTERVAL && p.isAlive) {
        p.oxygenDamageTimer -= BALANCE.OXYGEN_ZERO_DAMAGE_INTERVAL;
        this.damagePlayer(BALANCE.OXYGEN_ZERO_DAMAGE_PER_TICK, p.id, true);
      }
return;
  }
}
