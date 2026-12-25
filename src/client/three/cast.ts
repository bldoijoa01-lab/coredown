import type { Sprite } from 'pixi.js';
import type * as THREE from 'three';
import type { Bones, Rig } from './rig';

/** 무엇을 하는 중인지. 화면 코드가 프레임마다 채우고, 몸(`people.ts`·`beasts.ts`)이 읽어 마디를 움직인다. */
export interface Stance {
  time: number; seed: number;
  /** 바라보는 방향(땅의 라디안). */ heading: number;
  /** 걷는 박자와 걷는 정도(0~1). */ walk: number; moving: number;
  /** 몸이 향한 쪽에서 실제로 걷는 쪽까지의 각. */ drift: number;
  /** 손에 든 것의 종류와 동작의 진행(0~1, 1이면 쉬는 중). */ grip: 'none' | 'carry' | 'gun' | 'thrust' | 'slash' | 'tool'; act: number;
  /** 새로 꺼내 드는 정도(1이면 막 꺼냄). */ draw: number;
  eat: boolean; down: number; roll: number; ride: boolean; reach: boolean;
  /** 적과 동물: 달려들기·맞기·성남·예고(0~1). */ lunge: number; hit: number; angry: boolean; ready: number;
}
export const stance = (): Stance => ({ time: 0, seed: 0, heading: 1.57, walk: 0, moving: 0, drift: 0, grip: 'none', act: 1, draw: 0, eat: false, down: 0, roll: 1, ride: false, reach: false, lunge: 0, hit: 0, angry: false, ready: 0 });

/** 그림 한 장(`Sprite`) 대신 세울 3D 몸. 자리·크기·색·흐림은 그림의 것을 그대로 읽는다. */
export interface Cast {
  readonly key: string;
  readonly build: () => Rig;
  readonly pose: (bones: Bones, s: Stance) => void;
  readonly stance: Stance;
  /** 손에 든 것. 쥔 자리가 원점이고 앞은 +z다. */
  readonly held?: { readonly key: number; readonly shape: () => THREE.BufferGeometry };
  /** 옆으로 누운 사체. */ readonly lying?: boolean;
  /** 잔상처럼 한 가지 색으로만 비친다. */ readonly ghost?: boolean;
}
const casts = new WeakMap<Sprite, Cast | null>();
/** 이 그림은 3D 몸으로 세운다. `null`이면 아무것도 그리지 않는다. */
export const cast = (sprite: Sprite, body: Cast | null): void => { casts.set(sprite, body); };
export const castOf = (sprite: Sprite): Cast | null | undefined => casts.get(sprite);
