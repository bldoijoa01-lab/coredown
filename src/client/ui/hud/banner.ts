import { BOSS_HINTS } from '../../../core/simulation/bosses';
import { nextPrologueWave } from '../../../core/simulation/prologue';
import { isKeyboardMode } from '../../input/keyboardAim';
import { siteWords } from '../basePanel';
import { BALANCE, CORE_OUT, GamePhase, ItemId, type GameSimulation, timeLabel as timeLabelFor } from '../../../core';
import { getHudIconUrl } from '../pixelUiSprites';
import { deviceWording, tonightBoss, nightAttackText, escapeText } from './shared';
import { HudMap } from './map';

/** 화면 위 알림과 가운데 큰 알림. */
export abstract class HudBanner extends HudMap {
  protected renderThreatBanner(sim: GameSimulation): void {
    this.skyNoteNext = '';
    this.renderBanner(sim);
    const html = this.skyNoteNext;
    this.skyNote.hidden = !html;
    if (html === this.skyNoteHtml) return;
    this.skyNoteHtml = html;
    this.skyNote.innerHTML = html;
  }

  /** 기지 선정·발사처럼 눌러야 하거나 급한 것은 위 가운데에, 낮밤과 오늘 밤 예고는 시계 아래에 둔다. */
  protected renderBanner(sim: GameSimulation): void {
    this.bannerEl.hidden = sim.phase === GamePhase.Victory || sim.player.layer > 0 || (!sim.coreCoord && !!sim.lessonOf());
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
      const carrying = sim.hasShipBase && sim.player.inventory.countOf(ItemId.CoreKit) > 0;
      const site = carrying && sim.player.layer === 0 ? siteWords(sim.baseSite(sim.player)).join(' · ') : '';
      const sig = `base|${site}|${sim.guideFlags.has(CORE_OUT)}|${timeLabel}|${playerCount}|${sim.player.selectedHotbarIndex}|${sim.player.activeHotbarSet}|${isKeyboardMode() ? 1 : 0}`;
      if (sig === this.lastBannerSig) return;
      this.lastBannerSig = sig;
      this.bannerEl.className = 'panel threat-banner safe starter';
      const subText =
        sim.hasShipBase
          ? carrying ? `코어를 들고 빈 땅 클릭 · 기지 세우기<br>${site}` : sim.guideFlags.has(CORE_OUT) ? '동료가 코어를 들고 기지 자리를 찾는 중' : '추락한 함선을 우클릭 · 기지 자리 고르기'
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

  protected renderCenterBanner(sim: GameSimulation): void {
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
}
