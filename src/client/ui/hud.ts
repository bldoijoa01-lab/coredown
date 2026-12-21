import {
  ASSEMBLER_RECIPES,
  BALANCE,
  BIOME_MINIMAP_COLORS,
  BIOME_NAMES,
  CORE_LEVELS,
  CORE_MODULE_ITEMS,
  CORE_UPGRADE_COSTS,
  CraftResult,
  DIFFICULTY_MODIFIERS,
  GamePhase,
  HOTBAR_SLOT_COUNT,
  ItemCategory,
  ItemId,
  NEST_MODIFIERS,
  RESEARCH_CATALOG,
  ROCKET_STAGE_SPECS,
  ToolKind,
  getItemDefinition,
  getTechDefinition,
  getWeaponByItemId,
  isStackEmpty,
  type CoreModuleId,
  type GameSimulation,
  type IGameTransport,
} from '../../core';
import { getHudIconUrl, getItemIconUrl } from './pixelUiSprites';

export interface HudVisualControls {
  isEffectsEnabled(): boolean;
  toggleEffects(): void;
  getTimeModeLabel(): string;
  getTimeShortLabel(): string;
  cycleTimeMode(): void;
  isRainEnabled(): boolean;
  toggleRain(): void;
  isPowerOverlayEnabled(): boolean;
  togglePowerOverlay(): void;
  isBuildOverlayEnabled(): boolean;
  toggleBuildOverlay(): void;
  isOxygenOverlayEnabled(): boolean;
  toggleOxygenOverlay(): void;
  isSfxEnabled?(): boolean;
  toggleSfx?(): void;
  isBgmEnabled?(): boolean;
  toggleBgm?(): void;
}

export interface HudActions {
  onOpenLobby(): void;
  onCopyInviteLink(): void;
  onRecoverFromBackup(): void;
  onNewSeed(): void;
  onCraftFeedback?(): void;
}

type CraftFilter = 'all' | 'craftable' | 'gear' | 'defense' | 'industry';

export class Stage1Hud {
  private readonly root: HTMLElement;
  private transport: IGameTransport;
  private readonly actions: HudActions;
  private readonly visualControls?: HudVisualControls;

  private readonly statusEl: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapCtx: CanvasRenderingContext2D;
  private readonly fullMapModalEl: HTMLElement;
  private readonly fullMapCanvas: HTMLCanvasElement;
  private readonly fullMapCtx: CanvasRenderingContext2D;
  private readonly helpPanelEl: HTMLElement;
  private readonly bottomDockEl: HTMLElement;
  private readonly bottomMetaEl: HTMLElement;
  private readonly hotbarEl: HTMLElement;
  private readonly integratedModalEl: HTMLElement;
  private readonly sideModalEl: HTMLElement;
  private readonly centerBannerEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  public showMenu = false; // Integrated inventory + crafting (v0.5 §7-1)
  public showHelp = false; // Minimal HUD default: collapsed
  public showFullMap = false; // Full Fog of War map (M key)
  private craftFilter: CraftFilter = 'all';
  private lastHelpPhase: GamePhase | null = null;

  private toastTimer = 0;
  private lastUiSync = 0;
  private minimapTimer = 0;

  private lastStatusSig = '';
  private lastBannerSig = '';
  private lastHotbarSig = '';
  private lastMenuSig = '';
  private lastSideSig = '';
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

    const topRight = this.createEl('div', 'top-right-stack');
    const minimapPanel = document.createElement('div');
    minimapPanel.className = 'panel minimap-wrap';
    minimapPanel.title = '클릭 또는 M키로 전체 지도 열기';
    minimapPanel.addEventListener('click', () => this.toggleFullMap());
    const mmTitle = document.createElement('div');
    mmTitle.className = 'muted';
    mmTitle.textContent = '주변 지도 (M)';
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.className = 'minimap-canvas';
    this.minimapCanvas.width = 68;
    this.minimapCanvas.height = 68;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    minimapPanel.append(mmTitle, this.minimapCanvas);

    this.helpPanelEl = document.createElement('div');
    this.helpPanelEl.className = 'panel help-panel';
    topRight.append(minimapPanel, this.helpPanelEl);

    // Full Map Modal
    this.fullMapModalEl = this.createEl('div', 'panel fullmap-modal');
    this.fullMapModalEl.style.display = 'none';
    const fmHeader = document.createElement('div');
    fmHeader.className = 'panel-header';
    fmHeader.style.width = '100%';
    fmHeader.innerHTML = '<span>행성 탐사 지도 (전장의 안개)</span>';
    const fmClose = document.createElement('button');
    fmClose.className = 'btn';
    fmClose.textContent = '닫기 (M)';
    fmClose.addEventListener('click', () => this.toggleFullMap());
    fmHeader.appendChild(fmClose);
    this.fullMapCanvas = document.createElement('canvas');
    this.fullMapCanvas.className = 'fullmap-canvas';
    this.fullMapCanvas.width = 140;
    this.fullMapCanvas.height = 140;
    this.fullMapCtx = this.fullMapCanvas.getContext('2d')!;
    const fmLegend = document.createElement('div');
    fmLegend.className = 'fullmap-legend';
    fmLegend.innerHTML =
      '<span style="color:#38e8ff">■ 코어</span>' +
      '<span style="color:#ffe066">○ 후보/가방</span>' +
      '<span style="color:#5ee0ff">● 팀원</span>' +
      '<span style="color:#62f58a">■ 포탑/용광로</span>' +
      '<span style="color:#ffce54">■ 조립기</span>' +
      '<span style="color:#5ef2ff">■ 연구대</span>' +
      '<span style="color:#ffe066">▪ 센서</span>' +
      '<span style="color:#e066ff">▪ 미끼</span>' +
      '<span style="color:#ff5252">● 적</span>' +
      '<span style="color:#ff5cd6">◆ 둥지</span>' +
      '<span style="color:#ffd84d">▲ 로켓</span>';
    this.fullMapModalEl.append(fmHeader, this.fullMapCanvas, fmLegend);

    this.integratedModalEl = this.createEl('div', 'integrated-modal');
    this.integratedModalEl.style.display = 'none';

    this.sideModalEl = this.createEl('div', 'side-modal');

    this.bottomDockEl = this.createEl('div', 'bottom-dock');
    this.bottomMetaEl = document.createElement('div');
    this.bottomMetaEl.className = 'bottom-meta';
    this.hotbarEl = document.createElement('div');
    this.hotbarEl.className = 'panel hotbar-panel';
    this.bottomDockEl.append(this.bottomMetaEl, this.hotbarEl);

    this.centerBannerEl = this.createEl('div', 'panel center-banner');
    this.centerBannerEl.style.display = 'none';

    this.toastEl = this.createEl('div', 'toast-bar');
    this.toastEl.style.opacity = '0';

    this.renderHelp();
    this.forceRefresh();
  }

  public setTransport(transport: IGameTransport): void {
    this.transport = transport;
    this.forceRefresh();
  }

  private createEl(tag: string, className: string): HTMLElement {
    const el = document.createElement(tag);
    el.className = className;
    this.root.appendChild(el);
    return el;
  }

  public showToast(message: string, duration = 2.8): void {
    this.toastEl.textContent = message;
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
    this.renderHelp();
    this.update(0.016, true);
  }

  public toggleMenu(): void {
    this.showMenu = !this.showMenu;
    this.lastMenuSig = '';
    this.update(0, true);
  }

  public toggleFullMap(): void {
    this.showFullMap = !this.showFullMap;
    this.fullMapModalEl.style.display = this.showFullMap ? 'flex' : 'none';
    if (this.showFullMap) {
      this.renderFullMap(this.transport.getSimulation());
    }
  }

  public toggleHelp(): void {
    this.showHelp = !this.showHelp;
    this.renderHelp();
  }

  public closePanels(): void {
    this.showMenu = false;
    this.showFullMap = false;
    this.fullMapModalEl.style.display = 'none';
    this.transport.requestCloseModals();
    this.lastMenuSig = '';
    this.lastSideSig = '';
    this.update(0, true);
  }

  public update(dt: number, force = false): void {
    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) {
        this.toastEl.style.opacity = '0';
      }
    }

    const now = performance.now();
    if (!force && now - this.lastUiSync < 80) {
      return;
    }
    this.lastUiSync = now;

    const sim = this.transport.getSimulation();
    this.renderStatus(sim);
    this.renderThreatBanner(sim);
    this.renderBottomDock(sim);
    this.renderIntegratedModal(sim);
    this.renderSideModal(sim);
    this.renderCenterBanner(sim);

    this.minimapTimer += Math.max(dt, 0.08);
    if (this.minimapTimer >= 0.25 || force) {
      this.minimapTimer = 0;
      this.renderMinimap(sim);
      if (this.showFullMap) {
        this.renderFullMap(sim);
      }
    }
  }

  private renderStatus(sim: GameSimulation): void {
    const tc = sim.player.currentTileCoord;
    const tile = sim.world.getTile(tc);
    const isSafe = sim.phase === GamePhase.BaseSelection;
    const hp = Math.ceil(sim.player.hp);
    const maxHp = sim.player.maxHp;
    const dashPct = Math.round(
      100 * (1 - Math.min(1, sim.player.dashCooldownTimer / Math.max(0.1, sim.player.dashCooldown))),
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
      ? `${vc.isEffectsEnabled() ? 1 : 0}|${vc.getTimeModeLabel()}|${vc.isRainEnabled() ? 1 : 0}|${vc.isPowerOverlayEnabled() ? 1 : 0}${vc.isBuildOverlayEnabled() ? 1 : 0}${vc.isOxygenOverlayEnabled() ? 1 : 0}|${vc.isSfxEnabled ? (vc.isSfxEnabled() ? 1 : 0) : '-'}${vc.isBgmEnabled ? (vc.isBgmEnabled() ? 1 : 0) : '-'}`
      : '';

    const pw = sim.getCorePowerStats();
    const powerSig = pw
      ? `${Math.round(pw.supplyWatts)}/${Math.round(pw.demandWatts)}/${Math.round(pw.storedWs / 60)}/${Math.round(pw.satisfaction * 100)}`
      : '-';
    const sig = `${powerSig}|${showO2 ? `${o2}/${maxO2}/${hasTank ? 1 : 0}` : 'o2ok'}|${this.transport.mode}|${this.transport.roomCode ?? ''}|${sim.difficulty}|${sim.hardcore ? 1 : 0}|${sim.phase}|${hp}/${maxHp}|${dashPct}|${tile.biome}|${tc.x},${tc.y},${tc.layer}|${teamSig}|${this.showMenu ? 1 : 0}|${visualSig}`;
    if (sig === this.lastStatusSig) {
      return;
    }
    this.lastStatusSig = sig;
    this.statusEl.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'panel-header';
    const title = document.createElement('span');
    const modeTag =
      this.transport.mode === 'websocket' ? 'WS' : this.transport.mode === 'webrtc' ? 'P2P' : 'LOCAL';
    title.textContent = `COREDOWN [${modeTag}]`;
    const badge = document.createElement('span');
    badge.className = `status-badge ${isSafe || sim.phase === GamePhase.Victory ? 'badge-safe' : 'badge-active'}`;
    badge.textContent = isSafe
      ? '안전 탐색'
      : sim.phase === GamePhase.Victory
        ? '탈출 성공'
        : sim.phase === GamePhase.GameOver
          ? '게임 오버'
          : '방어전';
    header.append(title, badge);
    this.statusEl.appendChild(header);

    if (this.transport.roomCode) {
      const roomRow = document.createElement('div');
      roomRow.className = 'room-row';
      const codeSpan = document.createElement('span');
      codeSpan.innerHTML = `방 코드 <span class="room-code-pill">${this.transport.roomCode}</span>`;
      const copyBtn = document.createElement('button');
      copyBtn.className = 'btn';
      copyBtn.style.padding = '0 5px';
      copyBtn.style.fontSize = '10px';
      copyBtn.textContent = '초대 복사';
      copyBtn.addEventListener('click', () => this.actions.onCopyInviteLink());
      roomRow.append(codeSpan, copyBtn);
      this.statusEl.appendChild(roomRow);
    }

    const hpBar = document.createElement('div');
    hpBar.className = 'bar-wrap';
    hpBar.innerHTML = `<span class="bar-label" style="color:#ff9e94"><img class="hud-px-icon-sm" src="${getHudIconUrl('hp')}" alt="" />HP</span><div class="bar-track"><div class="bar-fill-hp" style="width:${(hp / maxHp) * 100}%"></div></div><span style="width:46px;text-align:right">${hp}/${maxHp}</span>`;

    const dashBar = document.createElement('div');
    dashBar.className = 'bar-wrap';
    dashBar.innerHTML = `<span class="bar-label" style="color:#8ee8ff"><img class="hud-px-icon-sm" src="${getHudIconUrl('dash')}" alt="" />대시</span><div class="bar-track"><div class="bar-fill-dash" style="width:${dashPct}%"></div></div><span style="width:46px;text-align:right">${dashPct === 100 ? '준비' : `${dashPct}%`}</span>`;

    const diffLabel = DIFFICULTY_MODIFIERS[sim.difficulty].label;
    const hcTag = sim.hardcore ? ' · <span class="ing-missing">하드코어</span>' : '';
    const rowInfo = document.createElement('div');
    rowInfo.className = 'status-row';
    rowInfo.innerHTML = `<strong>${BIOME_NAMES[tile.biome]}</strong><span class="muted">${diffLabel}${hcTag} (${tc.x},${tc.y})</span>`;

    const rowActions = document.createElement('div');
    rowActions.className = 'status-row';
    rowActions.style.marginTop = '5px';
    rowActions.style.gap = '4px';

    const menuBtn = document.createElement('button');
    menuBtn.className = `btn ${this.showMenu ? 'btn-active' : ''}`;
    menuBtn.style.flex = '1';
    menuBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('bag')}" alt="" />가방·제작 (I/C)`;
    menuBtn.addEventListener('click', () => this.toggleMenu());

    const lobbyBtn = document.createElement('button');
    lobbyBtn.className = 'btn btn-active';
    lobbyBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('lobby')}" alt="" />로비`;
    lobbyBtn.addEventListener('click', () => this.actions.onOpenLobby());
    rowActions.append(menuBtn, lobbyBtn);

    const rowPower = document.createElement('div');
    rowPower.className = 'status-row';
    if (pw) {
      const sat = Math.round(pw.satisfaction * 100);
      const color = sat >= 100 ? '#9be564' : sat >= 50 ? '#ffe27a' : '#ff7a6e';
      const batt = pw.capacityWs > 0 ? ` · ${Math.round(pw.storedWs)}/${pw.capacityWs}Ws` : '';
      rowPower.innerHTML = `<strong style="color:${color};display:inline-flex;align-items:center;gap:3px"><img class="hud-px-icon-sm" src="${getHudIconUrl('power')}" alt="" />${Math.round(pw.supplyWatts)}/${Math.round(pw.demandWatts)}W</strong><span class="muted">${sat}%${batt}</span>`;
    }
    this.statusEl.append(hpBar, dashBar);
    if (showO2) {
      const o2Bar = document.createElement('div');
      o2Bar.className = 'bar-wrap';
      const isLow = o2 <= 25;
      const tankBadge = hasTank ? '<span class="tank-tag">탱크</span>' : '';
      o2Bar.innerHTML = `<span class="bar-label" style="color:${isLow ? '#ff9185' : '#6cf0ff'}"><img class="hud-px-icon-sm" src="${getHudIconUrl('o2')}" alt="" />O2</span><div class="bar-track"><div class="bar-fill-o2${isLow ? ' low' : ''}" style="width:${(o2 / Math.max(1, maxO2)) * 100}%"></div></div><span style="min-width:46px;white-space:nowrap;text-align:right;color:${isLow ? '#ff9185' : '#eef4fa'}">${o2}%${tankBadge}</span>`;
      this.statusEl.appendChild(o2Bar);
    }
    this.statusEl.appendChild(rowInfo);
    if (pw) this.statusEl.appendChild(rowPower);
    this.statusEl.append(rowActions);

    // Compact teammate list when 2+ players connected
    if (connected.length >= 2) {
      const teamList = document.createElement('div');
      teamList.className = 'team-list';
      for (const p of connected) {
        if (p.id === sim.localPlayerId) continue;
        const tr = document.createElement('div');
        tr.className = 'team-row';
        const stateTxt =
          p.lifeState === 'downed'
            ? `<span class="ing-missing">쓰러짐! ${Math.ceil(p.downedTimer)}s (E구조)</span>`
            : p.lifeState === 'respawning'
              ? `<span style="color:#8ee8ff">부활 ${Math.ceil(p.respawnTimer)}s</span>`
              : `<span class="muted">${Math.ceil(p.hp)}/${p.maxHp}</span>`;
        tr.innerHTML = `<span class="team-dot" style="background:${p.color}"></span><span style="flex:1">${p.name}</span>${stateTxt}`;
        teamList.appendChild(tr);
      }
      this.statusEl.appendChild(teamList);
    }

    if (this.lastHelpPhase !== sim.phase) {
      this.lastHelpPhase = sim.phase;
      this.renderHelp();
    }

    if (vc) {
      const overlayRow = document.createElement('div');
      overlayRow.className = 'overlay-row';

      const pwrOvBtn = document.createElement('button');
      pwrOvBtn.className = `btn ${vc.isPowerOverlayEnabled() ? 'btn-active' : ''}`;
      pwrOvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayPower')}" alt="" />전력 F1`;
      pwrOvBtn.addEventListener('click', () => {
        vc.togglePowerOverlay();
        this.forceRefresh();
      });

      const bldOvBtn = document.createElement('button');
      bldOvBtn.className = `btn ${vc.isBuildOverlayEnabled() ? 'btn-active' : ''}`;
      bldOvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayBuild')}" alt="" />영역 F2`;
      bldOvBtn.addEventListener('click', () => {
        vc.toggleBuildOverlay();
        this.forceRefresh();
      });

      const o2OvBtn = document.createElement('button');
      o2OvBtn.className = `btn ${vc.isOxygenOverlayEnabled() ? 'btn-active' : ''}`;
      o2OvBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('overlayO2')}" alt="" />산소 F3`;
      o2OvBtn.addEventListener('click', () => {
        vc.toggleOxygenOverlay();
        this.forceRefresh();
      });

      overlayRow.append(pwrOvBtn, bldOvBtn, o2OvBtn);
      this.statusEl.appendChild(overlayRow);

      const visualRow = document.createElement('div');
      visualRow.className = 'visual-row';

      const fxBtn = document.createElement('button');
      fxBtn.className = `btn ${vc.isEffectsEnabled() ? 'btn-active' : ''}`;
      fxBtn.textContent = vc.isEffectsEnabled() ? '효과 ON' : '효과 OFF';
      fxBtn.addEventListener('click', () => {
        vc.toggleEffects();
        this.forceRefresh();
      });

      const timeBtn = document.createElement('button');
      timeBtn.className = 'btn';
      timeBtn.textContent = vc.getTimeModeLabel();
      timeBtn.addEventListener('click', () => {
        vc.cycleTimeMode();
        this.forceRefresh();
      });

      const rainBtn = document.createElement('button');
      rainBtn.className = `btn ${vc.isRainEnabled() ? 'btn-active' : ''}`;
      rainBtn.textContent = vc.isRainEnabled() ? '비 ON' : '비 OFF';
      rainBtn.addEventListener('click', () => {
        vc.toggleRain();
        this.forceRefresh();
      });

      visualRow.append(fxBtn, timeBtn, rainBtn);
      this.statusEl.appendChild(visualRow);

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
        this.statusEl.appendChild(audioRow);
      }
    }
  }

  private renderThreatBanner(sim: GameSimulation): void {
    const timeLabel = this.visualControls ? this.visualControls.getTimeShortLabel() : '';

    // Stage 6 Escape Rocket Priority Banner
    if (sim.rocketState && sim.phase !== GamePhase.Victory) {
      const r = sim.rocketState;
      if (r.status === 'launching') {
        const sec = Math.ceil(Math.max(0, r.launchCountdown));
        const sig = `rk-launch|${sec}|${r.boardedPlayerIds.length}|${Math.ceil(r.hp)}`;
        if (sig === this.lastBannerSig) return;
        this.lastBannerSig = sig;
        this.bannerEl.className = 'panel threat-banner warning';
        this.bannerEl.innerHTML =
          `<div class="threat-title" style="color:#ffd84d"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" alt="" />이륙 ${sec}초! 발사대 탑승 (${r.boardedPlayerIds.length}명)</div>` +
          `<div class="threat-sub">로켓 HP ${Math.round(r.hp)}/${r.maxHp} · ${timeLabel}</div>`;
        return;
      }
      if (r.status === 'charging') {
        const cur = Math.floor(r.chargeSeconds);
        const tgt = Math.floor(r.chargeTargetSeconds);
        const mm = String(Math.floor(cur / 60)).padStart(2, '0');
        const ss = String(cur % 60).padStart(2, '0');
        const tmm = String(Math.floor(tgt / 60)).padStart(2, '0');
        const tss = String(tgt % 60).padStart(2, '0');
        const waveSec = Math.ceil(Math.max(0, r.chargeWaveTimer));
        const sig = `rk-charge|${cur}|${r.powerPaused ? 1 : 0}|${waveSec}|${Math.ceil(r.hp)}`;
        if (sig === this.lastBannerSig) return;
        this.lastBannerSig = sig;
        this.bannerEl.className = `panel threat-banner ${r.powerPaused ? 'warning' : 'proposal'}`;
        this.bannerEl.innerHTML =
          `<div class="threat-title" style="color:${r.powerPaused ? '#ff9f43' : '#5ef2ff'}"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" alt="" />로켓 충전 ${mm}:${ss} / ${tmm}:${tss} · ${BALANCE.ROCKET_CHARGE_WATTS}W${r.powerPaused ? ' (정지!)' : ''}</div>` +
          `<div class="threat-sub">로켓 HP ${Math.round(r.hp)}/${r.maxHp} · 동시 습격 ${waveSec}초 · ${timeLabel}</div>`;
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
      const sig = `base|${timeLabel}|${sim.getConnectedPlayers().length}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner safe';
      const subText =
        sim.getConnectedPlayers().length >= 2
          ? '슬롯 1 <b>기지 코어 키트</b>로 후보 제안 → 전원 반경 10타일 내 OK'
          : '슬롯 1 <b>기지 코어 키트</b>를 설치하면 본 게임 시작';
      this.bannerEl.innerHTML =
        `<div class="threat-title">기지 선정 단계 (${timeLabel})</div>` +
        `<div class="threat-sub">${subText}</div>`;
      return;
    }

    if (sim.enemies.length > 0) {
      const sig = `combat|${sim.enemies.length}|${timeLabel}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner warning';
      this.bannerEl.innerHTML =
        `<div class="threat-title"><img class="hud-px-icon" src="${getHudIconUrl('combat')}" alt="" />습격 교전 중 — 남은 적 ${sim.enemies.length}마리</div>` +
        `<div class="threat-sub">${timeLabel} · 위협도 ${sim.threat.threatLevel.toFixed(1)} · 처치 ${sim.stats.enemiesKilled}</div>`;
      return;
    }

    if (sim.threat.isWarningActive) {
      const sec = Math.ceil(Math.max(0, sim.threat.timeUntilNextWave));
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      const scannerMods =
        sim.hasPoweredModule('scanner') && sim.threat.upcomingNestModifiers.length > 0
          ? sim.threat.upcomingNestModifiers.map((m) => NEST_MODIFIERS[m].displayName).join('·')
          : '';
      const sig = `warn|${sim.threat.waveNumber}|${mm}:${ss}|${sim.threat.upcomingDirectionLabel}|${sim.threat.upcomingEnemyCount}|${scannerMods}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner warning';
      const kindDesc = sim.threat.waveNumber >= 3 ? '혼합 군단' : sim.threat.waveNumber === 2 ? '돌격·굴착형' : '돌격형';
      const modTag = scannerMods ? ` [${scannerMods}]` : '';
      this.bannerEl.innerHTML =
        `<div class="threat-title"><img class="hud-px-icon" src="${getHudIconUrl('warn')}" alt="" />웨이브 ${sim.threat.waveNumber} 예고 — ${mm}:${ss}</div>` +
        `<div class="threat-sub">${sim.threat.upcomingDirectionLabel} 방향 · ${kindDesc}${modTag} ×${sim.threat.upcomingEnemyCount}</div>`;
      return;
    }

    const totalSec = Math.ceil(Math.max(0, sim.threat.timeUntilNextWave));
    const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const sec = String(totalSec % 60).padStart(2, '0');
    const phaseIcon = getHudIconUrl(sim.isNight() ? 'moon' : 'sun');
    const sig = `min|${timeLabel}|${sim.isNight() ? 1 : 0}|${sim.threat.waveNumber}|${min}:${sec}|${sim.threat.threatLevel.toFixed(1)}`;
    if (sig === this.lastBannerSig) return;
    this.lastBannerSig = sig;
    this.bannerEl.className = 'panel threat-banner minimal';
    this.bannerEl.innerHTML =
      `<div class="threat-title"><img class="hud-px-icon" src="${phaseIcon}" alt="" />${timeLabel} · 위협 ${sim.threat.threatLevel.toFixed(1)}</div>` +
      `<div class="threat-sub">다음 웨이브 ${sim.threat.waveNumber} · ${min}:${sec}</div>`;
  }

  private renderHelp(): void {
    this.helpPanelEl.innerHTML = '';
    if (!this.showHelp) {
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = '조작 (H)';
      btn.addEventListener('click', () => this.toggleHelp());
      this.helpPanelEl.appendChild(btn);
      return;
    }

    const header = document.createElement('div');
    header.className = 'panel-header';
    const title = document.createElement('span');
    title.textContent = '조작 안내';
    const hideBtn = document.createElement('button');
    hideBtn.className = 'btn';
    hideBtn.textContent = '숨김';
    hideBtn.addEventListener('click', () => this.toggleHelp());
    header.append(title, hideBtn);

    const body = document.createElement('div');
    body.innerHTML = [
      '<b>WASD/방향키</b> 이동 · <b>Space/Shift</b> 구르기(무적)',
      '<b>좌클릭</b> 채굴·설치·수리/철거(렌치)·무기 공격',
      '<b>우클릭/E</b> 코어·상자·용광로·조립기·연구대·로켓·전선 강화(철/희귀 주괴×2)',
      '<b>E 길게(3초)</b> 쓰러진 팀원 구조 · <b>P / 휠클릭</b> 협동 핑',
      '<b>1~0/휠</b> 핫바 10칸 · <b>Q</b> 작업↔전투 세트',
      '<b>F1/F2/F3</b> 전력 / 건설 영역 / 산소 오버레이',
      '<b>I/C/Tab</b> 통합 가방·제작 · <b>M</b> 전체 지도 · <b>R</b> 부활 · <b>[ ]</b> 줌 · <b>Esc</b> 닫기',
    ].join('<br>');
    this.helpPanelEl.append(header, body);

    const sim = this.transport.getSimulation();
    if (sim.phase === GamePhase.ActiveDefense) {
      const waveBtn = document.createElement('button');
      waveBtn.className = 'btn btn-danger';
      waveBtn.style.width = '100%';
      waveBtn.style.marginTop = '6px';
      waveBtn.innerHTML = `<img class="hud-px-icon-sm" src="${getHudIconUrl('warn')}" alt="" />습격 즉시 테스트 (3초 뒤)`;
      waveBtn.addEventListener('click', () => {
        this.transport.requestTriggerWaveSoon();
        this.forceRefresh();
      });
      this.helpPanelEl.appendChild(waveBtn);
    }
  }

  private describeItemShort(id: number, sim?: GameSimulation): string {
    if (id === 0) return '';
    const itemId = id as ItemId;
    const def = getItemDefinition(itemId);
    const weapon = getWeaponByItemId(itemId);
    if (weapon) {
      if (weapon.kind === 'ranged') {
        const ammoCount =
          weapon.ammoId !== ItemId.None && sim ? sim.player.inventory.countOf(weapon.ammoId) : 0;
        const dmgTxt =
          (weapon.pelletCount ?? 1) > 1
            ? `피해 ${weapon.damage}×${weapon.pelletCount}`
            : `피해 ${weapon.damage}`;
        return weapon.ammoId !== ItemId.None ? `${dmgTxt} · 탄약 ${ammoCount}` : dmgTxt;
      }
      if (weapon.kind === 'melee_arc' || weapon.kind === 'melee_thrust') {
        return `근접 피해 ${weapon.damage} · 사거리 ${weapon.range}`;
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
    if (def.toolKind === ToolKind.Wrench) return `수리 ${def.miningPower} · 철거`;

    switch (itemId) {
      case ItemId.AssemblerItem:
        return `소비 ${BALANCE.POWER_ASSEMBLER_WATTS}W · 반경 ${BALANCE.ASSEMBLER_IO_RADIUS} 자동생산`;
      case ItemId.ResearchStationItem:
        return `소비 ${BALANCE.POWER_RESEARCH_STATION_WATTS}W · 연구 해금`;
      case ItemId.TurretItem:
        return `소비 ${BALANCE.POWER_TURRET_WATTS}W · 사거리 ${BALANCE.TURRET_RANGE}`;
      case ItemId.GeneratorItem:
        return `발전 ${BALANCE.POWER_GENERATOR_WATTS}W (나무)`;
      case ItemId.SolarPanelItem:
        return `낮 발전 ${BALANCE.POWER_SOLAR_DAY_WATTS}W`;
      case ItemId.GeothermalGeneratorItem:
        return `상시 ${BALANCE.POWER_GEOTHERMAL_WATTS}W (분출구)`;
      case ItemId.BatteryItem:
        return `저장 ${BALANCE.POWER_BATTERY_CAPACITY_WS}Ws`;
      case ItemId.RelayItem:
        return `소비 ${BALANCE.POWER_RELAY_WATTS}W · 반경 ${BALANCE.RELAY_BUILD_RADIUS}`;
      case ItemId.OxygenGeneratorItem:
        return `소비 ${BALANCE.POWER_OXYGEN_GENERATOR_WATTS}W · 산소 ${BALANCE.OXYGEN_GENERATOR_RADIUS}타일`;
      case ItemId.ElectricLampItem:
        return `소비 ${BALANCE.POWER_ELECTRIC_LAMP_WATTS}W · 조명 ${BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS}타일`;
      case ItemId.VibrationSensorItem:
        return `소비 ${BALANCE.POWER_VIBRATION_SENSOR_WATTS}W · 감지 ${BALANCE.VIBRATION_SENSOR_RADIUS}/노출 ${BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS}`;
      case ItemId.DecoyBeaconItem:
        return `소비 ${BALANCE.POWER_DECOY_BEACON_WATTS}W · 유인 ${BALANCE.DECOY_BEACON_LURE_RADIUS}타일`;
      case ItemId.ReinforcedWallItem:
        return `방벽 HP ${BALANCE.REINFORCED_WALL_MAX_HP}`;
      case ItemId.RocketPadItem:
        return `${BALANCE.ROCKET_MAX_STAGE}단계 탈출 로켓`;
      case ItemId.CoreKit:
        return '기지 코어 설치';
      case ItemId.FuseItem:
        return '전선에 E로 장착 (0.5초 차단)';
      case ItemId.OxygenTank:
        return '저산소 소모 감소';
      default:
        return '';
    }
  }

  private renderBottomDock(sim: GameSimulation): void {
    const baseOffset = sim.player.activeHotbarSet * HOTBAR_SLOT_COUNT;
    const heldSlot = sim.player.inventory.getSlot(baseOffset + sim.player.selectedHotbarIndex);
    const heldWeapon = heldSlot.id !== 0 ? getWeaponByItemId(heldSlot.id as ItemId) : undefined;
    const ammoSig =
      heldWeapon && heldWeapon.kind === 'ranged' && heldWeapon.ammoId !== ItemId.None
        ? sim.player.inventory.countOf(heldWeapon.ammoId)
        : -1;
    const coreSig = sim.coreState
      ? `${sim.coreState.level}:${Math.round(sim.coreState.hp)}/${sim.coreState.maxHp}:B${Math.round(sim.coreState.barrierHp)}/${sim.coreState.barrierMaxHp}:S${sim.coreState.emergencyShieldActiveTimer > 0 ? 1 : 0}/${sim.coreState.emergencyShieldCooldown <= 0 ? 1 : 0}`
      : 'nocore';
    let sig = `${sim.player.activeHotbarSet}|${sim.player.selectedHotbarIndex}|${coreSig}|A${ammoSig}|`;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = sim.player.inventory.getSlot(baseOffset + i);
      sig += `${s.id}:${s.count},`;
    }
    if (sig === this.lastHotbarSig) return;
    this.lastHotbarSig = sig;

    this.bottomMetaEl.innerHTML = '';
    const swapBtn = document.createElement('button');
    swapBtn.className = `btn ${sim.player.activeHotbarSet === 1 ? 'btn-danger' : 'btn-active'}`;
    swapBtn.innerHTML =
      sim.player.activeHotbarSet === 0
        ? `<img class="hud-px-icon-sm" src="${getHudIconUrl('work')}" alt="" />세트 1: 작업 (Q)`
        : `<img class="hud-px-icon-sm" src="${getHudIconUrl('combat')}" alt="" />세트 2: 전투 (Q)`;
    swapBtn.addEventListener('click', () => {
      this.transport.requestToggleHotbarSet();
      this.forceRefresh();
    });
    this.bottomMetaEl.appendChild(swapBtn);

    if (sim.coreState) {
      const core = sim.coreState;
      const pill = document.createElement('div');
      pill.className = 'core-pill';
      pill.style.cursor = 'pointer';
      pill.title = '코어 근처 E키로 코어 콘솔 열기';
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
      const detail = this.describeItemShort(heldSlot.id, sim) || `보유 ${heldSlot.count}개`;
      const itemPill = document.createElement('div');
      itemPill.className = 'held-item-pill';
      itemPill.title = `${heldDef.displayName} — ${detail}`;
      itemPill.innerHTML = `<img class="hud-px-icon-sm" src="${getItemIconUrl(heldSlot.id as ItemId)}" alt="" /><strong>${heldDef.displayName}</strong><span class="muted">${detail}</span>`;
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
        () => {
          this.transport.requestSelectHotbar(i);
          this.lastHotbarSig = '';
          this.update(0, true);
        },
        sim,
      );
      this.hotbarEl.appendChild(btn);
    }
  }

  private renderIntegratedModal(sim: GameSimulation): void {
    if (!this.showMenu) {
      this.integratedModalEl.style.display = 'none';
      return;
    }
    this.integratedModalEl.style.display = 'flex';

    const nearWb = sim.isNearWorkbench();
    const techSig = Array.from(sim.unlockedTechs).sort().join(',');
    let sig = `${nearWb ? 1 : 0}|${sim.player.selectedHotbarSlot}|${techSig}|${this.craftFilter}|`;
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const s = sim.player.inventory.getSlot(i);
      sig += `${s.id}:${s.count},`;
    }
    if (sig === this.lastMenuSig) return;
    this.lastMenuSig = sig;
    this.integratedModalEl.innerHTML = '';

    const invPanel = document.createElement('div');
    invPanel.className = 'panel';
    const invHeader = document.createElement('div');
    invHeader.className = 'panel-header';
    invHeader.innerHTML = '<span>통합 인벤토리 (클릭→현재 핫바 교체)</span>';
    invPanel.appendChild(invHeader);

    const sections: Array<[string, number, number]> = [
      ['작업 핫바 (세트 1 · 1~0)', 0, 10],
      ['전투 핫바 (세트 2 · 1~0)', 10, 20],
      ['가방', 20, sim.player.inventory.slotCount],
    ];
    for (const [label, start, end] of sections) {
      const lbl = document.createElement('div');
      lbl.className = 'inv-section-label';
      lbl.textContent = label;
      const grid = document.createElement('div');
      grid.className = 'grid-5';
      for (let i = start; i < end; i++) {
        const stack = sim.player.inventory.getSlot(i);
        grid.appendChild(
          this.makeSlotButton(
            stack.id,
            stack.count,
            i === sim.player.selectedHotbarSlot,
            i < 20 ? String(((i % 10) + 1) % 10) : '',
            () => {
              this.transport.requestSwapSlots(i, sim.player.selectedHotbarSlot);
              this.forceRefresh();
            },
            sim,
          ),
        );
      }
      invPanel.append(lbl, grid);
    }

    const craftPanel = document.createElement('div');
    craftPanel.className = 'panel craft-col';
    const cHeader = document.createElement('div');
    cHeader.className = 'panel-header';
    const cTitle = document.createElement('span');
    cTitle.textContent = nearWb ? '제작 (맨손 + 작업대)' : '제작 (맨손 기초)';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', () => {
      this.showMenu = false;
      this.integratedModalEl.style.display = 'none';
    });
    cHeader.append(cTitle, closeBtn);
    craftPanel.appendChild(cHeader);

    const filterRow = document.createElement('div');
    filterRow.className = 'craft-filter-row';
    const filters: Array<[CraftFilter, string]> = [
      ['all', '전체'],
      ['craftable', '제작가능'],
      ['gear', '도구·무기'],
      ['defense', '건축·방어'],
      ['industry', '전력·설비'],
    ];
    for (const [id, label] of filters) {
      const fBtn = document.createElement('button');
      fBtn.className = `btn ${this.craftFilter === id ? 'btn-active' : ''}`;
      fBtn.textContent = label;
      fBtn.addEventListener('click', () => {
        this.craftFilter = id;
        this.lastMenuSig = '';
        this.update(0, true);
      });
      filterRow.appendChild(fBtn);
    }
    craftPanel.appendChild(filterRow);

    const defenseSet = new Set<ItemId>([
      ItemId.WoodWallItem,
      ItemId.StoneWallItem,
      ItemId.ReinforcedWallItem,
      ItemId.TurretItem,
      ItemId.TorchItem,
      ItemId.ElectricLampItem,
      ItemId.VibrationSensorItem,
      ItemId.DecoyBeaconItem,
      ItemId.ScannerModuleItem,
      ItemId.BarrierModuleItem,
      ItemId.RepairDroneModuleItem,
      ItemId.RocketPadItem,
    ]);
    const industrySet = new Set<ItemId>([
      ItemId.WorkbenchItem,
      ItemId.ChestItem,
      ItemId.FurnaceItem,
      ItemId.RelayItem,
      ItemId.GeneratorItem,
      ItemId.BatteryItem,
      ItemId.SolarPanelItem,
      ItemId.GeothermalGeneratorItem,
      ItemId.OxygenGeneratorItem,
      ItemId.FuseItem,
      ItemId.AssemblerItem,
      ItemId.ResearchStationItem,
      ItemId.MechanicalPart,
    ]);

    const matchesFilter = (
      r: (typeof sim.crafting.recipes)[number],
      status: CraftResult,
    ): boolean => {
      if (this.craftFilter === 'all') return true;
      if (this.craftFilter === 'craftable') return status === CraftResult.Success;
      const outDef = getItemDefinition(r.outputId);
      if (this.craftFilter === 'gear') {
        return (
          outDef.category === ItemCategory.Tool ||
          outDef.category === ItemCategory.Weapon ||
          r.outputId === ItemId.BasicAmmo ||
          r.outputId === ItemId.ShotgunAmmo ||
          r.outputId === ItemId.OxygenTank
        );
      }
      if (this.craftFilter === 'defense') return defenseSet.has(r.outputId);
      return industrySet.has(r.outputId);
    };

    let totalRendered = 0;
    const renderGroup = (
      title: string,
      predicate: (r: (typeof sim.crafting.recipes)[number]) => boolean,
    ): void => {
      const matched = sim.crafting.recipes
        .filter(predicate)
        .map((r) => ({
          recipe: r,
          status: sim.crafting.canCraft(r.id, sim.player.inventory, nearWb, sim.unlockedTechs),
        }))
        .filter(({ recipe, status }) => matchesFilter(recipe, status));
      if (matched.length === 0) return;
      totalRendered += matched.length;

      const t = document.createElement('div');
      t.className = 'inv-section-label';
      t.textContent = title;
      craftPanel.appendChild(t);

      for (const { recipe: r, status } of matched) {
        const row = document.createElement('div');
        row.className = 'recipe-row';

        const left = document.createElement('div');
        left.className = 'recipe-left';
        const icon = document.createElement('img');
        icon.className = 'recipe-icon';
        icon.src = getItemIconUrl(r.outputId);
        icon.alt = '';
        icon.draggable = false;

        const lockTag =
          status === CraftResult.TechLocked && r.requiredTech
            ? ` <span class="ing-missing">[연구 필요: ${getTechDefinition(r.requiredTech)?.displayName ?? r.requiredTech}]</span>`
            : '';
        const info = document.createElement('div');
        info.innerHTML =
          `<div class="recipe-name">${r.displayName} ×${r.outputCount}${lockTag}</div>` +
          `<div class="recipe-ings">${r.ingredients
            .map((ing) => {
              const owned = sim.player.inventory.countOf(ing.id);
              const cls = owned >= ing.count ? 'ing-ok' : 'ing-missing';
              return `<span class="${cls}">${getItemDefinition(ing.id).displayName} ${owned}/${ing.count}</span>`;
            })
            .join(' · ')}</div>`;
        left.append(icon, info);

        const btn = document.createElement('button');
        btn.className = `btn ${status === CraftResult.Success ? 'btn-primary' : 'btn-disabled'}`;
        btn.textContent =
          status === CraftResult.TechLocked
            ? '연구 필요'
            : status === CraftResult.RequiresWorkbench
              ? '작업대'
              : '제작';
        btn.addEventListener('click', () => {
          const canDo = status === CraftResult.Success;
          this.transport.requestCraft(r.id);
          if (canDo) this.actions.onCraftFeedback?.();
          this.forceRefresh();
        });
        row.append(left, btn);
        craftPanel.appendChild(row);
      }
    };

    renderGroup('0단계: 맨손 제작', (r) => !r.requiresWorkbench);
    renderGroup('1단계: 기본 작업대', (r) => r.requiresWorkbench && !r.requiredTech);
    renderGroup('2단계: 연구 해금 (작업대)', (r) => Boolean(r.requiredTech));

    if (totalRendered === 0) {
      const empty = document.createElement('div');
      empty.className = 'muted';
      empty.style.padding = '12px 4px';
      empty.style.fontSize = '11.5px';
      empty.textContent = '현재 조건에 맞는 레시피가 없습니다.';
      craftPanel.appendChild(empty);
    }

    this.integratedModalEl.append(invPanel, craftPanel);
  }

  private renderSideModal(sim: GameSimulation): void {
    const chest = sim.getOpenChestInventory();
    const furnace = sim.getOpenFurnaceState();
    const assembler = sim.getOpenAssemblerState();
    const researchCoord = sim.getOpenResearchCoord();
    const coreOpen = sim.player.openCoreConsole && sim.coreState !== null;
    const rocketOpen = sim.player.openRocketConsole && sim.rocketState !== null;
    if (!chest && !furnace && !assembler && !researchCoord && !coreOpen && !rocketOpen) {
      this.sideModalEl.innerHTML = '';
      this.lastSideSig = '';
      return;
    }

    let sig = chest
      ? 'C|'
      : furnace
        ? 'F|'
        : assembler
          ? 'A|'
          : researchCoord
            ? 'T|'
            : rocketOpen
              ? 'R|'
              : 'K|';
    if (chest) {
      for (let i = 0; i < chest.slotCount; i++) {
        const s = chest.getSlot(i);
        sig += `${s.id}:${s.count},`;
      }
      sig += '|';
      for (let i = 0; i < sim.player.inventory.slotCount; i++) {
        const s = sim.player.inventory.getSlot(i);
        sig += `${s.id}:${s.count},`;
      }
    } else if (furnace) {
      sig += `${furnace.fuel}|${furnace.inputOre}:${furnace.inputCount}|${furnace.outputIngot}:${furnace.outputCount}|${furnace.progress.toFixed(1)}`;
    } else if (assembler) {
      const key = `${assembler.coord.x},${assembler.coord.y},${assembler.coord.layer}`;
      const sat = Math.round(sim.power.satisfactionOf(key) * 100);
      sig += `${key}|${assembler.recipeId ?? ''}|${assembler.status}|${assembler.progress.toFixed(1)}|${assembler.outputId}:${assembler.outputCount}|${sat}|${Array.from(sim.unlockedTechs).sort().join(',')}`;
    } else if (researchCoord) {
      const key = `${researchCoord.x},${researchCoord.y},${researchCoord.layer}`;
      const sat = Math.round(sim.power.satisfactionOf(key) * 100);
      sig += `${key}|${sat}|${Array.from(sim.unlockedTechs).sort().join(',')}|`;
      for (const tech of RESEARCH_CATALOG) {
        for (const c of tech.cost) {
          sig += `${sim.player.inventory.countOf(c.id)},`;
        }
      }
    } else if (rocketOpen && sim.rocketState) {
      const r = sim.rocketState;
      const wire = sim.getRocketWireStatus();
      sig += `${r.stage}|${r.status}|${Math.round(r.hp)}|${Math.floor(r.chargeSeconds)}|${r.powerPaused ? 1 : 0}|${Math.ceil(r.launchCountdown)}|${Math.ceil(r.chargeWaveTimer)}|${r.boardedPlayerIds.join(',')}|${wire}|`;
      for (const reqId of [
        ItemId.IronIngot,
        ItemId.CopperIngot,
        ItemId.RareIngot,
        ItemId.MechanicalPart,
        ItemId.NestCrystal,
      ]) {
        sig += `${sim.player.inventory.countOf(reqId)},`;
      }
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
        sig += `${sim.player.inventory.countOf(reqId)},`;
      }
    }
    if (sig === this.lastSideSig) return;
    this.lastSideSig = sig;
    this.sideModalEl.innerHTML = '';

    if (assembler) {
      const key = `${assembler.coord.x},${assembler.coord.y},${assembler.coord.layer}`;
      const sat = Math.round(sim.power.satisfactionOf(key) * 100);
      const statusLabels: Record<typeof assembler.status, string> = {
        idle: '레시피 선택 대기',
        no_power: '전력 부족 (일시 정지)',
        waiting_input: '인접 상자 재료 대기',
        output_full: '출력 공간 가득',
        working: '자동 생산 중',
      };
      const panel = document.createElement('div');
      panel.className = 'panel';
      panel.style.minWidth = '310px';

      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px"><img class="hud-px-icon-sm" src="${getHudIconUrl('assembler')}" alt="" />조립기 콘솔 (자동 생산)</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseModals();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      panel.appendChild(header);

      const pct = assembler.craftSeconds > 0 ? Math.min(100, (assembler.progress / assembler.craftSeconds) * 100) : 0;
      const statusEl = document.createElement('div');
      statusEl.innerHTML =
        `<div class="status-row"><span>전력 (${BALANCE.POWER_ASSEMBLER_WATTS}W)</span><strong style="color:${sat >= 25 ? '#62f58a' : '#ff7b72'}">${sat}%</strong></div>` +
        `<div class="status-row"><span>상태</span><strong>${statusLabels[assembler.status]}</strong></div>` +
        `<div class="bar-wrap" style="margin:6px 0"><div class="bar-track"><div class="bar-fill-furnace" style="width:${pct}%"></div></div></div>` +
        `<div class="muted" style="font-size:11px;margin-bottom:6px">반경 ${BALANCE.ASSEMBLER_IO_RADIUS}타일 인접 상자에서 재료를 자동 투입하고 완성품을 배출합니다.</div>`;
      panel.appendChild(statusEl);

      const recTitle = document.createElement('div');
      recTitle.className = 'inv-section-label';
      recTitle.textContent = '자동 생산 레시피';
      panel.appendChild(recTitle);

      for (const spec of ASSEMBLER_RECIPES) {
        const locked = Boolean(spec.requiredTech && !sim.unlockedTechs.has(spec.requiredTech));
        const active = assembler.recipeId === spec.id;
        const row = document.createElement('div');
        row.className = 'recipe-row';
        const left = document.createElement('div');
        left.className = 'recipe-left';
        const icon = document.createElement('img');
        icon.className = 'recipe-icon';
        icon.src = getItemIconUrl(spec.outputId);
        icon.alt = '';
        icon.draggable = false;
        const info = document.createElement('div');
        const ings = spec.ingredients
          .map((ing) => `${getItemDefinition(ing.id).displayName} ${ing.count}`)
          .join(' · ');
        const lockNote = locked && spec.requiredTech
          ? ` <span class="ing-missing">[${getTechDefinition(spec.requiredTech)?.displayName ?? spec.requiredTech}]</span>`
          : '';
        info.innerHTML =
          `<div class="recipe-name">${spec.displayName} ×${spec.outputCount}${lockNote}</div>` +
          `<div class="recipe-ings">${ings} (${spec.craftSeconds.toFixed(1)}초)</div>`;
        left.append(icon, info);

        const btn = document.createElement('button');
        btn.className = `btn ${locked ? 'btn-disabled' : active ? 'btn-active' : 'btn-primary'}`;
        btn.textContent = locked ? '연구 필요' : active ? '선택됨' : '선택';
        btn.addEventListener('click', () => {
          this.transport.requestSetAssemblerRecipe(spec.id);
          this.forceRefresh();
        });
        row.append(left, btn);
        panel.appendChild(row);
      }

      const stopRow = document.createElement('div');
      stopRow.className = 'visual-row';
      stopRow.style.marginTop = '6px';
      const stopBtn = document.createElement('button');
      stopBtn.className = 'btn';
      stopBtn.textContent = '생산 중지';
      stopBtn.addEventListener('click', () => {
        this.transport.requestSetAssemblerRecipe(null);
        this.forceRefresh();
      });
      const collectBtn = document.createElement('button');
      collectBtn.className = `btn ${assembler.outputCount > 0 ? 'btn-primary' : 'btn-disabled'}`;
      collectBtn.textContent =
        assembler.outputCount > 0
          ? `버퍼 수령 (${getItemDefinition(assembler.outputId).displayName} ×${assembler.outputCount})`
          : '버퍼 비어 있음';
      collectBtn.addEventListener('click', () => {
        this.transport.requestCollectAssemblerOutput();
        this.forceRefresh();
      });
      stopRow.append(stopBtn, collectBtn);
      panel.appendChild(stopRow);

      this.sideModalEl.appendChild(panel);
      return;
    }

    if (researchCoord) {
      const key = `${researchCoord.x},${researchCoord.y},${researchCoord.layer}`;
      const sat = Math.round(sim.power.satisfactionOf(key) * 100);
      const powered = sat >= Math.round(BALANCE.POWER_MIN_OPERATING_SATISFACTION * 100);

      const panel = document.createElement('div');
      panel.className = 'panel';
      panel.style.minWidth = '320px';

      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px"><img class="hud-px-icon-sm" src="${getHudIconUrl('research')}" alt="" />연구대 콘솔 (기술 해금)</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseModals();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      panel.appendChild(header);

      const pwrInfo = document.createElement('div');
      pwrInfo.className = 'status-row';
      pwrInfo.innerHTML = `<span>전력 (${BALANCE.POWER_RESEARCH_STATION_WATTS}W)</span><strong style="color:${powered ? '#62f58a' : '#ff7b72'}">${sat}%${powered ? '' : ' (전력 필요!)'}</strong>`;
      panel.appendChild(pwrInfo);

      for (const tech of RESEARCH_CATALOG) {
        const unlocked = sim.unlockedTechs.has(tech.id);
        const canAfford = tech.cost.every((c) => sim.player.inventory.countOf(c.id) >= c.count);
        const card = document.createElement('div');
        card.className = 'recipe-row';
        card.style.flexDirection = 'column';
        card.style.alignItems = 'stretch';
        card.style.gap = '4px';

        const costHtml = tech.cost
          .map((c) => {
            const owned = sim.player.inventory.countOf(c.id);
            const cls = owned >= c.count ? 'ing-ok' : 'ing-missing';
            return `<span class="${cls}">${getItemDefinition(c.id).displayName} ${owned}/${c.count}</span>`;
          })
          .join(' · ');

        const top = document.createElement('div');
        top.innerHTML =
          `<div class="recipe-name">${tech.displayName} ${unlocked ? '<span class="ing-ok">[완료]</span>' : ''}</div>` +
          `<div class="muted" style="font-size:11px">해금: ${tech.unlocks.join(', ')}</div>` +
          `<div class="recipe-ings">${unlocked ? '연구 완료 — 작업대·조립기에서 제작 가능' : costHtml}</div>`;
        card.appendChild(top);

        if (!unlocked) {
          const btn = document.createElement('button');
          btn.className = `btn ${powered && canAfford ? 'btn-primary' : 'btn-disabled'}`;
          btn.textContent = powered ? (canAfford ? '연구 시작' : '재료 부족') : '전력 부족';
          btn.addEventListener('click', () => {
            this.transport.requestUnlockTech(tech.id);
            this.forceRefresh();
          });
          card.appendChild(btn);
        }
        panel.appendChild(card);
      }

      this.sideModalEl.appendChild(panel);
      return;
    }

    if (rocketOpen && sim.rocketState) {
      const r = sim.rocketState;
      const wireStatus = sim.getRocketWireStatus();
      const panel = document.createElement('div');
      panel.className = 'panel';
      panel.style.minWidth = '300px';

      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" alt="" />탈출 로켓 콘솔 (${r.stage}/${BALANCE.ROCKET_MAX_STAGE})</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseModals();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      panel.appendChild(header);

      const wireLabel =
        wireStatus === 'advanced'
          ? '<span style="color:#68f0ff">고급선(800W ✓)</span>'
          : wireStatus === 'iron'
            ? '<span style="color:#9be564">철선(300W ✓)</span>'
            : wireStatus === 'copper'
              ? '<span style="color:#ff9f43">구리선(100W — 300W 과부하 주의!)</span>'
              : '<span class="ing-missing">미연결</span>';

      const statsDiv = document.createElement('div');
      statsDiv.style.marginBottom = '6px';
      statsDiv.style.fontSize = '11px';
      statsDiv.innerHTML =
        `<div>조립 단계: <strong>${r.stage}/${BALANCE.ROCKET_MAX_STAGE}</strong> · 내구도: <strong style="color:#ffd447">${Math.round(r.hp)}/${r.maxHp}</strong></div>` +
        `<div>전선 상태: ${wireLabel}</div>`;
      panel.appendChild(statsDiv);

      if (wireStatus !== 'advanced') {
        const wireBtn = document.createElement('button');
        wireBtn.className = 'btn';
        wireBtn.style.width = '100%';
        wireBtn.style.marginBottom = '6px';
        wireBtn.textContent =
          wireStatus === 'iron'
            ? '고급선(800W) 업그레이드 (희귀 주괴 ×2)'
            : '전선 연결/철선(300W) 업그레이드 (철 주괴 ×2)';
        wireBtn.addEventListener('click', () => {
          this.transport.requestUpgradeRocketWire();
          this.forceRefresh();
        });
        panel.appendChild(wireBtn);
      }

      if (r.status === 'assembling' && r.stage < BALANCE.ROCKET_MAX_STAGE) {
        const spec = ROCKET_STAGE_SPECS[r.stage];
        if (spec) {
          const box = document.createElement('div');
          box.style.padding = '5px';
          box.style.border = '1px solid rgba(255,212,71,0.35)';
          box.style.marginBottom = '6px';
          const ingHtml = spec.ingredients
            .map((ing) => {
              const have = sim.player.inventory.countOf(ing.id);
              const cls = have >= ing.count ? 'ing-ok' : 'ing-missing';
              return `<span class="${cls}">${getItemDefinition(ing.id).displayName} ${have}/${ing.count}</span>`;
            })
            .join(' · ');
          box.innerHTML =
            `<div class="recipe-name">${spec.stage}단계: ${spec.displayName}</div>` +
            `<div class="muted" style="font-size:10px;margin:2px 0">조립 시: ${spec.raidSummary}</div>` +
            `<div class="recipe-ings">${ingHtml}</div>`;
          const assembleBtn = document.createElement('button');
          assembleBtn.className = 'btn btn-primary';
          assembleBtn.style.width = '100%';
          assembleBtn.style.marginTop = '5px';
          assembleBtn.textContent = `${spec.stage}단계 조립`;
          assembleBtn.addEventListener('click', () => {
            this.transport.requestAdvanceRocketStage();
            this.forceRefresh();
          });
          box.appendChild(assembleBtn);
          panel.appendChild(box);
        }
      } else if (r.status === 'assembling' && r.stage >= BALANCE.ROCKET_MAX_STAGE) {
        const chargeBtn = document.createElement('button');
        chargeBtn.className = 'btn btn-primary';
        chargeBtn.style.width = '100%';
        chargeBtn.textContent = '5분(300W) 충전 방어전 시작';
        chargeBtn.addEventListener('click', () => {
          this.transport.requestStartRocketCharging();
          this.forceRefresh();
        });
        panel.appendChild(chargeBtn);
      } else if (r.status === 'charging') {
        const cur = Math.floor(r.chargeSeconds);
        const tgt = Math.floor(r.chargeTargetSeconds);
        const pct = Math.min(100, Math.round((r.chargeSeconds / Math.max(1, r.chargeTargetSeconds)) * 100));
        const mm = String(Math.floor(cur / 60)).padStart(2, '0');
        const ss = String(cur % 60).padStart(2, '0');
        const tmm = String(Math.floor(tgt / 60)).padStart(2, '0');
        const tss = String(tgt % 60).padStart(2, '0');
        const box = document.createElement('div');
        box.innerHTML =
          `<div class="bar-wrap"><span class="bar-label" style="color:${r.powerPaused ? '#ff9f43' : '#5ef2ff'}">충전</span><div class="bar-track"><div class="bar-fill-o2" style="width:${pct}%"></div></div><span>${mm}:${ss}/${tmm}:${tss}</span></div>` +
          `<div class="muted" style="font-size:10px;margin-top:4px">${r.powerPaused ? '<span class="ing-missing">⚠ 전력 부족(300W 필요) — 일시 정지 (진행도 보존)</span>' : '⚡ 300W 전력 정상 공급 중'} · 다음 동시 습격 ${Math.ceil(r.chargeWaveTimer)}초</div>`;
        panel.appendChild(box);
      } else if (r.status === 'ready_to_launch' || r.status === 'launching') {
        const connected = sim.getConnectedPlayers();
        const isBoarded = r.boardedPlayerIds.includes(sim.localPlayerId);
        const boardedNames = r.boardedPlayerIds
          .map((pid) => sim.players.get(pid)?.name ?? pid)
          .join(', ');
        const info = document.createElement('div');
        info.style.fontSize = '11px';
        info.style.marginBottom = '6px';
        info.innerHTML =
          `<div>탑승 인원: <strong>${r.boardedPlayerIds.length}/${connected.length}명</strong>${boardedNames ? ` (${boardedNames})` : ''}</div>` +
          (r.status === 'launching'
            ? `<div style="color:#ffd84d;font-weight:bold;margin-top:3px">이륙 카운트다운: ${Math.ceil(r.launchCountdown)}초</div>`
            : '<div class="muted" style="font-size:10px">전원 탑승 또는 1명 이상 탑승 후 발사 가능</div>');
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
          launchBtn.textContent = '15초 발사 카운트다운 시작';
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
      const cfg = CORE_LEVELS[core.level];
      const panel = document.createElement('div');
      panel.className = 'panel';
      panel.style.minWidth = '290px';

      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = `<span style="display:inline-flex;align-items:center;gap:4px"><img class="hud-px-icon-sm" src="${getHudIconUrl('core')}" alt="" />기지 코어 콘솔 (Lv.${core.level})</span>`;
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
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
        `<div class="status-row"><span>건설 반경 / 보조 발전</span><strong>${sim.coreBuildRadius}타일 · ${cfg.auxWatts}W</strong></div>`;
      if (core.barrierMaxHp > 0) {
        const bpct = Math.min(100, (core.barrierHp / core.barrierMaxHp) * 100);
        statsDiv.innerHTML +=
          `<div class="bar-wrap" style="margin:4px 0"><span class="bar-label" style="color:#68d0ff">방벽</span><div class="bar-track"><div class="bar-fill-dash" style="width:${bpct}%"></div></div><span style="width:62px;text-align:right">${Math.round(core.barrierHp)}/${core.barrierMaxHp}</span></div>`;
      }
      panel.appendChild(statsDiv);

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

      // Upgrade section
      const upLabel = document.createElement('div');
      upLabel.className = 'inv-section-label';
      upLabel.textContent = core.level < 3 ? `등급 업그레이드 (Lv.${core.level} → Lv.${core.level + 1})` : '등급 업그레이드';
      panel.appendChild(upLabel);

      if (core.level < 3) {
        const nextLevel = (core.level + 1) as 2 | 3;
        const cost = CORE_UPGRADE_COSTS[nextLevel];
        const canUp = cost.every((req) => sim.player.inventory.countOf(req.id) >= req.count);
        const costRow = document.createElement('div');
        costRow.className = 'recipe-ings';
        costRow.style.marginBottom = '4px';
        costRow.innerHTML = cost
          .map((req) => {
            const owned = sim.player.inventory.countOf(req.id);
            const cls = owned >= req.count ? 'ing-ok' : 'ing-missing';
            return `<span class="${cls}">${getItemDefinition(req.id).displayName} ${owned}/${req.count}</span>`;
          })
          .join(' · ');
        const upBtn = document.createElement('button');
        upBtn.className = `btn ${canUp ? 'btn-primary' : 'btn-disabled'}`;
        upBtn.style.width = '100%';
        upBtn.textContent = `Lv.${nextLevel} 업그레이드`;
        upBtn.addEventListener('click', () => {
          this.transport.requestUpgradeCore();
          this.forceRefresh();
        });
        panel.append(costRow, upBtn);
      } else {
        const maxMsg = document.createElement('div');
        maxMsg.className = 'muted';
        maxMsg.textContent = '최고 등급 도달 (Lv.3)';
        panel.appendChild(maxMsg);
      }

      // Modules section
      const modLabel = document.createElement('div');
      modLabel.className = 'inv-section-label';
      modLabel.style.marginTop = '8px';
      modLabel.textContent = `코어 모듈 슬롯 (${core.modules.length}/${cfg.moduleSlots})`;
      panel.appendChild(modLabel);

      const moduleSpecs: Array<{ id: CoreModuleId; name: string; desc: string; watts: number }> = [
        { id: 'scanner', name: '스캐너', desc: '120타일 은폐 둥지 탐지 · 예고 60초', watts: BALANCE.POWER_MODULE_SCANNER_WATTS },
        { id: 'barrier', name: '방벽 필드', desc: '반경 12타일 400 보호막', watts: BALANCE.POWER_MODULE_BARRIER_WATTS },
        { id: 'repair_drone', name: '수리 드론', desc: '반경 22타일 2대 자동 수리', watts: BALANCE.POWER_MODULE_REPAIR_DRONE_WATTS },
      ];
      for (const spec of moduleSpecs) {
        const installed = core.modules.includes(spec.id);
        const powered = installed && sim.hasPoweredModule(spec.id);
        const itemId = CORE_MODULE_ITEMS[spec.id];
        const owned = sim.player.inventory.countOf(itemId) > 0;
        const row = document.createElement('div');
        row.className = 'recipe-row';

        const left = document.createElement('div');
        left.className = 'recipe-left';
        const icon = document.createElement('img');
        icon.className = 'recipe-icon';
        icon.src = getItemIconUrl(itemId);
        icon.alt = '';
        const info = document.createElement('div');
        const tag = installed
          ? powered
            ? ' <span class="ing-ok">[가동]</span>'
            : ' <span class="ing-missing">[전력부족]</span>'
          : '';
        info.innerHTML =
          `<div class="recipe-name">${spec.name} · ${spec.watts}W${tag}</div>` +
          `<div class="recipe-ings">${spec.desc}</div>`;
        left.append(icon, info);

        const btn = document.createElement('button');
        if (installed) {
          btn.className = 'btn btn-danger';
          btn.textContent = '해제';
          btn.addEventListener('click', () => {
            this.transport.requestUninstallCoreModule(spec.id);
            this.forceRefresh();
          });
        } else {
          const canEquip = owned && core.modules.length < cfg.moduleSlots;
          btn.className = `btn ${canEquip ? 'btn-primary' : 'btn-disabled'}`;
          btn.textContent = '장착';
          btn.addEventListener('click', () => {
            this.transport.requestInstallCoreModule(spec.id);
            this.forceRefresh();
          });
        }
        row.append(left, btn);
        panel.appendChild(row);
      }

      this.sideModalEl.appendChild(panel);
      return;
    }

    if (furnace) {
      const panel = document.createElement('div');
      panel.className = 'panel';
      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = '<span>용광로 (자동 제련)</span>';
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseModals();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);

      const pct = Math.min(100, (furnace.progress / BALANCE.FURNACE_SMELT_SECONDS) * 100);
      const info = document.createElement('div');
      info.innerHTML =
        `<div class="status-row"><span>연료 (목재 1=2회)</span><strong>${furnace.fuel}회</strong></div>` +
        `<div class="status-row"><span>투입 광석</span><strong>${getItemDefinition(furnace.inputOre).displayName} ×${furnace.inputCount}</strong></div>` +
        `<div class="bar-wrap" style="margin:6px 0"><div class="bar-track"><div class="bar-fill-furnace" style="width:${pct}%"></div></div></div>` +
        `<div class="status-row"><span>완성 주괴</span><strong>${getItemDefinition(furnace.outputIngot).displayName} ×${furnace.outputCount}</strong></div>`;

      const row = document.createElement('div');
      row.className = 'visual-row';
      const fuelBtn = document.createElement('button');
      fuelBtn.className = 'btn';
      fuelBtn.textContent = '목재 투입';
      fuelBtn.addEventListener('click', () => {
        this.transport.requestLoadFurnaceFuel(1);
        this.forceRefresh();
      });
      const cuBtn = document.createElement('button');
      cuBtn.className = 'btn';
      cuBtn.textContent = '구리 광석';
      cuBtn.addEventListener('click', () => {
        this.transport.requestLoadFurnaceOre(ItemId.CopperOre, 1);
        this.forceRefresh();
      });
      const feBtn = document.createElement('button');
      feBtn.className = 'btn';
      feBtn.textContent = '철 광석';
      feBtn.addEventListener('click', () => {
        this.transport.requestLoadFurnaceOre(ItemId.IronOre, 1);
        this.forceRefresh();
      });
      const rareBtn = document.createElement('button');
      rareBtn.className = 'btn';
      rareBtn.textContent = '희귀 광석';
      rareBtn.addEventListener('click', () => {
        this.transport.requestLoadFurnaceOre(ItemId.RareOre, 1);
        this.forceRefresh();
      });
      row.append(fuelBtn, cuBtn, feBtn, rareBtn);

      const takeBtn = document.createElement('button');
      takeBtn.className = `btn ${furnace.outputCount > 0 ? 'btn-primary' : 'btn-disabled'}`;
      takeBtn.style.width = '100%';
      takeBtn.style.marginTop = '5px';
      takeBtn.textContent = `완성 주괴 수령 (×${furnace.outputCount})`;
      takeBtn.addEventListener('click', () => {
        this.transport.requestCollectFurnaceOutput();
        this.forceRefresh();
      });

      panel.append(header, info, row, takeBtn);
      this.sideModalEl.appendChild(panel);
      return;
    }

    if (chest) {
      const chestPanel = document.createElement('div');
      chestPanel.className = 'panel';
      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = '<span>보급 상자 (클릭→가방)</span>';
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseChest();
        this.forceRefresh();
      });
      header.appendChild(closeBtn);
      const grid = document.createElement('div');
      grid.className = 'grid-4';
      for (let i = 0; i < chest.slotCount; i++) {
        const s = chest.getSlot(i);
        grid.appendChild(
          this.makeSlotButton(s.id, s.count, false, '', () => {
            if (!isStackEmpty(s)) {
              this.transport.requestTransferToPlayer(i);
              this.forceRefresh();
            }
          }),
        );
      }
      chestPanel.append(header, grid);

      const invPanel = document.createElement('div');
      invPanel.className = 'panel';
      invPanel.innerHTML = '<div class="panel-header"><span>내 가방 (클릭→상자)</span></div>';
      const pGrid = document.createElement('div');
      pGrid.className = 'grid-5';
      for (let i = 0; i < sim.player.inventory.slotCount; i++) {
        const s = sim.player.inventory.getSlot(i);
        pGrid.appendChild(
          this.makeSlotButton(s.id, s.count, false, '', () => {
            if (!isStackEmpty(s)) {
              this.transport.requestTransferToChest(i);
              this.forceRefresh();
            }
          }),
        );
      }
      invPanel.appendChild(pGrid);
      this.sideModalEl.append(chestPanel, invPanel);
    }
  }

  private renderCenterBanner(sim: GameSimulation): void {
    if (sim.phase === GamePhase.Victory) {
      const vs = sim.victorySummary;
      const sig = `victory|${vs ? vs.escapedPlayerIds.join(',') : ''}|${vs ? vs.leftBehindPlayerIds.join(',') : ''}|${sim.stats.enemiesKilled}|${sim.stats.wavesCleared}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML = '';

      const title = document.createElement('div');
      title.className = 'threat-title';
      title.style.color = '#ffd84d';
      title.style.fontSize = '20px';
      title.innerHTML = `<span style="display:inline-flex;align-items:center;gap:6px"><img class="hud-px-icon-sm" src="${getHudIconUrl('rocket')}" alt="" />🚀 행성 탈출 성공!${vs?.hardcore ? ' [하드코어]' : ''}</span>`;

      const crew = document.createElement('div');
      crew.className = 'threat-sub';
      crew.style.margin = '8px 0 4px';
      crew.style.color = '#e6f7ff';
      const escapedTxt = vs && vs.escapedPlayerNames.length > 0 ? vs.escapedPlayerNames.join(', ') : sim.player.name;
      const leftTxt = vs && vs.leftBehindPlayerNames.length > 0 ? ` · 잔류: ${vs.leftBehindPlayerNames.join(', ')}` : '';
      crew.textContent = `탈출 성공: ${escapedTxt}${leftTxt}`;

      const stats = document.createElement('div');
      stats.className = 'threat-sub';
      stats.style.margin = '4px 0 12px';
      const survived = Math.floor(vs?.survivedSeconds ?? sim.stats.survivedSeconds);
      const kills = vs?.enemiesKilled ?? sim.stats.enemiesKilled;
      const waves = vs?.wavesCleared ?? sim.stats.wavesCleared;
      const nests = vs?.nestsDestroyed ?? (sim.stats.nestsDestroyed ?? 0);
      const built = vs?.structuresBuilt ?? sim.stats.structuresBuilt;
      stats.textContent = `생존 ${survived}초 · 처치 ${kills} · 방어 성공 ${waves}회 · 둥지 파괴 ${nests} · 건설 ${built}`;

      const row = document.createElement('div');
      row.className = 'visual-row';
      const lobbyBtn = document.createElement('button');
      lobbyBtn.className = 'btn btn-primary';
      lobbyBtn.textContent = '로비 / 새 월드';
      lobbyBtn.addEventListener('click', () => this.actions.onOpenLobby());
      const newSeedBtn = document.createElement('button');
      newSeedBtn.className = 'btn';
      newSeedBtn.textContent = '새 시드 착륙';
      newSeedBtn.addEventListener('click', () => this.actions.onNewSeed());
      row.append(lobbyBtn, newSeedBtn);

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
      const sig = `downed|${sec}|${revPct}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML =
        `<div class="threat-title" style="color:#ff9e94">쓰러짐! 구조 제한 ${sec}초</div>` +
        `<div class="threat-sub" style="margin:6px 0">${revPct > 0 ? `팀원 구조 중... ${revPct}%` : '장착 도구·무기는 100% 보존, 자원 50% 드롭'}</div>`;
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
  ): HTMLButtonElement {
    const def = getItemDefinition(id);
    const btn = document.createElement('button');
    btn.className = `slot-btn${selected ? ' selected' : ''}`;
    if (keyLabel) {
      btn.innerHTML = `<span class="slot-key">${keyLabel}</span>`;
    }
    if (id !== 0 && count > 0) {
      const shortDesc = this.describeItemShort(id, sim);
      btn.title = shortDesc
        ? `${def.displayName} ×${count} — ${shortDesc}`
        : `${def.displayName} ×${count}`;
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
      c.textContent = `${count}`;
      btn.append(icon, name, c);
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

  private drawMapCanvas(
    ctx: CanvasRenderingContext2D,
    size: number,
    step: number,
    sim: GameSimulation,
  ): void {
    const half = size / 2;
    const center = sim.player.currentTileCoord;

    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, size, size);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = center.x + (px - half) * step;
        const wy = center.y + (py - half) * step;
        if (!sim.world.isInBounds({ x: wx, y: wy, layer: center.layer })) continue;
        if (!sim.isWorldExplored(wx, wy, center.layer)) continue;
        const tile = sim.world.getTile({ x: wx, y: wy, layer: center.layer });
        ctx.fillStyle = BIOME_MINIMAP_COLORS[tile.biome];
        ctx.fillRect(px, py, 1, 1);
      }
    }

    // Core Proposal 10-tile ring
    if (sim.coreProposal) {
      const px = half + (sim.coreProposal.coord.x - center.x) / step;
      const py = half + (sim.coreProposal.coord.y - center.y) / step;
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, sim.coreProposal.okRadius / step, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Scanner 120-tile radar ring on full map
    if (size >= 120 && sim.coreCoord && sim.hasPoweredModule('scanner')) {
      const cx = half + (sim.coreCoord.x - center.x) / step;
      const cy = half + (sim.coreCoord.y - center.y) / step;
      ctx.strokeStyle = 'rgba(75, 232, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, BALANCE.SCANNER_MODULE_RADIUS / step, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Core beacon
    if (sim.coreCoord) {
      const cx = half + (sim.coreCoord.x - center.x) / step;
      const cy = half + (sim.coreCoord.y - center.y) / step;
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
    }

    // Escape Rocket gold triangle beacon
    if (sim.rocketState && sim.rocketState.coord.layer === center.layer) {
      const rx = half + (sim.rocketState.coord.x - center.x) / step;
      const ry = half + (sim.rocketState.coord.y - center.y) / step;
      const rr = size >= 120 ? 3.8 : 3.0;
      ctx.fillStyle = '#ffd84d';
      ctx.beginPath();
      ctx.moveTo(rx, ry - rr);
      ctx.lineTo(rx + rr, ry + rr);
      ctx.lineTo(rx - rr, ry + rr);
      ctx.closePath();
      ctx.fill();
    }

    // Visible nests (diamond markers; violet tint if cloaked/scanned)
    for (const n of sim.nests) {
      if (!sim.isNestVisibleOnMap(n)) continue;
      const nx = half + (n.coord.x - center.x) / step;
      const ny = half + (n.coord.y - center.y) / step;
      if (nx < -4 || nx > size + 4 || ny < -4 || ny > size + 4) continue;
      const r = n.sizeTier === 'large' ? 3.5 : n.sizeTier === 'medium' ? 2.8 : 2.1;
      ctx.fillStyle = n.modifiers.includes('cloaked') ? '#d470ff' : '#ff5cd6';
      ctx.beginPath();
      ctx.moveTo(nx, ny - r);
      ctx.lineTo(nx + r, ny);
      ctx.lineTo(nx, ny + r);
      ctx.lineTo(nx - r, ny);
      ctx.closePath();
      ctx.fill();
    }

    // Turrets & Furnaces on full map
    if (size >= 120) {
      ctx.fillStyle = '#62f58a';
      for (const t of sim.turrets.values()) {
        const tx = half + (t.coord.x - center.x) / step;
        const ty = half + (t.coord.y - center.y) / step;
        ctx.fillRect(tx - 1, ty - 1, 2.5, 2.5);
      }
      ctx.fillStyle = '#ffa63d';
      for (const f of sim.furnaces.values()) {
        const fx = half + (f.coord.x - center.x) / step;
        const fy = half + (f.coord.y - center.y) / step;
        ctx.fillRect(fx - 1, fy - 1, 2.5, 2.5);
      }
      ctx.fillStyle = '#ffce54';
      for (const a of sim.assemblers.values()) {
        const ax = half + (a.coord.x - center.x) / step;
        const ay = half + (a.coord.y - center.y) / step;
        ctx.fillRect(ax - 1, ay - 1, 2.5, 2.5);
      }
      ctx.fillStyle = '#5ef2ff';
      for (const rc of sim.researchStations.values()) {
        const rx = half + (rc.x - center.x) / step;
        const ry = half + (rc.y - center.y) / step;
        ctx.fillRect(rx - 1, ry - 1, 2.5, 2.5);
      }
      ctx.fillStyle = '#ffe066';
      for (const sc of sim.vibrationSensors.values()) {
        const sx = half + (sc.x - center.x) / step;
        const sy = half + (sc.y - center.y) / step;
        ctx.fillRect(sx - 1, sy - 1, 2, 2);
      }
      ctx.fillStyle = '#e066ff';
      for (const dc of sim.decoyBeacons.values()) {
        const dx = half + (dc.x - center.x) / step;
        const dy = half + (dc.y - center.y) / step;
        ctx.fillRect(dx - 1, dy - 1, 2, 2);
      }
    }

    // Death drop bags (yellow)
    ctx.fillStyle = '#ffe066';
    for (const bag of sim.dropBags) {
      const bx = half + (bag.x - center.x) / step;
      const by = half + (bag.y - center.y) / step;
      ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
    }

    // Enemies (red)
    ctx.fillStyle = '#ff5252';
    for (const e of sim.enemies) {
      const ex = half + (e.x - center.x) / step;
      const ey = half + (e.y - center.y) / step;
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    }

    // Remote teammates (their colors)
    for (const p of sim.getConnectedPlayers()) {
      if (p.id === sim.localPlayerId) continue;
      const tx = half + (p.x - center.x) / step;
      const ty = half + (p.y - center.y) / step;
      ctx.fillStyle = p.color;
      ctx.fillRect(tx - 1.8, ty - 1.8, 3.6, 3.6);
    }

    // Wave warning red direction ping
    if (sim.threat.isWarningActive) {
      const wx = half + Math.cos(sim.threat.upcomingDirectionRad) * (half - 4);
      const wy = half + Math.sin(sim.threat.upcomingDirectionRad) * (half - 4);
      ctx.fillStyle = '#ff4d42';
      ctx.beginPath();
      ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local player beacon
    ctx.fillStyle = sim.player.color;
    ctx.fillRect(half - 1.5, half - 1.5, 3, 3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(half - 2, half - 2, 4, 4);
  }

  private renderMinimap(sim: GameSimulation): void {
    this.drawMapCanvas(this.minimapCtx, this.minimapCanvas.width, 3, sim);
  }

  private renderFullMap(sim: GameSimulation): void {
    this.drawMapCanvas(this.fullMapCtx, this.fullMapCanvas.width, 2, sim);
  }
}
