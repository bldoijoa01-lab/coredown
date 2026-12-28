import { SkyClock } from '../skyClock';
import { newBenchState } from '../assembleBench';
import { type CraftTab } from '../craftPanel';
import { MakingPanel } from '../makingPanel';
import { WorkBubbles } from '../workBubbles';
import { BuildingPanel } from '../buildingPanel';
import { SkillBar } from '../skillBar';
import { isTouchDevice, keyLabel } from '../../input/touchControls';
import { AdvancementTree } from '../advancementTree';
import { Handbook } from '../handbook';
import { TipCard } from '../tipCard';
import { RelicCard } from '../relicCard';
import { DawnPanel } from '../dawnPanel';
import { CabinTalk } from '../cabinTalk';
import { BasePanel } from '../basePanel';
import { FocusPanel } from '../focusPanel';
import { JobPanel } from '../jobPanel';
import { SkillPanel } from '../skillPanel';
import { type Prompt } from '../interactPrompt';
import { type MapPin } from '../mapPins';
import { signImage } from '../mapArt';
import { WorldMapView } from '../worldMapView';
import { HOTBAR_SLOT_COUNT, type GameSimulation, type IGameTransport, type TileCoord, type Weather } from '../../../core';
import { SIGNAL_CHANNELS } from '../signalPresentation';
import { RoomJournalPanel } from '../roomJournal';
import { RoomBoardPanel } from '../roomBoard';
import { play } from '../play';
import { deviceWording, type HudVisualControls, type HudActions, type HeldSlot } from './shared';

/** 화면 요소와 상태. 필드는 전부 여기에 둔다. */
export abstract class HudState {
  protected readonly root: HTMLElement;
  protected transport: IGameTransport;
  protected readonly actions: HudActions;
  protected readonly visualControls?: HudVisualControls;

  protected readonly statusEl: HTMLElement;
  public readonly buildingPanel = new BuildingPanel(() => this.transport);
  protected readonly bossBar: HTMLElement;
  protected bossShown = -1;
  protected rewardSeen: { seed: number; counts: number[] } | null = null;
  protected readonly bannerEl: HTMLElement;
  protected readonly skyClock = new SkyClock();
  protected readonly skyNote = document.createElement('div');
  protected skyNoteHtml = '';
  protected skyNoteNext = '';
  protected readonly minimapCanvas: HTMLCanvasElement;
  protected readonly minimapButton = document.createElement('button');
  protected readonly mapView = new WorldMapView();
  protected readonly fullMapModalEl: HTMLElement;
  protected readonly fullMapCanvas: HTMLCanvasElement;
  protected readonly mapFocusLabel = document.createElement('span');
  protected readonly mapHover = document.createElement('div');
  protected readonly mapReset = document.createElement('button');
  protected mapFocus: { coord: TileCoord; label: string } | null = null;
  protected readonly reportButton = document.createElement('button');
  public readonly journal: RoomJournalPanel;
  public readonly board: RoomBoardPanel;
  protected readonly reportPanel: HTMLElement;
  protected readonly reportBody = document.createElement('div');
  protected renderedReportWave: number | null = null;
  protected readonly bottomDockEl: HTMLElement;
  protected readonly bottomMetaEl: HTMLElement;
  protected readonly skillBar = new SkillBar();
  protected readonly hotbarEl: HTMLElement;
  protected readonly integratedModalEl: HTMLElement;
  protected readonly sideModalEl: HTMLElement;
  /** 상자 창을 다시 그릴 때 이전 이름 표시 이벤트를 끊는다. */
  protected storageEvents = new AbortController();
  protected shownHotbar: { set: number; index: number; counts: readonly number[] } | null = null;
  protected shownHp = 0;
  protected readonly centerBannerEl: HTMLElement;
  protected readonly toastEl: HTMLElement;
  protected readonly signalPanel: HTMLElement;
  protected readonly signalCaption = document.createElement('p');
  protected readonly signalValues = SIGNAL_CHANNELS.map(() => document.createElement('span'));
  protected readonly starterCard = document.createElement('section');
  protected starterSig = '';
  /** 지금 받는 무전. 같은 말이면 재료 숫자가 바뀌어도 다시 찍지 않는다. */
  protected radioText = '';
  /** 조작 이름을 기기에 맞게 바꾸기 전의 말. 녹음은 이 글로 찾는다. */
  protected radioHow = '';
  /** 앞 할 일을 끝낸 사람에게 이어서 건네는 짧은 말. */
  protected radioQuick = '';
  protected radioTask: { readonly kind: string; readonly title: string; readonly step: number } | null = null;
  /** 읽을 틈을 주는 때와, 끝낸 일의 체크 표시를 보여 주는 때(ms). */
  protected radioUntil = 0;
  protected radioDoneUntil = 0;
  /** 이번 월드에서 이미 들려준 교신. 상황이 오가도 처음부터 다시 말하지 않는다. */
  protected readonly radioHeard = new Set<string>();
  protected radioElapsed = 0;
  protected radioIdle = 0;
  /** 이야기에 드는 교신인지. */
  protected radioStory = false;
  /** 도담과 교신한 때(배우는 동안이나 첫 밤). 없으면 끊기는 장면도 없다. */
  protected dodamHeard: 'lesson' | 'night' | null = null;
  /** 한 줄씩 넘기는 교신. `lost`는 마지막에 끊긴다. */
  protected dodamLost: { at: number; rest: number; cut: number; over: boolean } | null = null;
  /** 도담 찾기에서 방금 이른 곳(처음 볼 때는 undefined)과, 지금 들리는 말. */
  protected dodamAt: string | undefined;
  protected dodamWord: { title: string; line: string; rest: number } | null = null;
  protected radioLater = false;
  protected readonly advancements: AdvancementTree;
  protected readonly handbook: Handbook;
  protected readonly tips: TipCard;
  protected readonly relicCard: RelicCard;
  protected readonly dawnPanel: DawnPanel;
  protected readonly jobPanel: JobPanel;
  protected readonly basePanel: BasePanel;
  protected readonly focusPanel: FocusPanel;
  /** 내가 방금 기지를 올렸다. 등급이 오르면 특화 창을 연다. */
  protected askFocus = 0;
  /** 코어 창에서 고른 갈래. 처음 열 때는 할 일이 있는 쪽이다. */
  protected coreTab: 'stock' | 'grow' | 'raid' | 'travel' | null = null;
  protected readonly cabinTalk: CabinTalk;
  protected readonly skillPanel: SkillPanel;
  /** 아직 안 열린 제작법까지 펼쳐 볼지. */
  protected showAllRecipes = false;
  protected gearedSeed: number | null = null;
  protected geared = false;
  protected readonly keyGuideEl = document.createElement('ul');
  protected keyGuideSig = '';
  protected readonly promptEl = document.createElement('div');
  protected promptSig = '';
  protected readonly bench = newBenchState();
  protected readonly gatherEl = document.createElement('div');
  protected gatherSig = '';
  protected gatherAt = { x: 0, y: 0 };
  protected prompt: Prompt | null = null;
  protected lastAim: TileCoord | null = null;
  /** 조작 안내용: 이 월드에서 처음 선 자리와, 거기서 걸어 나가 봤는지. */
  protected walkStart: { layer: number; x: number; y: number } | null = null;
  protected walked = false;
  /** Esc 세션 메뉴에 붙는 화면·소리 설정. */
  public readonly settingsElement = document.createElement('div');
  protected readonly dockActions = document.createElement('div');
  protected treeCheckAt = 0;
  protected readonly bagButton = document.createElement('button');
  protected readonly mapCaption = document.createElement('div');
  protected readonly skyCaption = document.createElement('div');
  protected lastSettingsSig = '';
  protected lastSelection = '';
  protected slotPeekUntil = 0;

  public showMenu = false; // Integrated inventory + crafting (v0.5 §7-1)
  public showFullMap = false; // Full Fog of War map (M key)
  /** 전체 지도 확대 단계: 표본 하나가 차지하는 타일 수. */
  protected mapZoom = .35;
  /** 큰 지도를 끌어 옮긴 자리. null이면 나를 따라간다. */
  protected mapPan: { x: number; y: number; layer: number } | null = null;
  protected pins: MapPin[] = [];
  protected pinSeed: number | null = null;
  /** 고르기 전에는 창과 곡괭이가 없을 때 '골라 만들기'를 먼저 보인다. */
  protected craftTab: CraftTab | null = null;
  protected craftPick = '';
  protected readonly workBubbles: WorkBubbles;
  protected readonly making: MakingPanel;

  protected toastTimer = 0;
  protected lastUiSync = 0;
  protected minimapTimer = 0;

  protected lastStatusSig = '';
  protected lastWeather: { sim: GameSimulation; weather: Weather } | null = null;
  protected lastBannerSig = '';
  protected lastHotbarSig = '';
  protected lastMenuSig = '';
  protected lastSideSig = '';
  /** 상자 화면에서 집어 든 칸. 실제 아이템은 놓을 때 한 번에 옮긴다. */
  protected heldSlot: HeldSlot | null = null;
  protected heldGhost: HTMLElement | null = null;
  protected pointer = { x: 0, y: 0 };
  protected lastCenterSig = '';

  protected readonly moveGhost = (event?: PointerEvent): void => {
    if (event) this.pointer = { x: event.clientX, y: event.clientY };
    if (this.heldGhost) this.heldGhost.style.transform = `translate(${this.pointer.x + 8}px, ${this.pointer.y + 8}px)`;
  };

  // 뒤 묶음이 채우는 것
  public abstract toggleFullMap(): void;
  protected abstract focusMap(coord: TileCoord, label: string): void;
  protected abstract hideRaidReport(): void;
  public abstract closePanels(): void;
  protected abstract renderFullMap(sim: GameSimulation, budget?: number): void;
  protected abstract wireMapDrag(): void;
  protected abstract pickHotbar(slot: number): void;
  public abstract toggleMenu(): void;
  public abstract toggleAdvancements(): void;
  public abstract toggleHandbook(): void;
  public abstract openHandbook(entryId?: string): void;
  public abstract update(dt: number, force?: boolean, signalTarget?: TileCoord, aim?: TileCoord): void;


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
      this.mapZoom = Math.min(4, Math.max(.2, this.mapZoom * factor));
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
    // 범례는 지도에 찍는 것과 같은 그림이다.
    const dots = [['#ffffff', '나'], ['#ff5252', '적'], ['#ff9c54', '습격 방향']].map(([color, name]) => `<span><i style="background:${color}"></i>${name}</span>`);
    const signs = ([['tree', '#e08a30', '나무'], ['ore', '#ff4f6d', '크리스탈'], ['ore', '#f0b084', '철'], ['bush', '#e0567f', '열매'], ['chest', '#f08a3c', '상자'], ['house', '#ffd78c', '건물']] as const)
      .map(([shape, color, name]) => `<span><img alt="" src="${signImage(shape, color).toDataURL()}" />${name}</span>`);
    fmLegend.innerHTML = [...dots, ...signs, '<span><i style="background:#aaa18e"></i>바위</span>', '<span><i style="background:#2c6d92"></i>물</span>'].join('');
    this.fullMapCanvas.addEventListener('wheel', (event) => { event.preventDefault(); zoomBy(event.deltaY < 0 ? .5 : 2); }, { passive: false });
    this.wireMapDrag();
    this.mapHover.className = 'fullmap-hover';
    this.fullMapModalEl.append(this.fullMapCanvas, fmClose, mapTools, fmLegend, this.mapHover);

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
    this.skillPanel = new SkillPanel(this.root, {
      act: (act, node) => { this.transport.requestBook(act, node); this.update(0, true); },
      ability: (act, id) => { this.transport.requestAbility(act, id); this.update(0, true); },
      chooseJob: () => this.jobPanel.open(this.transport.getSimulation()),
      beforeOpen: () => { this.showMenu = false; this.integratedModalEl.style.display = 'none'; },
    });
    this.jobPanel = new JobPanel(this.root, {
      choose: (job) => { this.transport.requestChooseJob(job); this.update(0, true); },
      beforeOpen: () => this.closePanels(),
    });
    this.basePanel = new BasePanel(this.root, {
      choose: (choice) => { this.transport.requestShipBase(choice); this.update(0, true); },
      beforeOpen: () => this.closePanels(),
    });
    this.focusPanel = new FocusPanel(this.root, {
      choose: (kind, slot) => { this.transport.requestFocus(kind, slot); this.update(0, true); },
      beforeOpen: () => this.closePanels(),
    });
    this.cabinTalk = new CabinTalk(this.root, { char: (char) => this.actions.onRadioChar?.(char), open: (id) => this.actions.onCabin?.(id), line: (text, who) => this.actions.onCabinLine?.(text, who) });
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
    this.making = new MakingPanel((id) => this.transport.requestCancelOrder(id), () => this.actions.onWorkDone?.());
    this.root.append(this.making.el);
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

  public get isRoomDialogOpen(): boolean { return this.journal.isOpen || this.board.isOpen; }

  protected createEl(tag: string, className: string): HTMLElement {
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
}
