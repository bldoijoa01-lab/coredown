import { levelTag } from '../assembleBench';
import { packStock } from '../../../core/items/materialLevel';
import { isTouchDevice } from '../../input/touchControls';
import {
  BALANCE,
  BUILD_FX,
  ItemId,
  ROCKET_STAGE_SPECS,
  getItemDefinition,
  type GameSimulation,
  TileObjectType,
  tileKey,
} from '../../../core';
import { getHudIconUrl, getItemIconUrl } from '../pixelUiSprites';
import { shownSlots } from './shared';
import { HudBagPanel } from './bagPanel';

/** 상자·코어·설비 창. */
export abstract class HudFacilities extends HudBagPanel {
  protected renderSideModal(sim: GameSimulation): void {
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
    if (coreOpen) sig += `|${sim.coreState?.level}|${sim.focusPicks.join()}|${sim.nights?.fortified}|${sim.hasUnlock('build', BUILD_FX.FORTIFY)}|${sim.player.inventory.countOf(ItemId.Wood)}|${sim.player.inventory.countOf(ItemId.Stone)}|${sim.practicing}|${sim.nights?.great}|${sim.nights?.greatVotes?.join()}|${sim.nights?.tier}|${sim.nights?.greatDue}|${sim.isNight()}|${sim.getConnectedPlayers().length}|${packStock(sim.stock).join()}`;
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
}
