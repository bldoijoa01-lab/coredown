import { gatherHexes, setGatherProgress } from '../gatherHex';
import { isTouchDevice, keyboardWording } from '../../input/touchControls';
import { isKeyboardMode } from '../../input/keyboardAim';
import { interactPrompt } from '../interactPrompt';
import { keyGuide } from '../keyGuide';
import {
  GamePhase,
  CABIN,
  cabinThingAt,
  dodamPhase,
  ItemId,
  getItemDefinition,
  getObjectDefinition,
  type GameSimulation,
  type TileCoord,
  tileEquals,
  TileObjectType,
} from '../../../core';
import { getItemIconUrl } from '../pixelUiSprites';
import { formatSignalRadius, SIGNAL_CHANNELS } from '../signalPresentation';
import { deviceWording } from './shared';
import { HudFacilities } from './facilities';

/** 물건 위 말풍선, 채집 창, 키 안내. */
export abstract class HudPrompts extends HudFacilities {
  protected renderSignalInspector(sim: GameSimulation, target?: TileCoord): void {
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
  protected renderGather(sim: GameSimulation): void {
    const gather = this.hasBlockingPanel() ? null : sim.player.gather;
    const info = gather && sim.gatherInfo(gather);
    this.gatherEl.hidden = !info;
    if (!gather || !info) { this.gatherSig = ''; return; }
    const body = gather.tile ? null : sim.carcasses.find((c) => c.id === gather.carcass);
    this.gatherAt = gather.tile ? { x: gather.tile.x + 0.5, y: gather.tile.y + 0.5 } : body ? { x: body.x, y: body.y } : { x: gather.x, y: gather.y };
    const side = this.gatherAt.x < gather.x - 0.2 ? -1 : 1;
    const raw = sim.gatherLevel(gather), tools = new Map(info.items.map((y) => [y.id, { lock: sim.gatherLock(y), lv: sim.gatheredLevel(sim.player, y, raw) }]));
    const sig = JSON.stringify([info, side, gather.pick, gather.queue, gather.got, gather.base, raw, [...tools]]);
    if (sig !== this.gatherSig) {
      this.gatherSig = sig;
      // 같은 창에서 고르기만 바뀌면 칸이 다시 튀어나오지 않는다.
      this.gatherEl.classList.toggle('settled', gather.pick !== null || Object.keys(gather.got).length > 0);
      this.gatherEl.replaceChildren(...gatherHexes(`${info.title} · Lv${raw}`, info.items, gather, side, raw, tools, (id, how) => this.transport.requestPickGather(id, how)));
    }
    setGatherProgress(this.gatherEl, gather.pick === null ? null : (1 - gather.left / gather.total) * 100);
  }

  /** 구조선에서 말풍선이 떠 있는지. */
  public get isCabinTalking(): boolean { return this.cabinTalk.isOpen; }
  /** 직업을 고르는 동안 화면이 다가가 비출 곳. */
  public jobView(sim: GameSimulation): { x: number; y: number } | null { return this.jobPanel.view(sim) ?? this.basePanel.view(sim) ?? this.focusPanel.view(sim); }

  /** 구조선에서 누른 것을 연다: 장비함이면 직업 창, 사람이나 물건이면 말풍선. 머리나 바로 앞을 눌러도 그것을 고른다. 사람이거나 건네받을 것이 있으면 그 자리를 돌려준다. */
  public pressCabin(sim: GameSimulation, x: number, y: number): { x: number; y: number } | null {
    const { layer } = sim.player;
    for (const dy of [0, 1, -1]) {
      const at = { x: Math.floor(x), y: Math.floor(y) + dy, layer }, job = sim.lockerAt(at.x, at.y, layer), thing = cabinThingAt(at.x, at.y);
      if ((job === null && !thing) || !sim.isWithinReach(at)) continue;
      if (job !== null && sim.lessonOf() === 'talk') { this.cabinTalk.open(sim, { id: `locker${job}`, name: '잠긴 장비함', act: '', x: at.x, dy: at.y - CABIN.y }); return null; }
      if (job !== null) { this.cabinTalk.close(); if (!sim.jobOf()) this.jobPanel.open(sim, job); return null; }
      this.cabinTalk.open(sim, thing!);
      return thing!.gift || thing!.person ? { x: at.x + 0.5, y: at.y + 0.5 } : null;
    }
    if (this.cabinTalk.isOpen) this.cabinTalk.next();
    return null;
  }

  /** 아직 켜지 않은 함선을 눌렀으면 기지 자리를 묻는다. */
  public pressShip(sim: GameSimulation, x: number, y: number): boolean {
    if (!sim.hasShipBase || sim.coreCoord || sim.player.layer !== 0 || this.hasBlockingPanel()) return false;
    const at = sim.getAimedTile(x, y), { object } = sim.world.getTile(at);
    if ((object !== TileObjectType.ShipWreck && object !== TileObjectType.WreckHull) || !sim.isWithinReach(at)) return false;
    this.basePanel.open(sim);
    return true;
  }

  /** 도담을 눌렀으면 말을 건다. 규칙(따라오기)은 그대로 이어진다. */
  public pressDodam(sim: GameSimulation, x: number, y: number): void {
    const d = sim.nights?.dodam, body = d?.body;
    if (!d || !body || sim.player.layer !== 0 || this.hasBlockingPanel()) return;
    if (Math.hypot(body.x - x, body.y - y) >= 0.9 || Math.hypot(body.x - sim.player.x, body.y - sim.player.y) > 2.5) return;
    this.cabinTalk.open(sim, { id: this.cabinTalk.isOpen ? this.dodamTalk : (this.dodamTalk = `dodam-${dodamPhase(d)}`), name: '도담', act: '말 걸기', x: body.x - 0.5, dy: body.y - 0.5 - CABIN.y });
  }
  private dodamTalk = '';

  protected renderPrompt(sim: GameSimulation): void {
    this.prompt = this.hasBlockingPanel() || this.cabinTalk.isOpen || !this.buildingPanel.element.hidden || sim.player.gather || sim.making() ? null : interactPrompt(sim, this.lastAim);
    // 만드는 중인 제작소에는 과정 말풍선이 대신 뜬다.
    const under = this.prompt && sim.world.anchorOf({ x: Math.floor(this.prompt.x), y: Math.floor(this.prompt.y), layer: sim.player.layer });
    if (under && sim.workJobs().some((job) => tileEquals(job.at, under))) this.prompt = null;
    const prompt = this.prompt;
    if (!prompt) return;
    const key = !isTouchDevice() ? deviceWording(prompt.key)
      : prompt.key.startsWith('우클릭') ? prompt.key.replace('우클릭', '상호작용') : prompt.key.startsWith('좌클릭') ? '큰 버튼' : prompt.key ? '가방' : '';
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
    this.cabinTalk.place(this.hasBlockingPanel() ? null : project);
    const show = !!project && !!this.prompt && !this.hasBlockingPanel();
    this.promptEl.hidden = !show;
    if (!show) return;
    const at = project!(this.prompt!.x, this.prompt!.y);
    this.promptEl.style.left = `${Math.round(at.x)}px`;
    // 낮은 화면에서도 말풍선 윗부분이 화면 밖으로 나가지 않게 한다.
    const top = at.y - 8;
    this.promptEl.style.top = `${Math.round(top < 140 ? Math.max(top, this.promptEl.offsetHeight + 6) : top)}px`;
  }

  protected renderKeyGuide(sim: GameSimulation): void {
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
}
