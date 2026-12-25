/**
 * 야생 동물(docs/GAME_DESIGN.md '채집과 사냥'). 순한 초식 동물은 맞으면 달아나고,
 * 사나운 짐승은 가까이 가면 덤빈다. 사람이 잡아야 사체가 남는다. 값은 초안이다.
 */
import { BiomeType } from '../world/types';
import type { WildKind } from './entities';

export const WILD = {
  SPAWN_SECONDS: 6,
  FIRST_SPAWN_SECONDS: 3,
  /** 사람 둘레에 유지하는 수. */
  /** 새로 나타날 때 빛나는 희귀 개체일 확률과 체력 배수. */
  RARE_CHANCE: 0.06,
  RARE_HP: 2.5,
  GRAZERS: 5,
  BEASTS: 2,
  /** 나타나는 거리(사람에게서). */
  NEAR: 11,
  FAR: 20,
  /** 이만큼 멀어지면 사라진다. */
  GONE: 40,
  /** 코어에서 이보다 가까이에는 나타나지 않는다. */
  GRAZER_FROM_CORE: 12,
  BEAST_FROM_CORE: 22,
  GRAZER_FLEE: 3.8,
  ANGRY_SECONDS: 6,
  /** 그 지역의 동물이 갈퀴늑대 대신 나올 확률. */
  LOCAL_CHANCE: 0.65,
  /** 레벨 1~10의 체력과 공격 배수. */
  HP: [1, 1.25, 2, 2.8, 4, 5.2, 6.6, 8.2, 10, 12.5],
  DAMAGE: [1, 1.2, 1.67, 2.1, 2.67, 3.1, 3.5, 3.95, 4.4, 4.9],
  /** 독꼬리가 독을 뱉는 거리와 구름이 남는 초. */
  SPIT_RANGE: 6.5,
  SPIT_SECONDS: 2.5,
  /** 불갈기의 돌진: 노리는 초, 달리는 초와 속도, 쉬는 초, 곁에 있으면 데는 거리와 피해(1초마다). */
  AIM_SECONDS: 0.7,
  DASH_SECONDS: 0.55,
  DASH_SPEED: 11,
  REST_SECONDS: 1.4,
  DASH_RANGE: 5,
  /** 굴곰의 내려찍기: 몸을 일으키는 초, 닿는 거리, 쉬는 초. */
  REAR_SECONDS: 0.9,
  POUND_RANGE: 2.4,
  POUND_REST: 1.1,
  /** 서리뿔이 갈라 보내는 얼음: 노리는 초, 길이와 반너비, 쉬는 초. 호수 주인은 부채꼴로 셋을 보낸다. */
  CRACK_AIM: 0.85,
  CRACK_LENGTH: 7,
  CRACK_WIDTH: 0.7,
  CRACK_REST: 1.2,
  CRACK_FAN: 0.5,
  /** 용암아귀가 발밑에서 터뜨리는 불기둥: 노리는 초, 반지름, 수, 덤비는 거리, 쉬는 초. */
  BURST_AIM: 1,
  BURST_RADIUS: 1.35,
  BURSTS: 3,
  BURST_RANGE: 8,
  BURST_REST: 1.3,
  /** 심장지기는 더 많이 터뜨리고, 체력이 절반 아래면 쉬는 시간이 준다. */
  KEEPER_BURSTS: 7,
  KEEPER_HURRY: 0.55,
  HEAT_RANGE: 1.5,
  HEAT_DAMAGE: 2,
} as const;

export interface AnimalSpec { readonly name: string; readonly hp: number; readonly damage: number; readonly speed: number; readonly radius: number; readonly cooldown: number; /** 이 안에 들어오면 덤빈다. 0이면 순하다. */ readonly sight: number }
export const ANIMALS: Record<WildKind, AnimalSpec> = {
  grazer: { name: '풀뜯이', hp: 40, damage: 1, speed: 1.6, radius: 0.4, cooldown: 1.2, sight: 0 },
  beast: { name: '갈퀴늑대', hp: 75, damage: 9, speed: 3.4, radius: 0.42, cooldown: 1.2, sight: 5 },
  /** 앞이 단단하다. 천천히 돌므로 뒤를 노린다. */
  rockback: { name: '바위등', hp: 95, damage: 13, speed: 1.7, radius: 0.55, cooldown: 1.6, sight: 4 },
  /** 거리를 두고 독을 뱉는다. */
  spitter: { name: '독꼬리', hp: 55, damage: 3, speed: 2.6, radius: 0.4, cooldown: 3.4, sight: 7 },
  /** 잠깐 노린 뒤 돌진한다. 곁에 있기만 해도 덴다. */
  firemane: { name: '불갈기', hp: 65, damage: 10, speed: 3, radius: 0.45, cooldown: 1.2, sight: 6.5 },
  /** 지하 2층에만 산다. 몸을 일으켰다가 둘레를 크게 내려찍는다. */
  cavebear: { name: '굴곰', hp: 210, damage: 15, speed: 2.7, radius: 0.65, cooldown: 1.4, sight: 6 },
  /** 지하 3층에만 산다. 땅을 찍어 얼음을 한 줄로 갈라 보낸다. */
  frosthorn: { name: '서리뿔', hp: 190, damage: 16, speed: 3.1, radius: 0.6, cooldown: 1.6, sight: 7.5 },
  /** 행성의 심장에만 산다. 발밑의 땅을 달궈 불기둥을 터뜨린다. */
  magmaw: { name: '용암아귀', hp: 220, damage: 17, speed: 2.9, radius: 0.62, cooldown: 1.6, sight: 8 },
};
export const isAnimal = (kind: string): kind is WildKind => kind in ANIMALS;
/** 지역마다 사는 사나운 동물. 없는 지역에는 갈퀴늑대만 있다. */
export const LOCAL_BEAST: Partial<Record<BiomeType, WildKind>> = {
  [BiomeType.ShallowRocks]: 'rockback', [BiomeType.DeepRocks]: 'rockback', [BiomeType.GlowingForest]: 'spitter', [BiomeType.VolcanicZone]: 'firemane',
};
/** 큰 짐승. 채집 '큰 짐승 손질'이면 재료가 하나씩 더 나온다. */
export const BIG_BEASTS: ReadonlySet<string> = new Set<WildKind>(['rockback', 'firemane', 'cavebear', 'frosthorn', 'magmaw']);
/** 지금 쓰는 공격. 심장지기는 셋을 돌려 쓰고, 나머지는 종류마다 하나다. 화면의 예고와 판정이 같이 쓴다. */
export type WildAct = 'burst' | 'crack' | 'pound';
export const KEEPER_ACTS: readonly WildAct[] = ['burst', 'crack', 'pound'];
export const wildAct = (e: { readonly kind: string; readonly act?: WildAct }): WildAct | null => e.act ?? (e.kind === 'frosthorn' ? 'crack' : e.kind === 'cavebear' ? 'pound' : e.kind === 'magmaw' ? 'burst' : null);
/** 서리뿔이 보내는 얼음 줄기의 방향들. 화면의 예고와 판정이 같이 쓴다. */
export const crackAngles = (heading: number, warden: boolean): number[] => (warden ? [heading - WILD.CRACK_FAN, heading, heading + WILD.CRACK_FAN] : [heading]);
