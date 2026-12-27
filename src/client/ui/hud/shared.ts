import type { Cast } from '../../audio/narrator';
import type { Inventory } from '../../../core/items/inventory';
import { BOSS_NAMES, bossForNight } from '../../../core/simulation/bosses';
import { NAMED_RAIDS } from '../../../core/simulation/namedRaids';
import { isTouchDevice, keyboardWording, touchWording } from '../../input/touchControls';
import { isKeyboardMode } from '../../input/keyboardAim';
import type { SlotRef } from '../../../core/simulation/playerState';
import { ItemId, isStackEmpty, type GameSimulation } from '../../../core';

/** 키보드 기준 문구를 지금 기기에 맞춘다. */
export const deviceWording = (text: string): string => (isTouchDevice() ? touchWording(text) : isKeyboardMode() ? keyboardWording(text) : text);
/** 상태판에 이름을 보여 줄 팀원 수. */
export const TEAM_ROWS = 5;
export const RADIO_INCOMING_SEC = 0.25;
export const RADIO_TUCK_SEC = 10;
export const RADIO_CHARS_PER_SEC = 110;

export interface HudVisualControls {
  getQualityLabel(): string;
  cycleQuality(): void;
  isPowerOverlayEnabled(): boolean;
  togglePowerOverlay(): void;
  isBuildOverlayEnabled(): boolean;
  toggleBuildOverlay(): void;
  isOxygenOverlayEnabled(): boolean;
  toggleOxygenOverlay(): void;
  isSignalOverlayEnabled(): boolean;
  toggleSignalOverlay(): void;
  isSfxEnabled?(): boolean;
  toggleSfx?(): void;
  isBgmEnabled?(): boolean;
  toggleBgm?(): void;
  isVoiceEnabled?(): boolean;
  toggleVoice?(): void;
}


export interface HudActions {
  onOpenLobby(): void;
  /** 화면에서 고른 칸을 키보드·휠 입력과 맞춘다. */
  onHotbarPicked?(slot: number): void;
  onCopyInviteLink(): void;
  onRecoverFromBackup(): void;
  onNewSeed(): Promise<void>;
  onCraftFeedback?(): void;
  /** 제작소에서 만들던 것이 완성됐을 때. */
  onWorkDone?(): void;
  /** 팀이 전설 장비를 처음 찾았을 때. */
  onRelicFound?(): void;
  /** 새 무전이 들어오기 시작할 때. */
  /** 큰 적이 처음 나타났을 때. */
  onBoss?: () => void;
  onRadio?(): void;
  /** 교신 글자가 새로 찍힐 때(두 글자마다 한 번) */
  onRadioChar?(char: string): void;
  /** 나레이션이 흐르는 중이면 교신은 기다린다. */
  isStoryTelling?(): boolean;
  /** 도담의 교신이 끊긴다. */
  onRadioLost?(): void;
  onStory?(cue: string): void;
  /** 교신이 막 시작됐다. `story`면 이야기에 드는 말이라 소리 내어 읽는다. */
  /** 배 안의 사람이 말하거나(`person`은 그 이름) 물건을 살펴본다. 빈 글이면 말이 끊겼다. */
  onCabinLine?(text: string, who: Cast): void;
  /** 말하던 것을 부드럽게 접는다. */
  onRadioCut?(): void;
  /** 지금 소리 내어 말하는 이. */
  voiceOf?(): Cast | null;
  onRadioLine?(text: string, story: boolean): void;
  /** 구조선에서 무엇을 살펴보거나 말을 걸었을 때. */
  onCabin?(id: string): void;
}


/** 배낭을 벗어 넘친 칸도 물건이 있으면 보인다. */
export const shownSlots = (bag: Inventory): number => bag.getSlotsSnapshot().reduce((last, s, i) => (isStackEmpty(s) ? last : Math.max(last, i + 1)), bag.usableSlots);
export const bagRoom = (bag: Inventory): string => `${bag.getSlotsSnapshot().filter((s) => !isStackEmpty(s)).length}/${bag.usableSlots}칸`;

export interface HeldSlot extends SlotRef {
  readonly id: ItemId;
  readonly chest: string;
  /** 들고 있는 수량. null이면 칸에 있는 전부. */
  readonly take: number | null;
}

/** 미니맵 한 변에 보이는 칸. 화면에 보이는 것보다 두 배쯤 넓다. */
export const MINIMAP_TILES = 72;

/** 지도에 그릴 습격 방향. 밤 습격은 낮부터 오늘 밤의 방향을 모두 보여 준다. */
export function raidDirections(sim: GameSimulation): { angle: number; name: string }[] {
  const n = sim.nights;
  if (n?.planned) return n.sent < n.waves ? n.attacks.map((a) => ({ angle: a.directionRad, name: a.raid ? NAMED_RAIDS[a.raid].name : '돌격형' })) : [];
  return sim.threat.isWarningActive ? [{ angle: sim.threat.upcomingDirectionRad, name: '' }] : [];
}

/** 오늘 밤에 오는 보스. 대습격 밤은 공성 대장이 이끈다. */
export const tonightBoss = (sim: GameSimulation) => (sim.nights && !sim.nights.great ? bossForNight(sim.nights.night) : null);
export const nightAttackText = (sim: GameSimulation): string => {
  const boss = tonightBoss(sim);
  const attacks = (sim.nights?.attacks ?? []).map((a) => `${a.directionLabel} ${a.raid ? NAMED_RAIDS[a.raid].name : '돌격형'}`).join(' + ');
  return boss ? `보스 ${BOSS_NAMES[boss]} · ${attacks}` : attacks;
};

export function raidMapLabel(sim: GameSimulation): string {
  if (sim.nights?.planned) return raidDirections(sim).length ? `오늘 밤 ${nightAttackText(sim)}` : '';
  return sim.threat.isWarningActive ? `${sim.threat.upcomingDirectionLabel} 방향 습격 예고` : '';
}

export const escapeText = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
