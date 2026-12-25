import type { Sprite } from 'pixi.js';
import type { PlayerState } from '../../../core/simulation/playerState';
import { hairOf } from '../../hair';
import { beastRig, poseBeast, type BeastKey } from '../../three/beasts';
import { cast, castOf, stance, type Stance } from '../../three/cast';
import { personRig, posePerson } from '../../three/people';
import { heldShape, type HeldEquipment } from '../heldEquipment';
import type { PlayerMotion } from '../motion';
import { lookOf } from '../outfitLook';

/** 이 그림이 맡은 몸의 자세. 처음이거나 종류가 바뀌면 몸을 새로 정한다. */
export function beastOf(sprite: Sprite, key: BeastKey, seed: number, boss = false, lying = false): Stance {
  const name = `${key}${boss ? '!' : ''}`, old = castOf(sprite);
  if (old && old.key === name) return old.stance;
  const s = old?.stance ?? { ...stance(), seed };
  cast(sprite, { key: name, build: () => beastRig(key, boss), pose: lying ? () => {} : poseBeast(key), stance: s, lying });
  return s;
}

const LEAN = 14;
/** 사람 한 명. 옷차림·머리·손에 든 것이 바뀌면 다시 입힌다. */
export function personOf(sprite: Sprite, p: Pick<PlayerState, 'id' | 'color' | 'visorColor' | 'outfit'>, held?: HeldEquipment): Stance {
  const item = held?.item ?? 0, name = `p/${p.color}/${p.visorColor}/${p.outfit.join('.')}`, old = castOf(sprite);
  if (old && old.key === name && (old.held?.key ?? 0) === item) return old.stance;
  const s = old?.stance ?? { ...stance(), seed: [...p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 97, 7) }, hair = hairOf(p.visorColor);
  cast(sprite, { key: name, build: () => personRig({ shirt: p.color, hair: hair.color, style: hair.style, look: lookOf(p.outfit) }), pose: posePerson, stance: s, ...(item ? { held: { key: item, shape: () => heldShape(item) } } : {}) });
  return s;
}

/** 규칙의 상태에서 사람의 자세를 읽는다. `dx`, `dy`는 방금 움직인 거리(칸). */
export function standPerson(sprite: Sprite, p: PlayerState, held: HeldEquipment, motion: PlayerMotion, time: number, walk: number, dx: number, dy: number, dt: number, work?: number): void {
  const s = personOf(sprite, p, held), spin = p.whirlTimer > 0;
  s.time = time; s.walk = walk; s.moving += ((p.isMoving ? 1 : 0) - s.moving) * (1 - Math.exp(-LEAN * dt));
  s.heading = spin ? s.heading + dt * 17 : work ?? p.aimAngleRad;
  if (Math.hypot(dx, dy) > 0.002) { const to = Math.atan2(dy, dx) - s.heading; s.drift = -Math.atan2(Math.sin(to), Math.cos(to)); if (motion.rolling) s.heading = Math.atan2(dy, dx); }
  s.grip = held.grip; s.act = spin || p.rushTimer > 0 ? 0.45 : held.act; if ((spin || p.rushTimer > 0) && s.grip !== 'none') s.grip = 'slash';
  s.draw = held.draw; s.eat = p.eatTimer > 0; s.ride = p.riding; s.reach = !!p.gather; s.down = motion.fallen; s.roll = motion.rollAt; s.hit = p.hurtFlashTimer > 0 ? 1 : 0;
}
