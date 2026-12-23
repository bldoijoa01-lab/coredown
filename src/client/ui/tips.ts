import { FEATURES } from '../../core/config/features';
import { ItemId, getItemDefinition } from '../../core';
import { TIP_MATERIALS, materialUse } from './materialHints';

/** 기능을 처음 만나는 순간에 도담이 한 번만 건네는 짧은 팁. */
export interface Tip {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  /** 안내서에서 이어 읽을 항목. */
  readonly entry: string;
}

export interface TipState {
  readonly hasCore: boolean;
  readonly shipBase: boolean;
  readonly turrets: number;
  /** '불시착' 말고 달성한 도전과제가 있는지. */
  readonly achieved: boolean;
  readonly satiety: number;
  /** 체력이 60% 아래인지. */
  readonly hurt?: boolean;
  readonly players: number;
  readonly night: boolean;
  /** 드론 격납고 자리가 있고 아직 안 지었는지. */
  readonly hangarSite: boolean;
  readonly hangarBuilt: boolean;
  readonly touch: boolean;
  /** 전기가 모자란 포탑이 있는지. */
  readonly powerShort: boolean;
  /** 가방에 든 귀한 재료. */
  readonly materials: ReadonlySet<ItemId>;
}

export const SATIETY_TIP_AT = 40;

interface Rule extends Omit<Tip, 'text'> {
  readonly when: (s: TipState) => boolean;
  readonly pc: string;
  readonly touch?: string;
}

const RULES: readonly Rule[] = [
  { id: 'power-short', title: '전기가 모자라', entry: 'power', when: (s) => FEATURES.power && s.powerShort,
    pc: '전기가 부족하면 포탑이 느려지거나 멈춰. 기지 곁에 연료 발전기나 태양광 패널을 지으면 저절로 이어져.' },
  { id: 'power', title: '전기는 왜 필요할까', entry: 'power', when: (s) => FEATURES.power && s.turrets > 0,
    pc: '포탑은 전기가 있어야 쏴. 기지가 조금은 그냥 주지만 포탑이 늘면 모자라. 왼쪽 위 전기 숫자는 쓰는 양/만드는 양이야.' },
  { id: 'satiety', title: '배가 꺼져 가', entry: 'satiety', when: (s) => FEATURES.hunger && s.satiety <= SATIETY_TIP_AT,
    pc: '빵이나 열매를 손에 들고 좌클릭을 누르면 먹어. 텃밭을 만들면 계속 거둘 수 있어.',
    touch: '빵이나 열매를 손에 들고 화면을 길게 눌러 먹어. 텃밭을 만들면 계속 거둘 수 있어.' },
  { id: 'heal', title: '다쳤을 때', entry: `item:${ItemId.Berry}`, when: (s) => !FEATURES.hunger && s.hurt === true,
    pc: '잠깐 물러나서 5초만 안 맞으면 체력이 저절로 차. 급하면 열매나 빵을 손에 들고 좌클릭해서 먹어.',
    touch: '잠깐 물러나서 5초만 안 맞으면 체력이 저절로 차. 급하면 열매나 빵을 손에 들고 화면을 길게 눌러 먹어.' },
  { id: 'achievement', title: '도전과제', entry: 'advancements', when: (s) => s.achieved,
    pc: '방금 뭔가 해냈네. L을 누르면 다음에 노릴 것도 보여.', touch: '방금 뭔가 해냈네. 도전과제 버튼을 누르면 다음에 노릴 것도 보여.' },
  { id: 'handbook', title: '개척자 안내서', entry: 'start', when: (s) => s.hasCore,
    pc: '모르는 게 생기면 B를 눌러. 먼저 온 사람들이 남긴 안내서야.', touch: '모르는 게 생기면 안내서 버튼을 눌러. 먼저 온 사람들이 남긴 거야.' },
  { id: 'chat', title: '팀 채팅', entry: 'controls', when: (s) => s.players > 1,
    pc: 'Enter를 누르면 팀에게 말할 수 있어.', touch: '채팅 버튼으로 팀에게 말할 수 있어.' },
  { id: 'hangar', title: '드론 격납고 자리', entry: 'module:hangar', when: (s) => s.shipBase && s.hasCore && s.hangarSite,
    pc: '함선 오른쪽에 자리가 생겼어. 재료를 들고 우클릭해 넣으면 드론이 자원을 대신 모아 줘.',
    touch: '함선 오른쪽에 자리가 생겼어. 재료를 들고 상호작용하면 드론이 자원을 대신 모아 줘.' },
  { id: 'modules', title: '새 자리 두 곳', entry: 'module:antenna', when: (s) => s.hangarBuilt,
    pc: '왼쪽엔 통신 안테나, 아래엔 온실 자리가 생겼어. 안테나는 새 원정지를 찾아 줘.' },
  { id: 'signal', title: '신호 원인 보기', entry: 'signal', when: (s) => s.turrets > 0,
    pc: '시끄러울수록 놈들이 많이 와. F4를 누르고 색 타일을 가리키면 뭐가 시끄러운지 보여.', touch: '시끄러울수록 놈들이 많이 와. 가방 화면의 신호 버튼으로 원인을 볼 수 있어.' },
  { id: 'map', title: '지도와 핀', entry: 'map', when: (s) => s.night || s.turrets > 0,
    pc: 'M으로 지도를 열고 핀을 꽂아 둬. 어두워도 방향을 안 잃어.', touch: '지도를 열고 핀을 꽂아 둬. 어두워도 방향을 안 잃어.' },
];

/** 지금 조건이 맞고 아직 안 본 팁 가운데 첫 번째. */
export function nextTip(state: TipState, seen: ReadonlySet<string>): Tip | null {
  const rule = RULES.find((r) => !seen.has(r.id) && r.when(state));
  if (!rule) {
    const found = TIP_MATERIALS.find((id) => state.materials.has(id) && materialUse(id) && !seen.has(`material:${id}`));
    if (found === undefined) return null;
    return { id: `material:${found}`, title: `${getItemDefinition(found).displayName} 얻었네`, entry: `item:${found}`, text: `이런 데 써: ${materialUse(found)}. 손에 들면 아래에 쓰는 곳이 나와.` };
  }
  return { id: rule.id, title: rule.title, entry: rule.entry, text: state.touch ? rule.touch ?? rule.pc : rule.pc };
}
