import { GamePhase, type IGameTransport, type TileCoord } from '../../core';
import { HudRaidReport } from './hud/raidReport';

export {
  type HudVisualControls,
  type HudActions,
} from './hud/shared';

/**
 * 게임 중 화면(HUD). 한 번의 갱신 순서와 창 여닫기만 여기에 두고, 나머지는 `hud/`의 묶음이 차례로 물려받는다.
 */
export class Stage1Hud extends HudRaidReport {
  public setTransport(transport: IGameTransport): void {
    this.transport = transport;
    this.journal.reset();
    this.board.reset();
    this.renderedReportWave = null;
    this.hideRaidReport();
    this.forceRefresh();
  }

  public toggleMenu(): void {
    this.hideRaidReport();
    this.jobPanel.close();
    this.basePanel.close();
    this.focusPanel.close();
    this.skillPanel.close();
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
    this.basePanel.close();
    this.focusPanel.close();
    this.skillPanel.close();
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
    else if (this.skillPanel.isOpen) this.skillPanel.close();
    else if (this.jobPanel.isOpen) this.jobPanel.close();
    else if (this.basePanel.isOpen) this.basePanel.close();
    else if (this.focusPanel.isOpen) this.focusPanel.close();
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
    return this.dawnPanel.isOpen || this.jobPanel.isOpen || this.basePanel.isOpen || this.focusPanel.isOpen || this.skillPanel.isOpen || this.showMenu || this.showFullMap || this.advancements.isOpen || this.handbook.isOpen || this.hasOpenFacility();
  }

  public toggleAdvancements(): void {
    if (this.advancements.isOpen) { this.advancements.close(); return; }
    this.closePanels();
    this.advancements.open();
    this.update(0, true);
  }

  protected pickHotbar(slot: number): void {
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
    this.basePanel.close();
    this.focusPanel.close();
    this.skillPanel.close();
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

  public update(dt: number, force = false, signalTarget?: TileCoord, aim?: TileCoord): void {
    this.advancements.tick(dt);
    this.updateBossBar(this.transport.getSimulation());
    const live = this.transport.getSimulation();
    this.cabinTalk.update(dt, live, this.hasBlockingPanel() || !!document.querySelector('.intro-cut:not(.out)'));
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
    // 만들기 시작하면 창을 닫아 만드는 모습을 보여 준다. 다시 열어 이어서 맡길 수는 있다.
    if (this.making.update(sim, this.hasBlockingPanel()) && this.showMenu) this.closePanels();
    this.renderStatus(sim);
    this.renderThreatBanner(sim);
    this.renderSignalInspector(sim, signalTarget);
    this.renderRaidReport(sim);
    this.dawnPanel.update(sim, sim.phase !== GamePhase.ActiveDefense || sim.player.layer > 0 || !this.reportPanel.hidden || (this.hasBlockingPanel() && !this.dawnPanel.isOpen) ||
      sim.enemies.some((e) => !e.isNestGuard && !e.nightRoamer));
    this.skillPanel.update(sim);
    this.basePanel.update(sim);
    this.focusPanel.update(sim);
    // 협동에서는 등급이 오른 소식이 조금 늦게 온다.
    if (this.askFocus && (sim.coreState?.level ?? 1) >= this.askFocus) { this.askFocus = 0; if (sim.focusLeft) this.focusPanel.open(sim, sim.focusPicks.length); }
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
}
