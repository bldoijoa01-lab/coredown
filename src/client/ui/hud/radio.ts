import { isTouchDevice } from '../../input/touchControls';
import { isKeyboardMode } from '../../input/keyboardAim';
import { TIP_MATERIALS } from '../materialHints';
import { RADIO_CALLER, hasStarterGear, growthTask, starterTask, partyTask, lessonTask, NIGHT_WORDS, type StarterTask } from '../starterTask';
import { firstNightAct, openedByCore, openedByEra, ItemId, type GameSimulation, ADVANCEMENTS, advancementFlag } from '../../../core';
import { deviceWording, RADIO_INCOMING_SEC, RADIO_TUCK_SEC, RADIO_CHARS_PER_SEC } from './shared';
import { HudState } from './state';

/** 도담의 교신과 처음 만날 때의 팁. */
export abstract class HudRadio extends HudState {
  // 뒤 묶음이 채우는 것
  public abstract hasOpenFacility(): boolean;
  public abstract hasBlockingPanel(): boolean;

  protected renderStarterCard(sim: GameSimulation): void {
    const key = `coredown-geared-${sim.world.seed}`;
    if (this.gearedSeed !== sim.world.seed) {
      this.gearedSeed = sim.world.seed;
      this.walkStart = null;
      this.walked = false;
      this.radioHeard.clear();
      this.radioText = '';
      this.radioTask = null;
      this.starterSig = '';
      try { this.geared = localStorage.getItem(key) === '1'; } catch { this.geared = false; }
    }
    if (!this.geared && hasStarterGear((id) => sim.player.inventory.countOf(id))) {
      this.geared = true;
      try { localStorage.setItem(key, '1'); } catch { /* 저장 공간이 없으면 이번 접속에만 기억한다. */ }
    }
    // 다른 층으로 옮겨진 것은 걸은 것이 아니다.
    if (this.walkStart?.layer !== sim.player.layer) this.walkStart = null;
    this.walkStart ??= { layer: sim.player.layer, x: sim.player.x, y: sim.player.y };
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
    const word = (title: string, how: string): StarterTask => ({ step: 0, total: 0, title, how, materials: [], craft: false });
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
    const step = sim.inCabin() && sim.jobOf() ? null : sim.lessonOf(), night = sim.isNight() && sim.player.layer <= 0;
    const mates = sim.waitingForParty();
    const lesson = mates ? partyTask(mates.ready, mates.total) : step && !(step === 'job' && !sim.inCabin() && (night || this.jobPanel.wasAsked)) ? lessonTask({ step, night, training: sim.player.layer > 0, base: !!sim.coreCoord, progress: sim.lessonProgress(), moved: this.walked, crates: sim.player.layer > 0 ? 0 : sim.cargoCratesLeft, count: (id) => sim.teamCount(id) }) : null;
    const act = firstNightAct(sim), hush = act && NIGHT_WORDS[act];
    const task = lesson ?? alarm ?? (hush ? word(...hush) : null) ?? early ?? handover;
    this.radioLater = !early && !lesson;
    this.radioStory = !!lesson || !!hush;
    this.starterCard.hidden = !task || this.jobPanel.isOpen || this.skillPanel.isOpen || this.dawnPanel.isOpen || this.showMenu || this.showFullMap || this.hasOpenFacility();
    const now = performance.now(), kind = !task ? '' : lesson ? 'lesson' : task === early ? 'early' : '', was = this.radioTask, cabin = sim.inCabin();
    if (now < this.radioDoneUntil) return;
    // 도담이 아직 말하는 중인지. 소리를 끈 사람에게는 읽을 틈을 준다.
    const talking = this.radioElapsed > 0 && this.radioElapsed < Infinity && (now < this.radioUntil || this.actions.voiceOf?.() === 'dodam');
    // 할 일을 끝냈다: 하던 말을 부드럽게 접고 체크 표시를 잠깐 보인 뒤 다음 말로 잇는다.
    if (task && was && kind && was.kind === kind && was.title !== task.title && task.step >= was.step && !cabin && !(kind === 'early' && night) && !this.starterCard.hidden) {
      const cut = talking || !!this.actions.voiceOf?.();
      this.radioQuick = cut ? task.quick ?? '' : '';
      if (cut) this.actions.onRadioCut?.();
      this.radioTask = { kind, title: task.title, step: task.step };
      const title = this.starterCard.querySelector('.radio-now');
      if (title) title.textContent = `✓ ${was.title}`;
      this.starterCard.classList.add('cleared');
      this.radioDoneUntil = now + 1100; this.radioText = ''; this.starterSig = '';
      return;
    }
    // 같은 할 일 안에서 말만 달라졌으면 하던 말을 마저 한다. 할 일의 이름과 재료는 바로 바뀐다.
    const hold = !!task && talking && kind === 'lesson' && was?.kind === kind && task.how !== this.radioHow && !!this.radioText && (cabin || was.title === task.title);
    const sig = JSON.stringify([task, step, isKeyboardMode(), hold]);
    if (sig === this.starterSig) return;
    this.starterSig = sig;
    if (!task) return;
    this.starterCard.classList.remove('cleared');
    this.radioTask = { kind, title: task.title, step: task.step };
    const make = (tag: string, text: string, className = ''): HTMLElement => {
      const el = document.createElement(tag); el.textContent = text; el.className = className; return el;
    };
    const materials = task.materials.map((m) => make('li', `${m.have >= m.need ? '✓' : '·'} ${m.name} ${m.have}/${m.need}`, m.have >= m.need ? 'done' : ''));
    const list = make('ul', '');
    list.append(...materials);
    if (!hold && task.how !== this.radioHow) {
      if (talking) this.actions.onRadioCut?.();
      if (this.radioQuick && this.radioQuick !== task.quick) this.radioQuick = '';
    }
    const how = hold ? this.radioText : `${this.radioQuick ? `${this.radioQuick} ` : ''}${deviceWording(task.how)}`;
    if (how !== this.radioText) {
      this.radioText = how; this.radioHow = task.how;
      if (this.radioHeard.has(task.how)) this.radioElapsed = Infinity;
      else { this.radioHeard.add(task.how); this.radioElapsed = 0; this.radioIdle = 0; this.starterCard.classList.remove('tucked'); }
    }
    const head = make('div', '', 'radio-head');
    const face = make('span', '', 'radio-face'); face.setAttribute('aria-hidden', 'true');
    const who = make('small', '', 'radio-caller');
    who.append(make('b', RADIO_CALLER), make('span', lesson ? (sim.player.layer > 0 ? '교신 중' : `배우기 ${task.step}/${task.total}`) : task.total ? `교신 ${task.step}/${task.total}` : '교신 · 눌러서 접기·펴기'));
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
  protected updateTips(sim: GameSimulation, dt: number): void {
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

  /** 장면이 끝난 뒤 지금 할 말을 처음부터 다시 한다. */
  public replayRadio(): void { this.radioHeard.clear(); this.radioText = ''; this.radioTask = null; this.radioDoneUntil = 0; this.starterSig = ''; }

  protected tickRadio(dt: number): void {
    if (this.starterCard.hidden || !this.radioText || performance.now() < this.radioDoneUntil || document.querySelector('.intro-cut:not(.out)')) return;
    if (this.radioElapsed >= RADIO_INCOMING_SEC + this.radioText.length / RADIO_CHARS_PER_SEC) {
      // 긴 목표는 잠시 뒤 접어 화면을 비워 둔다.
      if (this.radioLater && this.radioIdle < RADIO_TUCK_SEC && (this.radioIdle += dt) >= RADIO_TUCK_SEC) this.starterCard.classList.add('tucked');
      return;
    }
    const waiting = this.radioElapsed === 0 && !!this.actions.isStoryTelling?.();
    this.starterCard.classList.toggle('waiting', waiting);
    if (waiting) return;
    if (this.radioElapsed === 0) { this.actions.onRadio?.(); if (this.radioQuick) this.actions.onRadioLine?.(this.radioQuick, this.radioStory); this.actions.onRadioLine?.(this.radioHow, this.radioStory); this.radioUntil = performance.now() + Math.min(7000, this.radioText.length * 70); }
    const before = this.typedCount();
    this.radioElapsed += dt;
    const after = this.typedCount();
    // 모든 글자를 읽으면 너무 빨라 두 글자마다 한 음절만 낸다.
    if (after > before && Math.floor(after / 2) > Math.floor(before / 2)) this.actions.onRadioChar?.(this.radioText[after - 1] ?? '');
    this.paintRadio();
  }

  protected typedCount(): number {
    return Math.min(this.radioText.length, Math.max(0, Math.floor((this.radioElapsed - RADIO_INCOMING_SEC) * RADIO_CHARS_PER_SEC)));
  }

  protected paintRadio(): void {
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
}
