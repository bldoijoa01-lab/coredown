import { CLIMATE, CLIMATES } from '../../../core/simulation/climate';
import { BOSS_NAMES } from '../../../core/simulation/bosses';
import { BUFF_NAMES } from '../../../core/simulation/farming';
import { SATIETY } from '../../../core/simulation/farming';
import { keyLabel } from '../../input/touchControls';
import { REWARDS, rewardUse } from '../materialHints';
import { PLAYER_LEVEL, levelXpFor } from '../../../core';
import {
  BIOME_NAMES,
  floorName,
  wardenName,
  ItemId,
  getItemDefinition,
  type GameSimulation,
  WEATHER_LABELS,
  WEATHER_NOTICES,
  timeLabel as timeLabelFor,
} from '../../../core';
import { getHudIconUrl, getItemIconUrl } from '../pixelUiSprites';
import { play } from '../play';
import { deviceWording, TEAM_ROWS } from './shared';
import { HudSettings } from './settings';

/** 체력·재료 획득 같은 왼쪽 위 상태와 보스 체력바. */
export abstract class HudStatus extends HudSettings {
  /** 귀한 재료나 칩이 늘면 무엇에 쓰는지 바로 알려 준다. */
  protected announceRewards(sim: GameSimulation): void {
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
  protected updateBossBar(sim: GameSimulation): void {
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

  protected renderStatus(sim: GameSimulation): void {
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
      ? `${vc.getQualityLabel()}|${vc.isPowerOverlayEnabled() ? 1 : 0}${vc.isBuildOverlayEnabled() ? 1 : 0}${vc.isOxygenOverlayEnabled() ? 1 : 0}|${vc.isSfxEnabled ? (vc.isSfxEnabled() ? 1 : 0) : '-'}${vc.isBgmEnabled ? (vc.isBgmEnabled() ? 1 : 0) : '-'}${vc.isVoiceEnabled?.() ? 1 : 0}`
      : '';

    const pw = sim.getCorePowerStats();
    const powerSig = pw
      ? `${Math.round(pw.supplyWatts)}/${Math.round(pw.demandWatts)}/${Math.round(pw.storedWs / 60)}/${Math.round(pw.satisfaction * 100)}`
      : '-';
    this.bagButton.classList.toggle('btn-active', this.showMenu);
    // 찍을 수 있는 스탯 칸이 있으면 가방 버튼에 점을 띄운다.
    if (performance.now() > this.treeCheckAt) {
      this.treeCheckAt = performance.now() + 1000;
      this.bagButton.classList.toggle('has-points', sim.skillReady() || sim.abilityPoints() > 0);
    }
    // 시각과 날씨는 옆의 시계가 보여 준다. 미니맵 글자는 시작 이야기에서만 쓴다.
    const sky = sim.player.layer > 0 ? '구조선' : '';
    this.skyClock.el.hidden = sim.player.layer > 0;
    this.skyClock.update(sim.timeOfDay, sim.day, timeLabelFor(sim.timeOfDay), WEATHER_LABELS[sim.weather]);
    if (this.skyCaption.textContent !== sky) this.skyCaption.textContent = sky;
    // 새로 연 월드의 첫 날씨는 맑음이 아닐 때만 알린다.
    const known = this.lastWeather?.sim === sim ? this.lastWeather.weather : 'clear';
    if (known !== sim.weather) this.showToast(`함선 AI · ${WEATHER_NOTICES[sim.weather]}`, 4);
    this.lastWeather = { sim, weather: sim.weather };
    const caption = keyLabel(`${floorName(sim.player.layer) ?? (sim.player.layer > 0 ? '대기권 위' : BIOME_NAMES[tile.biome])}${sim.player.layer > 0 ? '' : ` Lv${sim.levelAt(sim.player.x, sim.player.y, sim.player.layer)}`} · M`);
    if (this.mapCaption.textContent !== caption) this.mapCaption.textContent = caption;
    this.renderSettings(sim, visualSig);
    this.buildingPanel.update(sim);
    const level = sim.playerLevel(), levelPct = level >= PLAYER_LEVEL.TOP ? 100 : Math.floor(100 * (sim.levelXp() - levelXpFor(level)) / (levelXpFor(level + 1) - levelXpFor(level)));
    const ammo = sim.player.layer === 0 && sim.turrets.size ? `탄약고 ${sim.ammoRemaining}발${sim.nights?.ammoReserve ? ` · 예비 ${sim.nights.ammoReserve}발` : ''}` : '';
    const sig = `${level}/${levelPct}|${powerSig}|${showO2 ? `${o2}/${maxO2}/${hasTank ? 1 : 0}` : 'o2ok'}|${hp}/${maxHp}|${dashPct}|${teamSig}|${Math.round(sim.player.satiety)}|${sim.player.eatTimer > 0 ? 1 : 0}|${sim.player.foodBuff ? Math.ceil(sim.player.foodBuffTimer / 60) : 0}|${sim.player.climate ?? ''}${Math.ceil(sim.player.exposure)}|${ammo}`;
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
    if (ammo) this.statusEl.append(Object.assign(document.createElement('div'), { className: 'status-row', textContent: ammo }));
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

  protected renderTravel(sim: GameSimulation, panel: HTMLElement): void {
    if (!sim.outposts.length || !sim.coreCoord) return;
    const label = this.createEl('div', 'core-title');
    label.textContent = '전초기지로 순간이동';
    panel.appendChild(label);
    sim.outposts.forEach((o, i) => {
      const button = this.createEl('button', 'core-go') as HTMLButtonElement;
      button.type = 'button';
      const far = Math.round(Math.hypot(o.x - sim.coreCoord!.x, o.y - sim.coreCoord!.y));
      const hit = sim.nights?.raidOn?.includes(`${o.x},${o.y},0`);
      button.textContent = `${sim.outpostRegion(o)?.name ?? ''} · ${far}칸${hit ? ' · 오늘 밤 노려짐!' : ''}`;
      button.onclick = () => this.transport.requestTravelOutpost(i);
      panel.appendChild(button);
    });
  }
}
