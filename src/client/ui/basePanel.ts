/** 추락한 함선을 눌렀을 때: 여기에 기지를 켤지, 코어를 들고 가 자리를 고를지 정한다. 직업 창과 같은 모양이라 화면을 덮지 않는다. */
import { BIOME_NAMES, type GameSimulation, type SiteView } from '../../core';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] =>
  Object.assign(document.createElement(tag), { className, textContent: text });
const lots = (name: string, n: number, some: number, many: number): string => `${name} ${n >= many ? '많음' : n >= some ? '조금' : '적음'}`;

/** 자리의 형편을 짧은 말로. */
export function siteWords(s: SiteView): string[] {
  return [BIOME_NAMES[s.biome], lots('나무', s.trees, 8, 30), lots('바위', s.rocks, 8, 30),
    s.crystal === null ? '크리스탈 없음' : `크리스탈 ${s.crystal}칸`, s.iron === null ? '철 없음' : `철 ${s.iron}칸`];
}

export class BasePanel {
  private readonly root = document.createElement('section');

  constructor(parent: HTMLElement, private readonly on: { choose(choice: 'here' | 'carry'): void; beforeOpen(): void }) {
    this.root.className = 'job-panel base-pick';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', '기지 자리 고르기');
    parent.append(this.root);
  }

  public get isOpen(): boolean { return !this.root.hidden; }
  public close(): void { this.root.hidden = true; }
  /** 동료가 먼저 세웠거나 함선에서 멀어지면 닫는다. */
  public update(sim: GameSimulation): void {
    if (this.isOpen && (!sim.hasShipBase || sim.coreCoord || !sim.player.isAlive || sim.player.layer !== 0)) this.close();
  }
  public view(sim: GameSimulation): { x: number; y: number } | null {
    const [x, y] = sim.world.generator.scoutRoute.wreck;
    return this.isOpen ? { x: x + 0.5, y: y + 2 } : null;
  }

  public open(sim: GameSimulation): void {
    this.on.beforeOpen();
    const [x, y] = sim.world.generator.scoutRoute.wreck, box = el('div', 'job-pick'), top = el('header'), list = el('div', 'job-list two'), foot = el('footer');
    top.append(el('h2', '', '어디에 기지를 세울까요?'), el('p', '', '기지는 한 번 세우면 옮길 수 없어요. 세우기 전까지는 해가 지지 않아요.'));
    const card = (choice: 'here' | 'carry', icon: string, name: string, words: string): void => {
      const b = el('button', 'job-card');
      b.type = 'button';
      b.append(el('i', '', icon), el('strong', '', name), el('small', '', words));
      b.onclick = () => { this.close(); this.on.choose(choice); };
      list.append(b);
    };
    card('here', '🛬', '여기에 세우기', siteWords(sim.baseSite({ x, y })).join(' · '));
    card('carry', '🧭', '코어 들고 가기', '걸어 다니며 빈 땅을 직접 골라요');
    const later = el('button', '', '나중에');
    later.type = 'button';
    later.onclick = () => this.close();
    foot.append(later);
    box.append(top, list, foot);
    this.root.replaceChildren(box);
    this.root.hidden = false;
  }
}
