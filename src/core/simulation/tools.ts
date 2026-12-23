/** 탐험 도구: 고대 칩으로 만들고 두 개까지 착용한다. 값은 초안이다. */
import { ItemId } from '../items/itemTypes';

export const TOOL_GEAR: ReadonlyArray<{ readonly id: ItemId; readonly effect: string }> = [
  { id: ItemId.Backpack, effect: '코어에서 30칸 넘게 나가 캔 것과 낮 사건 보상이 50% 늘어요.' },
  { id: ItemId.Detector, effect: '큰 지도(M)에 원정지와 낮 사건의 이름·거리가 보여요.' },
  { id: ItemId.SignalBeacon, effect: 'H 키로 어디서든 기지로 돌아와요. 2분마다 한 번.' },
  { id: ItemId.RocketBoots, effect: '25% 빨리 걷고 구르기가 1.4배 멀리 가요.' },
];
export const isToolGear = (id: ItemId): boolean => TOOL_GEAR.some((t) => t.id === id);
export const TOOL_GEAR_FX = { SLOTS: 2, FAR: 30, BACKPACK: 1.5, RECALL_COOLDOWN: 120, BOOTS_SPEED: 1.25, BOOTS_DASH: 1.4 } as const;
