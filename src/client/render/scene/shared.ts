import { TILT } from '../../three/shade';
import { SKILLS } from '../../../core/simulation/skills';
import { NameTag } from '../nameTag';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { PlayerMotion, type EnemyMotion } from '../motion';
import { HeldEquipment } from '../heldEquipment';
import type { PlayerState } from '../../../core/simulation/playerState';

export interface BurstParticle {
  readonly graphic: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface FloatingPopup {
  readonly text: Text;
  life: number;
  maxLife: number;
}

export interface RingWaveFx {
  readonly graphic: Graphics;
  x: number;
  y: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
}

export interface MeleeVfx {
  readonly graphic: Graphics;
  life: number;
  maxLife: number;
}

export interface RemotePlayerVisual {
  readonly sprite: Sprite;
  readonly held: HeldEquipment;
  readonly motion: PlayerMotion;
  walk: number;
  readonly label: NameTag;
  x: number;
  y: number;
}

export interface EnemyVisual {
  readonly sprite: Sprite;
  x: number;
  y: number;
  wasBurrowed?: boolean;
  /** 야생 동물의 이름과 레벨. */
  tag?: Container;
  readonly motion: EnemyMotion;
}

export const EVENT_COLORS = { cargo: 0xd9a24a, seed: 0xd45cd4, robot: 0x9fd8e8, meteor: 0xff8a4a, bug: 0xffd83a, merchant: 0x4ac27a } as const;

export const SLOW_LIMIT_SEC = 4;

/** 땅은 비스듬히 내려다보여 세로가 줄어든다. 글자처럼 서 있는 것은 이만큼 되돌려 그린다. */
export const UPRIGHT = 1 / TILT;

/** 채집물의 테두리가 보이기 시작하는 거리(칸). */
export const GATHER_GLOW = 5;

/** 맞은 적이 멈춰 있는 시간. */
export const HITSTOP_SEC = 0.07;
/** 땅을 밝히는 불빛 하나. */
export interface VisibleLight { readonly worldX: number; readonly worldY: number; readonly radiusTiles: number; readonly colorHex: string; readonly bloomHex: number; readonly intensity: number; readonly flickerSeed: number }

/** 동물의 이름표가 보이는 거리(칸)와 레벨마다의 색(`styles.css`의 .lv와 같다). */
export const LEVEL_TAG_RANGE = 12;
export const LEVEL_COLORS = ['#dfe6e2', '#a5cf62', '#7ec8e8', '#c9a2ef', '#ffdb75', '#ff9d6b', '#ff6f91', '#6ff0e0', '#f3f7ff', '#ff7355'] as const;

/** 타고 있을 때 앉은 높이와, 별 떨구기로 뛰어오른 높이. */
export const RIDE_LIFT = 9;
export const airOf = (p: PlayerState): number => (p.riding ? RIDE_LIFT : 0) + (p.starTimer > 0 ? Math.sin(Math.min(1, p.starTimer / SKILLS.star.seconds) * Math.PI) * 46 : 0);

export type PetVisual = Pick<EnemyVisual, 'sprite' | 'x' | 'y' | 'motion'> & { tag: Container };
