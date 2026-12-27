import { SKILLS, SKILL_IDS, TileObjectType, getObjectDefinition, type GameSimulation, type SkillId } from '../../core';
import { shadeSkill, skillWaits } from '../ui/skillBar';
import type { BrowserInput } from './browserInput';

const LANDMARKS = new Set([TileObjectType.ShipWreck, TileObjectType.SurveyedWreck, TileObjectType.RestoredWreck,
  TileObjectType.AncientTerminal, TileObjectType.SurveyedTerminal, TileObjectType.CargoCrate, TileObjectType.WreckHull,
  TileObjectType.GrowTray, TileObjectType.CookTable, TileObjectType.HeartyPot, TileObjectType.AutoMiner, TileObjectType.Gatherer, TileObjectType.ElevatorBroken, TileObjectType.DeepShaft, TileObjectType.Elevator, TileObjectType.CabinLocker, TileObjectType.CabinThing]);

export const isInteractable = (object: TileObjectType): boolean =>
  object !== TileObjectType.None && (LANDMARKS.has(object) || getObjectDefinition(object).isPlayerBuilt);

/** 상호작용 버튼은 가리키는 곳이 없으므로, 손이 닿는 가장 가까운 설비나 지점을 고른다. */
export function nearestInteractable(sim: GameSimulation): { x: number; y: number } | null {
  const beast = sim.weakBeastNear();
  if (beast) return { x: beast.x, y: beast.y };
  const p = sim.player;
  const reach = Math.ceil(p.reach);
  let best: { x: number; y: number } | null = null;
  let bestDistance = p.reach * p.reach;
  for (const e of p.layer === 0 ? [...sim.dayEvents, ...sim.siteMarks] : []) {
    const distance = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (distance <= Math.min(bestDistance, 9)) { best = { x: e.x, y: e.y }; bestDistance = distance; }
  }
  for (let y = Math.floor(p.y) - reach; y <= Math.floor(p.y) + reach; y++) {
    for (let x = Math.floor(p.x) - reach; x <= Math.floor(p.x) + reach; x++) {
      if (!sim.world.isInBounds({ x, y, layer: p.layer })) continue;
      const object = sim.world.getTile({ x, y, layer: p.layer }).object;
      const tile = sim.world.getTile({ x, y, layer: p.layer });
      // 채집을 익히기 전에는 잠긴 장비함보다 곁의 화단을 고른다.
      if (object === TileObjectType.CabinLocker && sim.lessonOf() === 'gather') continue;
      if (!isInteractable(object) && !(tile.objectHp < tile.objectMaxHp && getObjectDefinition(object).isPlayerBuilt)) continue;
      const distance = (x + .5 - p.x) ** 2 + (y + .5 - p.y) ** 2;
      if (distance <= bestDistance) { best = { x: x + .5, y: y + .5 }; bestDistance = distance; }
    }
  }
  return best;
}

export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}

/** 버튼 이름 끝의 단축키 표시. 폰·태블릿에서는 뗀다. */
export const stripKey = (text: string): string => text.replace(/\s+(?:·\s*)?(?:\((?:[A-Z]|Esc|Space|Enter)\)|(?:[A-Z]|Esc))$/, '');
export const keyLabel = (text: string): string => (isTouchDevice() ? stripKey(text) : text);

/** 키보드 기준 안내를 터치 조작에 맞게 바꾼다. */
export function touchWording(text: string): string {
  return text
    .replaceAll('WASD로 움직여', '왼쪽 조이스틱으로 움직여')
    .replaceAll('마우스로 꾹', '손가락으로 꾹')
    .replaceAll('Shift+클릭으로 가방에 담아', '터치해서 집고 가방 칸에 놓아')
    .replaceAll('우클릭하면', '상호작용하면')
    .replaceAll('우클릭해', '상호작용해')
    .replaceAll('우클릭 길게', '상호작용 버튼 길게')
    .replaceAll('우클릭 ·', '상호작용 ·')
    .replaceAll('우클릭', '상호작용 버튼')
    .replaceAll('클릭', '터치')
    .replaceAll('C를 눌러', '가방을 열어')
    .replace(/(^|\s)[XZTYU] 키\. /g, '$1').replaceAll('(X 키)', '').replaceAll('(Z 키)', '')
    .replaceAll('X 키', '화면 버튼').replaceAll('Z 키', '화면 버튼');
}

/** 마우스 안내를 F·G 키로 바꾼다. 상자 화면의 Shift+클릭은 터치패드로 하므로 그대로 둔다. */
export function keyboardWording(text: string): string {
  return text
    .replaceAll('마우스로 꾹 눌러', 'F를 꾹 눌러')
    .replaceAll('함선을 우클릭 ·', '함선 앞에서 G ·')
    .replaceAll('우클릭을', 'G를')
    .replaceAll('우클릭으로', 'G로')
    .replaceAll('좌클릭을', 'F를')
    .replaceAll('좌클릭으로', 'F로')
    .replaceAll('가리키고 우클릭', '마주 보고 G')
    .replaceAll('가리키고 G를', '마주 보고 G를')
    .replaceAll('우클릭 길게', 'G 길게')
    .replaceAll('우클릭하면', 'G를 누르면')
    .replaceAll('우클릭해서', 'G를 눌러서')
    .replaceAll('우클릭해', 'G를 눌러')
    .replaceAll('우클릭', 'G')
    .replaceAll('좌클릭', 'F')
    .replaceAll('향해 클릭해서 찔러', '보고 F를 눌러 찔러')
    .replaceAll('땅에 클릭해', '땅을 보고 F를 눌러')
    .replaceAll('땅을 클릭', '땅을 보고 F를 눌러');
}

/** 폰·태블릿용 이동 조이스틱과 상호작용·구르기 버튼. */
export class TouchControls {
  private readonly root = document.createElement('div');
  private readonly knob = document.createElement('span');
  private stickPointer: number | null = null;
  private ride!: HTMLButtonElement;
  private readonly skills = new Map<SkillId, HTMLButtonElement>();

  constructor(parent: HTMLElement, private readonly input: BrowserInput) {
    this.root.className = 'touch-controls';
    this.root.hidden = true;
    const stick = document.createElement('div');
    stick.className = 'touch-stick';
    stick.setAttribute('aria-label', '이동 조이스틱');
    stick.append(this.knob);
    const move = (event: PointerEvent): void => {
      if (event.pointerId !== this.stickPointer) return;
      const box = stick.getBoundingClientRect();
      const radius = box.width / 2;
      let x = (event.clientX - box.left - radius) / radius;
      let y = (event.clientY - box.top - radius) / radius;
      const length = Math.hypot(x, y);
      if (length > 1) { x /= length; y /= length; }
      this.knob.style.transform = `translate(${x * radius * .55}px, ${y * radius * .55}px)`;
      this.input.setTouchMove(length < .18 ? 0 : x, length < .18 ? 0 : y);
    };
    stick.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      this.stickPointer = event.pointerId;
      stick.setPointerCapture(event.pointerId);
      move(event);
    });
    stick.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      stick.addEventListener(type, (event) => { if (event.pointerId === this.stickPointer) this.release(); });
    }
    const interact = this.button('상호작용', 'touch-interact');
    interact.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      interact.setPointerCapture(event.pointerId);
      this.input.setTouchInteract(true);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      interact.addEventListener(type, () => this.input.setTouchInteract(false));
    }
    const dash = this.button('구르기', 'touch-dash');
    dash.addEventListener('pointerdown', (event) => { event.preventDefault(); this.input.pressTouchDash(); });
    for (const id of SKILL_IDS) {
      const skill = this.button(SKILLS[id].name, `touch-skill touch-${id}`);
      skill.hidden = true;
      skill.addEventListener('pointerdown', (event) => { event.preventDefault(); this.input.pressTouchSkill(id); });
      this.skills.set(id, skill);
    }
    this.ride = this.button('타기', 'touch-ride');
    this.ride.hidden = true;
    this.ride.addEventListener('pointerdown', (event) => { event.preventDefault(); this.input.pressTouchRide(); });
    const here = this.button('여기', 'touch-ping');
    here.addEventListener('pointerdown', (event) => { event.preventDefault(); this.input.pressTouchPing(false); });
    const help = this.button('도와줘', 'touch-help');
    help.addEventListener('pointerdown', (event) => { event.preventDefault(); this.input.pressTouchPing(true); });
    this.root.append(stick, interact, dash, ...this.skills.values(), this.ride, here, help);
    this.root.addEventListener('contextmenu', (event) => event.preventDefault());
    parent.append(this.root);
  }

  public setEnabled(enabled: boolean): void {
    if (this.root.hidden === !enabled) return;
    this.root.hidden = !enabled;
    if (!enabled) { this.release(); this.input.setTouchInteract(false); }
  }

  /** 열린 기술만 보이고 남은 시간만큼 어둡다. */
  public updateSkills(sim: GameSimulation): void {
    const open = skillWaits(sim), riding = sim.player.riding, ride = riding ? '내리기' : '타기';
    this.ride.hidden = !riding && !sim.canRide();
    if (this.ride.textContent !== ride) this.ride.textContent = ride;
    for (const [id, button] of this.skills) {
      const now = open.find((s) => s.id === id);
      button.hidden = !now;
      if (now) shadeSkill(button, id, now.wait);
    }
  }

  private release(): void {
    this.stickPointer = null;
    this.knob.style.transform = '';
    this.input.setTouchMove(0, 0);
  }

  private button(text: string, className: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.textContent = text;
    return button;
  }
}
