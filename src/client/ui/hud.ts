import {
  BIOME_MINIMAP_COLORS,
  BIOME_NAMES,
  CraftResult,
  GamePhase,
  HOTBAR_SLOT_COUNT,
  getItemDefinition,
  isStackEmpty,
  type GameSimulation,
  type IGameTransport,
} from '../../core';

export interface HudVisualControls {
  isEffectsEnabled(): boolean;
  toggleEffects(): void;
  getTimeModeLabel(): string;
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
  private readonly hotbarEl: HTMLElement;
  private readonly craftingEl: HTMLElement;
  private readonly invDockEl: HTMLElement;
  private readonly toastEl: HTMLElement;

  public showCrafting = false;
  public showInventory = false;
  public showHelp = true;

  private toastTimer = 0;
  private lastUiSync = 0;
  private minimapTimer = 0;
  private lastInvSig = '';
  private lastCraftSig = '';
  private lastHotbarSig = '';
  private lastStatusSig = '';
  private lastBannerSig = '';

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
    mmTitle.textContent = '주변 지도';
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.className = 'minimap-canvas';
    this.minimapCanvas.width = 68;
    this.minimapCanvas.height = 68;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;
    minimapPanel.append(mmTitle, this.minimapCanvas);

    this.helpPanelEl = document.createElement('div');
    this.helpPanelEl.className = 'panel help-panel';
    topRight.append(minimapPanel, this.helpPanelEl);

    this.craftingEl = this.createEl('div', 'panel crafting-panel');
    this.craftingEl.style.display = 'none';
    this.craftingEl.style.top = visualControls ? '204px' : '162px';

    this.invDockEl = this.createEl('div', 'inv-dock');
    this.hotbarEl = this.createEl('div', 'panel hotbar-panel');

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
    this.lastHotbarSig = '';
    this.lastInvSig = '';
    this.lastCraftSig = '';
    this.lastStatusSig = '';
    this.lastBannerSig = '';
    this.minimapTimer = 999;
    this.renderHelp();
    this.update(0.016, true);
  }

  public toggleCrafting(): void {
    this.showCrafting = !this.showCrafting;
    this.lastCraftSig = '';
    this.update(0, true);
  }

  public toggleInventory(): void {
    this.showInventory = !this.showInventory;
    this.lastInvSig = '';
    this.update(0, true);
  }

  public toggleHelp(): void {
    this.showHelp = !this.showHelp;
    this.renderHelp();
  }

  public closePanels(): void {
    this.showCrafting = false;
    this.showInventory = false;
    this.transport.requestCloseChest();
    this.lastCraftSig = '';
    this.lastInvSig = '';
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
    this.renderHotbar(sim);
    this.renderCrafting(sim);
    this.renderInventoryDock(sim);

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
    const modeLabel = this.transport.mode.toUpperCase();
    const vc = this.visualControls;
    const visualSig = vc
      ? `${vc.isEffectsEnabled() ? 1 : 0}|${vc.getTimeModeLabel()}|${vc.isRainEnabled() ? 1 : 0}`
      : '';

    const sig = `${modeLabel}|${isSafe ? 1 : 0}|${tile.biome}|${tc.x},${tc.y},${tc.layer}|${sim.world.seed}|${visualSig}`;
    if (sig === this.lastStatusSig) {
      return;
    }
    this.lastStatusSig = sig;

    this.statusEl.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'panel-header';
    const title = document.createElement('span');
    title.textContent = `Coredown (${modeLabel})`;
    const badge = document.createElement('span');
    badge.className = `status-badge ${isSafe ? 'badge-safe' : 'badge-active'}`;
    badge.textContent = isSafe ? '안전 탐색' : '본 게임';
    header.append(title, badge);

    const rowBiome = document.createElement('div');
    rowBiome.className = 'status-row';
    rowBiome.innerHTML = `<span class="muted">지역</span><strong>${BIOME_NAMES[tile.biome]}</strong>`;

    const rowCoord = document.createElement('div');
    rowCoord.className = 'status-row';
    rowCoord.innerHTML = `<span class="muted">좌표</span><span>(${tc.x}, ${tc.y}, L${tc.layer})</span>`;

    const rowSeed = document.createElement('div');
    rowSeed.className = 'status-row';
    const seedText = document.createElement('span');
    seedText.innerHTML = `<span class="muted">시드</span> ${sim.world.seed}`;
    const seedBtn = document.createElement('button');
    seedBtn.className = 'btn';
    seedBtn.textContent = '새 시드';
    seedBtn.addEventListener('click', () => this.onNewSeed());
    rowSeed.append(seedText, seedBtn);

    const rowQuick = document.createElement('div');
    rowQuick.className = 'status-row';
    rowQuick.style.marginTop = '6px';
    const craftBtn = document.createElement('button');
    craftBtn.className = 'btn';
    craftBtn.textContent = '제작 (C)';
    craftBtn.addEventListener('click', () => this.toggleCrafting());
    const invBtn = document.createElement('button');
    invBtn.className = 'btn';
    invBtn.textContent = '인벤토리 (I)';
    invBtn.addEventListener('click', () => this.toggleInventory());
    rowQuick.append(craftBtn, invBtn);

    this.statusEl.append(header, rowBiome, rowCoord, rowSeed, rowQuick);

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
    if (sim.phase === GamePhase.BaseSelection) {
      const sig = 'safe';
      if (sig === this.lastBannerSig) {
        return;
      }
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner safe';
      this.bannerEl.innerHTML =
        `<div class="threat-title">기지 선정 단계 — 위협 타이머 대기 중</div>` +
        `<div class="threat-sub">슬롯 1 <b>기지 코어 키트</b>를 원하는 위치에 설치하면 본 게임이 시작됩니다</div>`;
      return;
    }

    const totalSec = Math.ceil(Math.max(0, sim.threat.timeUntilNextWave));
    const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const sec = String(totalSec % 60).padStart(2, '0');
    const threatText = sim.threat.threatLevel.toFixed(1);
    const actText = sim.threat.activityScore.toFixed(1);
    const sig = `active|${sim.threat.waveNumber}|${min}:${sec}|${threatText}|${actText}`;
    if (sig === this.lastBannerSig) {
      return;
    }
    this.lastBannerSig = sig;

    this.bannerEl.className = 'panel threat-banner active';
    this.bannerEl.innerHTML =
      `<div class="threat-title">웨이브 ${sim.threat.waveNumber} 예고까지 ${min}:${sec}</div>` +
      `<div class="threat-sub">위협도 ${threatText} · 활동량 ${actText} · 코어 반경 ${sim.coreBuildRadius}타일</div>`;
  }

  private renderHelp(): void {
    this.helpPanelEl.innerHTML = '';
    if (!this.showHelp) {
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.textContent = '조작 안내 (H)';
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
      '<b>WASD / 화살표</b> 8방향 이동',
      '<b>Space / Shift</b> 구르기(대시)',
      '<b>좌클릭</b> 채굴·벌목 / 설치',
      '<b>우클릭 / E</b> 상자 열기·닫기',
      '<b>1~8 / 휠</b> 핫바 선택',
      '<b>C</b> 제작창 · <b>I/Tab</b> 인벤토리',
      '<b>[ ]</b> 카메라 줌 · <b>Esc</b> 닫기',
    ].join('<br>');
    this.helpPanelEl.append(header, body);
  }

  private renderHotbar(sim: GameSimulation): void {
    let sig = `${sim.player.selectedHotbarSlot}|`;
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = sim.player.inventory.getSlot(i);
      sig += `${s.id}:${s.count},`;
    }
    if (sig === this.lastHotbarSig) {
      return;
    }
    this.lastHotbarSig = sig;

    this.hotbarEl.innerHTML = '';
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const stack = sim.player.inventory.getSlot(i);
      const def = getItemDefinition(stack.id);
      const btn = document.createElement('button');
      btn.className = `slot-btn${sim.player.selectedHotbarSlot === i ? ' selected' : ''}`;
      btn.innerHTML = `<span class="slot-key">${i + 1}</span>`;
      if (!isStackEmpty(stack)) {
        const swatch = document.createElement('div');
        swatch.className = 'slot-swatch';
        swatch.style.background = def.color;
        const name = document.createElement('div');
        name.className = 'slot-name';
        name.textContent = def.displayName;
        const count = document.createElement('span');
        count.className = 'slot-count';
        count.textContent = `${stack.count}`;
        btn.append(swatch, name, count);
      } else {
        const empty = document.createElement('span');
        empty.className = 'muted';
        empty.style.marginTop = '16px';
        empty.textContent = '-';
        btn.append(empty);
      }
      btn.addEventListener('click', () => {
        this.transport.requestSelectHotbar(i);
        this.lastHotbarSig = '';
        this.update(0, true);
      });
      this.hotbarEl.appendChild(btn);
    }
  }

  private renderCrafting(sim: GameSimulation): void {
    if (!this.showCrafting) {
      this.craftingEl.style.display = 'none';
      return;
    }
    this.craftingEl.style.display = 'block';

    const nearWb = sim.isNearWorkbench();
    let sig = `${nearWb ? 1 : 0}|`;
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const s = sim.player.inventory.getSlot(i);
      if (!isStackEmpty(s)) {
        sig += `${s.id}:${s.count},`;
      }
    }
    if (sig === this.lastCraftSig) {
      return;
    }
    this.lastCraftSig = sig;

    this.craftingEl.innerHTML = '';
    const header = document.createElement('div');
    header.className = 'panel-header';
    const title = document.createElement('span');
    title.textContent = nearWb ? '제작 (작업대 연결됨)' : '제작 (맨손 — 기초 건축)';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', () => {
      this.showCrafting = false;
      this.craftingEl.style.display = 'none';
    });
    header.append(title, closeBtn);
    this.craftingEl.appendChild(header);

    const renderGroup = (label: string, needsWb: boolean): void => {
      const groupTitle = document.createElement('div');
      groupTitle.className = 'craft-group-title';
      groupTitle.textContent = label;
      this.craftingEl.appendChild(groupTitle);

      for (const recipe of sim.crafting.recipes) {
        if (recipe.requiresWorkbench !== needsWb) {
          continue;
        }
        const status = sim.crafting.canCraft(recipe.id, sim.player.inventory, nearWb);
        const row = document.createElement('div');
        row.className = 'recipe-row';

        const info = document.createElement('div');
        const nameEl = document.createElement('div');
        nameEl.className = 'recipe-name';
        nameEl.textContent = `${recipe.displayName} ×${recipe.outputCount}`;

        const ingEl = document.createElement('div');
        ingEl.className = 'recipe-ings';
        ingEl.innerHTML = recipe.ingredients
          .map((ing) => {
            const owned = sim.player.inventory.countOf(ing.id);
            const cls = owned >= ing.count ? 'ing-ok' : 'ing-missing';
            return `<span class="${cls}">${getItemDefinition(ing.id).displayName} ${owned}/${ing.count}</span>`;
          })
          .join(' · ');

        info.append(nameEl, ingEl);

        const btn = document.createElement('button');
        btn.className = `btn ${status === CraftResult.Success ? 'btn-primary' : 'btn-disabled'}`;
        btn.textContent = status === CraftResult.RequiresWorkbench ? '작업대 필요' : '제작';
        btn.addEventListener('click', () => {
          this.transport.requestCraft(recipe.id);
          this.forceRefresh();
        });

        row.append(info, btn);
        this.craftingEl.appendChild(row);
      }
    };

    renderGroup('맨손 제작 가능 (기초 도구·건축)', false);
    renderGroup('작업대 필요 (고급 도구·대량 제작)', true);
  }

  private renderInventoryDock(sim: GameSimulation): void {
    const chestInv = sim.getOpenChestInventory();
    const open = this.showInventory || chestInv !== null;
    if (!open) {
      this.invDockEl.innerHTML = '';
      this.lastInvSig = '';
      return;
    }

    let sig = `${sim.player.selectedHotbarSlot}|${chestInv ? 'C' : 'N'}|`;
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const s = sim.player.inventory.getSlot(i);
      sig += `${s.id}:${s.count},`;
    }
    if (chestInv) {
      sig += '||';
      for (let i = 0; i < chestInv.slotCount; i++) {
        const s = chestInv.getSlot(i);
        sig += `${s.id}:${s.count},`;
      }
    }
    if (sig === this.lastInvSig) {
      return;
    }
    this.lastInvSig = sig;
    this.invDockEl.innerHTML = '';

    if (chestInv) {
      const chestPanel = document.createElement('div');
      chestPanel.className = 'panel';
      const header = document.createElement('div');
      header.className = 'panel-header';
      header.innerHTML = '<span>상자 (클릭→가방)</span>';
      const closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = 'X';
      closeBtn.addEventListener('click', () => {
        this.transport.requestCloseChest();
        this.lastInvSig = '';
        this.update(0, true);
      });
      header.appendChild(closeBtn);

      const grid = document.createElement('div');
      grid.className = 'grid-4';
      for (let i = 0; i < chestInv.slotCount; i++) {
        const stack = chestInv.getSlot(i);
        grid.appendChild(
          this.makeInvSlotButton(stack.id, stack.count, false, () => {
            if (!isStackEmpty(stack)) {
              this.transport.requestTransferToPlayer(i);
              this.forceRefresh();
            }
          }),
        );
      }
      chestPanel.append(header, grid);
      this.invDockEl.appendChild(chestPanel);
    }

    const invPanel = document.createElement('div');
    invPanel.className = 'panel';
    const header = document.createElement('div');
    header.className = 'panel-header';
    const label = document.createElement('span');
    label.textContent = chestInv ? '인벤토리 (클릭→상자)' : '인벤토리 (클릭→핫바 교체)';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'btn';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', () => {
      this.showInventory = false;
      this.transport.requestCloseChest();
      this.lastInvSig = '';
      this.update(0, true);
    });
    header.append(label, closeBtn);

    const grid = document.createElement('div');
    grid.className = 'grid-4';
    for (let i = 0; i < sim.player.inventory.slotCount; i++) {
      const stack = sim.player.inventory.getSlot(i);
      const isSelected = i === sim.player.selectedHotbarSlot;
      grid.appendChild(
        this.makeInvSlotButton(stack.id, stack.count, isSelected, () => {
          if (chestInv) {
            if (!isStackEmpty(stack)) {
              this.transport.requestTransferToChest(i);
            }
          } else if (i < HOTBAR_SLOT_COUNT) {
            this.transport.requestSelectHotbar(i);
          } else {
            this.transport.requestSwapSlots(i, sim.player.selectedHotbarSlot);
          }
          this.forceRefresh();
        }),
      );
    }
    invPanel.append(header, grid);
    this.invDockEl.appendChild(invPanel);
  }

  private makeInvSlotButton(
    id: number,
    count: number,
    selected: boolean,
    onClick: () => void,
  ): HTMLButtonElement {
    const def = getItemDefinition(id);
    const btn = document.createElement('button');
    btn.className = `slot-btn${selected ? ' selected' : ''}`;
    if (id !== 0 && count > 0) {
      const swatch = document.createElement('div');
      swatch.className = 'slot-swatch';
      swatch.style.background = def.color;
      swatch.style.width = '14px';
      swatch.style.height = '14px';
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
    const step = 3; // Each minimap pixel covers 3x3 world tiles (~204x204 view)
    const center = sim.player.currentTileCoord;

    ctx.fillStyle = '#0a1019';
    ctx.fillRect(0, 0, size, size);

    for (let py = 0; py < size; py++) {
      for (let px = 0; px < size; px++) {
        const wx = center.x + (px - half) * step;
        const wy = center.y + (py - half) * step;
        if (!sim.world.isInBounds({ x: wx, y: wy, layer: center.layer })) {
          continue;
        }
        const tile = sim.world.getTile({ x: wx, y: wy, layer: center.layer });
        ctx.fillStyle = BIOME_MINIMAP_COLORS[tile.biome];
        ctx.fillRect(px, py, 1, 1);
      }
    }

    if (sim.coreCoord) {
      const cx = half + (sim.coreCoord.x - center.x) / step;
      const cy = half + (sim.coreCoord.y - center.y) / step;
      ctx.fillStyle = '#38e8ff';
      ctx.fillRect(cx - 2, cy - 2, 4, 4);
    }

    // Player beacon
    ctx.fillStyle = '#ff9933';
    ctx.fillRect(half - 1.5, half - 1.5, 3, 3);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(half - 2, half - 2, 4, 4);
  }
}
