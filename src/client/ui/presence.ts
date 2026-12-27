import { type ChatEvent, type GameSimulation } from '../../core';

const SETTLE_MS = 1500;
/** 이름을 보여 줄 사람 수. 넘으면 '외 N명'. */
const SHOWN = 8;

/** 협동 접속자 목록과, 누가 들어오고 나갈 때의 채팅 알림. 미러된 접속 상태만 보므로 서버 방·WebRTC가 같다. */
export class Presence {
  private readonly panel = document.createElement('section');
  private sim: GameSimulation | null = null;
  private online = new Map<string, { name: string; color: string }>();
  private settleAt = 0;
  private settled = false;
  private sig = '';

  constructor(private readonly announce: (message: ChatEvent) => void) {
    this.panel.className = 'panel presence';
    this.panel.setAttribute('aria-label', '접속 중인 사람');
    this.panel.hidden = true;
  }

  public attach(parent: Element): void { parent.append(this.panel); }

  public update(sim: GameSimulation, coop: boolean, visible: boolean, now = Date.now()): void {
    this.panel.hidden = !coop || !visible;
    if (!coop) { this.sim = null; return; }
    const current = new Map(sim.getConnectedPlayers().map((p) => [p.id, { name: p.name, color: p.color }]));
    if (sim !== this.sim) {
      this.sim = sim;
      this.settled = false;
      this.settleAt = now + SETTLE_MS;
      this.online = current;
    }
    const say = (id: string, who: { name: string; color: string }, text: string) => this.announce({ playerId: id, ...who, text });
    if (!this.settled) {
      // 방 상태가 다 도착하기 전의 사람들은 원래 있던 사람이다. 나만 알린다.
      this.online = current;
      if (now >= this.settleAt) {
        this.settled = true;
        const me = current.get(sim.localPlayerId);
        if (me) say(sim.localPlayerId, me, '접속했어요');
      }
    } else {
      for (const [id, who] of current) if (!this.online.has(id)) say(id, who, '접속했어요');
      for (const [id, who] of this.online) if (!current.has(id)) say(id, who, '나갔어요');
      this.online = current;
    }
    this.render(sim);
  }

  private render(sim: GameSimulation): void {
    const players = sim.getConnectedPlayers();
    const sig = players.map((p) => `${p.id}|${p.name}|${p.lifeState}|${sim.playerLevel(p.id)}|${p.layer > 0 && p.layer !== sim.player.layer}`).join();
    if (sig === this.sig) return;
    this.sig = sig;
    const title = document.createElement('b');
    title.textContent = `접속 중 ${players.length}명`;
    const list = document.createElement('ul');
    for (const p of players.slice(0, SHOWN)) {
      const item = document.createElement('li');
      const dot = document.createElement('i'); dot.style.background = p.color;
      const note = `${p.id === sim.localPlayerId ? ' (나)' : ''}${p.layer > 0 && p.layer !== sim.player.layer ? ' · 오는 중' : p.lifeState === 'alive' ? '' : ' · 쓰러짐'}`;
      const level = document.createElement('small'); level.textContent = `Lv.${sim.playerLevel(p.id)}`;
      item.append(dot, level, `${p.name}${note}`);
      list.append(item);
    }
    if (players.length > SHOWN) {
      const more = document.createElement('li');
      more.textContent = `외 ${players.length - SHOWN}명`;
      list.append(more);
    }
    this.panel.replaceChildren(title, list);
  }
}
