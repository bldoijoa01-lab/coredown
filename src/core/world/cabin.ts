import { ItemId } from '../items/itemTypes';

/** 구조선의 칸. 왼쪽(꼬리)에서 오른쪽(머리) 순서이고 `from`~`to`가 걸어 다니는 칸이다. */
export const CARS = [
  { id: 'cargo', name: '화물칸', from: -15, to: -7 },
  { id: 'seats', name: '객실', from: -5, to: 5 },
  { id: 'galley', name: '식당칸', from: 7, to: 15 },
  { id: 'gear', name: '장비칸', from: 17, to: 25 },
  { id: 'bridge', name: '조종실', from: 27, to: 33 },
] as const;
export type CarId = (typeof CARS)[number]['id'];

/** 구조선의 자리. `y`는 통로이고, 안쪽은 위아래로 `HALF_H`칸 앞까지다. 그 바깥은 두꺼운 선체라 창으로만 밖이 보인다. */
export const CABIN = {
  y: -80, HALF_H: 4, LEFT: CARS[0].from - 1, RIGHT: CARS[CARS.length - 1]!.to + 1, START: { x: 0, y: -80 },
  /** 함께 탄 사람이 깨어나는 자리. 첫 자리가 `START`다. */
  SEATS: [[0, 0], [-2, 0], [2, 0], [-1, 1], [1, 1], [-3, 1], [3, 1], [-4, 0], [4, 0], [0, 2], [-2, -2], [2, -2]],
  LOCKERS: [18, 20, 22, 24],
  /** 선체의 두께(칸). 위는 지붕, 아래는 뱃바닥이다. */
  ROOF: 3, KEEL: 2,
  /** 밖이 보이는 벽 칸. */
  WINDOWS: [-11, -4, -3, -1, 0, 1, 3, 4, 8, 13, 14, 19, 21, 23, 28, 29, 30, 31, 32],
} as const;

/** 칸 사이를 막는 벽의 x. 가운데 두 줄이 문이다. */
export const BULKHEADS: readonly number[] = CARS.slice(1).map((car) => car.from - 1);
export const carAt = (x: number): (typeof CARS)[number] | undefined => CARS.find((car) => x >= car.from && x < car.to + 1);

/** 말을 걸거나 살펴볼 수 있는 것. `gift`는 가방에 모자라면 채워 준다. */
export interface CabinThing {
  readonly id: string;
  readonly name: string;
  readonly act: string;
  readonly x: number;
  readonly dy: number;
  /** 사람이면 옷과 머리 색. `sits`면 앉아 있다. */
  readonly person?: { readonly shirt: string; readonly hair: string; readonly sits?: boolean; readonly faces?: number };
  readonly gift?: { readonly id: ItemId; readonly count: number };
}
export const CABIN_THINGS: readonly CabinThing[] = [
  { id: 'duri', name: '화물 담당 두리', act: '말 걸기', x: -9, dy: 2, person: { shirt: '#c98a3a', hair: '#5b3a24', faces: -1.6 } },
  { id: 'relic', name: '첫 개척단의 짐', act: '살펴보기', x: -11, dy: -3 },
  { id: 'supply', name: '비상 꾸러미', act: '챙기기', x: -14, dy: -2, gift: { id: ItemId.Fiber, count: 4 } },
  { id: 'harin', name: '옆자리 하린', act: '말 걸기', x: -3, dy: -2, person: { shirt: '#4f9a8c', hair: '#2b2430', sits: true, faces: 1.1 } },
  { id: 'view', name: '큰 창', act: '내다보기', x: 0, dy: -4 },
  { id: 'maru', name: '떠는 마루', act: '말 걸기', x: 4, dy: 2, person: { shirt: '#7a6ab8', hair: '#c98a4a', sits: true, faces: -2.2 } },
  { id: 'bori', name: '요리사 보리', act: '말 걸기', x: 11, dy: -3, person: { shirt: '#efe6d4', hair: '#8a3b2a', faces: 1.57 }, gift: { id: ItemId.Bread, count: 2 } },
  { id: 'kettle', name: '찻주전자', act: '한 잔 마시기', x: 14, dy: -2 },
  { id: 'kang', name: '교관 강산', act: '말 걸기', x: 21, dy: 3, person: { shirt: '#7c8a52', hair: '#3a3a3e', faces: -1.57 } },
  { id: 'radio', name: '마지막 교신', act: '들어 보기', x: 28, dy: -3 },
  { id: 'helm', name: '조종간', act: '잡아 보기', x: 31, dy: -2 },
  { id: 'narae', name: '조종사 나래', act: '말 걸기', x: 33, dy: -1, person: { shirt: '#c4553d', hair: '#e8c27a', sits: true, faces: -2.6 } },
];
/** 눈으로만 보는 살림. */
const PROPS: ReadonlyMap<string, string> = new Map([
  ...[[-15, -3], [-14, -3], [-13, -3], [-15, 2], [-15, 3], [-14, 3], [-7, -3], [-8, -3], [-12, 3], [-7, 3], [-10, 3]].map(([x, dy]) => [`${x},${dy}`, 'crates'] as const),
  ...[[-4, -2], [3, -2], [4, -2], [-4, 2], [-3, 2], [3, 2]].map(([x, dy]) => [`${x},${dy}`, 'seat'] as const),
  ...[[10, -2], [11, -2], [12, -2]].map(([x, dy]) => [`${x},${dy}`, 'counter'] as const),
  ...[[9, -3], [13, -3]].map(([x, dy]) => [`${x},${dy}`, 'stove'] as const),
  ...[[9, 2], [13, 2]].map(([x, dy]) => [`${x},${dy}`, 'table'] as const),
  ...[[8, 2], [10, 2], [12, 2], [14, 2]].map(([x, dy]) => [`${x},${dy}`, 'stool'] as const),
  ...[[17, 3], [25, 3]].map(([x, dy]) => [`${x},${dy}`, 'crates'] as const),
  ...[[29, -2], [30, -2], [32, -2]].map(([x, dy]) => [`${x},${dy}`, 'console'] as const),
  ['28,3', 'crates'], ['32,3', 'console'], ['27,3', 'shelf'], ['33,3', 'crates'],
  ['-2,-3', 'bag'], ['5,-3', 'bag'], ['-5,3', 'bag'], ['2,3', 'bag'],
  ['7,-3', 'fridge'], ['8,-3', 'shelf'], ['15,-3', 'shelf'], ['7,3', 'crates'], ['15,3', 'crates'],
  ['17,-3', 'shelf'], ['25,-3', 'bench'], ['18,3', 'bench'], ['24,3', 'shelf'],
]);

/** 장비칸의 실습대: 저 별의 나무·풀·바위를 옮겨 심어 두어, 떨어지기 전에 맨손 채집을 익힌다. 진짜 나무·풀·바위 타일이라 캐는 규칙이 같다. */
const PLANTS: ReadonlyMap<string, string> = new Map([['19,-3', 'sample-tree'], ['21,-3', 'sample-grass'], ['23,-3', 'sample-rock']]);

/** 그 자리가 어느 부분인지. `dy`는 통로에서의 칸 수이고, 배 밖이면 null이다. */
export function cabinPart(x: number, dy: number): { readonly what: 'floor' | 'door' | 'wall' | 'locker' | 'thing' | 'prop' | 'plant'; readonly kind?: string } | null {
  const { HALF_H, LEFT, RIGHT, ROOF, KEEL, LOCKERS, WINDOWS } = CABIN;
  // 머리는 뾰족하고 꼬리에는 엔진이 달린 선체.
  const over = Math.max(LEFT - x, x - RIGHT);
  if (dy < -HALF_H - ROOF + Math.max(0, over) || dy > HALF_H + KEEL - Math.max(0, over) || over > 5) return null;
  if (over > 0) return { what: 'wall', kind: dy <= -HALF_H ? 'roof' : dy >= HALF_H ? 'keel' : 'hull' };
  if (dy < -HALF_H) return { what: 'wall', kind: 'roof' };
  if (dy > HALF_H) return { what: 'wall', kind: 'keel' };
  const thing = CABIN_THINGS.find((t) => t.x === x && t.dy === dy);
  if (thing) return { what: 'thing', kind: thing.id };
  if (dy === -HALF_H) return { what: 'wall', kind: (WINDOWS as readonly number[]).includes(x) ? 'glass' : 'plain' };
  if (dy === HALF_H) return { what: 'wall', kind: 'low' };
  if (over === 0) return { what: 'wall', kind: dy > 1 ? 'low' : 'side' };
  if (BULKHEADS.includes(x)) return dy === 0 || dy === 1 ? { what: 'door' } : { what: 'wall', kind: dy > 1 ? 'low' : 'side' };
  if (dy === 1 - HALF_H && (LOCKERS as readonly number[]).includes(x)) return { what: 'locker' };
  const plant = PLANTS.get(`${x},${dy}`);
  if (plant) return { what: 'plant', kind: plant };
  const prop = PROPS.get(`${x},${dy}`);
  return prop ? { what: 'prop', kind: prop } : { what: 'floor' };
}
/** 땅의 좌표로 묻는다. */
export const cabinThingAt = (x: number, y: number): CabinThing | null => CABIN_THINGS.find((t) => t.x === Math.floor(x) && t.dy === Math.floor(y) - CABIN.y) ?? null;
