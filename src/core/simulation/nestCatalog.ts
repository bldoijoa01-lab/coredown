import { BiomeType } from '../world/types';
import type { EnemyKind } from './entities';

export type NestArchetypeId = 'plains_nest' | 'burrow_nest' | 'thermal_nest' | 'canyon_nest' | 'armored_nest' | 'spore_nest';
export type NestSizeTier = 'small' | 'medium' | 'large';
export type NestModifierId = 'nocturnal' | 'armored' | 'regenerating' | 'swarm' | 'cloaked';

export interface NestModifierConfig {
  readonly id: NestModifierId;
  readonly displayName: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly color: string;
}

export const NEST_MODIFIERS: Record<NestModifierId, NestModifierConfig> = {
  nocturnal: {
    id: 'nocturnal',
    displayName: '야행성',
    shortLabel: '야',
    description: '밤 시간대 이동 속도·공격력 +25%',
    color: '#8f9bff',
  },
  armored: {
    id: 'armored',
    displayName: '장갑',
    shortLabel: '갑',
    description: '받는 피해 -25%',
    color: '#a8b8c8',
  },
  regenerating: {
    id: 'regenerating',
    displayName: '재생',
    shortLabel: '생',
    description: '비피격 시 초당 최대 HP 2% 회복',
    color: '#66f296',
  },
  swarm: {
    id: 'swarm',
    displayName: '군집',
    shortLabel: '군',
    description: '스폰 개체 수 +40%, 개체당 HP -20%',
    color: '#ff9c47',
  },
  cloaked: {
    id: 'cloaked',
    displayName: '은폐',
    shortLabel: '은',
    description: '미니맵 기본 탐지 숨김 (스캐너/근접 정찰로 노출)',
    color: '#d470ff',
  },
};

export const ALL_NEST_MODIFIER_IDS: readonly NestModifierId[] = [
  'nocturnal',
  'armored',
  'regenerating',
  'swarm',
  'cloaked',
];

export interface NestArchetypeConfig {
  readonly id: NestArchetypeId;
  readonly displayName: string;
  readonly preferredBiomes: readonly BiomeType[];
  readonly enemyPool: readonly EnemyKind[];
  readonly baseColor: string;
  readonly accentColor: string;
  readonly breedRadius: number;
}

export const NEST_ARCHETYPES: Record<NestArchetypeId, NestArchetypeConfig> = {
  plains_nest: {
    id: 'plains_nest',
    displayName: '평지 둥지',
    preferredBiomes: [BiomeType.LandingPlains],
    enemyPool: ['charger'],
    baseColor: '#7a2c44',
    accentColor: '#ff5268',
    breedRadius: 24,
  },
  burrow_nest: {
    id: 'burrow_nest',
    displayName: '잠복 둥지',
    preferredBiomes: [BiomeType.ShallowRocks, BiomeType.DeepRocks],
    enemyPool: ['burrower', 'charger'],
    baseColor: '#5c4128',
    accentColor: '#ffb35c',
    breedRadius: 28,
  },
  thermal_nest: {
    id: 'thermal_nest',
    displayName: '지열·전력 둥지',
    preferredBiomes: [BiomeType.GlowingForest, BiomeType.VolcanicZone],
    enemyPool: ['attracted', 'charger'],
    baseColor: '#4c266e',
    accentColor: '#66f0ff',
    breedRadius: 30,
  },
  canyon_nest: {
    id: 'canyon_nest', displayName: '협곡 둥지', preferredBiomes: [],
    enemyPool: ['flyer', 'charger'], baseColor: '#28536b', accentColor: '#8fd6ff', breedRadius: 28,
  },
  armored_nest: {
    id: 'armored_nest', displayName: '중장갑 둥지', preferredBiomes: [],
    enemyPool: ['tank', 'charger'], baseColor: '#4a5058', accentColor: '#c3cad2', breedRadius: 26,
  },
  spore_nest: {
    id: 'spore_nest', displayName: '포자 둥지', preferredBiomes: [],
    enemyPool: ['spore', 'charger'], baseColor: '#4b5a24', accentColor: '#c4e85a', breedRadius: 26,
  },
};

export interface NestSizeConfig {
  readonly tier: NestSizeTier;
  readonly label: string;
  readonly maxHp: number;
  readonly radius: number;
  readonly patrolCount: number;
  readonly alarmWaves: number;
  readonly alarmPerWave: number;
  readonly crystalDrops: number;
  readonly rareOreDrops: number;
  readonly threatReductionPct: number;
  readonly waveDelaySeconds: number;
  readonly minModifiers: number;
  readonly maxModifiers: number;
}

export const NEST_SIZE_CONFIGS: Record<NestSizeTier, NestSizeConfig> = {
  small: {
    tier: 'small',
    label: '소형',
    maxHp: 400,
    radius: 0.75,
    patrolCount: 2,
    alarmWaves: 1,
    alarmPerWave: 2,
    crystalDrops: 2,
    rareOreDrops: 0,
    threatReductionPct: 0.12,
    waveDelaySeconds: 60,
    minModifiers: 0,
    maxModifiers: 1,
  },
  medium: {
    tier: 'medium',
    label: '중형',
    maxHp: 900,
    radius: 1.0,
    patrolCount: 4,
    alarmWaves: 2,
    alarmPerWave: 3,
    crystalDrops: 4,
    rareOreDrops: 1,
    threatReductionPct: 0.18,
    waveDelaySeconds: 75,
    minModifiers: 1,
    maxModifiers: 1,
  },
  large: {
    tier: 'large',
    label: '대형',
    maxHp: 1800,
    radius: 1.3,
    patrolCount: 6,
    alarmWaves: 2,
    alarmPerWave: 4,
    crystalDrops: 6,
    rareOreDrops: 3,
    threatReductionPct: 0.25,
    waveDelaySeconds: 90,
    minModifiers: 1,
    maxModifiers: 2,
  },
};

export function resolveArchetypeForBiome(
  biome: BiomeType,
  fallback: NestArchetypeId = 'plains_nest',
): NestArchetypeId {
  if (biome === BiomeType.ShallowRocks || biome === BiomeType.DeepRocks) return 'burrow_nest';
  if (biome === BiomeType.GlowingForest || biome === BiomeType.VolcanicZone) return 'thermal_nest';
  if (biome === BiomeType.LandingPlains) return 'plains_nest';
  return fallback;
}

export function nextSizeTier(tier: NestSizeTier): NestSizeTier | null {
  if (tier === 'small') return 'medium';
  if (tier === 'medium') return 'large';
  return null;
}
