import {
  BALANCE,
  BIOME_MINIMAP_COLORS,
  BIOME_NAMES,
  CraftResult,
  GamePhase,
  HOTBAR_SLOT_COUNT,
  ItemId,
  getItemDefinition,
  isStackEmpty,
  type GameSimulation,
  type IGameTransport,
} from '../../core';

export interface HudVisualControls {
  isEffectsEnabled(): boolean;
  toggleEffects(): void;
  getTimeModeLabel(): string;
  getTimeShortLabel(): string;
  cycleTimeMode(): void;
  isRainEnabled(): boolean;
  toggleRain(): void;
}

export class Stage1Hud {
  private readonly root: HTMLElement;
  private readonly transport: IGameTransport;
  private readonly onNewSeed: () => void;
  private readonly visualControls?: HudVisualControls;

  private readonly statusEl: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapCtx: CanvasRenderingContext2D;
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
    onNewSeed: () => void,
    visualControls?: HudVisualControls,
  ) {
    this.root = root;
    this.transport = transport;
    this.onNewSeed = onNewSeed;
    this.visualControls = visualControls;

    this.statusEl = this.createEl('div', 'panel status-panel');
    this.bannerEl = this.createEl('div', 'panel threat-banner safe');

    const topRight = this.createEl('div', 'top-right-stack');
    const minimapPanel = document.createElement('div');
    minimapPanel.className = 'panel minimap-wrap';
    const mmTitle = document.createElement('div');
    mmTitle.className = 'muted';
    mmTitle.textContent = '주변 지도 (안개)';
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.className = 'minimap-canvas';
    this.minimapCanvas.width = 68;
    this.minimapCanvas.height = 68;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    minimapPanel.append(mmTitle, this.minimapCanvas);

    this.helpPanelEl = document.createElement('div');
    this.helpPanelEl.className = 'panel help-panel';
    topRight.append(minimapPanel, this.helpPanelEl);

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

  public toggleHelp(): void {
    this.showHelp = !this.showHelp;
    this.renderHelp();
  }

  public closePanels(): void {
    this.showMenu = false;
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
    const vc = this.visualControls;
    const visualSig = vc
      ? `${vc.isEffectsEnabled() ? 1 : 0}|${vc.getTimeModeLabel()}|${vc.isRainEnabled() ? 1 : 0}`
      : '';

    const sig = `${sim.phase}|${hp}/${maxHp}|${dashPct}|${tile.biome}|${tc.x},${tc.y},${tc.layer}|${sim.world.seed}|${visualSig}`;
    if (sig === this.lastStatusSig) {
      return;
    }
    this.lastStatusSig = sig;
    this.statusEl.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'panel-header';
    const title = document.createElement('span');
    title.textContent = `Coredown (${this.transport.mode.toUpperCase()})`;
    const badge = document.createElement('span');
    badge.className = `status-badge ${isSafe ? 'badge-safe' : 'badge-active'}`;
    badge.textContent = isSafe ? '안전 탐색' : sim.phase === GamePhase.GameOver ? '게임 오버' : '방어전';
    header.append(title, badge);

    const hpBar = document.createElement('div');
    hpBar.className = 'bar-wrap';
    hpBar.innerHTML = `<span style="width:28px;color:#ff9e94;font-weight:700">HP</span><div class="bar-track"><div class="bar-fill-hp" style="width:${(hp / maxHp) * 100}%"></div></div><span style="width:42px;text-align:right">${hp}/${maxHp}</span>`;

    const dashBar = document.createElement('div');
    dashBar.className = 'bar-wrap';
    dashBar.innerHTML = `<span style="width:28px;color:#8ee8ff;font-weight:700">대시</span><div class="bar-track"><div class="bar-fill-dash" style="width:${dashPct}%"></div></div><span style="width:42px;text-align:right">${dashPct === 100 ? '준비' : `${dashPct}%`}</span>`;

    const rowInfo = document.createElement('div');
    rowInfo.className = 'status-row';
    rowInfo.innerHTML = `<strong>${BIOME_NAMES[tile.biome]}</strong><span class="muted">(${tc.x},${tc.y},L${tc.layer})</span>`;

    const rowActions = document.createElement('div');
    rowActions.className = 'status-row';
    rowActions.style.marginTop = '5px';
    rowActions.style.gap = '4px';

    const menuBtn = document.createElement('button');
    menuBtn.className = `btn ${this.showMenu ? 'btn-active' : ''}`;
    menuBtn.style.flex = '1';
    menuBtn.textContent = '가방·제작 (I/C)';
    menuBtn.addEventListener('click', () => this.toggleMenu());

    const seedBtn = document.createElement('button');
    seedBtn.className = 'btn';
    seedBtn.textContent = '새 시드';
    seedBtn.addEventListener('click', () => this.onNewSeed());
    rowActions.append(menuBtn, seedBtn);

    this.statusEl.append(header, hpBar, dashBar, rowInfo, rowActions);

    if (sim.phase === GamePhase.ActiveDefense) {
      const waveBtn = document.createElement('button');
      waveBtn.className = 'btn btn-danger';
      waveBtn.style.width = '100%';
      waveBtn.style.marginTop = '5px';
      waveBtn.textContent = '⚠ 습격 즉시 테스트 (3초 뒤)';
      waveBtn.addEventListener('click', () => {
        this.transport.requestTriggerWaveSoon();
        this.forceRefresh();
      });
      this.statusEl.appendChild(waveBtn);
    }

    if (vc) {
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
    }
  }

  private renderThreatBanner(sim: GameSimulation): void {
    const timeLabel = this.visualControls ? this.visualControls.getTimeShortLabel() : '';

    if (sim.phase === GamePhase.BaseSelection) {
      const sig = `base|${timeLabel}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner safe';
      this.bannerEl.innerHTML =
        `<div class="threat-title">기지 선정 단계 (${timeLabel})</div>` +
        `<div class="threat-sub">슬롯 1 <b>기지 코어 키트</b>를 설치하면 본 게임 시작</div>`;
      return;
    }

    if (sim.enemies.length > 0) {
      const sig = `combat|${sim.enemies.length}|${timeLabel}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner warning';
      this.bannerEl.innerHTML =
        `<div class="threat-title">⚔ 습격 교전 중 — 남은 적 ${sim.enemies.length}마리</div>` +
        `<div class="threat-sub">${timeLabel} · 위협도 ${sim.threat.threatLevel.toFixed(1)} · 처치 ${sim.stats.enemiesKilled}</div>`;
      return;
    }

    if (sim.threat.isWarningActive) {
      const sec = Math.ceil(Math.max(0, sim.threat.timeUntilNextWave));
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      const sig = `warn|${sim.threat.waveNumber}|${mm}:${ss}|${sim.threat.upcomingDirectionLabel}|${sim.threat.upcomingEnemyCount}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner warning';
      this.bannerEl.innerHTML =
        `<div class="threat-title">⚠ 웨이브 ${sim.threat.waveNumber} 예고 — ${mm}:${ss}</div>` +
        `<div class="threat-sub">${sim.threat.upcomingDirectionLabel} 방향 · 돌격형 ×${sim.threat.upcomingEnemyCount}</div>`;
      return;
    }

    // Minimal peace-time pill (v0.5 §7-1)
    const totalSec = Math.ceil(Math.max(0, sim.threat.timeUntilNextWave));
    const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const sec = String(totalSec % 60).padStart(2, '0');
    const sig = `min|${timeLabel}|${sim.threat.waveNumber}|${min}:${sec}|${sim.threat.threatLevel.toFixed(1)}`;
    if (sig === this.lastBannerSig) return;
    this.lastBannerSig = sig;
    this.bannerEl.className = 'panel threat-banner minimal';
    this.bannerEl.innerHTML =
      `<div class="threat-title">${timeLabel} · 위협 ${sim.threat.threatLevel.toFixed(1)}</div>` +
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
      '<b>WASD/방향키</b> 이동 · <b>Space</b> 구르기(무적)',
      '<b>좌클릭</b> 채굴/설치/수리(렌치)/무기 공격',
      '<b>우클릭/E</b> 상자·용광로·포탑 장전(렌치: 회수)',
      '<b>1~0/휠</b> 핫바 10칸 · <b>Q</b> 작업↔전투 세트',
      '<b>I/C/Tab</b> 통합 가방·제작 · <b>R</b> 코어 부활',
      '<b>[ ]</b> 줌 · <b>Esc</b> 닫기',
    ].join('<br>');
    this.helpPanelEl.append(header, body);
  }

  private renderBottomDock(sim: GameSimulation): void {
    const baseOffset = sim.player.activeHotbarSet * HOTBAR_SLOT_COUNT;
    let sig = `${sim.player.activeHotbarSet}|${sim.player.selectedHotbarIndex}|${sim.coreState ? `${sim.coreState.hp}/${sim.coreState.maxHp}` : 'nocore'}|`;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = sim.player.inventory.getSlot(baseOffset + i);
      sig += `${s.id}:${s.count},`;
    }
    if (sig === this.lastHotbarSig) return;
    this.lastHotbarSig = sig;

    // Meta row: 2-set hotbar swap pill + Core HP indicator
    this.bottomMetaEl.innerHTML = '';
    const swapBtn = document.createElement('button');
    swapBtn.className = `btn ${sim.player.activeHotbarSet === 1 ? 'btn-danger' : 'btn-active'}`;
    swapBtn.textContent = sim.player.activeHotbarSet === 0 ? '세트 1: 작업 (Q)' : '세트 2: 전투 (Q)';
    swapBtn.addEventListener('click', () => {
      this.transport.requestToggleHotbarSet();
      this.forceRefresh();
    });
    this.bottomMetaEl.appendChild(swapBtn);

    if (sim.coreState) {
      const pill = document.createElement('div');
      pill.className = 'core-pill';
      const pct = (sim.coreState.hp / sim.coreState.maxHp) * 100;
      pill.innerHTML = `<span>코어</span><div class="bar-track" style="height:6px"><div class="bar-fill-core" style="width:${pct}%"></div></div><span>${sim.coreState.hp}/${sim.coreState.maxHp}</span>`;
      this.bottomMetaEl.appendChild(pill);
    }

    // 10-slot hotbar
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
    let sig = `${nearWb ? 1 : 0}|${sim.player.selectedHotbarSlot}|`;
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const s = sim.player.inventory.getSlot(i);
      sig += `${s.id}:${s.count},`;
    }
    if (sig === this.lastMenuSig) return;
    this.lastMenuSig = sig;
    this.integratedModalEl.innerHTML = '';

    // Left: 30-slot integrated inventory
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
          ),
        );
      }
      invPanel.append(lbl, grid);
    }

    // Right: Craftable list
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

    const renderGroup = (title: string, needsWb: boolean): void => {
      const t = document.createElement('div');
      t.className = 'inv-section-label';
      t.textContent = title;
      craftPanel.appendChild(t);

      for (const r of sim.crafting.recipes) {
        if (r.requiresWorkbench !== needsWb) continue;
        const status = sim.crafting.canCraft(r.id, sim.player.inventory, nearWb);
        const row = document.createElement('div');
        row.className = 'recipe-row';

        const info = document.createElement('div');
        info.innerHTML =
          `<div class="recipe-name">${r.displayName} ×${r.outputCount}</div>` +
          `<div class="recipe-ings">${r.ingredients
            .map((ing) => {
              const owned = sim.player.inventory.countOf(ing.id);
              const cls = owned >= ing.count ? 'ing-ok' : 'ing-missing';
              return `<span class="${cls}">${getItemDefinition(ing.id).displayName} ${owned}/${ing.count}</span>`;
            })
            .join(' · ')}</div>`;

        const btn = document.createElement('button');
        btn.className = `btn ${status === CraftResult.Success ? 'btn-primary' : 'btn-disabled'}`;
        btn.textContent = status === CraftResult.RequiresWorkbench ? '작업대' : '제작';
        btn.addEventListener('click', () => {
          this.transport.requestCraft(r.id);
          this.forceRefresh();
        });
        row.append(info, btn);
        craftPanel.appendChild(row);
      }
    };

    renderGroup('0단계: 맨손 제작', false);
    renderGroup('1단계: 기본 작업대 필요', true);

    this.integratedModalEl.append(invPanel, craftPanel);
  }

  private renderSideModal(sim: GameSimulation): void {
    const chest = sim.getOpenChestInventory();
    const furnace = sim.getOpenFurnaceState();
    if (!chest && !furnace) {
      this.sideModalEl.innerHTML = '';
      this.lastSideSig = '';
      return;
    }

    let sig = chest ? 'C|' : 'F|';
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
    }
    if (sig === this.lastSideSig) return;
    this.lastSideSig = sig;
    this.sideModalEl.innerHTML = '';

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
      row.append(fuelBtn, cuBtn, feBtn);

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
    if (sim.phase === GamePhase.GameOver) {
      const sig = `gameover|${sim.stats.enemiesKilled}|${sim.stats.wavesCleared}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML = '';

      const title = document.createElement('div');
      title.className = 'threat-title';
      title.style.color = '#ff8a80';
      title.style.fontSize = '18px';
      title.textContent = '기지 코어 파괴 — 게임 오버';

      const stats = document.createElement('div');
      stats.className = 'threat-sub';
      stats.style.margin = '8px 0 12px';
      stats.textContent = `생존 ${Math.floor(sim.stats.survivedSeconds)}초 · 처치 ${sim.stats.enemiesKilled} · 방어 성공 ${sim.stats.wavesCleared}회 · 건설 ${sim.stats.structuresBuilt}`;

      const row = document.createElement('div');
      row.className = 'visual-row';
      const recoverBtn = document.createElement('button');
      recoverBtn.className = 'btn btn-primary';
      recoverBtn.textContent = '직전 시점 복구';
      recoverBtn.addEventListener('click', () => {
        this.transport.requestRecoverFromGameOver();
        this.forceRefresh();
      });
      const restartBtn = document.createElement('button');
      restartBtn.className = 'btn';
      restartBtn.textContent = '새 월드 시작';
      restartBtn.addEventListener('click', () => this.onNewSeed());
      row.append(recoverBtn, restartBtn);

      this.centerBannerEl.append(title, stats, row);
      return;
    }

    if (sim.player.lifeState === 'downed') {
      const sec = Math.ceil(Math.max(0, sim.player.downedTimer));
      const sig = `downed|${sec}`;
      if (sig === this.lastCenterSig) return;
      this.lastCenterSig = sig;
      this.centerBannerEl.style.display = 'block';
      this.centerBannerEl.innerHTML = '';
      this.centerBannerEl.innerHTML =
        `<div class="threat-title" style="color:#ff9e94">쓰러짐! 구조 제한 ${sec}초</div>` +
        `<div class="threat-sub" style="margin:6px 0">장착 도구·무기는 100% 보존, 자원 50% 드롭</div>`;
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
  ): HTMLButtonElement {
    const def = getItemDefinition(id);
    const btn = document.createElement('button');
    btn.className = `slot-btn${selected ? ' selected' : ''}`;
    if (keyLabel) {
      btn.innerHTML = `<span class="slot-key">${keyLabel}</span>`;
    }
    if (id !== 0 && count > 0) {
      const swatch = document.createElement('div');
      swatch.className = 'slot-swatch';
      swatch.style.background = def.color;
      const name = document.createElement('div');
      name.className = 'slot-name';
      name.textContent = def.displayName;
      const c = document.createElement('span');
      c.className = 'slot-count';
      c.textContent = `${count}`;
      btn.append(swatch, name, c);
    } else {
      const empty = document.createElement('span');
      empty.className = 'muted';
      empty.style.margin = 'auto';
      empty.textContent = '-';
      btn.append(empty);
    }
    btn.addEventListener('click', onClick);
    return btn;
  }

  private renderMinimap(sim: GameSimulation): void {
    const ctx = this.minimapCtx;
    const size = this.minimapCanvas.width;
    const half = size / 2;
    const step = 3;
    const center = sim.player.currentTileCoord;

    ctx.fillStyle = '#080d14';
    ctx.fillRect(0, 0, size, size);

    // Fog of War minimap (v0.5 §7-1)
    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = center.x + (px - half) * step;
        const wy = center.y + (py - half) * step;
        if (!sim.world.isInBounds({ x: wx, y: wy, layer: center.layer })) continue;
        if (!sim.isWorldExplored(wx, wy, center.layer)) {
          continue;
        }
        const tile = sim.world.getTile({ x: wx, y: wy, layer: center.layer });
        ctx.fillStyle = BIOME_MINIMAP_COLORS[tile.biome];
        ctx.fillRect(px, py, 1, 1);
      }
    }

    // Core beacon
    if (sim.coreCoord) {
      const cx = half + (sim.coreCoord.x - center.x) / step;
      const cy = half + (sim.coreCoord.y - center.y) / step;
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
    }

    // Death drop bags (yellow)
    ctx.fillStyle = '#ffe066';
    for (const bag of sim.dropBags) {
      const bx = half + (bag.x - center.x) / step;
      const by = half + (bag.y - center.y) / step;
      ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
    }

    // Visible enemies (red dots)
    ctx.fillStyle = '#ff5252';
    for (const e of sim.enemies) {
      const ex = half + (e.x - center.x) / step;
      const ey = half + (e.y - center.y) / step;
      ctx.fillRect(ex - 1.5, ey - 1.5, 3, 3);
    }

    // Wave warning red direction ping on minimap edge
    if (sim.threat.isWarningActive) {
      const wx = half + Math.cos(sim.threat.upcomingDirectionRad) * (half - 4);
      const wy = half + Math.sin(sim.threat.upcomingDirectionRad) * (half - 4);
      ctx.fillStyle = '#ff4d42';
      ctx.beginPath();
      ctx.arc(wx, wy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player beacon
    ctx.fillStyle = '#ff9933';
    ctx.fillRect(half - 1.5, half - 1.5, 3, 3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(half - 2, half - 2, 4, 4);
  }
}
