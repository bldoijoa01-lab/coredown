import { SkyClock } from './skyClock';
import type { Inventory } from '../../core/items/inventory';
import { CLIMATE, CLIMATES } from '../../core/simulation/climate';
import { trimSlots, wornSlot, forgeText, weaponFor } from '../../core/combat/forge';
import { characterSignature, renderCharacterPanel } from './characterPanel';
import { benchSignature, levelTag, newBenchState, renderAssembleBench, renderProcessBench } from './assembleBench';
import { forgeLevel } from '../../core/combat/crafted';
import { packStock } from '../../core/items/materialLevel';
import type { ItemStack } from '../../core/items/itemTypes';
import { BOSS_HINTS, BOSS_NAMES, bossForNight } from '../../core/simulation/bosses';
import { gatherHexes, setGatherProgress } from './gatherHex';
import { renderCraftPanel, updateCraftProgress, type CraftTab } from './craftPanel';
import { WorkBubbles } from './workBubbles';
import { BuildingPanel } from './buildingPanel';
import { BUFF_NAMES } from '../../core/simulation/farming';
import { NAMED_RAIDS } from '../../core/simulation/namedRaids';
import { nextPrologueWave } from '../../core/simulation/prologue';
import { SATIETY } from '../../core/simulation/farming';
import { SkillBar } from './skillBar';
import { isTouchDevice, keyLabel, keyboardWording, touchWording } from '../input/touchControls';
import { isKeyboardMode } from '../input/keyboardAim';
import { AdvancementTree } from './advancementTree';
import { Handbook } from './handbook';
import { itemEntryId } from './handbookData';
import { TipCard } from './tipCard';
import { RelicCard } from './relicCard';
import { DawnPanel } from './dawnPanel';
import { JobPanel } from './jobPanel';
import { TreePanel } from './treePanel';
import { REWARDS, TIP_MATERIALS, materialUse, rewardUse } from './materialHints';
import { TOOL_GEAR, TOOL_GEAR_FX } from '../../core/simulation/tools';
import { findRelic } from '../../core/simulation/relics';

import { interactPrompt, type Prompt } from './interactPrompt';
import { keyGuide } from './keyGuide';
import { PLAYER_LEVEL, levelXpFor } from '../../core';
import { RADIO_CALLER, hasStarterGear, growthTask, starterTask, lessonTask } from './starterTask';
import { loadPins, savePins, togglePin, type MapPin } from './mapPins';
import { WorldMapView } from './worldMapView';
import type { SlotRef } from '../../core/simulation/playerState';
import {
  BALANCE,
  BIOME_NAMES,
  floorName, wardenName,
  openedByCore,
  openedByEra,
  CORE_LEVELS,
  CORE_UPGRADE_COSTS,
  CORE_FORTIFY_COST,
  BUILD_FX,
  DIFFICULTY_MODIFIERS,
  GamePhase,
  HOTBAR_SLOT_COUNT,
  ItemId,
  ROCKET_STAGE_SPECS,
  ToolKind,
  getItemDefinition,
  getObjectDefinition,
  getWeaponByItemId,
  isStackEmpty,
  type GameSimulation,
  type IGameTransport,
  type RaidReportEntry,
  type TileCoord,
  tileEquals,
  TileObjectType,
  tileKey,
  WEATHER_LABELS,
  WEATHER_NOTICES,
  type Weather,
  timeLabel as timeLabelFor,
  ADVANCEMENTS,
  advancementFlag,
  MAX_TIER } from '../../core';
import { getHudIconUrl, getItemIconUrl } from './pixelUiSprites';
import { formatSignalRadius, SIGNAL_CHANNELS } from './signalPresentation';
import { RoomJournalPanel } from './roomJournal';
import { RoomBoardPanel } from './roomBoard';
import { play } from './play';


/** 키보드 기준 문구를 지금 기기에 맞춘다. */
const deviceWording = (text: string): string => (isTouchDevice() ? touchWording(text) : isKeyboardMode() ? keyboardWording(text) : text);
/** 상태판에 이름을 보여 줄 팀원 수. */
const TEAM_ROWS = 5;
const RADIO_INCOMING_SEC = 0.25;
const RADIO_TUCK_SEC = 10;
const RADIO_CHARS_PER_SEC = 110;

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
}


/** 배낭을 벗어 넘친 칸도 물건이 있으면 보인다. */
const shownSlots = (bag: Inventory): number => bag.getSlotsSnapshot().reduce((last, s, i) => (isStackEmpty(s) ? last : Math.max(last, i + 1)), bag.usableSlots);
const bagRoom = (bag: Inventory): string => `${bag.getSlotsSnapshot().filter((s) => !isStackEmpty(s)).length}/${bag.usableSlots}칸`;

interface HeldSlot extends SlotRef {
  readonly id: ItemId;
  readonly chest: string;
  /** 들고 있는 수량. null이면 칸에 있는 전부. */
  readonly take: number | null;
}

/** 미니맵 한 변에 보이는 칸. 화면에 보이는 것보다 두 배쯤 넓다. */
const MINIMAP_TILES = 72;

/** 지도에 그릴 습격 방향. 밤 습격은 낮부터 오늘 밤의 방향을 모두 보여 준다. */
function raidDirections(sim: GameSimulation): { angle: number; name: string }[] {
  const n = sim.nights;
  if (n?.planned) return n.sent < n.waves ? n.attacks.map((a) => ({ angle: a.directionRad, name: a.raid ? NAMED_RAIDS[a.raid].name : '돌격형' })) : [];
  return sim.threat.isWarningActive ? [{ angle: sim.threat.upcomingDirectionRad, name: '' }] : [];
}

/** 오늘 밤에 오는 보스. 대습격 밤은 공성 대장이 이끈다. */
const tonightBoss = (sim: GameSimulation) => (sim.nights && !sim.nights.great ? bossForNight(sim.nights.night) : null);
const nightAttackText = (sim: GameSimulation): string => {
  const boss = tonightBoss(sim);
  const attacks = (sim.nights?.attacks ?? []).map((a) => `${a.directionLabel} ${a.raid ? NAMED_RAIDS[a.raid].name : '돌격형'}`).join(' + ');
  return boss ? `보스 ${BOSS_NAMES[boss]} · ${attacks}` : attacks;
};

function raidMapLabel(sim: GameSimulation): string {
  if (sim.nights?.planned) return raidDirections(sim).length ? `오늘 밤 ${nightAttackText(sim)}` : '';
  return sim.threat.isWarningActive ? `${sim.threat.upcomingDirectionLabel} 방향 습격 예고` : '';
}

const escapeText = (text: string): string => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export class Stage1Hud {
  private readonly root: HTMLElement;
  private transport: IGameTransport;
  private readonly actions: HudActions;
  private readonly visualControls?: HudVisualControls;

  private readonly statusEl: HTMLElement;
  public readonly buildingPanel = new BuildingPanel(() => this.transport);
  private readonly bossBar: HTMLElement;
  private bossShown = -1;
  private rewardSeen: { seed: number; counts: number[] } | null = null;
  private readonly bannerEl: HTMLElement;
  private readonly skyClock = new SkyClock();
  private readonly skyNote = document.createElement('div');
  private skyNoteHtml = '';
  private skyNoteNext = '';
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapButton = document.createElement('button');
  private readonly mapView = new WorldMapView();
  private readonly fullMapModalEl: HTMLElement;
  private readonly fullMapCanvas: HTMLCanvasElement;
  private readonly mapFocusLabel = document.createElement('span');
  private readonly mapReset = document.createElement('button');
  private mapFocus: { coord: TileCoord; label: string } | null = null;
  private readonly reportButton = document.createElement('button');
  public readonly journal: RoomJournalPanel;
  public readonly board: RoomBoardPanel;
  private readonly reportPanel: HTMLElement;
  private readonly reportBody = document.createElement('div');
  private renderedReportWave: number | null = null;
  private readonly bottomDockEl: HTMLElement;
  private readonly bottomMetaEl: HTMLElement;
  private readonly skillBar = new SkillBar();
  private readonly hotbarEl: HTMLElement;
  private readonly integratedModalEl: HTMLElement;
  private readonly sideModalEl: HTMLElement;
  /** 상자 창을 다시 그릴 때 이전 이름 표시 이벤트를 끊는다. */
  private storageEvents = new AbortController();
  private shownHotbar: { set: number; index: number; counts: readonly number[] } | null = null;
  private shownHp = 0;
  private readonly centerBannerEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly signalPanel: HTMLElement;
  private readonly signalCaption = document.createElement('p');
  private readonly signalValues = SIGNAL_CHANNELS.map(() => document.createElement('span'));
  private readonly starterCard = document.createElement('section');
  private starterSig = '';
  /** 지금 받는 무전. 같은 말이면 재료 숫자가 바뀌어도 다시 찍지 않는다. */
  private radioText = '';
  /** 이번 월드에서 이미 들려준 교신. 상황이 오가도 처음부터 다시 말하지 않는다. */
  private readonly radioHeard = new Set<string>();
  private radioElapsed = 0;
  private radioIdle = 0;
  private radioLater = false;
  private readonly advancements: AdvancementTree;
  private readonly handbook: Handbook;
  private readonly tips: TipCard;
  private readonly relicCard: RelicCard;
  private readonly dawnPanel: DawnPanel;
  private readonly jobPanel: JobPanel;
  private readonly treePanel: TreePanel;
  /** 아직 안 열린 제작법까지 펼쳐 볼지. */
  private showAllRecipes = false;
  private gearedSeed: number | null = null;
  private geared = false;
  private readonly keyGuideEl = document.createElement('ul');
  private keyGuideSig = '';
  private readonly promptEl = document.createElement('div');
  private promptSig = '';
  private readonly bench = newBenchState();
  private readonly gatherEl = document.createElement('div');
  private gatherSig = '';
  private gatherAt = { x: 0, y: 0 };
  private prompt: Prompt | null = null;
  private lastAim: TileCoord | null = null;
  /** 조작 안내용: 이 월드에서 처음 선 자리와, 거기서 걸어 나가 봤는지. */
  private walkStart: { x: number; y: number } | null = null;
  private walked = false;
  /** Esc 세션 메뉴에 붙는 화면·소리 설정. */
  public readonly settingsElement = document.createElement('div');
  private readonly dockActions = document.createElement('div');
  private treeCheckAt = 0;
  private readonly bagButton = document.createElement('button');
  private readonly mapCaption = document.createElement('div');
  private readonly skyCaption = document.createElement('div');
  private lastSettingsSig = '';
  private lastSelection = '';
  private slotPeekUntil = 0;

  public showMenu = false; // Integrated inventory + crafting (v0.5 §7-1)
  public showFullMap = false; // Full Fog of War map (M key)
  /** 전체 지도 확대 단계: 표본 하나가 차지하는 타일 수. */
  private mapZoom = .5;
  /** 큰 지도를 끌어 옮긴 자리. null이면 나를 따라간다. */
  private mapPan: { x: number; y: number; layer: number } | null = null;
  private pins: MapPin[] = [];
  private pinSeed: number | null = null;
  /** 고르기 전에는 창과 곡괭이가 없을 때 '골라 만들기'를 먼저 보인다. */
  private craftTab: CraftTab | null = null;
  private craftPick = '';
  private readonly workBubbles: WorkBubbles;

  private toastTimer = 0;
  private lastUiSync = 0;
  private minimapTimer = 0;

  private lastStatusSig = '';
  private lastWeather: { sim: GameSimulation; weather: Weather } | null = null;
  private lastBannerSig = '';
  private lastHotbarSig = '';
  private lastMenuSig = '';
  private lastSideSig = '';
  /** 상자 화면에서 집어 든 칸. 실제 아이템은 놓을 때 한 번에 옮긴다. */
  private heldSlot: HeldSlot | null = null;
  private heldGhost: HTMLElement | null = null;
  private pointer = { x: 0, y: 0 };
  private lastCenterSig = '';

  constructor(
    root: HTMLElement,
    transport: IGameTransport,
    actions: HudActions,
    visualControls?: HudVisualControls,
  ) {
    this.root = root;
    this.transport = transport;
    this.actions = actions;
    this.visualControls = visualControls;

    this.statusEl = this.createEl('div', 'panel status-panel');
    this.bannerEl = this.createEl('div', 'panel threat-banner safe');
    this.bossBar = this.createEl('div', 'boss-bar');
    this.bossBar.hidden = true;

    const topRight = this.createEl('div', 'top-right-stack');
    const minimapPanel = this.minimapButton;
    minimapPanel.setAttribute('aria-label', keyLabel('전체 지도 열기 (M)'));
    minimapPanel.className = 'panel minimap-wrap';
    minimapPanel.title = '클릭 또는 M키로 전체 지도 열기';
    minimapPanel.addEventListener('click', () => this.toggleFullMap());
    const mmTitle = this.mapCaption;
    mmTitle.className = 'muted';
    mmTitle.textContent = keyLabel('지도 (M)');
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.setAttribute('aria-hidden', 'true');
    this.minimapCanvas.className = 'minimap-canvas';
    this.skyCaption.className = 'sky-caption';
    minimapPanel.append(this.skyCaption, this.minimapCanvas, mmTitle);

    this.starterCard.className = 'panel starter-card';
    this.starterCard.setAttribute('aria-label', '관제사 무전 · 지금 할 일');
    this.starterCard.hidden = true;
    this.root.append(this.starterCard);
    this.starterCard.addEventListener('click', (event) => {
      if (!(event.target as Element).closest('.radio-head') || !this.radioLater) return;
      this.radioIdle = 0;
      this.starterCard.classList.toggle('tucked');
    });
    const skyRow = document.createElement('div');
    skyRow.className = 'sky-row';
    skyRow.append(this.skyClock.el, minimapPanel);
    this.skyNote.className = 'panel sky-note';
    this.skyNote.hidden = true;
    topRight.append(skyRow, this.skyNote);
    const showLocation = (coord: TileCoord, title: string) => {
      this.focusMap(coord, `${title} · (${coord.x}, ${coord.y})`);
    };
    const explored = (coord: TileCoord) => this.transport.getSimulation().isWorldExplored(coord.x, coord.y, coord.layer);
    this.journal = new RoomJournalPanel(this.root, showLocation, explored);
    this.board = new RoomBoardPanel(this.root, showLocation, explored, () => this.transport.getSimulation().player.currentTileCoord);
    topRight.append(this.journal.button);
    topRight.append(this.board.button);
    this.reportButton.className = 'panel hud-control raid-report-button';
    this.reportButton.textContent = '피해 보고';
    this.reportButton.hidden = true;
    this.reportButton.setAttribute('aria-expanded', 'false');
    this.reportButton.setAttribute('aria-controls', 'raid-report');
    this.reportButton.onclick = () => {
      if (!this.reportPanel.hidden) { this.hideRaidReport(); return; }
      this.closePanels();
      this.reportPanel.hidden = false;
      this.reportButton.setAttribute('aria-expanded', 'true');
      reportClose.focus();
    };
    topRight.append(this.reportButton);
    this.reportPanel = this.createEl('section', 'panel raid-report');
    this.reportPanel.id = 'raid-report';
    this.reportPanel.setAttribute('aria-labelledby', 'raid-report-heading');
    this.reportPanel.hidden = true;
    const reportHeader = document.createElement('header');
    const reportHeading = document.createElement('h2');
    reportHeading.id = 'raid-report-heading';
    reportHeading.textContent = '습격 피해 보고';
    const reportClose = document.createElement('button');
    reportClose.className = 'hud-control';
    reportClose.textContent = '닫기';
    reportClose.onclick = () => { this.hideRaidReport(); this.reportButton.focus(); };
    reportHeader.append(reportHeading, reportClose);
    this.reportPanel.append(reportHeader, this.reportBody);
    // 큰 지도(M): 화면을 다 채우고 버튼과 범례만 위에 띄운다.
    this.fullMapModalEl = this.createEl('div', 'fullmap-modal');
    this.fullMapModalEl.style.display = 'none';
    const mapButton = (text: string, label: string, act: () => void): HTMLButtonElement => {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = text; button.setAttribute('aria-label', label); button.onclick = act;
      return button;
    };
    const fmClose = mapButton(keyLabel('닫기 (M)'), '지도 닫기', () => this.toggleFullMap());
    fmClose.dataset.mapClose = '';
    fmClose.className = 'fullmap-close';
    this.fullMapCanvas = document.createElement('canvas');
    this.fullMapCanvas.className = 'fullmap-canvas';
    this.fullMapCanvas.setAttribute('role', 'img');
    this.fullMapCanvas.setAttribute('aria-label', '행성 탐사 지도');
    this.mapReset.type = 'button';
    this.mapReset.textContent = '내 위치';
    this.mapReset.hidden = true;
    this.mapReset.onclick = () => { this.mapFocus = null; this.mapPan = null; this.renderFullMap(this.transport.getSimulation()); fmClose.focus(); };
    const zoomBy = (factor: number): void => {
      this.mapZoom = Math.min(4, Math.max(.5, this.mapZoom * factor));
      this.renderFullMap(this.transport.getSimulation(), 40);
    };
    const mapTools = document.createElement('div');
    mapTools.className = 'fullmap-tools';
    const hint = document.createElement('span');
    hint.textContent = isTouchDevice() ? '끌어서 둘러보기 · 누르면 핀' : 'WASD 걷기 · 끌어서 둘러보기 · 휠 확대 · 클릭 핀';
    this.mapFocusLabel.className = 'fullmap-focus';
    mapTools.append(mapButton('＋', '지도 확대', () => zoomBy(.5)), mapButton('－', '지도 축소', () => zoomBy(2)), this.mapReset, this.mapFocusLabel, hint);
    const fmLegend = document.createElement('div');
    fmLegend.className = 'fullmap-legend';
    fmLegend.innerHTML = [['#ffffff', '나'], ['#62f58a', '포탑'], ['#ffd78c', '건물'], ['#ff5252', '적'], ['#e04a64', '크리스탈'], ['#d8a27a', '철'], ['#a9c8ff', '티타늄'], ['#ff9c54', '습격 방향']]
      .map(([color, name]) => `<span><i style="background:${color}"></i>${name}</span>`).join('');
    this.fullMapCanvas.addEventListener('wheel', (event) => { event.preventDefault(); zoomBy(event.deltaY < 0 ? .5 : 2); }, { passive: false });
    this.wireMapDrag();
    this.fullMapModalEl.append(this.fullMapCanvas, fmClose, mapTools, fmLegend);

    this.integratedModalEl = this.createEl('div', 'integrated-modal');
    this.integratedModalEl.style.display = 'none';

    this.sideModalEl = this.createEl('div', 'side-modal');

    this.bottomDockEl = this.createEl('div', 'bottom-dock');
    this.bottomMetaEl = document.createElement('div');
    this.bottomMetaEl.className = 'bottom-meta';
    this.hotbarEl = document.createElement('div');
    this.hotbarEl.className = 'panel hotbar-panel';
    this.bottomDockEl.append(...([this.buildingPanel.element]), this.bottomMetaEl, this.hotbarEl);
    // 마우스가 핫바 위에 있어도 휠로 칸을 넘긴다.
    this.hotbarEl.addEventListener('wheel', (event) => {
      event.preventDefault();
      const current = this.transport.getSimulation().player.selectedHotbarIndex;
      this.pickHotbar((current + (event.deltaY > 0 ? 1 : -1) + HOTBAR_SLOT_COUNT) % HOTBAR_SLOT_COUNT);
    }, { passive: false });

    this.settingsElement.className = 'hud-settings';
    this.dockActions.className = 'dock-actions';
    this.bagButton.className = 'hud-control';
    this.bagButton.textContent = keyLabel('가방 E');
    this.bagButton.title = '가방·제작 (E/C)';
    this.bagButton.onclick = () => this.toggleMenu();
    const menuButton = document.createElement('button');
    menuButton.className = 'hud-control';
    menuButton.textContent = keyLabel('메뉴 Esc');
    menuButton.onclick = () => this.actions.onOpenLobby();
    this.advancements = new AdvancementTree(this.root);
    const advancementButton = document.createElement('button');
    advancementButton.className = 'hud-control';
    advancementButton.textContent = keyLabel('도전과제 L');
    advancementButton.onclick = () => this.toggleAdvancements();
    this.handbook = new Handbook(this.root);
    const handbookButton = document.createElement('button');
    handbookButton.className = 'hud-control handbook-button';
    handbookButton.textContent = keyLabel('안내서 B');
    handbookButton.onclick = () => this.toggleHandbook();
    this.tips = new TipCard(this.root, (entry) => this.openHandbook(entry));
    this.dawnPanel = new DawnPanel(this.root, {
      vote: (index) => { this.transport.requestVoteCard(index); this.update(0, true); },
      reroll: () => { this.transport.requestRerollCards(); this.update(0, true); },
      beforeOpen: () => this.closePanels(),
    });
    this.treePanel = new TreePanel(this.root, {
      act: (act, node) => { this.transport.requestTree(act, node); this.update(0, true); },
      chooseJob: () => this.jobPanel.open(this.transport.getSimulation()),
      beforeOpen: () => { this.showMenu = false; this.integratedModalEl.style.display = 'none'; },
    });
    this.jobPanel = new JobPanel(this.root, {
      choose: (job) => { this.transport.requestChooseJob(job); this.update(0, true); },
      beforeOpen: () => this.closePanels(),
    });
    topRight.append(this.dawnPanel.button);
    this.relicCard = new RelicCard(this.root, () => this.actions.onRelicFound?.());
    this.dockActions.append(handbookButton, advancementButton, this.bagButton, menuButton);
    this.root.append(this.dockActions);
    this.keyGuideEl.className = 'key-guide';
    this.keyGuideEl.setAttribute('aria-label', '지금 쓸 수 있는 키');
    this.root.append(this.keyGuideEl);
    this.promptEl.className = 'interact-prompt';
    this.promptEl.hidden = true;
    this.root.append(this.promptEl);
    this.workBubbles = new WorkBubbles(this.root, () => this.actions.onWorkDone?.());
    this.gatherEl.className = 'gather-hexes';
    this.gatherEl.hidden = true;
    this.root.append(this.gatherEl);

    this.centerBannerEl = this.createEl('div', 'panel center-banner');
    this.centerBannerEl.style.display = 'none';

    this.toastEl = this.createEl('div', 'toast-bar');
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.style.opacity = '0';
    this.signalPanel = this.createEl('section', 'signal-inspector');
    this.signalPanel.setAttribute('aria-label', '활동 신호 원인');
    this.signalPanel.hidden = true;
    const signalTitle = document.createElement('strong');
    signalTitle.textContent = '활동 신호 원인';
    const signalLegend = document.createElement('ul');
    for (const [i, { label, color }] of SIGNAL_CHANNELS.entries()) {
      const item = document.createElement('li');
      item.style.setProperty('--signal-color', color);
      item.append(label, this.signalValues[i]!);
      signalLegend.append(item);
    }
    this.signalPanel.append(signalTitle, this.signalCaption, signalLegend);

    this.forceRefresh();
  }

  public setTransport(transport: IGameTransport): void {
    this.transport = transport;
    this.journal.reset();
    this.board.reset();
    this.renderedReportWave = null;
    this.hideRaidReport();
    this.forceRefresh();
  }

  public get isRoomDialogOpen(): boolean { return this.journal.isOpen || this.board.isOpen; }

  private createEl(tag: string, className: string): HTMLElement {
    const el = document.createElement(tag);
    el.className = className;
    this.root.appendChild(el);
    return el;
  }

  /** 긴 안내는 읽을 시간을 더 준다. */
  /** 큰 일을 해냈을 때 화면 가운데에 잠깐 띄운다. */
  public celebrate(title: string, detail: string): void {
    const box = this.createEl('div', 'celebrate');
    const head = document.createElement('b'); head.textContent = title;
    const sub = document.createElement('span'); sub.textContent = detail;
    box.append(head, sub);
    setTimeout(() => box.remove(), 4200);
  }

  public showToast(message: string, duration = Math.min(9, Math.max(2.8, message.length * 0.07))): void {
    const text = deviceWording(message);
    if (this.toastEl.style.opacity !== '1' || this.toastEl.textContent !== text) {
      play(this.toastEl, [{ translate: '0 14px', scale: '.94' }, { translate: '0 -2px', scale: '1.02', offset: 0.6 }, { translate: '0 0', scale: '1' }], 220);
    }
    this.toastEl.textContent = text;
    this.toastEl.style.opacity = '1';
    this.toastTimer = duration;
  }

  public forceRefresh(): void {
    this.lastStatusSig = '';
    this.lastBannerSig = '';
    this.lastHotbarSig = '';
    this.lastMenuSig = '';
    this.lastSideSig = '';
    this.lastCenterSig = '';
    this.minimapTimer = 999;
    this.update(0.016, true);
  }

  public toggleMenu(): void {
    this.hideRaidReport();
    this.jobPanel.close();
    this.treePanel.close();
    this.dawnPanel.close();
    if (this.showFullMap) this.toggleFullMap();
    this.showMenu = !this.showMenu;
    this.lastMenuSig = '';
    this.update(0, true);
  }

  public toggleFullMap(): void {
    if (!this.showFullMap && (this.showMenu || this.sideModalEl.childElementCount)) this.closePanels();
    const hadFocus = this.fullMapModalEl.contains(document.activeElement);
    this.showFullMap = !this.showFullMap;
    this.hideRaidReport();
    this.jobPanel.close();
    this.treePanel.close();
    this.dawnPanel.close();
    this.mapFocus = null;
    this.mapPan = null;
    this.fullMapModalEl.style.display = this.showFullMap ? '' : 'none';
    this.root.classList.toggle('map-open', this.showFullMap);
    if (this.showFullMap) {
      this.renderFullMap(this.transport.getSimulation(), 60);
      this.fullMapModalEl.querySelector<HTMLButtonElement>('[data-map-close]')?.focus();
    } else if (hadFocus && !this.root.classList.contains('focus-play')) {
      this.minimapButton.focus();
    }
  }

  public toggleFocus(): void {
    const active = this.root.classList.toggle('focus-play');
    if (active) this.hideRaidReport();
    this.slotPeekUntil = 0;
    this.root.classList.remove('peek-slot');
    this.showToast(active ? '몰입 모드 · V로 화면 복원' : '기본 화면으로 돌아왔어요.', 1.8);
  }

  public get isHandbookOpen(): boolean { return this.handbook.isOpen; }

  public openHandbook(entryId?: string): void {
    const sim = this.transport.getSimulation();
    this.closePanels();
    this.handbook.open(sim.guideFlags, sim.player.name, entryId);
    this.update(0, true);
  }

  public toggleHandbook(): void {
    if (this.handbook.isOpen) this.handbook.close();
    else this.openHandbook();
  }

  public dismissOverlay(): boolean {
    if (this.handbook.isOpen) this.handbook.close();
    else if (this.buildingPanel.close()) return true;
    else if (this.treePanel.isOpen) this.treePanel.close();
    else if (this.jobPanel.isOpen) this.jobPanel.close();
    else if (this.dawnPanel.isOpen) this.dawnPanel.close();
    else if (this.advancements.isOpen) this.advancements.close();
    else if (this.showFullMap) this.toggleFullMap();
    else if (!this.reportPanel.hidden) { this.hideRaidReport(); this.reportButton.focus(); }
    else if (this.showMenu || this.hasOpenFacility()) this.closePanels();
    else return false;
    return true;
  }

  /** 가방·설비·지도 창이 열려 있으면 터치 조작을 감춘다. */
  public hasBlockingPanel(): boolean {
    return this.dawnPanel.isOpen || this.jobPanel.isOpen || this.treePanel.isOpen || this.showMenu || this.showFullMap || this.advancements.isOpen || this.handbook.isOpen || this.hasOpenFacility();
  }

  public toggleAdvancements(): void {
    if (this.advancements.isOpen) { this.advancements.close(); return; }
    this.closePanels();
    this.advancements.open();
    this.update(0, true);
  }


  private pickHotbar(slot: number): void {
    this.transport.requestSelectHotbar(slot);
    this.actions.onHotbarPicked?.(slot);
    this.lastHotbarSig = '';
    this.update(0, true);
  }

  public hasOpenFacility(): boolean {
    const p = this.transport.getSimulation().player;
    return (
      p.openChestCoord !== null ||
      p.openFurnaceCoord !== null ||
      p.openAssemblerCoord !== null ||
      p.openResearchCoord !== null ||
      p.openCoreConsole ||
      p.openRocketConsole
    );
  }

  public closePanels(): void {
    this.handbook.close();
    this.jobPanel.close();
    this.treePanel.close();
    this.dawnPanel.close();
    this.advancements.close();
    this.hideRaidReport();
    this.showMenu = false;
    this.showFullMap = false;
    this.mapFocus = null;
    this.mapPan = null;
    this.root.classList.remove('map-open');
    this.fullMapModalEl.style.display = 'none';
    this.transport.requestCloseModals();
    this.lastMenuSig = '';
    this.lastSideSig = '';
    this.update(0, true);
  }

  /** 귀한 재료나 칩이 늘면 무엇에 쓰는지 바로 알려 준다. */
  private announceRewards(sim: GameSimulation): void {
    const chips = sim.nights?.data ?? 0;
    const counts = [...REWARDS.map((id) => sim.teamCount(id)), chips];
    const before = this.rewardSeen;
    const seed = sim.world.seed;
    this.rewardSeen = { seed, counts };
    if (!before || before.seed !== seed) return;
    const gained = REWARDS.flatMap((id, i) => counts[i]! > before.counts[i]! ? [`${getItemDefinition(id).displayName} +${counts[i]! - before.counts[i]!} → ${rewardUse(id) || '보관해 둬요'}`] : []);
    if (chips > before.counts[REWARDS.length]!) gained.push(`고대 칩 +${chips - before.counts[REWARDS.length]!} → 다음 시대, 탐험 도구`);
    if (gained.length) this.showToast(`획득! ${gained.join(' / ')}`, 7);
  }

  /** 보스·대장·굴 주인과 싸우면 화면 위에 큰 체력바를 띄운다. 처음 나타나면 이름이 크게 뜬다. */
  private updateBossBar(sim: GameSimulation): void {
    this.announceRewards(sim);
    const near = (e: { x: number; y: number; layer: number }, range: number): boolean => e.layer === sim.player.layer && Math.hypot(e.x - sim.player.x, e.y - sim.player.y) <= range;
    const big = sim.enemies.filter((e) => e.boss ? !e.hive || near(e, 20) : (e.leader || (!!(e.den || e.warden) && near(e, 14))));
    const e = big.find((x) => x.boss) ?? big[0];
    this.bossBar.hidden = !e || this.showFullMap;
    if (!e) { this.bossShown = -1; return; }
    const name = e.hive ? '둥지 여왕' : e.boss ? BOSS_NAMES[e.boss] : e.den ? '괴수 굴 주인' : e.warden ? wardenName(e.kind) : '공성 대장';
    if (this.bossShown !== e.id) {
      this.bossShown = e.id;
      const title = document.createElement('b'); title.textContent = `⚠ ${name}`;
      const track = document.createElement('div'); track.className = 'boss-track';
      track.append(document.createElement('i'));
      this.bossBar.replaceChildren(title, track);
      this.bossBar.classList.remove('enter');
      void this.bossBar.offsetWidth;
      this.bossBar.classList.add('enter');
      this.actions.onBoss?.();
    }
    const fill = this.bossBar.querySelector('i')!;
    fill.style.width = `${Math.max(0, Math.min(100, (e.hp / e.maxHp) * 100))}%`;
  }

  public update(dt: number, force = false, signalTarget?: TileCoord, aim?: TileCoord): void {
    this.advancements.tick(dt);
    this.updateBossBar(this.transport.getSimulation());
    const live = this.transport.getSimulation();
    this.relicCard.update(dt, live.world, live.guideFlags, this.hasBlockingPanel());
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) {
        this.toastEl.style.opacity = '0';
      }
    }

    const now = performance.now();
    if (this.slotPeekUntil && now >= this.slotPeekUntil) {
      this.slotPeekUntil = 0;
      this.root.classList.remove('peek-slot');
    }
    if (!force && now - this.lastUiSync < 80) {
      return;
    }
    this.lastUiSync = now;

    const sim = this.transport.getSimulation();
    if (aim) this.lastAim = aim;
    this.renderKeyGuide(sim);
    this.renderPrompt(sim);
    this.renderGather(sim);
    this.workBubbles.update(sim, this.showFullMap);
    this.renderStatus(sim);
    this.renderThreatBanner(sim);
    this.renderSignalInspector(sim, signalTarget);
    this.renderRaidReport(sim);
    this.dawnPanel.update(sim, sim.phase !== GamePhase.ActiveDefense || sim.player.layer > 0 || !this.reportPanel.hidden || (this.hasBlockingPanel() && !this.dawnPanel.isOpen) ||
      sim.enemies.some((e) => !e.isNestGuard && !e.nightRoamer));
    this.treePanel.update(sim);
    this.jobPanel.update(sim, sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory || !!document.querySelector('.intro-cut:not(.out)') || !this.reportPanel.hidden || this.hasBlockingPanel() || (sim.player.layer <= 0 && (!!sim.nights?.dawn || sim.enemies.some((e) => !e.isNestGuard && !e.nightRoamer))));
    this.advancements.update(sim.world, sim.guideFlags);
    this.root.classList.toggle('show-dock', this.showMenu || sim.player.hp < sim.player.maxHp || !!(sim.coreState && sim.coreState.hp < sim.coreState.maxHp));
    this.renderBottomDock(sim);
    this.renderIntegratedModal(sim);
    this.renderSideModal(sim);
    this.renderCenterBanner(sim);
    this.renderStarterCard(sim);
    this.tickRadio(dt);
    this.updateTips(sim, dt);

    this.minimapTimer += Math.max(dt, 0.08);
    if (this.minimapTimer >= 0.1 || force) {
      this.minimapTimer = 0;
      if (this.showFullMap) this.renderFullMap(sim);
      else this.renderMinimap(sim);
    }
  }

  private renderSignalInspector(sim: GameSimulation, target?: TileCoord): void {
    this.signalPanel.hidden = !target || this.showFullMap || this.showMenu || this.hasOpenFacility() ||
      !this.reportPanel.hidden || sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory;
    if (this.signalPanel.hidden || !target) return;
    const source = sim.isWorldExplored(target.x, target.y, target.layer)
      ? sim.threat.signalSources.find(s => tileEquals(s.coord, target)) : undefined;
    let caption = sim.coreCoord ? '색이 표시된 타일을 가리켜 보세요.' : '코어를 설치하면 활동 신호를 볼 수 있어요.';
    if (source) {
      const object = sim.world.getTile(source.coord).object;
      const name = object === TileObjectType.None ? '작업 지점' : getObjectDefinition(object).displayName;
      const anchor = sim.coreCoord && tileEquals(source.anchor, sim.coreCoord) ? '코어' : '전초기지';
      caption = `${name} (${source.coord.x}, ${source.coord.y}) · ${anchor} 반경 증가`;
    }
    if (this.signalCaption.textContent !== caption) this.signalCaption.textContent = caption;
    for (const [i, { key }] of SIGNAL_CHANNELS.entries()) {
      const value = source?.[key] ?? 0;
      const text = !source ? '' : value === 0 ? ' —' : value < .05 ? ' 0.1타일 미만' : ` +${formatSignalRadius.format(value)}타일`;
      if (this.signalValues[i]!.textContent !== text) this.signalValues[i]!.textContent = text;
    }
  }

  /** 말풍선이 가리키는 건물. 정확히 겨누지 않아도 안내대로 열리게 한다. */
  public promptBuilding(sim: GameSimulation): { x: number; y: number } | null {
    const at = this.prompt && { x: Math.floor(this.prompt.x), y: Math.floor(this.prompt.y) };
    return at && this.buildingPanel.canOpen(sim, at.x, at.y) ? at : null;
  }

  /** 채집 창: 캐는 물건 둘레에 벌집처럼 붙는 재료와 차오르는 테두리. */
  private renderGather(sim: GameSimulation): void {
    const gather = this.hasBlockingPanel() ? null : sim.player.gather;
    const info = gather && sim.gatherInfo(gather);
    this.gatherEl.hidden = !info;
    if (!gather || !info) { this.gatherSig = ''; return; }
    const body = gather.tile ? null : sim.carcasses.find((c) => c.id === gather.carcass);
    this.gatherAt = gather.tile ? { x: gather.tile.x + 0.5, y: gather.tile.y + 0.5 } : body ? { x: body.x, y: body.y } : { x: gather.x, y: gather.y };
    const side = this.gatherAt.x < gather.x - 0.2 ? -1 : 1;
    const raw = sim.gatherLevel(gather), tools = new Map(info.items.map((y) => [y.id, { lock: sim.gatherLock(y), lv: sim.gatheredLevel(sim.player, y, raw) }]));
    const sig = JSON.stringify([info, side, gather.pick, gather.got, gather.base, raw, [...tools]]);
    if (sig !== this.gatherSig) {
      this.gatherSig = sig;
      // 같은 창에서 고르기만 바뀌면 칸이 다시 튀어나오지 않는다.
      this.gatherEl.classList.toggle('settled', gather.pick !== null || Object.keys(gather.got).length > 0);
      this.gatherEl.replaceChildren(...gatherHexes(`${info.title} · Lv${raw}`, info.items, gather, side, raw, tools, (id) => this.transport.requestPickGather(id)));
    }
    setGatherProgress(this.gatherEl, gather.pick === null ? null : (1 - gather.left / gather.total) * 100);
  }

  private renderPrompt(sim: GameSimulation): void {
    this.prompt = this.hasBlockingPanel() || !this.buildingPanel.element.hidden || sim.player.gather ? null : interactPrompt(sim, this.lastAim);
    // 만드는 중인 제작소에는 과정 말풍선이 대신 뜬다.
    const under = this.prompt && sim.world.anchorOf({ x: Math.floor(this.prompt.x), y: Math.floor(this.prompt.y), layer: sim.player.layer });
    if (under && sim.workJobs().some((job) => tileEquals(job.at, under))) this.prompt = null;
    const prompt = this.prompt;
    if (!prompt) return;
    const key = !isTouchDevice() ? deviceWording(prompt.key)
      : prompt.key.startsWith('우클릭') ? prompt.key.replace('우클릭', '상호작용') : prompt.key.startsWith('좌클릭') ? '터치' : prompt.key ? '가방' : '';
    const sig = JSON.stringify([prompt.title, key, prompt.action, prompt.items]);
    if (sig === this.promptSig) return;
    this.promptSig = sig;
    const title = document.createElement('b'); title.textContent = prompt.title;
    const line = document.createElement('span'); line.className = 'prompt-line';
    if (key) { const cap = document.createElement('kbd'); cap.textContent = key; line.append(cap); }
    line.append(prompt.action);
    const items = document.createElement('span'); items.className = 'prompt-items';
    items.append(...prompt.items.map(({ id, count }) => {
      const chip = document.createElement('i');
      const icon = document.createElement('img'); icon.src = getItemIconUrl(id); icon.alt = getItemDefinition(id).displayName;
      chip.append(icon, String(count));
      return chip;
    }));
    this.promptEl.replaceChildren(title, line, ...(prompt.items.length ? [items] : []));
  }

  /** 카메라가 움직여도 말풍선이 물건을 따라가도록 매 프레임 자리를 잡는다. null이면 숨긴다. */
  public placePrompt(project: ((x: number, y: number) => { x: number; y: number }) | null): void {
    this.workBubbles.place(this.showFullMap || this.hasBlockingPanel() ? null : project);
    if (project && !this.gatherEl.hidden) {
      const at = project(this.gatherAt.x, this.gatherAt.y);
      this.gatherEl.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    }
    const show = !!project && !!this.prompt && !this.hasBlockingPanel();
    this.promptEl.hidden = !show;
    if (!show) return;
    const at = project!(this.prompt!.x, this.prompt!.y);
    this.promptEl.style.left = `${Math.round(at.x)}px`;
    // 낮은 화면에서도 말풍선 윗부분이 화면 밖으로 나가지 않게 한다.
    const top = at.y - 8;
    this.promptEl.style.top = `${Math.round(top < 140 ? Math.max(top, this.promptEl.offsetHeight + 6) : top)}px`;
  }

  private renderKeyGuide(sim: GameSimulation): void {
    const p = sim.player;
    const held = getItemDefinition(p.inventory.getSlot(p.selectedHotbarSlot).id);
    const aim = this.lastAim;
    const target = aim && sim.isWithinReach(aim) ? sim.world.getTile(aim).object : TileObjectType.None;
    const def = getObjectDefinition(target);
    const hints = this.showFullMap ? [{ key: 'M', action: '지도 닫기' }] : keyGuide({
      panel: p.openChestCoord ? 'chest' : this.showMenu || this.hasOpenFacility() ? 'other' : null,
      downed: p.lifeState === 'downed',
      respawning: p.lifeState === 'respawning',
      canRevive: sim.getConnectedPlayers().some((o) => o.id !== p.id && o.lifeState === 'downed' &&
        o.layer === p.layer && Math.hypot(o.x - p.x, o.y - p.y) <= 2),
      target, mineable: def.primaryDrop !== ItemId.None && !def.isPlayerBuilt,
      removable: def.isPlayerBuilt && target !== TileObjectType.Core,
      category: held.category, tool: held.toolKind,
      placeable: held.placesObject !== TileObjectType.None,
      shipIdle: sim.hasShipBase && !sim.coreCoord,
      skills: sim.skillsOf(),
      ride: sim.player.riding ? '내리기' : sim.canRide() ? '타기' : undefined,
    });
    // 마우스를 쓰는 중에는 키보드로도 된다는 것을 알려 준다.
    const shown = isKeyboardMode()
      ? hints.map(({ key, action }) => ({ key: keyboardWording(key), action }))
      : p.openChestCoord || this.showMenu || this.showFullMap ? hints : [...hints, { key: 'F·G', action: '마우스 없이 채집·사용' }];
    const sig = JSON.stringify(shown);
    if (sig === this.keyGuideSig) return;
    this.keyGuideSig = sig;
    this.keyGuideEl.replaceChildren(...shown.map(({ key, action }) => {
      const li = document.createElement('li');
      const cap = document.createElement('kbd'); cap.textContent = key;
      const what = document.createElement('span'); what.textContent = action;
      li.append(what, cap);
      return li;
    }));
  }

  private renderStarterCard(sim: GameSimulation): void {
    const key = `coredown-geared-${sim.world.seed}`;
    if (this.gearedSeed !== sim.world.seed) {
      this.gearedSeed = sim.world.seed;
      this.walkStart = null;
      this.walked = false;
      this.radioHeard.clear();
      this.radioText = '';
      this.starterSig = '';
      try { this.geared = localStorage.getItem(key) === '1'; } catch { this.geared = false; }
    }
    if (!this.geared && hasStarterGear((id) => sim.player.inventory.countOf(id))) {
      this.geared = true;
      try { localStorage.setItem(key, '1'); } catch { /* 저장 공간이 없으면 이번 접속에만 기억한다. */ }
    }
    this.walkStart ??= { x: sim.player.x, y: sim.player.y };
    this.walked ||= Math.hypot(sim.player.x - this.walkStart.x, sim.player.y - this.walkStart.y) > 1.5 || sim.lessonProgress() > 0;
    const early = starterTask({
      shared: this.transport.mode !== 'local', geared: this.geared,
      hasCore: !!sim.coreCoord, turrets: sim.turrets.size, coreLevel: sim.coreState?.level ?? 1,
      flags: sim.guideFlags,
      // 제작대에서 만드는 중인 무기도 가진 것으로 본다. 앞 단계를 재료로 쓴 동안 '창 만들기'로 돌아가지 않는다.
      count: (id) => sim.teamCount(id) + (sim.nights?.orders ?? []).filter((o) => o.owner === sim.player.id && sim.orderSpec(o.id)?.item === id).length,
      teamBuild: true, firstNightDone: (sim.nights?.night ?? 1) > 1,
      night: sim.isNight(),
      players: sim.getConnectedPlayers().length,
      furnaces: sim.furnaces.size,
      shipBase: sim.hasShipBase,
      moved: this.walked,
      crates: sim.cargoCratesLeft,
      underAttack: sim.enemies.some((e) => !e.isNestGuard && !e.nightRoamer),
    });
    const level = sim.coreState?.level ?? 1;
    const nights = sim.nights;
    const word = (title: string, how: string) => ({ step: 0, total: 0, title, how, materials: [], craft: false });
    const alarm = nights?.fell
      ? word('코어가 다시 켜졌어', (nights.losses ?? 0) <= 1
        ? '괜찮아, 이번엔 함선이 전부 되살렸어. 놈들이 온 쪽에 벽을 두르고 포탑을 늘려. 다친 건물은 우클릭을 꾹 눌러 고치면 돼. 다음부터는 창고랑 건물을 잃어.'
        : '코어가 또 깨져서 창고와 건물을 잃었어. 며칠은 놈들이 약하니까 채굴기부터 다시 짓자.')
      : nights?.great && !nights.started ? word('대습격 준비', `${nights.forced ? '너무 오래 미뤘어. 놈들이 먼저 몰려온다! ' : ''}오늘 밤 세 방향에서 대장이 끼어 온다. 지도에서 방향을 보고 벽과 포탑을 채워. 다친 건 우클릭 꾹으로 고쳐.`) : null;
    // 첫 밤 뒤에는 기지를 올려 열리는 것을 하나씩 알려 주고, 연구소부터는 맡긴다.
    const handover = !nights || !sim.coreCoord || (nights.night <= 1 && level <= 1) ? null : growthTask({
      coreLevel: level, turrets: sim.turrets.size, labs: sim.researchStations.size, flags: sim.guideFlags,
      minerBuilt: sim.miners.size > 0, minerLinked: sim.minerLinked, count: (id) => sim.teamCount(id),
      era: sim.era, rocketBuilt: !!sim.rocketState,
    });
    const step = sim.lessonOf(), night = sim.isNight() && sim.player.layer <= 0;
    const lesson = step && !(step === 'job' && sim.player.layer <= 0 && (night || this.jobPanel.wasAsked)) ? lessonTask({ step, night, progress: sim.lessonProgress(), moved: this.walked, crates: sim.player.layer > 0 ? 0 : sim.cargoCratesLeft, count: (id) => sim.teamCount(id) }) : null;
    const task = lesson ?? alarm ?? early ?? handover;
    this.radioLater = !early && !lesson;
    this.starterCard.hidden = !task || this.jobPanel.isOpen || this.treePanel.isOpen || this.dawnPanel.isOpen || this.showMenu || this.showFullMap || this.hasOpenFacility();
    const sig = JSON.stringify([task, step, isKeyboardMode()]);
    if (sig === this.starterSig) return;
    this.starterSig = sig;
    if (!task) return;
    const make = (tag: string, text: string, className = ''): HTMLElement => {
      const el = document.createElement(tag); el.textContent = text; el.className = className; return el;
    };
    const materials = task.materials.map((m) => make('li', `${m.have >= m.need ? '✓' : '·'} ${m.name} ${m.have}/${m.need}`, m.have >= m.need ? 'done' : ''));
    const list = make('ul', '');
    list.append(...materials);
    const how = deviceWording(task.how);
    if (how !== this.radioText) {
      this.radioText = how;
      if (this.radioHeard.has(task.how)) this.radioElapsed = Infinity;
      else { this.radioHeard.add(task.how); this.radioElapsed = 0; this.radioIdle = 0; this.starterCard.classList.remove('tucked'); }
    }
    const head = make('div', '', 'radio-head');
    const face = make('span', '', 'radio-face'); face.setAttribute('aria-hidden', 'true');
    const who = make('small', '', 'radio-caller');
    who.append(make('b', RADIO_CALLER), make('span', lesson ? `배우기 ${task.step}/${task.total}` : task.total ? `교신 ${task.step}/${task.total}` : '교신 · 눌러서 접기·펴기'));
    const signal = make('span', '', 'radio-signal'); signal.setAttribute('aria-hidden', 'true');
    signal.append(make('i', ''), make('i', ''), make('i', ''));
    head.append(face, who, signal);
    const speech = make('p', '');
    const typed = make('span', '', 'radio-typed'); typed.setAttribute('aria-hidden', 'true');
    const rest = make('span', how, 'radio-rest'); rest.setAttribute('aria-hidden', 'true');
    speech.append(typed, rest, make('span', how, 'radio-full'));
    const bubble = make('div', '', 'radio-bubble');
    bubble.append(make('span', '수신 중', 'radio-incoming'), speech, ...(materials.length ? [list] : []));
    const coreNext = level < 3 ? openedByCore(level + 1) : [];
    const eraNext = coreNext.length ? [] : openedByEra(sim.era + 1);
    if (task === handover && (coreNext.length || eraNext.length)) {
      bubble.append(make('small', `다음에 열리는 것 · ${coreNext.length ? `코어 Lv.${level + 1}` : `${sim.era + 1}시대`}: ${(coreNext.length ? coreNext : eraNext).join(', ')}`, 'radio-next'));
    }
    if (task.craft) {
      const open = make('button', isTouchDevice() ? '제작 창 열기' : '제작 창 열기 (C)', 'hud-control') as HTMLButtonElement;
      open.type = 'button';
      open.onclick = () => { if (!this.showMenu) this.toggleMenu(); };
      bubble.append(open);
    }
    if (lesson && step !== 'job') {
      const skip = make('button', '배우기 건너뛰기', 'radio-skip') as HTMLButtonElement;
      skip.type = 'button';
      skip.onclick = () => { this.transport.requestSkipLesson(); this.forceRefresh(); };
      head.append(skip);
    }
    // 지금 할 일 하나는 말풍선을 접어도 크게 남는다.
    this.starterCard.replaceChildren(head, make('strong', task.title, 'radio-now'), bubble);
    this.paintRadio();
  }

  /** 수신 표시가 잠깐 뜬 뒤 글자가 차례로 찍힌다. 카드가 가려졌거나 착륙 연출 중에는 기다린다. */
  /** 첫 만남 팁. 교신이 찍히는 중이거나 창이 열려 있으면 기다린다. */
  private updateTips(sim: GameSimulation, dt: number): void {
    const busy = this.hasBlockingPanel() || !!document.querySelector('.intro-cut:not(.out), .flight-title:not([hidden])') ||
      this.starterCard.classList.contains('talking') || this.starterCard.classList.contains('incoming');
    this.tips.update(Math.max(dt, 0.08), {
      hasCore: !!sim.coreCoord, shipBase: sim.hasShipBase, turrets: sim.turrets.size,
      achieved: ADVANCEMENTS.some((a) => a.id !== 'start' && sim.guideFlags.has(advancementFlag(a.id))),
      satiety: sim.player.satiety, hurt: sim.player.isAlive && sim.player.hp < sim.player.maxHp * 0.6, players: sim.getConnectedPlayers().length, night: sim.isNight(), touch: isTouchDevice(),
      powerShort: sim.turrets.size > 0 && [...sim.turrets.keys()].some((key) => sim.power.satisfactionOf(key) < 1),
      materials: new Set([...TIP_MATERIALS, ItemId.Wood].filter((id) => sim.player.inventory.countOf(id) > 0)),
      noGather: !sim.guideFlags.has('gathered'),
    }, busy);
  }

  private tickRadio(dt: number): void {
    if (this.starterCard.hidden || !this.radioText || document.querySelector('.intro-cut:not(.out)')) return;
    if (this.radioElapsed >= RADIO_INCOMING_SEC + this.radioText.length / RADIO_CHARS_PER_SEC) {
      // 긴 목표는 잠시 뒤 접어 화면을 비워 둔다.
      if (this.radioLater && this.radioIdle < RADIO_TUCK_SEC && (this.radioIdle += dt) >= RADIO_TUCK_SEC) this.starterCard.classList.add('tucked');
      return;
    }
    if (this.radioElapsed === 0) this.actions.onRadio?.();
    const before = this.typedCount();
    this.radioElapsed += dt;
    const after = this.typedCount();
    // 모든 글자를 읽으면 너무 빨라 두 글자마다 한 음절만 낸다.
    if (after > before && Math.floor(after / 2) > Math.floor(before / 2)) this.actions.onRadioChar?.(this.radioText[after - 1] ?? '');
    this.paintRadio();
  }

  private typedCount(): number {
    return Math.min(this.radioText.length, Math.max(0, Math.floor((this.radioElapsed - RADIO_INCOMING_SEC) * RADIO_CHARS_PER_SEC)));
  }

  private paintRadio(): void {
    const typed = this.starterCard.querySelector('.radio-typed');
    const rest = this.starterCard.querySelector('.radio-rest');
    if (!typed || !rest) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const count = still ? this.radioText.length : Math.max(0, Math.floor((this.radioElapsed - RADIO_INCOMING_SEC) * RADIO_CHARS_PER_SEC));
    typed.textContent = this.radioText.slice(0, count);
    rest.textContent = this.radioText.slice(count);
    this.starterCard.classList.toggle('incoming', !still && this.radioElapsed < RADIO_INCOMING_SEC);
    this.starterCard.classList.toggle('talking', count < this.radioText.length);
  }

  private renderStatus(sim: GameSimulation): void {
    const tc = sim.player.currentTileCoord;
    const tile = sim.world.getTile(tc);
    const hp = Math.ceil(sim.player.hp);
    const maxHp = sim.player.maxHp;
    const dashPct = Math.round(
      100 * (1 - Math.min(1, sim.player.dashCooldownTimer / Math.max(0.1, sim.dashWait()))),
    );
    const o2 = Math.round(sim.player.oxygen);
    const maxO2 = Math.round(sim.player.maxOxygen);
    const showO2 = sim.player.inLowOxygenZone || sim.player.oxygen < sim.player.maxOxygen - 0.5;
    const hasTank = sim.player.inventory.countOf(ItemId.OxygenTank) > 0;
    const connected = sim.getConnectedPlayers();
    const teamSig = connected
      .map((p) => `${p.id}:${Math.ceil(p.hp)}:${p.lifeState}:${Math.ceil(p.downedTimer)}`)
      .join(',');
    const vc = this.visualControls;
    const visualSig = vc
      ? `${vc.getQualityLabel()}|${vc.isPowerOverlayEnabled() ? 1 : 0}${vc.isBuildOverlayEnabled() ? 1 : 0}${vc.isOxygenOverlayEnabled() ? 1 : 0}|${vc.isSfxEnabled ? (vc.isSfxEnabled() ? 1 : 0) : '-'}${vc.isBgmEnabled ? (vc.isBgmEnabled() ? 1 : 0) : '-'}`
      : '';

    const pw = sim.getCorePowerStats();
    const powerSig = pw
      ? `${Math.round(pw.supplyWatts)}/${Math.round(pw.demandWatts)}/${Math.round(pw.storedWs / 60)}/${Math.round(pw.satisfaction * 100)}`
      : '-';
    this.bagButton.classList.toggle('btn-active', this.showMenu);
    // 찍을 수 있는 스탯 칸이 있으면 가방 버튼에 점을 띄운다.
    if (performance.now() > this.treeCheckAt) {
      this.treeCheckAt = performance.now() + 1000;
      this.bagButton.classList.toggle('has-points', sim.treeReady());
    }
    // 시각과 날씨는 옆의 시계가 보여 준다. 미니맵 글자는 훈련장에서만 쓴다.
    const sky = sim.player.layer > 0 ? '훈련장' : '';
    this.skyClock.el.hidden = sim.player.layer > 0;
    this.skyClock.update(sim.timeOfDay, sim.day, timeLabelFor(sim.timeOfDay), WEATHER_LABELS[sim.weather]);
    if (this.skyCaption.textContent !== sky) this.skyCaption.textContent = sky;
    // 새로 연 월드의 첫 날씨는 맑음이 아닐 때만 알린다.
    const known = this.lastWeather?.sim === sim ? this.lastWeather.weather : 'clear';
    if (known !== sim.weather) this.showToast(`함선 AI · ${WEATHER_NOTICES[sim.weather]}`, 4);
    this.lastWeather = { sim, weather: sim.weather };
    const caption = keyLabel(`${floorName(sim.player.layer) ?? BIOME_NAMES[tile.biome]} · M`);
    if (this.mapCaption.textContent !== caption) this.mapCaption.textContent = caption;
    this.renderSettings(sim, visualSig);
    this.buildingPanel.update(sim);
    const level = sim.playerLevel(), levelPct = level >= PLAYER_LEVEL.TOP ? 100 : Math.floor(100 * (sim.levelXp() - levelXpFor(level)) / (levelXpFor(level + 1) - levelXpFor(level)));
    const sig = `${level}/${levelPct}|${powerSig}|${showO2 ? `${o2}/${maxO2}/${hasTank ? 1 : 0}` : 'o2ok'}|${hp}/${maxHp}|${dashPct}|${teamSig}|${Math.round(sim.player.satiety)}|${sim.player.eatTimer > 0 ? 1 : 0}|${sim.player.foodBuff ? Math.ceil(sim.player.foodBuffTimer / 60) : 0}|${sim.player.climate ?? ''}${Math.ceil(sim.player.exposure)}`;
    if (sig === this.lastStatusSig) {
      return;
    }
    this.lastStatusSig = sig;
    this.statusEl.innerHTML = '';
    // 다치면 체력 창이 움찔한다.
    if (hp < this.shownHp - 0.5 && !(sim.player.exposure >= CLIMATE.HOLD_SECONDS && hp > this.shownHp - 1.5)) play(this.statusEl, [{ translate: '0 0', filter: 'brightness(1.7)' }, { translate: '-4px 1px' }, { translate: '3px 0' }, { translate: '-2px 0' }, { translate: '0 0', filter: 'none' }], 240);
    this.shownHp = hp;

    const hpBar = document.createElement('div');
    hpBar.className = 'bar-wrap';
    hpBar.innerHTML = `<span class="bar-label" style="color:#ff9e94"><img class="hud-px-icon-sm" src="${getHudIconUrl('hp')}" alt="체력" /></span><div class="bar-track"><div class="bar-fill-hp" style="width:${(hp / maxHp) * 100}%"></div></div><span style="width:46px;text-align:right">${hp}/${maxHp}</span>`;

    const dashBar = document.createElement('div');
    dashBar.className = 'bar-wrap';
    dashBar.innerHTML = `<span class="bar-label" style="color:#8ee8ff"><img class="hud-px-icon-sm" src="${getHudIconUrl('dash')}" alt="대시" /></span><div class="bar-track"><div class="bar-fill-dash" style="width:${dashPct}%"></div></div><span style="width:46px;text-align:right">${dashPct === 100 ? '준비' : `${dashPct}%`}</span>`;

    const rowPower = document.createElement('div');
    rowPower.className = 'status-row power-readout';
    if (pw) {
      const sat = Math.round(pw.satisfaction * 100);
      rowPower.classList.toggle('low-power', sat < 100);
      const color = sat >= 100 ? '#9be564' : sat >= 50 ? '#ffe27a' : '#ff7a6e';
      const batt = pw.capacityWs > 0 ? ` · ${Math.round(pw.storedWs)}/${pw.capacityWs}Ws` : '';
      rowPower.innerHTML = `<strong style="color:${color};display:inline-flex;align-items:center;gap:3px"><img class="hud-px-icon-sm" src="${getHudIconUrl('power')}" alt="" />전기 ${Math.round(pw.demandWatts)}/${Math.round(pw.supplyWatts)}W</strong><span class="muted">${sat < 100 ? '부족!' : '쓰는 중'}${batt}</span>`;
      rowPower.title = `쓰는 전기 ${Math.round(pw.demandWatts)}W / 만드는 전기 ${Math.round(pw.supplyWatts)}W. 눌러서 설명 보기`;
      rowPower.style.cursor = 'pointer';
      rowPower.onclick = () => this.openHandbook('power');
    }
    if (sim.nights) {
      const row = this.createEl('div', 'bar-wrap level-row'), track = this.createEl('div', 'bar-track'), fill = this.createEl('div', 'bar-fill-level');
      row.title = `레벨 ${level} · 다음 레벨까지 ${levelPct}%`;
      fill.style.width = `${levelPct}%`;
      track.append(fill);
      const tag = this.createEl('b', '');
      tag.textContent = `Lv.${level}`;
      row.append(tag, track);
      this.statusEl.append(row);
    }
    this.statusEl.append(hpBar, dashBar);
    const food = Math.round(sim.player.satiety);
    const foodState = food >= SATIETY.FULL_AT ? '든든' : food <= SATIETY.HUNGRY_AT ? '배고파' : '';
    const foodRow = document.createElement('div');
    foodRow.className = 'bar-wrap';
    foodRow.title = food >= SATIETY.FULL_AT ? '든든해요: 이동 +10% · 채굴 +15% · 체력 재생' : food <= SATIETY.HUNGRY_AT ? '배고파요: 이동·채굴 -10%' : '포만감';
    const buff = sim.player.foodBuff ? ` <span class="tank-tag">${BUFF_NAMES[sim.player.foodBuff]} ${Math.ceil(sim.player.foodBuffTimer / 60)}분</span>` : '';
    foodRow.innerHTML = `<span class="bar-label"><img class="hud-px-icon-sm" src="${getItemIconUrl(ItemId.Bread)}" alt="포만감" /></span><div class="bar-track"><div class="bar-fill-food${food <= SATIETY.HUNGRY_AT ? ' low' : ''}" style="width:${food}%"></div></div><span style="min-width:46px;white-space:nowrap;text-align:right">${sim.player.eatTimer > 0 ? '냠냠' : foodState || food}${buff}</span>`;
    if (sim.player.climate) {
      const c = CLIMATES[sim.player.climate], bare = 1 - sim.shelterFor(sim.player), left = Math.ceil((CLIMATE.HOLD_SECONDS - sim.player.exposure) / Math.max(bare, 0.01));
      const row = this.createEl('div', `climate-row ${sim.player.climate}${bare > 0 && left <= 0 ? ' hurt' : ''}`), note = this.createEl('span', '');
      row.title = `${c.place}의 ${c.name}: ${c.wear}으로 만든 옷이 막아요`;
      const mark = this.createEl('b', '');
      mark.textContent = `${c.icon} ${c.name}`;
      note.textContent = bare <= 0 ? '옷이 막는 중' : left > 0 ? `${left}초 버팀` : '체력이 줄어요';
      row.append(mark, note);
      this.statusEl.append(row);
    }
    if (buff) { const row = document.createElement('div'); row.className = 'status-row'; row.innerHTML = buff; this.statusEl.appendChild(row); }

    // Compact teammate list when 2+ players connected
    if (connected.length >= 2) {
      const teamList = document.createElement('div');
      teamList.className = 'team-list';
      // 사람이 많으면 쓰러진 팀원부터 몇 명만 보여 상태판이 화면을 덮지 않게 한다.
      const mates = connected.filter((p) => p.id !== sim.localPlayerId)
        .sort((a, b) => Number(a.lifeState === 'alive') - Number(b.lifeState === 'alive'));
      for (const p of mates.slice(0, TEAM_ROWS)) {
        const tr = document.createElement('div');
        tr.className = 'team-row';
        tr.classList.toggle('rescue', p.lifeState !== 'alive');
        const stateTxt =
          p.lifeState === 'downed'
            ? `<span class="ing-missing">쓰러짐! ${sim.nights ? '' : `${Math.ceil(p.downedTimer)}s `}(${deviceWording('우클릭 길게')} 구조)</span>`
            : p.lifeState === 'respawning'
              ? `<span style="color:#8ee8ff">부활 ${Math.ceil(p.respawnTimer)}s</span>`
              : `<span class="muted">${Math.ceil(p.hp)}/${p.maxHp}</span>`;
        tr.innerHTML = `<span class="team-dot"></span><span style="flex:1"></span>${stateTxt}`;
        (tr.children[0] as HTMLElement).style.background = p.color;
        tr.children[1].textContent = p.name;
        teamList.appendChild(tr);
      }
      if (mates.length > TEAM_ROWS) {
        const more = this.createEl('div', 'team-row muted');
        more.textContent = `외 ${mates.length - TEAM_ROWS}명`;
        teamList.appendChild(more);
      }
      this.statusEl.appendChild(teamList);
    }
    // 팀원이 늘어 상태판이 길어지면 교신이 그 아래로 내려간다.
    this.starterCard.style.setProperty('--status-bottom', `${Math.round(this.statusEl.getBoundingClientRect().bottom) + 8}px`);
  }

  private renderTravel(sim: GameSimulation, panel: HTMLElement): void {
    if (!sim.outposts.length || !sim.coreCoord) return;
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = '전초기지로 순간이동';
    panel.appendChild(label);
    sim.outposts.forEach((o, i) => {
      const button = this.createEl('button', 'btn') as HTMLButtonElement;
      button.type = 'button';
      const far = Math.round(Math.hypot(o.x - sim.coreCoord!.x, o.y - sim.coreCoord!.y));
      const hit = sim.nights?.raidOn?.includes(`${o.x},${o.y},0`);
      button.textContent = `${sim.outpostRegion(o)?.name ?? ''} · ${far}칸${hit ? ' · 오늘 밤 노려짐!' : ''}`;
      button.onclick = () => this.transport.requestTravelOutpost(i);
      panel.appendChild(button);
    });
  }

  private renderCoreUpgrade(sim: GameSimulation, panel: HTMLElement, level: number): void {
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = `기지 업그레이드 · 코어 Lv.${level}`;
    if (level >= 3) { panel.append(label); this.renderFortify(sim, panel); return; }
    const next = (level + 1) as 2 | 3;
    const cost = CORE_UPGRADE_COSTS[next];
    const guide = this.createEl('p', 'core-upgrade-guide');
    guide.textContent = `새로 열려요: ${openedByCore(next).join('·')}. 건설 반경이 ${CORE_LEVELS[next].buildRadius}타일이 돼요. ${cost.map(({ id, count }) => `${getItemDefinition(id).displayName} ${Math.min(count, sim.teamCount(id))}/${count}`).join(' · ')}`;
    const button = document.createElement('button');
    const ready = cost.every(({ id, count }) => sim.teamCount(id) >= count);
    button.className = `btn ${ready ? 'btn-primary' : 'btn-disabled'}`;
    button.style.width = '100%';
    button.disabled = !ready;
    button.textContent = ready ? `코어 Lv.${next}로 올리기` : '재료가 더 필요해요';
    button.onclick = () => { this.transport.requestUpgradeCore(); this.forceRefresh(); };
    panel.append(label, guide, button);
    this.renderFortify(sim, panel);
  }

  /** 건설 30: 코어 강화. 할 수 있는 사람에게만 보인다. */
  private renderFortify(sim: GameSimulation, panel: HTMLElement): void {
    const more = `최대 체력 +${Math.round((BUILD_FX.CORE - 1) * 100)}%`, guide = this.createEl('p', 'core-upgrade-guide');
    if (sim.nights?.fortified) { guide.textContent = `강화한 코어 · ${more}`; panel.append(guide); return; }
    if (!sim.hasUnlock('build', BUILD_FX.FORTIFY)) return;
    guide.textContent = `코어 강화: ${more}. ${CORE_FORTIFY_COST.map(({ id, count }) => `${getItemDefinition(id).displayName} ${Math.min(count, sim.teamCount(id))}/${count}`).join(' · ')}`;
    const ready = CORE_FORTIFY_COST.every(({ id, count }) => sim.teamCount(id) >= count), button = document.createElement('button');
    button.className = `btn ${ready ? 'btn-primary' : 'btn-disabled'}`;
    button.style.width = '100%';
    button.disabled = !ready;
    button.textContent = ready ? '코어 강화하기' : '강화할 재료가 더 필요해요';
    button.onclick = () => { this.transport.requestFortifyCore(); this.forceRefresh(); };
    panel.append(guide, button);
  }

  /** 누가 창고를 얼마나 썼는지. 가장 최근 것부터 보여 준다. */
  private renderLedger(sim: GameSimulation, panel: HTMLElement): void {
    const ledger = sim.nights?.ledger;
    if (!ledger?.length) return;
    const rows = new Map<string, string[]>();
    for (const l of [...ledger].reverse()) {
      const key = `${l.day}일차 ${l.name}`;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push(`${getItemDefinition(l.id as ItemId).displayName} ${l.count}`);
    }
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = '창고 사용 기록';
    const list = this.createEl('ul', 'stock-ledger');
    list.append(...[...rows].slice(0, 6).map(([who, what]) => { const li = document.createElement('li'); li.textContent = `${who} · ${what.join(', ')}`; return li; }));
    panel.append(label, list);
  }

  private renderGreatRaid(sim: GameSimulation, panel: HTMLElement): void {
    this.renderTravel(sim, panel);
    const n = sim.nights;
    const core = sim.coreState;
    if (!n || !core) return;
    this.renderCoreUpgrade(sim, panel, core.level);
    const label = this.createEl('div', 'inv-section-label');
    label.textContent = `대습격 · ${n.tier ?? 0}/${MAX_TIER} 승`;
    const done = sim.greatRaidDone;
    const guide = this.createEl('p', 'core-upgrade-guide');
    guide.textContent = '훨씬 센 습격을 그날 밤에 불러요. 막아 내면 다음 시대가 가까워지고 보스의 심장을 얻어요. 지면 코어가 깨질 수 있어요.';
    const players = sim.getConnectedPlayers().length;
    const votes = n.greatVotes?.length ?? 0;
    const mine = n.greatVotes?.includes(sim.player.id);
    const button = document.createElement('button');
    const ready = !done && !n.great && !n.started && !sim.isNight() && !sim.practicing;
    button.className = `btn ${ready ? 'btn-danger' : 'btn-disabled'}`;
    button.style.width = '100%';
    button.disabled = !ready;
    button.textContent = done ? '대습격을 모두 막았어요' : n.great ? '오늘 밤 대습격이 와요' : sim.practicing ? '첫 밤 준비를 먼저 마쳐 주세요' : !ready ? '대습격은 낮에 부를 수 있어요'
      : players > 1 ? `${mine ? '동의 취소' : '대습격 호출 동의'} (${votes}/${Math.floor(players / 2) + 1})` : '대습격 호출';
    button.onclick = () => { this.transport.requestCallGreatRaid(); this.forceRefresh(); };
    panel.append(label, guide, button);
    if (!done && !n.great && n.greatDue !== undefined && (n.tier ?? 0) < MAX_TIER) {
      const due = this.createEl('p', 'core-upgrade-guide');
      due.textContent = `${n.greatDue}번째 밤까지 부르지 않으면 저절로 와요. (지금 ${n.night}번째 밤)`;
      panel.append(due);
    }
  }


  private renderSettings(sim: GameSimulation, visualSig: string): void {
    const vc = this.visualControls;
    const code = this.transport.roomCode;
    const sig = `${code ?? ''}|${sim.difficulty}|${sim.hardcore ? 1 : 0}|${visualSig}`;
    if (sig === this.lastSettingsSig) return;
    this.lastSettingsSig = sig;
    const box = this.settingsElement;
    box.innerHTML = '';
    const info = document.createElement('p');
    info.textContent = `난이도 ${DIFFICULTY_MODIFIERS[sim.difficulty].label}${sim.hardcore ? ' · 하드코어' : ''}${code ? ` · 방 코드 ${code}` : ''}`;
    box.appendChild(info);
    if (vc) {
      const overlayRow = document.createElement('div');
      overlayRow.className = 'overlay-row';

      const pwrOvBtn = document.createElement('button');
      pwrOvBtn.className = `btn ${vc.isPowerOverlayEnabled() ? 'btn-active' : ''}`;
      pwrOvBtn.setAttribute('aria-pressed', String(vc.isPowerOverlayEnabled()));
      pwrOvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayPower')}" width="12" height="12" alt="" />전력 F1`;
      pwrOvBtn.addEventListener('click', () => {
        vc.togglePowerOverlay();
        this.forceRefresh();
      });

      const bldOvBtn = document.createElement('button');
      bldOvBtn.className = `btn ${vc.isBuildOverlayEnabled() ? 'btn-active' : ''}`;
      bldOvBtn.setAttribute('aria-pressed', String(vc.isBuildOverlayEnabled()));
      bldOvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayBuild')}" width="12" height="12" alt="" />영역 F2`;
      bldOvBtn.addEventListener('click', () => {
        vc.toggleBuildOverlay();
        this.forceRefresh();
      });

      const o2OvBtn = document.createElement('button');
      o2OvBtn.className = `btn ${vc.isOxygenOverlayEnabled() ? 'btn-active' : ''}`;
      o2OvBtn.setAttribute('aria-pressed', String(vc.isOxygenOverlayEnabled()));
      o2OvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayO2')}" width="12" height="12" alt="" />산소 F3`;
      o2OvBtn.addEventListener('click', () => {
        vc.toggleOxygenOverlay();
        this.forceRefresh();
      });

      const signalBtn = document.createElement('button'); signalBtn.className = `btn ${vc.isSignalOverlayEnabled() ? 'btn-active' : ''}`; signalBtn.textContent = '신호 F4';
      signalBtn.setAttribute('aria-pressed', String(vc.isSignalOverlayEnabled()));
      signalBtn.addEventListener('click', () => { vc.toggleSignalOverlay(); this.forceRefresh(); });
      overlayRow.append(...([]), bldOvBtn, ...([]), signalBtn);
      box.appendChild(overlayRow);

      const visualRow = document.createElement('div');
      visualRow.className = 'visual-row';

      const qualityBtn = document.createElement('button');
      qualityBtn.className = 'btn';
      qualityBtn.textContent = `그래픽 품질: ${vc.getQualityLabel()}`;
      qualityBtn.addEventListener('click', () => {
        vc.cycleQuality();
        this.forceRefresh();
      });

      visualRow.append(qualityBtn);
      box.appendChild(visualRow);

      if (vc.isSfxEnabled && vc.toggleSfx && vc.isBgmEnabled && vc.toggleBgm) {
        const audioRow = document.createElement('div');
        audioRow.className = 'visual-row';
        const sfxOn = vc.isSfxEnabled();
        const bgmOn = vc.isBgmEnabled();

        const sfxBtn = document.createElement('button');
        sfxBtn.className = `btn ${sfxOn ? 'btn-active' : ''}`;
        sfxBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('audio')}" alt="" />효과음 ${sfxOn ? 'ON' : 'OFF'}`;
        sfxBtn.addEventListener('click', () => {
          vc.toggleSfx!();
          this.forceRefresh();
        });

        const bgmBtn = document.createElement('button');
        bgmBtn.className = `btn ${bgmOn ? 'btn-active' : ''}`;
        bgmBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('audio')}" alt="" />BGM ${bgmOn ? 'ON' : 'OFF'}`;
        bgmBtn.addEventListener('click', () => {
          vc.toggleBgm!();
          this.forceRefresh();
        });

        audioRow.append(sfxBtn, bgmBtn);
        box.appendChild(audioRow);
      }
    }
  }

  private renderThreatBanner(sim: GameSimulation): void {
    this.skyNoteNext = '';
    this.renderBanner(sim);
    const html = this.skyNoteNext;
    this.skyNote.hidden = !html;
    if (html === this.skyNoteHtml) return;
    this.skyNoteHtml = html;
    this.skyNote.innerHTML = html;
  }

  /** 기지 선정·발사처럼 눌러야 하거나 급한 것은 위 가운데에, 낮밤과 오늘 밤 예고는 시계 아래에 둔다. */
  private renderBanner(sim: GameSimulation): void {
    this.bannerEl.hidden = sim.phase === GamePhase.Victory || sim.player.layer > 0;
    if (this.bannerEl.hidden) {
      this.lastBannerSig = '';
      return;
    }
    const timeLabel = timeLabelFor(sim.timeOfDay);

    if (sim.rocketState) {
      const r = sim.rocketState;
      if (r.status === 'ready_to_launch' || r.status === 'launching') {
        const launching = r.status === 'launching';
        const sec = Math.ceil(Math.max(0, r.launchCountdown));
        const boarded = r.boardedPlayerIds.includes(sim.localPlayerId);
        const crewSize = sim.getConnectedPlayers().length;
        const sig = `rk-launch|${r.status}|${sec}|${boarded}|${r.boardedPlayerIds.length}|${crewSize}`;
        if (sig === this.lastBannerSig) return;
        this.lastBannerSig = sig;
        this.bannerEl.className = `panel threat-banner starter launch-notice ${launching ? 'warning' : 'proposal'}`;
        const title = launching ? `이륙까지 ${sec}초` : '발사 준비 끝';
        const hint = boarded ? '탑승 중 · 로켓 가까이에 머무르세요.' : '로켓을 우클릭해 탑승하세요.';
        this.bannerEl.innerHTML =
          `<div class="threat-title"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" width="12" height="12" alt="" />${title} · ${r.boardedPlayerIds.length}/${crewSize}명 탑승</div>` +
          `<div class="threat-sub">${deviceWording(hint)}</div>`;
        return;
      }
      if (r.status === 'charging') {
        const cur = Math.floor(r.chargeSeconds);
        const tgt = Math.floor(r.chargeTargetSeconds);
        const mm = String(Math.floor(cur / 60)).padStart(2, '0');
        const ss = String(cur % 60).padStart(2, '0');
        const tmm = String(Math.floor(tgt / 60)).padStart(2, '0');
        const tss = String(tgt % 60).padStart(2, '0');
        const sig = `rk-charge|${cur}|${r.powerPaused ? 1 : 0}|${Math.ceil(r.hp)}`;
        if (sig === this.lastBannerSig) return;
        this.lastBannerSig = sig;
        this.bannerEl.className = `panel threat-banner ${r.powerPaused ? 'warning' : 'proposal'}`;
        this.bannerEl.innerHTML =
          `<div class="threat-title" style="color:${r.powerPaused ? '#ff9f43' : '#5ef2ff'}"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" width="12" height="12" alt="" />발사 준비 ${mm}:${ss} / ${tmm}:${tss}${r.powerPaused ? ' · 연결 끊김' : ''}</div>` +
          `<div class="threat-sub">로켓 HP ${Math.round(r.hp)}/${r.maxHp} · 로켓을 지키세요</div>`;
        return;
      }
    }

    // Co-op Core Proposal Consensus Banner (v0.5 §4-1)
    if (sim.phase === GamePhase.BaseSelection && sim.coreProposal) {
      const prop = sim.coreProposal;
      const connected = sim.getConnectedPlayers();
      const dist = Math.hypot(
        prop.coord.x + 0.5 - sim.player.x,
        prop.coord.y + 0.5 - sim.player.y,
      );
      const inRange = dist <= prop.okRadius;
      const alreadyOk = prop.approvals.includes(sim.localPlayerId);
      const sig = `prop|${prop.coord.x},${prop.coord.y}|${prop.approvals.join(',')}|${connected.length}|${inRange ? 1 : 0}|${Math.ceil(dist)}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner proposal';
      this.bannerEl.innerHTML = '';

      const title = document.createElement('div');
      title.className = 'threat-title';
      title.textContent = `기지 후보 (${prop.coord.x}, ${prop.coord.y}) · 동의 ${prop.approvals.length}/${connected.length}`;

      const sub = document.createElement('div');
      sub.className = 'threat-sub';
      sub.textContent = inRange
        ? `반경 ${prop.okRadius}타일 이내 (현재 ${dist.toFixed(1)}타일) — 전원 OK 시 코어 설치`
        : `OK하려면 후보 반경 ${prop.okRadius}타일 안으로 이동하세요 (남은 ${Math.ceil(dist - prop.okRadius)}타일)`;

      const row = document.createElement('div');
      row.className = 'visual-row';
      row.style.marginTop = '5px';

      const okBtn = document.createElement('button');
      okBtn.className = `btn ${inRange && !alreadyOk ? 'btn-primary' : 'btn-disabled'}`;
      okBtn.textContent = alreadyOk ? 'OK 완료' : inRange ? 'OK 동의' : `거리 ${Math.ceil(dist)}타일`;
      okBtn.disabled = !inRange || alreadyOk;
      okBtn.addEventListener('click', () => {
        this.transport.requestApproveCoreProposal();
        this.forceRefresh();
      });

      const rejectBtn = document.createElement('button');
      rejectBtn.className = 'btn';
      rejectBtn.textContent = '다른 곳 보자';
      rejectBtn.addEventListener('click', () => {
        this.transport.requestRejectCoreProposal();
        this.forceRefresh();
      });

      row.append(okBtn, rejectBtn);
      this.bannerEl.append(title, sub, row);
      return;
    }

    if (sim.phase === GamePhase.BaseSelection) {
      const playerCount = sim.getConnectedPlayers().length;
      const sig = `base|${timeLabel}|${playerCount}|${sim.player.selectedHotbarIndex}|${sim.player.activeHotbarSet}|${isKeyboardMode() ? 1 : 0}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner safe starter';
      const subText =
        sim.hasShipBase
          ? '추락한 함선을 우클릭 · 기지 가동'
          : playerCount >= 2
          ? `<b>1</b>번 코어 키트로 빈 땅을 클릭해요. 후보 ${BALANCE.CORE_PROPOSAL_OK_RADIUS}타일 안에서 모두 동의하면 설치돼요.`
          : sim.player.selectedHotbarIndex === 0 && sim.player.activeHotbarSet === 0
            ? '가까운 빈 땅 클릭 · 코어 설치'
            : sim.player.activeHotbarSet === 0 ? '1번 · 코어 키트 선택' : 'Q · 작업 세트 전환';
      this.bannerEl.innerHTML =
        `<div class="threat-title">${timeLabel} · 기지 선정</div>` +
        `<div class="threat-sub">${deviceWording(subText)}</div>`;
      return;
    }

    // 습격 중이거나 곧 올 때는 위쪽을 비워 둔다(2026-12-23 사용자 요청). 방향은 지도와 화면 가장자리 화살표가 보여 준다.
    const nights = sim.nights;
    if (sim.enemies.some((e) => !e.isNestGuard && !e.nightRoamer) || (sim.threat.isWarningActive && (sim.isNight() || !nights?.planned))) {
      this.bannerEl.hidden = true;
      this.lastBannerSig = '';
      return;
    }

    this.bannerEl.hidden = true;
    this.lastBannerSig = '';
    if (nights && nextPrologueWave(sim.guideFlags) === null && sim.phase === GamePhase.ActiveDefense) {
      const noise = Math.round(nights.noise * 100);
      const [title, detail] = sim.isNight()
        ? [`${nights.night}번째 밤 · ${nights.started && nights.raided ? '오늘 습격을 다 막았어요' : '조용한 밤이에요'}`, '']
        : sim.practicing ? ['첫 밤 준비', '창을 만들 때까지 해가 지지 않아요. 천천히 해요']
        : !nights.planned ? ['오늘 밤은 조용해요', '다음 날부터 밤마다 습격이 와요']
        : !nights.attacks.length ? ['오늘 밤은 조용해요', '오늘 밤 올 둥지를 없앴어요']
        : [`오늘 밤: ${nightAttackText(sim)}`, `${nights.great ? '대습격 · ' : ''}약 ${sim.nightEnemyTotal}마리${noise ? ` (소음 +${noise}%)` : ''}`];
      // 보스를 어떻게 막는지는 낮에 미리 알려 준다.
      const boss = sim.isNight() || !nights.attacks.length ? null : tonightBoss(sim);
      const tip = boss ? BOSS_HINTS[boss] : '';
      // 해가 기울면 챙길 것을, 대습격 투표 중이면 표를 함께 보여 준다.
      const check = !sim.isNight() && sim.timeOfDay >= 0.6 && nights.attacks.length ? sim.duskCheck() : [];
      const votes = !nights.great && nights.greatVotes?.length ? `🗳 대습격 투표 ${nights.greatVotes.length}/${Math.floor(sim.getConnectedPlayers().length / 2) + 1} · 코어에서 동의할 수 있어요` : '';
      const extra = [check.length ? `해 지기 전 점검: ${check.join(' · ')}` : '', votes].filter(Boolean);
      this.skyNoteNext =
        `<div class="threat-title">${title}</div>${detail && `<div class="threat-sub">${detail}</div>`}${tip && `<div class="threat-sub">${tip}</div>`}${extra.map((line) => `<div class="threat-sub threat-check">${line}</div>`).join('')}`;
      return;
    }
    const radius = (sim.threat.signalCircles[0]?.radius ?? 0).toFixed(1);
    const agitated = sim.nests.filter((n) => (n.agitation ?? 0) > 0).length;
    this.skyNoteNext =
      `<div class="threat-title">${timeLabel} · 활동 신호 ${radius}타일</div>` +
      `<div class="threat-sub">반응 둥지 ${agitated}개 · 최대 자극 ${Math.round(sim.threat.threatLevel)}%</div>`;
  }


  /** 전력을 끈 규칙의 설비 설명. 해당 없으면 null. */
  private facilityNote(itemId: ItemId): string | null {
    const sim = this.transport.getSimulation();
    switch (itemId) {
      case ItemId.AssemblerItem: return '이어 두면 부품을 만들어요';
      case ItemId.ResearchStationItem: return '이어 두고 연구를 골라요';
      case ItemId.TurretItem: return `사거리 ${sim.turretRange}`;
      case ItemId.RelayItem: return '설비를 코어와 이어요';
      case ItemId.ElectricFenceItem: return '접촉 감전';
      case ItemId.DischargeCoilItem: return `반경 ${BALANCE.COIL_SHOCK_RADIUS} 방전 (아군 주의)`;
      case ItemId.ElectricLampItem: return `조명 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일`;
      case ItemId.VibrationSensorItem: return `감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}/노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}`;
      case ItemId.DecoyBeaconItem: return `유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일`;
      default: return null;
    }
  }

  private describeItemShort(id: number, sim?: GameSimulation, stack?: ItemStack): string {
    if (id === 0) return '';
    const itemId = id as ItemId;
    const def = getItemDefinition(itemId);
    const weapon = stack ? weaponFor(stack) : getWeaponByItemId(itemId);
    if (weapon) {
      if (weapon.kind === 'ranged') {
        const ammoCount =
          weapon.ammoId !== ItemId.None && sim ? sim.player.inventory.countOf(weapon.ammoId) : 0;
        const dmgTxt =
          (weapon.pelletCount ?? 1) > 1
            ? `피해 ${Math.round(weapon.damage)}×${weapon.pelletCount}`
            : `피해 ${Math.round(weapon.damage)}`;
        return weapon.ammoId !== ItemId.None ? `${dmgTxt} · 탄약 ${ammoCount}` : dmgTxt;
      }
      if (weapon.kind === 'melee_arc' || weapon.kind === 'melee_thrust') {
        return `근접 피해 ${Math.round(weapon.damage)} · 사거리 ${Math.round(weapon.range * 10) / 10}`;
      }
      if (weapon.kind === 'thrown_explosive') {
        return `폭발 ${weapon.damage} · 반경 ${weapon.blastRadius}`;
      }
      if (weapon.kind === 'place_mine') {
        return `지뢰 ${weapon.damage} · 반경 ${weapon.blastRadius}`;
      }
    }
    if (def.toolKind === ToolKind.Pickaxe) return `채굴력 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Axe) return `벌목력 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Shovel) return `굴착력 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Knife) return `발라내는 힘 ${def.miningPower}`;
    if (def.toolKind === ToolKind.Wrench) return `수리 ${def.miningPower} · 철거`;

    const plain = this.facilityNote(itemId);
    if (plain !== null) return plain;
    switch (itemId) {
      case ItemId.AssemblerItem:
        return `전기 ${BALANCE.POWER_ASSEMBLER_WATTS}W 사용 · 반경 ${BALANCE.ASSEMBLER_IO_RADIUS} 자동생산`;
      case ItemId.ResearchStationItem:
        return `전기 ${BALANCE.POWER_RESEARCH_STATION_WATTS}W 사용 · 연구 해금`;
      case ItemId.TurretItem:
        return `전기 ${this.transport.getSimulation().turretWatts}W 사용 · 사거리 ${this.transport.getSimulation().turretRange}`;
      case ItemId.GeneratorItem:
        return `전기 ${BALANCE.POWER_GENERATOR_WATTS}W 생산 (연료 필요)`;
      case ItemId.SolarPanelItem:
        return `낮에 전기 ${BALANCE.POWER_SOLAR_DAY_WATTS}W 생산`;
      case ItemId.GeothermalGeneratorItem:
        return `항상 전기 ${BALANCE.POWER_GEOTHERMAL_WATTS}W 생산 (분출구 위)`;
      case ItemId.BatteryItem:
        return '남는 전기를 모아 뒀다 써요';
      case ItemId.RelayItem:
        return `전기 ${BALANCE.POWER_RELAY_WATTS}W 사용 · 반경 ${BALANCE.RELAY_BUILD_RADIUS}`;
      case ItemId.PowerSwitchItem:
        return '우클릭으로 하위 차단';
      case ItemId.ElectricFenceItem:
        return `전기 ${BALANCE.POWER_FENCE_WATTS}W 사용 · 접촉 감전`;
      case ItemId.DischargeCoilItem:
        return `전기 ${BALANCE.POWER_COIL_WATTS}W 사용 · 반경 ${BALANCE.COIL_SHOCK_RADIUS} 방전 (아군 주의)`;
      case ItemId.OxygenGeneratorItem:
        return `전기 ${BALANCE.POWER_OXYGEN_GENERATOR_WATTS}W 사용 · 산소 ${BALANCE.OXYGEN_GENERATOR_RADIUS}타일`;
      case ItemId.ElectricLampItem:
        return `전기 ${BALANCE.POWER_ELECTRIC_LAMP_WATTS}W 사용 · 조명 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일`;
      case ItemId.VibrationSensorItem:
        return `전기 ${BALANCE.POWER_VIBRATION_SENSOR_WATTS}W 사용 · 감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}/노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}`;
      case ItemId.DecoyBeaconItem:
        return `전기 ${BALANCE.POWER_DECOY_BEACON_WATTS}W 사용 · 유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일`;
      case ItemId.GreatWallItem:
        return `방벽 HP ${BALANCE.GREAT_WALL_MAX_HP}`;
      case ItemId.SteelWallItem:
        return `방벽 HP ${BALANCE.STEEL_WALL_MAX_HP}`;
      case ItemId.ReinforcedWallItem:
        return `방벽 HP ${BALANCE.REINFORCED_WALL_MAX_HP}`;
      case ItemId.RocketPadItem:
        return `${BALANCE.ROCKET_MAX_STAGE}단계 탈출 로켓`;
      case ItemId.CoreKit:
        return '기지 코어 설치';
      case ItemId.FuseItem:
        return '전선에 우클릭으로 장착 (0.5초 차단)';
      case ItemId.OxygenTank:
        return '저산소 소모 감소';
      default: {
        const use = materialUse(itemId);
        return use && `쓰는 곳: ${use}`;
      }
    }
  }

  private renderBottomDock(sim: GameSimulation): void {
    const baseOffset = sim.player.activeHotbarSet * HOTBAR_SLOT_COUNT;
    const selection = String(baseOffset + sim.player.selectedHotbarIndex);
    if (this.lastSelection && this.lastSelection !== selection) {
      this.slotPeekUntil = performance.now() + 1350;
      this.root.classList.add('peek-slot');
    }
    this.lastSelection = selection;
    const heldSlot = sim.player.inventory.getSlot(baseOffset + sim.player.selectedHotbarIndex);
    const heldWeapon = heldSlot.id !== 0 ? getWeaponByItemId(heldSlot.id as ItemId) : undefined;
    const ammoSig =
      heldWeapon && heldWeapon.kind === 'ranged' && heldWeapon.ammoId !== ItemId.None
        ? sim.player.inventory.countOf(heldWeapon.ammoId)
        : -1;
    const coreSig = sim.coreState
      ? `${sim.coreState.level}:${Math.round(sim.coreState.hp)}/${sim.coreState.maxHp}:B${Math.round(sim.coreState.barrierHp)}/${sim.coreState.barrierMaxHp}:S${sim.coreState.emergencyShieldActiveTimer > 0 ? 1 : 0}/${sim.coreState.emergencyShieldCooldown <= 0 ? 1 : 0}`
      : 'nocore';
    let sig = `${sim.player.activeHotbarSet}|${sim.player.selectedHotbarIndex}|${coreSig}|A${ammoSig}|F${sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).forge?.mats.join('.') ?? ''}:${sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).forge?.part?.dur ?? ''}|`;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = sim.player.inventory.getSlot(baseOffset + i);
      sig += `${s.id}:${s.count}L${s.lv ?? 1}${s.forge ? `${s.forge.mats.join('.')}/${s.forge.lvs?.join('.') ?? ''}/${s.forge.part?.dur ?? ''}` : ''},`;
    }
    if (!isTouchDevice()) this.skillBar.update(sim);
    if (sig === this.lastHotbarSig) return;
    this.lastHotbarSig = sig;
    // 단축바는 통째로 다시 그리므로, 무엇이 바뀌었는지 기억했다가 그 칸만 움직인다.
    const shown = this.shownHotbar;
    const sameSet = shown?.set === sim.player.activeHotbarSet;
    const counts: number[] = [];

    this.bottomMetaEl.innerHTML = '';
    const swapBtn = document.createElement('button');
    swapBtn.className = `btn ${sim.player.activeHotbarSet === 1 ? 'btn-danger' : 'btn-active'}`;
    swapBtn.innerHTML =
      sim.player.activeHotbarSet === 0
        ? `<img class="hud-px-icon-sm" src="${getHudIconUrl('work')}" alt="" />${keyLabel('작업 Q')}`
        : `<img class="hud-px-icon-sm" src="${getHudIconUrl('combat')}" alt="" />${keyLabel('전투 Q')}`;
    swapBtn.addEventListener('click', () => {
      this.transport.requestToggleHotbarSet();
      this.forceRefresh();
    });
    this.bottomMetaEl.append(swapBtn, this.skillBar.element);

    if (sim.coreState) {
      const core = sim.coreState;
      const pill = document.createElement('div');
      pill.className = 'core-pill';
      pill.style.cursor = 'pointer';
      pill.title = '코어를 우클릭해 코어 콘솔 열기';
      const pct = (core.hp / Math.max(1, core.maxHp)) * 100;
      const barrierTag =
        core.barrierMaxHp > 0
          ? `<span style="color:#68d0ff;font-size:10px;margin-left:3px">방벽 ${Math.round(core.barrierHp)}</span>`
          : '';
      const shieldReady =
        core.emergencyShieldActiveTimer > 0
          ? `<span style="color:#ffe066;font-size:10px;margin-left:3px">무적</span>`
          : core.emergencyShieldCooldown <= 0
            ? `<img class="hud-px-icon-sm" src="${getHudIconUrl('shield')}" alt="방어막 준비" title="비상 방어막 준비" />`
            : '';
      pill.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('core')}" alt="" /><span>Lv.${core.level}</span><div class="bar-track" style="height:10px"><div class="bar-fill-core" style="width:${pct}%"></div></div><span>${Math.round(core.hp)}/${core.maxHp}</span>${barrierTag}${shieldReady}`;
      this.bottomMetaEl.appendChild(pill);
    }

    if (heldSlot.id !== 0 && heldSlot.count > 0) {
      const heldDef = getItemDefinition(heldSlot.id);
      const detail = this.describeItemShort(heldSlot.id, sim, heldSlot) || `보유 ${heldSlot.count}개`;
      const itemPill = document.createElement('div');
      itemPill.className = 'held-item-pill';
      itemPill.title = `${heldDef.displayName} — ${detail}`;
      const forged = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot).forge;
      if (forged) {
        const tag = document.createElement('em');
        tag.className = 'forge-tag';
        tag.textContent = `${forged.part ? `내구 ${forged.part.dur}/${forged.part.max} · ` : ''}${forged.name ? `‘${forged.name}’ ` : ''}${forgeText(forged)} · ${forged.by}`;
        itemPill.appendChild(tag);
      }
      itemPill.innerHTML = `<img class="hud-px-icon-sm" src="${getItemIconUrl(heldSlot.id as ItemId)}" alt="" /><strong>${heldDef.displayName}</strong><span class="muted">${detail}</span>`;
      const help = document.createElement('button');
      help.type = 'button';
      help.textContent = '안내서';
      help.title = `${heldDef.displayName} 안내서에서 보기`;
      help.onclick = () => this.openHandbook(itemEntryId(heldSlot.id as ItemId));
      itemPill.appendChild(help);
      this.bottomMetaEl.appendChild(itemPill);
    }

    this.hotbarEl.innerHTML = '';
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const keyLabel = i === 9 ? '0' : String(i + 1);
      const stack = sim.player.inventory.getSlot(baseOffset + i);
      const btn = this.makeSlotButton(
        stack.id,
        stack.count,
        sim.player.selectedHotbarIndex === i,
        keyLabel,
        () => this.pickHotbar(i),
        sim,
        stack,
      );
      this.hotbarEl.appendChild(btn);
      btn.setAttribute('aria-label', `${keyLabel}번 ${stack.count ? getItemDefinition(stack.id).displayName + ' ' + stack.count + '개' : '빈 슬롯'}`);
      btn.setAttribute('aria-pressed', String(sim.player.selectedHotbarIndex === i));
      counts.push(stack.count);
      if (shown && sim.player.selectedHotbarIndex === i && (!sameSet || shown.index !== i)) {
        play(btn, [{ translate: '0 0' }, { translate: '0 -6px', offset: 0.35 }, { translate: '0 1px', offset: 0.75 }, { translate: '0 0' }], 210);
      } else if (sameSet && stack.count > shown!.counts[i]!) {
        const icon = btn.querySelector('.slot-icon');
        if (icon) play(icon, [{ scale: '1' }, { scale: '1.35', offset: 0.35 }, { scale: '1' }], 200);
      }
    }
    if (shown && !sameSet) play(this.hotbarEl, [{ translate: '0 10px', opacity: 0.4 }, { translate: '0 0', opacity: 1 }], 160);
    this.shownHotbar = { set: sim.player.activeHotbarSet, index: sim.player.selectedHotbarIndex, counts };
  }

  private renderIntegratedModal(sim: GameSimulation): void {
    if (!this.showMenu) {
      this.integratedModalEl.style.display = 'none';
      return;
    }
    this.integratedModalEl.style.display = 'flex';

    const nearWb = sim.isNearWorkbench();
    const techSig = Array.from(sim.unlockedTechs).sort().join(',');
    let sig = `${(sim.nights?.orders ?? []).map((o) => `${o.id}${o.owner}`).join()}|${sim.coreState?.level ?? 0}|${sim.era}|${sim.chips}|${sim.player.tools.join()}|${Math.ceil(sim.player.recallCooldown)}|${packStock(sim.stock).join()}|${nearWb ? 1 : 0}|${[...sim.nearStations()].join()}|${sim.player.selectedHotbarSlot}|${techSig}|${this.craftTab}|${this.craftPick}|${this.showAllRecipes}|${[...sim.guideFlags].filter((f) => f.startsWith('seen:') || f.startsWith('placed:')).length}|`;
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const s = sim.player.inventory.getSlot(i);
      sig += `${s.id}:${s.count}L${s.lv ?? 1}${s.forge ? `${s.forge.mats.join('.')}/${s.forge.lvs?.join('.') ?? ''}/${s.forge.part?.dur ?? ''}` : ''},`;
    }
    sig += `|forge:${benchSignature(this.bench)}:${characterSignature(sim)}`;
    if (sig === this.lastMenuSig) { updateCraftProgress(this.integratedModalEl, sim); return; }
    this.lastMenuSig = sig;
    // 다시 그려도 보던 자리에 머문다.
    const scrolls = ['.craft-list', '.craft-detail', '.storage-bag'].map((q) => [q, this.integratedModalEl.querySelector(q)?.scrollTop ?? 0] as const);
    this.integratedModalEl.innerHTML = '';

    const invPanel = document.createElement('div');
    invPanel.className = 'panel storage-bag';
    const invHeader = document.createElement('div');
    invHeader.className = 'panel-header';
    const bagTitle = document.createElement('span'), bagHint = document.createElement('small');
    bagTitle.textContent = '내 가방';
    // 칸에는 이름을 적지 않으므로 가리킨 것의 이름을 제목 옆에 보인다.
    const nameItem = (target: EventTarget | null): void => {
      const icon = target instanceof Element ? target.closest('.slot-btn')?.querySelector<HTMLImageElement>('.slot-icon') : null;
      bagHint.textContent = icon?.alt ?? bagRoom(sim.player.inventory);
    };
    nameItem(null);
    invPanel.addEventListener('pointerover', (event) => nameItem(event.target));
    invPanel.addEventListener('focusin', (event) => nameItem(event.target));
    invPanel.addEventListener('pointerleave', () => nameItem(null));
    const sort = document.createElement('button');
    sort.className = 'bag-sort';
    sort.type = 'button';
    sort.textContent = '정리';
    sort.title = '숫자 키 칸은 그대로 두고 나머지를 종류별로 모아요';
    sort.onclick = () => { this.transport.requestSortBag(); this.forceRefresh(); };
    invHeader.append(bagTitle, bagHint, sort);
    invPanel.appendChild(invHeader);
    if (sim.nights) {
      const points = sim.treePoints(), stat = document.createElement('button');
      stat.type = 'button';
      stat.className = `bag-stat${points ? ' some' : ''}`;
      stat.textContent = points ? `스탯 · 포인트 ${points}` : '스탯';
      stat.onclick = () => this.treePanel.open(sim);
      invPanel.append(stat);
    }

    // 착용 칸은 착용 중이거나 가방에 탐험 도구가 있을 때만 맨 위에 보인다.
    if (sim.player.tools.length || TOOL_GEAR.some((t) => sim.player.inventory.countOf(t.id) > 0)) {
      const worn = sim.player.tools;
      const gearLabel = document.createElement('div');
      gearLabel.className = 'inv-section-label';
      gearLabel.textContent = `착용한 탐험 도구 ${worn.length}/${TOOL_GEAR_FX.SLOTS} (누르면 벗기)`;
      const gearGrid = document.createElement('div');
      gearGrid.className = 'grid-5';
      for (let i = 0; i < TOOL_GEAR_FX.SLOTS; i++) {
        gearGrid.appendChild(this.makeSlotButton(worn[i] ?? ItemId.None, worn[i] === undefined ? 0 : 1, false, '', () => {
          this.transport.requestTakeOff(i);
          this.forceRefresh();
        }, sim, worn[i] === ItemId.Backpack ? { id: ItemId.Backpack, count: 1, forge: sim.player.packForge } : undefined));
      }
      invPanel.append(gearLabel, gearGrid);
      if (worn.includes(ItemId.SignalBeacon)) {
        const recall = document.createElement('button');
        recall.className = 'btn btn-primary';
        const wait = Math.ceil(sim.player.recallCooldown);
        recall.textContent = wait > 0 ? `신호기 충전 중 ${wait}초` : deviceWording('기지로 귀환 (H)');
        recall.addEventListener('click', () => { this.transport.requestRecall(); this.forceRefresh(); });
        invPanel.appendChild(recall);
      }
    }

    const wornSlots = sim.player.inventory.getSlotsSnapshot(), wornAt = new Set([wornSlot(wornSlots, sim.player.climate), ...trimSlots(wornSlots)]);
    const sections: Array<[string, number, number]> = [
      ['작업 칸', 0, 10],
      ['전투 칸', 10, 20],
      ['가방', 20, shownSlots(sim.player.inventory)],
    ];
    for (const [label, start, end] of sections) {
      const lbl = document.createElement('div');
      lbl.className = 'inv-section-label';
      lbl.textContent = label;
      const grid = document.createElement('div');
      grid.className = 'grid-5';
      for (let i = start; i < end; i++) {
        const stack = sim.player.inventory.getSlot(i);
        const cell = this.makeSlotButton(
          stack.id,
          stack.count,
          i === sim.player.selectedHotbarSlot,
          i < 20 ? String(((i % 10) + 1) % 10) : '',
          () => {
            this.transport.requestSwapSlots(i, sim.player.selectedHotbarSlot);
            this.forceRefresh();
          },
          sim,
          stack,
        );
        if (wornAt.has(i)) { const tag = document.createElement('em'); tag.className = 'slot-worn'; tag.textContent = '입음'; cell.append(tag); }
        grid.appendChild(cell);
      }
      invPanel.append(lbl, grid);
    }

    const repaint = (): void => { this.lastMenuSig = ''; this.forceRefresh(); };
    const benchActions = {
      repaint,
      assemble: (type: string, mats: ItemId[], lvs: number[], name: string, extra?: { id: ItemId; lv: number }) => { this.transport.requestAssemble(type, mats, lvs, name, extra); repaint(); },
      process: (id: string, from: ItemId, lv: number, times: number) => { this.transport.requestProcess(id, from, lv, times); repaint(); },
      repair: (slot: number) => { this.transport.requestRepairWeapon(slot); repaint(); },
      cancel: (id: string) => { this.transport.requestCancelOrder(id); repaint(); },
    };
    const bench = sim.nights ? {
      forge: () => renderAssembleBench(sim, this.bench, benchActions), prep: () => renderProcessBench(sim, this.bench, benchActions), me: () => renderCharacterPanel(sim, () => this.jobPanel.open(sim), () => this.treePanel.open(sim)),
    } : null;
    const craftPanel = renderCraftPanel(sim, { tab: this.craftTab ?? (sim.coreCoord && hasStarterGear((id) => sim.player.inventory.countOf(id)) ? 'all' : 'forge'), selected: this.craftPick, showAll: this.showAllRecipes }, bench, {
      craft: (entry, count, from) => {
        this.craftPick = entry.key;
        const can = entry.affordable && !entry.away;
        if (can) this.flyMaterials(from);
        if (entry.group === 'building') this.transport.requestOrderBuilding(entry.id, count);
        else this.transport.requestCraft(entry.id);
        if (can) this.actions.onCraftFeedback?.();
        repaint();
      },
      cancel: (id) => { this.transport.requestCancelOrder(id); repaint(); },
      help: (item) => this.openHandbook(itemEntryId(item)),
      tab: (tab) => { this.craftTab = tab; repaint(); },
      select: (key) => { this.craftPick = key; repaint(); },
      showAll: () => { this.showAllRecipes = !this.showAllRecipes; repaint(); },
      close: () => { this.showMenu = false; this.integratedModalEl.style.display = 'none'; },
    });
    this.integratedModalEl.append(invPanel, craftPanel);
    for (const [q, top] of scrolls) { const el = this.integratedModalEl.querySelector(q); if (el) el.scrollTop = top; }
    updateCraftProgress(this.integratedModalEl, sim);
  }

  /** 재료 그림이 칸에서 나와 만들 물건으로 모인다. */
  private flyMaterials(from: HTMLElement): void {
    const goal = from.querySelector('.craft-stand')?.getBoundingClientRect();
    if (!goal || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    from.querySelectorAll<HTMLImageElement>('.craft-mat img').forEach((img, i) => {
      const at = img.getBoundingClientRect(), copy = img.cloneNode() as HTMLImageElement;
      copy.className = 'craft-fly';
      copy.style.left = `${at.left}px`; copy.style.top = `${at.top}px`;
      document.body.append(copy);
      const dx = goal.left + goal.width / 2 - at.left - at.width / 2, dy = goal.top + goal.height / 2 - at.top - at.height / 2;
      copy.animate([{ translate: '0 0' }, { translate: `${dx * 0.5}px ${dy * 0.5 - 26}px`, offset: 0.55 }, { translate: `${dx}px ${dy}px`, scale: '0.4', opacity: 0.4 }],
        { duration: 380, delay: i * 70, easing: 'ease-in', fill: 'both' }).finished.finally(() => copy.remove());
    });
  }

  private renderSideModal(sim: GameSimulation): void {
    const chest = sim.getOpenChestInventory();
    const coreOpen = sim.player.openCoreConsole && sim.coreState !== null;
    const rocketOpen = sim.player.openRocketConsole && sim.rocketState !== null;
    if (!chest && !coreOpen && !rocketOpen) {
      this.sideModalEl.innerHTML = '';
      this.lastSideSig = '';
      this.holdSlot(sim, null);
      return;
    }

    let sig = chest
      ? 'C|'
      : rocketOpen
              ? 'R|'
              : 'K|';
    if (!chest) this.holdSlot(sim, null);
    else if (this.heldSlot) this.holdSlot(sim, this.heldSlot);
    if (chest) {
      sig += `${tileKey(sim.player.openChestCoord!)}|`;
      sig += this.heldSlot ? `${this.heldSlot.box}${this.heldSlot.index}|` : '';
      for (let i = 0; i < chest.slotCount; i++) {
        const s = chest.getSlot(i);
        sig += `${s.id}:${s.count}L${s.lv ?? 1}${s.forge ? `${s.forge.mats.join('.')}/${s.forge.lvs?.join('.') ?? ''}/${s.forge.part?.dur ?? ''}` : ''},`;
      }
      sig += '|';
      for (let i = 0; i < sim.player.inventory.slotCount; i++) {
        const s = sim.player.inventory.getSlot(i);
        sig += `${s.id}:${s.count}L${s.lv ?? 1}${s.forge ? `${s.forge.mats.join('.')}/${s.forge.lvs?.join('.') ?? ''}/${s.forge.part?.dur ?? ''}` : ''},`;
      }
    } else if (rocketOpen && sim.rocketState) {
      const r = sim.rocketState;
      sig += `${r.stage}|${r.status}|${Math.round(r.hp)}|${Math.floor(r.chargeSeconds)}|${r.powerPaused}|${r.filling}|${JSON.stringify(r.paid)}|${r.votes?.join()}|${Math.ceil(r.launchCountdown)}|${r.boardedPlayerIds.join(',')}|${sim.getConnectedPlayers().length}|${packStock(sim.stock).join()}|${sim.outposts.length}`;
    } else if (coreOpen && sim.coreState) {
      const c = sim.coreState;
      const pw = sim.getCorePowerStats();
      sig += `${c.level}|${Math.round(c.hp)}/${c.maxHp}|${Math.round(c.barrierHp)}/${c.barrierMaxHp}|${Math.ceil(c.emergencyShieldCooldown)}|${Math.ceil(c.emergencyShieldActiveTimer)}|${c.modules.join(',')}|${pw ? Math.round(pw.satisfaction * 100) : 0}|`;
      for (const reqId of [
        ItemId.CopperIngot,
        ItemId.IronIngot,
        ItemId.RareIngot,
        ItemId.NestCrystal,
        ItemId.ScannerModuleItem,
        ItemId.BarrierModuleItem,
        ItemId.RepairDroneModuleItem,
      ]) {
        sig += `${sim.teamCount(reqId)},`;
      }
    }
    if (coreOpen) sig += `|${sim.coreState?.level}|${sim.nights?.fortified}|${sim.hasUnlock('build', BUILD_FX.FORTIFY)}|${sim.player.inventory.countOf(ItemId.Wood)}|${sim.player.inventory.countOf(ItemId.Stone)}|${sim.practicing}|${sim.nights?.great}|${sim.nights?.greatVotes?.join()}|${sim.nights?.tier}|${sim.nights?.greatDue}|${sim.isNight()}|${sim.getConnectedPlayers().length}|${packStock(sim.stock).join()}`;
    if (sig === this.lastSideSig) return;
    this.lastSideSig = sig;
    const opening = !this.sideModalEl.childElementCount;
    this.sideModalEl.classList.toggle('opening', opening);
    this.sideModalEl.innerHTML = '';
    this.storageEvents.abort();
    this.storageEvents = new AbortController();



    if (rocketOpen && sim.rocketState) {
      const r = sim.rocketState;
      const panel = document.createElement('div');
      panel.className = 'panel rocket-console';

      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" width="12" height="12" alt="" />탈출 로켓 콘솔 (${r.stage}/${BALANCE.ROCKET_MAX_STAGE})</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.setAttribute('aria-label', '로켓 콘솔 닫기');
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseModals();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      panel.appendChild(header);


      const statsDiv = document.createElement('div');
      statsDiv.style.marginBottom = '6px';
      statsDiv.style.fontSize = '11px';
      statsDiv.innerHTML =
        `<div>조립 단계: <strong>${r.stage}/${BALANCE.ROCKET_MAX_STAGE}</strong> · 내구도: <strong style="color:#ffd447">${Math.round(r.hp)}/${r.maxHp}</strong></div>` +
        ('');
      panel.appendChild(statsDiv);



      if (r.status === 'assembling' && r.stage < BALANCE.ROCKET_MAX_STAGE) {
        const spec = ROCKET_STAGE_SPECS[r.stage];
        if (spec) {
          const box = document.createElement('div');
          box.className = 'rocket-part';
          const ings = spec.ingredients.map((ing) => {
            const paid = r.paid?.[ing.id] ?? 0;
            return `<span class="${paid >= ing.count || sim.teamCount(ing.id) > 0 ? 'ing-ok' : 'ing-missing'}">${getItemDefinition(ing.id).displayName} ${paid}/${ing.count}</span>`;
          }).join(' · ');
          const missing = sim.rocketMissingRegions().map((region) => region.name);
          const state = missing.length ? `${missing.join('·')} 전초기지가 필요해요`
            : !sim.isLinked(r.coord) ? '연결기가 닿지 않아요'
              : r.filling ? '창고 자원이 들어가는 중' : '멈춰 있어요';
          box.innerHTML =
            `<div class="recipe-name">${spec.stage}. ${spec.displayName}</div>` +
            `<div class="muted">${ROCKET_STAGE_SPECS.map((part) => part.stage <= r.stage ? `✓ ${part.displayName}` : part.displayName).join(' → ')}</div>` +
            `<div class="recipe-ings">${ings}</div>` +
            `<div class="muted">${state}</div>`;
          const assembleBtn = document.createElement('button');
          assembleBtn.className = 'btn btn-primary';
          assembleBtn.textContent = r.filling ? '조립 멈추기' : `${spec.displayName} 조립 시작`;
          assembleBtn.addEventListener('click', () => {
            this.transport.requestAdvanceRocketStage();
            this.forceRefresh();
          });
          box.appendChild(assembleBtn);
          panel.appendChild(box);
        }
      } else if (r.status === 'assembling') {
        const box = document.createElement('div');
        box.className = 'rocket-part';
        const voted = r.votes?.length ? ` · 동의 ${r.votes.length}/${Math.floor(sim.getConnectedPlayers().length / 2) + 1}` : '';
        box.innerHTML = `<div class="recipe-name">로켓 완성${voted}</div><div class="muted">발사를 걸면 ${BALANCE.ROCKET_CHARGE_SECONDS / 60}분 동안 사방에서 몰려와요. 포탑과 탄약을 채운 뒤에 시작하세요.</div>`;
        const chargeBtn = document.createElement('button');
        chargeBtn.className = 'btn btn-danger';
        chargeBtn.textContent = '발사 시작 (마지막 방어전)';
        chargeBtn.addEventListener('click', () => {
          this.transport.requestStartRocketCharging();
          this.forceRefresh();
        });
        box.appendChild(chargeBtn);
        panel.appendChild(box);
      } else if (r.status === 'charging') {
        const clock = (n: number): string => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(Math.floor(n) % 60).padStart(2, '0')}`;
        const pct = Math.min(100, Math.round((r.chargeSeconds / Math.max(1, r.chargeTargetSeconds)) * 100));
        const box = document.createElement('div');
        box.innerHTML =
          `<div class="bar-wrap"><span class="bar-label">준비</span><div class="bar-track"><div class="bar-fill-o2" style="width:${pct}%"></div></div><span>${clock(r.chargeSeconds)}/${clock(r.chargeTargetSeconds)}</span></div>` +
          `<div class="muted">${r.powerPaused ? '<span class="ing-missing">연결이 끊겨 멈췄어요 · 다시 이어 주세요</span>' : '로켓을 지키세요'}</div>`;
        panel.appendChild(box);
      } else if (r.status === 'ready_to_launch' || r.status === 'launching') {
        const connected = sim.getConnectedPlayers();
        const isBoarded = r.boardedPlayerIds.includes(sim.localPlayerId);
        const info = document.createElement('div');
        info.className = 'rocket-power';
        const roster = document.createElement('strong');
        roster.textContent = `${r.boardedPlayerIds.length}/${connected.length}명 탑승 · ${isBoarded ? '나는 탑승 중' : '나는 아직 미탑승'}`;
        const description = document.createElement('p');
        description.textContent = r.status === 'launching'
          ? `이륙까지 ${Math.ceil(r.launchCountdown)}초. ${isBoarded ? '멀리 이동하면 탑승이 풀려요.' : '시간이 끝나기 전에 탑승하세요.'}`
          : `발사를 시작한 사람은 자동으로 탑승해요.${connected.length > 1 ? ' 나머지 팀원은 카운트다운이 끝나기 전에 직접 탑승해야 해요.' : ''}`;
        info.append(roster, description);
        panel.appendChild(info);

        const boardBtn = document.createElement('button');
        boardBtn.className = `btn ${isBoarded ? '' : 'btn-primary'}`;
        boardBtn.style.width = '100%';
        boardBtn.style.marginBottom = '5px';
        boardBtn.textContent = isBoarded ? '로켓 하차' : '로켓 탑승';
        boardBtn.addEventListener('click', () => {
          this.transport.requestToggleBoardRocket();
          this.forceRefresh();
        });
        panel.appendChild(boardBtn);

        if (r.status === 'ready_to_launch') {
          const launchBtn = document.createElement('button');
          launchBtn.className = 'btn btn-danger';
          launchBtn.style.width = '100%';
          launchBtn.textContent = `${BALANCE.ROCKET_LAUNCH_COUNTDOWN_SECONDS}초 발사 카운트다운 시작`;
          launchBtn.addEventListener('click', () => {
            this.transport.requestStartRocketLaunch();
            this.forceRefresh();
          });
          panel.appendChild(launchBtn);
        }
      }

      this.sideModalEl.appendChild(panel);
      return;
    }

    if (coreOpen && sim.coreState) {
      const core = sim.coreState;
      const panel = document.createElement('div');
      panel.className = 'panel core-console';

      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px"><img class="hud-px-icon-sm" src="${getHudIconUrl('core')}" alt="" />기지 코어 콘솔 (Lv.${core.level})</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.setAttribute('aria-label', '코어 콘솔 닫기');
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseModals();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      panel.appendChild(header);

      const statsDiv = document.createElement('div');
      statsDiv.style.marginBottom = '6px';
      statsDiv.innerHTML =
        `<div class="status-row"><span>코어 체력</span><strong>${Math.round(core.hp)} / ${core.maxHp}</strong></div>` +
        `<div class="status-row"><span>건설 반경</span><strong>${sim.coreBuildRadius}타일</strong></div>`;
      if (core.barrierMaxHp > 0) {
        const bpct = Math.min(100, (core.barrierHp / core.barrierMaxHp) * 100);
        statsDiv.innerHTML +=
          `<div class="bar-wrap" style="margin:4px 0"><span class="bar-label" style="color:#68d0ff">방벽</span><div class="bar-track"><div class="bar-fill-dash" style="width:${bpct}%"></div></div><span style="width:62px;text-align:right">${Math.round(core.barrierHp)}/${core.barrierMaxHp}</span></div>`;
      }
      panel.appendChild(statsDiv);
      {
        const box = document.createElement('div');
        box.className = 'stock-box';
        const items = Array.from(sim.stock).filter(([, count]) => count > 0);
        box.innerHTML = `<div class="status-row"><strong>팀 창고</strong><span class="muted">${items.length ? '누르면 10개씩 가방으로' : '비어 있어요'}</span></div>`;
        const grid = this.createEl('div', 'stock-grid');
        for (const { id, lv, count } of items.flatMap(([id]) => sim.stock.levels(id).map((count, i) => ({ id, lv: i + 1, count })).filter((lot) => lot.count > 0))) {
          const { displayName } = getItemDefinition(id);
          const take = this.createEl('button', 'btn stock-item');
          take.title = `${displayName} 꺼내기 (Shift+클릭: 50개)`;
          take.innerHTML = `<img src="${getItemIconUrl(id)}" alt="" /><span>${displayName}</span><b>${count}</b>`;
          if (lv > 1) take.querySelector('span')!.append(levelTag(lv));
          take.onclick = (e) => { this.transport.requestWithdrawStock(id, e.shiftKey ? 50 : 10, lv); this.forceRefresh(); };
          grid.append(take);
        }
        box.append(grid);
        const deposit = document.createElement('button');
        deposit.className = 'btn btn-primary';
        deposit.style.width = '100%';
        deposit.style.marginBottom = '6px';
        deposit.textContent = '가방 재료 창고에 넣기';
        deposit.onclick = () => { this.transport.requestDepositStock(); this.forceRefresh(); };
        panel.append(box, deposit);
      }

      // Emergency Shield button
      const shieldBtn = document.createElement('button');
      if (core.emergencyShieldActiveTimer > 0) {
        shieldBtn.className = 'btn btn-active';
        shieldBtn.disabled = true;
        shieldBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('shield')}" alt="" />무적 가동 중 ${Math.ceil(core.emergencyShieldActiveTimer)}초`;
      } else if (core.emergencyShieldCooldown > 0) {
        const cd = Math.ceil(core.emergencyShieldCooldown);
        const mm = String(Math.floor(cd / 60)).padStart(2, '0');
        const ss = String(cd % 60).padStart(2, '0');
        shieldBtn.className = 'btn btn-disabled';
        shieldBtn.disabled = true;
        shieldBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('shield')}" alt="" />비상 방어막 충전 ${mm}:${ss}`;
      } else {
        shieldBtn.className = 'btn btn-primary';
        shieldBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('shield')}" alt="" />비상 방어막 발동 (10초 무적)`;
        shieldBtn.addEventListener('click', () => {
          this.transport.requestActivateEmergencyShield();
          this.forceRefresh();
        });
      }
      shieldBtn.style.width = '100%';
      shieldBtn.style.marginBottom = '6px';
      panel.appendChild(shieldBtn);

      this.renderGreatRaid(sim, panel);
      this.renderLedger(sim, panel);

      // 모듈 아이템은 지금 만들 수 없다.
      this.sideModalEl.appendChild(panel);
return;
    }


    if (chest) {
      const chestPanel = document.createElement('div');
      const coord = sim.player.openChestCoord;
      const stored = coord && sim.world.getTile(coord).object;
      // 맵에 놓인 물건과 같은 재질로 보이게 한다(그림은 `storageArt.ts`).
      const look = stored === TileObjectType.RestoredWreck ? 'ship' : stored === TileObjectType.CargoCrate ? 'crate' : 'chest';
      chestPanel.className = `panel shared-storage-panel store-${look}`;
      chestPanel.setAttribute('role', 'region');
      const storageName = stored === TileObjectType.RestoredWreck ? '함선 창고' : stored === TileObjectType.CargoCrate ? '함선 화물 상자' : '보급 상자';
      chestPanel.setAttribute('aria-label', storageName);
      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span>${storageName}</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.setAttribute('aria-label', `${storageName} 닫기`);
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseChest();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      const grid = document.createElement('div');
      grid.className = 'grid-4';
      for (let i = 0; i < chest.slotCount; i++) {
        const s = chest.getSlot(i);
        grid.appendChild(this.makeStorageSlot(sim, { box: 'chest', index: i }, s));
      }
      const hint = document.createElement('p');
      hint.className = 'shared-storage-hint';
      const usage = isTouchDevice() ? '터치해서 집고, 원하는 칸을 터치해 놓기' : '클릭: 집기·놓기 · 우클릭: 반 집기·1개 놓기 · Shift+클릭: 바로 옮기기';
      // 칸에는 이름을 적지 않으므로 가리킨 것, 없으면 집은 것의 이름을 여기에 보인다.
      const nameSlot = (target: EventTarget | null): void => {
        const slot = target instanceof Element ? target.closest('.slot-btn') : null;
        const name = slot?.querySelector('.slot-icon') ? slot.getAttribute('aria-label') : null;
        const held = this.heldSlot && getItemDefinition(this.heldSlot.id).displayName;
        hint.textContent = name ?? (held ? `${held} 집음` : usage);
        hint.classList.toggle('naming', !!(name ?? held));
      };
      nameSlot(null);
      for (const type of ['pointerover', 'focusin'] as const) this.sideModalEl.addEventListener(type, (event) => nameSlot(event.target), { signal: this.storageEvents.signal });
      this.sideModalEl.addEventListener('pointerleave', () => nameSlot(null), { signal: this.storageEvents.signal });
      chestPanel.append(header, grid, hint);

      const invPanel = document.createElement('div');
      invPanel.className = 'panel storage-bag';
      invPanel.setAttribute('role', 'region');
      invPanel.setAttribute('aria-label', '보관용 내 가방');
      invPanel.innerHTML = '<div class="panel-header"><span>내 가방</span></div>';
      const pGrid = document.createElement('div');
      pGrid.className = 'grid-5';
      for (let i = 0; i < shownSlots(sim.player.inventory); i++) {
        const s = sim.player.inventory.getSlot(i);
        pGrid.appendChild(this.makeStorageSlot(sim, { box: 'bag', index: i }, s));
      }
      invPanel.appendChild(pGrid);
      this.sideModalEl.append(chestPanel, invPanel);
    }
  }

  /** 마인크래프트식: 클릭으로 집어 원하는 칸에 놓고, 우클릭은 반/한 개, Shift 클릭은 바로 옮긴다. */
  private makeStorageSlot(sim: GameSimulation, ref: SlotRef, s: ItemStack): HTMLButtonElement {
    const held = this.heldSlot;
    const picked = held?.box === ref.box && held.index === ref.index;
    const button = this.makeSlotButton(s.id, s.count, picked, '', () => {}, undefined, s);
    const empty = isStackEmpty(s);
    button.setAttribute('aria-label', empty ? '빈 슬롯' : `${getItemDefinition(s.id).displayName} ${s.count}개`);
    button.setAttribute('aria-pressed', String(picked));
    const act = (event: MouseEvent, secondary: boolean): void => {
      if (event.detail || secondary) this.pointer = { x: event.clientX, y: event.clientY };
      else {
        // 키보드로 누르면 좌표가 없으므로 칸 위치를 쓴다.
        const box = button.getBoundingClientRect();
        this.pointer = { x: box.left, y: box.top };
      }
      const from = this.heldSlot;
      if (!secondary && event.shiftKey) {
        if (empty) return;
        if (ref.box === 'bag') this.transport.requestTransferToChest(ref.index);
        else this.transport.requestTransferToPlayer(ref.index);
        this.holdSlot(sim, null);
      } else if (!from) {
        if (empty) return;
        this.holdSlot(sim, { ...ref, id: s.id, chest: tileKey(sim.player.openChestCoord!), take: secondary ? Math.ceil(s.count / 2) : null });
      } else if (from.box === ref.box && from.index === ref.index) {
        this.holdSlot(sim, null);
      } else {
        const { box, index, take } = from;
        const source = box === 'chest' ? sim.getOpenChestInventory() : sim.player.inventory;
        const available = source?.getSlot(index).count ?? 0;
        const amount = secondary ? 1 : Math.min(take ?? available, available);
        const into = ref.box === 'chest' ? sim.getOpenChestInventory() : sim.player.inventory;
        const clash = !empty && s.id !== from.id;
        const space = (into?.stackSize(from.id) ?? 0) - (empty ? 0 : s.count);
        // 일부만 들고는 다른 아이템과 바꿀 수 없고, 가득 찬 칸에는 놓을 수 없다. 이때는 계속 들고 있는다.
        if (clash ? amount < available : space <= 0) return;
        this.transport.requestMoveSlot({ box, index }, ref, !secondary && take === null ? 'all' : amount);
        // 우클릭으로 한 개씩 놓을 때는 남은 만큼 계속 들고 있는다.
        const left = secondary && !clash && take !== null ? take - 1 : take;
        this.holdSlot(sim, secondary && !clash && left !== 0 ? { ...from, take: left } : null);
      }
      this.forceRefresh();
    };
    button.addEventListener('click', (event) => act(event, false));
    button.addEventListener('contextmenu', (event) => { event.preventDefault(); act(event, true); });
    return button;
  }

  private holdSlot(sim: GameSimulation, next: HeldSlot | null): void {
    this.heldSlot = next;
    const inventory = next?.box === 'chest' ? sim.getOpenChestInventory() : sim.player.inventory;
    const stack = next && inventory ? inventory.getSlot(next.index) : null;
    const chest = sim.player.openChestCoord;
    // 팀원이 먼저 가져갔거나 다른 상자를 열었으면 내려놓는다.
    if (!next || !stack || isStackEmpty(stack) || stack.id !== next.id || !chest || tileKey(chest) !== next.chest) {
      this.heldSlot = null;
      this.heldGhost?.remove();
      this.heldGhost = null;
      return;
    }
    if (!this.heldGhost) {
      this.heldGhost = document.createElement('div');
      this.heldGhost.className = 'held-item';
      this.heldGhost.setAttribute('aria-hidden', 'true');
      document.body.appendChild(this.heldGhost);
      window.addEventListener('pointermove', this.moveGhost);
    }
    const icon = document.createElement('img');
    icon.src = getItemIconUrl(stack.id);
    icon.alt = '';
    const count = document.createElement('span');
    count.textContent = String(Math.min(next.take ?? stack.count, stack.count));
    this.heldGhost.replaceChildren(icon, count);
    this.moveGhost();
  }

  private readonly moveGhost = (event?: PointerEvent): void => {
    if (event) this.pointer = { x: event.clientX, y: event.clientY };
    if (this.heldGhost) this.heldGhost.style.transform = `translate(${this.pointer.x + 8}px, ${this.pointer.y + 8}px)`;
  };

  private renderCenterBanner(sim: GameSimulation): void {
    this.centerBannerEl.classList.toggle('victory-panel', sim.phase === GamePhase.Victory);
    if (sim.phase === GamePhase.Victory) {
      const vs = sim.victorySummary;
      const sig = `victory|${sim.localPlayerId}|${this.transport.mode}|${JSON.stringify(vs)}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML = '';

      const title = document.createElement('h2');
      title.className = 'threat-title';
      const leftBehind = vs?.leftBehindPlayerIds.includes(sim.localPlayerId);
      title.textContent = `${leftBehind ? '로켓 이륙 · 나는 행성에 남았어요' : '행성 탈출 성공!'}${vs?.hardcore ? ' · 하드코어' : ''}`;

      const crew = document.createElement('dl');
      crew.className = 'victory-crew';
      const addCrew = (label: string, names: readonly string[]) => {
        const term = document.createElement('dt');
        term.textContent = `${label} ${names.length}명`;
        const list = document.createElement('dd');
        list.textContent = names.join(', ') || '없음';
        crew.append(term, list);
      };
      addCrew('탈출', vs?.escapedPlayerNames ?? [sim.player.name]);
      addCrew('잔류', vs?.leftBehindPlayerNames ?? []);

      const stats = document.createElement('div');
      stats.className = 'threat-sub';
      stats.style.margin = '4px 0 12px';
      const survived = Math.floor(vs?.survivedSeconds ?? sim.stats.survivedSeconds);
      const kills = vs?.enemiesKilled ?? sim.stats.enemiesKilled;
      const waves = vs?.wavesCleared ?? sim.stats.wavesCleared;
      const nests = vs?.nestsDestroyed ?? (sim.stats.nestsDestroyed ?? 0);
      const built = vs?.structuresBuilt ?? sim.stats.structuresBuilt;
      const duration = survived >= 60 ? `${Math.floor(survived / 60)}분 ${survived % 60}초` : `${survived}초`;
      stats.textContent = `생존 ${duration} · 처치 ${kills} · 방어 성공 ${waves}회 · 둥지 파괴 ${nests} · 건설 ${built}`;

      const row = document.createElement('div');
      row.className = 'visual-row';
      const lobbyBtn = document.createElement('button');
      lobbyBtn.className = 'btn btn-primary';
      lobbyBtn.textContent = '로비로 돌아가기';
      lobbyBtn.addEventListener('click', () => this.actions.onOpenLobby());
      row.appendChild(lobbyBtn);
      if (this.transport.mode === 'local') {
        const newSeedBtn = document.createElement('button');
        newSeedBtn.className = 'btn';
        newSeedBtn.textContent = '새 시드 착륙';
        newSeedBtn.addEventListener('click', async () => {
          newSeedBtn.disabled = true;
          try {
            await this.actions.onNewSeed();
          } finally {
            newSeedBtn.disabled = false;
          }
        });
        row.appendChild(newSeedBtn);
      }

      this.centerBannerEl.append(title, crew, stats, row);
      return;
    }

    if (sim.phase === GamePhase.GameOver) {
      const sig = `gameover|${sim.hardcore ? 1 : 0}|${sim.stats.enemiesKilled}|${sim.stats.wavesCleared}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML = '';

      const title = document.createElement('div');
      title.className = 'threat-title';
      title.style.color = '#ff8a80';
      title.style.fontSize = '18px';
      title.textContent = sim.hardcore
        ? '기지 코어 파괴 — 하드코어 영구 종료'
        : '기지 코어 파괴 — 게임 오버';

      const stats = document.createElement('div');
      stats.className = 'threat-sub';
      stats.style.margin = '8px 0 12px';
      stats.textContent = `생존 ${Math.floor(sim.stats.survivedSeconds)}초 · 처치 ${sim.stats.enemiesKilled} · 방어 성공 ${sim.stats.wavesCleared}회 · 건설 ${sim.stats.structuresBuilt}`;

      const row = document.createElement('div');
      row.className = 'visual-row';
      if (!sim.hardcore) {
        const recoverBtn = document.createElement('button');
        recoverBtn.className = 'btn btn-primary';
        recoverBtn.textContent = '직전 안전 백업 복구';
        recoverBtn.addEventListener('click', () => {
          this.actions.onRecoverFromBackup();
          this.forceRefresh();
        });
        row.appendChild(recoverBtn);
      }
      const lobbyBtn = document.createElement('button');
      lobbyBtn.className = 'btn';
      lobbyBtn.textContent = '로비 / 새 월드';
      lobbyBtn.addEventListener('click', () => this.actions.onOpenLobby());
      row.appendChild(lobbyBtn);

      this.centerBannerEl.append(title, stats, row);
      return;
    }

    if (sim.player.lifeState === 'downed') {
      const sec = Math.ceil(Math.max(0, sim.player.downedTimer));
      const revPct = Math.round((sim.player.reviveProgress / BALANCE.REVIVE_HOLD_SECONDS) * 100);
      const waiting = !!sim.coreCoord && !!sim.nights;
      const watched = waiting && !sim.fastForward ? sim.getConnectedPlayers().find((o) => o.id !== sim.player.id && o.isAlive && o.layer === sim.player.layer) : undefined;
      const sig = `downed|${sec}|${revPct}|${sim.fastForward}|${watched?.name ?? ''}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML =
        `<div class="threat-title" style="color:#ff9e94">${waiting ? '쓰러짐!' : `쓰러짐! 구조 제한 ${sec}초`}</div>` +
        `<div class="threat-sub" style="margin:6px 0">${revPct > 0 ? `팀원 구조 중... ${revPct}%` : !waiting ? '장착 도구·무기는 100% 보존, 자원 50% 드롭'
          : sim.fastForward ? '모두 쓰러졌어요. 아침까지 빠르게 넘어가요.' : '팀원이 구조하지 않으면 아침에 기지에서 일어나요. 채팅과 핑은 쓸 수 있어요.'}</div>` +
        (watched ? `<div class="threat-sub threat-check">👁 ${escapeText(watched.name)}님을 지켜보는 중 · N으로 도움 요청</div>` : '');
      if (waiting) return;
      const skipBtn = document.createElement('button');
      skipBtn.className = 'btn btn-danger';
      skipBtn.textContent = '즉시 코어 부활 대기 (R)';
      skipBtn.addEventListener('click', () => {
        this.transport.requestSkipBleedout();
        this.forceRefresh();
      });
      this.centerBannerEl.appendChild(skipBtn);
      return;
    }

    if (sim.player.lifeState === 'respawning') {
      const sec = Math.ceil(Math.max(0, sim.player.respawnTimer));
      const sig = `respawn|${sec}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML =
        `<div class="threat-title" style="color:#8ee8ff">코어 부활 대기 중 (${sec}초)</div>`;
      const nowBtn = document.createElement('button');
      nowBtn.className = 'btn btn-primary';
      nowBtn.style.marginTop = '8px';
      nowBtn.textContent = '즉시 부활';
      nowBtn.addEventListener('click', () => {
        this.transport.requestSkipBleedout();
        this.forceRefresh();
      });
      this.centerBannerEl.appendChild(nowBtn);
      return;
    }

    this.lastCenterSig = '';
    this.centerBannerEl.style.display = 'none';
  }

  private makeSlotButton(
    id: number,
    count: number,
    selected: boolean,
    keyLabel: string,
    onClick: () => void,
    sim?: GameSimulation,
    stack?: ItemStack,
  ): HTMLButtonElement {
    const forge = stack?.forge, lv = forge ? Math.round(forgeLevel(forge)) : stack?.lv ?? 1;
    const def = getItemDefinition(id);
    const btn = document.createElement('button');
    btn.className = `slot-btn${selected ? ' selected' : ''}${findRelic(id) ? ' relic' : ''}`;
    if (keyLabel) {
      btn.innerHTML = `<span class="slot-key">${keyLabel}</span>`;
    }
    if (id !== 0 && count > 0) {
      const shortDesc = this.describeItemShort(id, sim, stack);
      btn.title = shortDesc
        ? `${def.displayName} ×${count} — ${shortDesc}`
        : `${def.displayName} ×${count}`;
      if (forge) {
        btn.title = `${forge.master ? '★ 걸작 ' : ''}${forge.name ? `‘${forge.name}’ ` : ''}${def.displayName} — ${forgeText(forge)} (만든 사람 ${forge.by})`;
        btn.classList.add('forged');
        btn.classList.toggle('master', !!forge.master);
      }
      const icon = document.createElement('img');
      icon.className = 'slot-icon';
      icon.src = getItemIconUrl(id as ItemId);
      icon.alt = def.displayName;
      icon.draggable = false;
      const name = document.createElement('div');
      name.className = 'slot-name';
      name.textContent = def.displayName;
      const c = document.createElement('span');
      c.className = 'slot-count';
      c.textContent = count > 1 ? `${count}` : '';
      btn.append(icon, name, c);
      if (lv > 1) { btn.append(levelTag(lv)); icon.alt = `${def.displayName} Lv${lv}`; btn.title = btn.title.replace(def.displayName, `${def.displayName} Lv${lv}`); }
    } else {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.style.margin = 'auto';
      empty.textContent = '·';
      btn.append(empty);
    }
    btn.addEventListener('click', onClick);
    return btn;
  }

  private hideRaidReport(): void {
    this.reportPanel.hidden = true;
    this.reportButton.setAttribute('aria-expanded', 'false');
  }

  private renderRaidReport(sim: GameSimulation): void {
    const report = sim.latestRaidReport;
    const warningDirection = raidMapLabel(sim);
    const mapLabel = warningDirection ? `전체 지도 열기 (M) · ${warningDirection}` : '전체 지도 열기 (M)';
    if (this.minimapButton.getAttribute('aria-label') !== mapLabel) this.minimapButton.setAttribute('aria-label', mapLabel);
    const combat = sim.threat.isWarningActive || sim.enemies.some(e => !e.isNestGuard && !e.nightRoamer);
    this.reportButton.hidden = !report || combat || sim.phase !== GamePhase.ActiveDefense;
    if (this.reportButton.hidden && !this.reportPanel.hidden) this.hideRaidReport();
    if (!report) { this.renderedReportWave = null; return; }
    if (this.renderedReportWave === report.wave) return;
    this.renderedReportWave = report.wave;

    const categories = ([
      ['structure', '파괴된 구조물'], ['wire', '끊긴 전선'], ['ammo', '탄약이 빈 포탑'],
    ] as const).filter(([kind]) => kind === 'structure' || (kind === 'wire' ? false : false));
    const wave = document.createElement('p');
    wave.className = 'raid-report-wave';
    wave.textContent = sim.nights ? '지난 습격 · 방어 완료' : `${report.wave}차 습격 · 방어 완료`;
    this.reportBody.replaceChildren(wave);
    if (!report.entries.length) {
      const empty = document.createElement('p');
      empty.textContent = '복구할 피해 없음';
      this.reportBody.append(empty);
      return;
    }
    for (const [kind, title] of categories) {
      const entries = report.entries.filter(entry => entry.kind === kind);
      const heading = document.createElement('h3');
      heading.textContent = `${title} · ${entries.length}`;
      this.reportBody.append(heading);
      if (!entries.length) continue;
      const list = document.createElement('ul');
      for (const entry of entries) {
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.className = 'hud-control';
        const label = this.raidEntryLabel(entry);
        const position = `${entry.coord.x}, ${entry.coord.y}`;
        button.textContent = `${label} · (${position}) →`;
        button.setAttribute('aria-label', `${label} (${position}) 지도에서 보기`);
        button.onclick = () => {
          this.focusMap(entry.coord, `${label} · (${position})`);
        };
        li.append(button);
        list.append(li);
      }
      this.reportBody.append(list);
    }
  }

  private raidEntryLabel(entry: RaidReportEntry): string {
    if (entry.kind === 'structure') return getObjectDefinition(entry.object).displayName;
    if (entry.kind === 'ammo') return '포탑 재보급';
    return entry.reason === 'fuse' ? '퓨즈 차단' : entry.reason === 'overload' ? '과부하 단선' : '파괴된 전선';
  }

  private mapPins(sim: GameSimulation): MapPin[] {
    if (this.pinSeed !== sim.world.seed) { this.pinSeed = sim.world.seed; this.pins = loadPins(sim.world.seed); }
    return this.pins;
  }

  /** 큰 지도에서 타일 하나의 크기. 짧은 쪽에 140칸 × 확대 단계가 들어간다. */
  private mapScale(): number {
    return Math.max(1, Math.min(this.fullMapCanvas.clientWidth, this.fullMapCanvas.clientHeight)) / (140 * this.mapZoom);
  }

  private mapCenter(sim: GameSimulation): { x: number; y: number; layer: number } {
    return this.mapPan ?? sim.player;
  }

  private toggleMapPin(event: MouseEvent): void {
    const sim = this.transport.getSimulation(), box = this.fullMapCanvas.getBoundingClientRect(), px = this.mapScale(), center = this.mapCenter(sim);
    const at = { x: Math.floor(center.x + (event.clientX - box.left - box.width / 2) / px), y: Math.floor(center.y + (event.clientY - box.top - box.height / 2) / px) };
    this.pins = togglePin(this.mapPins(sim), at, 14 / px);
    savePins(sim.world.seed, this.pins);
    this.renderFullMap(sim);
  }

  /** 끌면 둘러보고, 끌지 않고 누르면 핀이다. */
  private wireMapDrag(): void {
    const canvas = this.fullMapCanvas;
    let from: { id: number; x: number; y: number; moved: boolean } | null = null;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || from) return;
      from = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!from || event.pointerId !== from.id) return;
      const dx = event.clientX - from.x, dy = event.clientY - from.y;
      if (!from.moved && Math.hypot(dx, dy) < 6) return;
      const sim = this.transport.getSimulation(), px = this.mapScale(), center = this.mapCenter(sim);
      this.mapPan = { x: center.x - dx / px, y: center.y - dy / px, layer: center.layer };
      Object.assign(from, { x: event.clientX, y: event.clientY, moved: true });
      this.renderFullMap(sim);
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!from || event.pointerId !== from.id) return;
      if (!from.moved) this.toggleMapPin(event);
      from = null;
    });
    canvas.addEventListener('pointercancel', () => { from = null; });
  }

  private focusMap(coord: TileCoord, label: string): void {
    if (!this.showFullMap) this.toggleFullMap();
    this.mapFocus = { coord, label };
    this.mapPan = { x: coord.x + .5, y: coord.y + .5, layer: coord.layer };
    this.renderFullMap(this.transport.getSimulation());
    this.mapReset.focus();
  }

  private renderMinimap(sim: GameSimulation): void {
    const size = this.minimapCanvas.clientWidth;
    if (!size) return;
    this.mapView.render(this.minimapCanvas, {
      width: size, height: size, px: size / MINIMAP_TILES, center: sim.player, layer: sim.player.layer, full: false, pins: this.mapPins(sim), raids: raidDirections(sim),
    }, sim, 3);
  }

  private renderFullMap(sim: GameSimulation, budget = 6): void {
    const label = this.mapFocus?.label ?? '';
    if (this.mapFocusLabel.textContent !== label) this.mapFocusLabel.textContent = label;
    const spoken = label || raidMapLabel(sim), canvasLabel = spoken ? `행성 탐사 지도 · ${spoken}` : '행성 탐사 지도';
    if (this.fullMapCanvas.getAttribute('aria-label') !== canvasLabel) this.fullMapCanvas.setAttribute('aria-label', canvasLabel);
    this.mapReset.hidden = !this.mapPan;
    const center = this.mapCenter(sim);
    this.mapView.render(this.fullMapCanvas, {
      width: this.fullMapCanvas.clientWidth, height: this.fullMapCanvas.clientHeight, px: this.mapScale(), center, layer: center.layer, full: true,
      pins: this.mapPins(sim), raids: raidDirections(sim), ...(this.mapFocus ? { target: this.mapFocus.coord } : {}),
    }, sim, budget);
  }
}
