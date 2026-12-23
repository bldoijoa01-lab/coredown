import { getItemDefinition, getObjectDefinition, TileObjectType, type TileCoord } from '../../core';
import { ROOM_JOURNAL_LIMIT, type RoomJournalEntry, type RoomJournalWelcome } from '../../core/net/roomJournal';
import { OUTPOST_STEPS, type OutpostView } from '../../core/net/roomBoard';

const dateFormat = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const countFormat = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });

function journalTitle(entry: RoomJournalEntry): string {
  switch (entry.kind) {
    case 'built': return entry.object === TileObjectType.RestoredWreck ? '함선 비상 전원 복원' : `${getObjectDefinition(entry.object).displayName} 설치`;
    case 'news': return entry.text;
    case 'raid_cleared': return `${entry.wave}차 습격 방어 완료`;
    case 'outpost_started': return '정찰 전초기지 위치 지정';
    case 'outpost_step': return `정찰 전초기지 · ${OUTPOST_STEPS.find(step => step.id === entry.step)?.label ?? '목표 충족'}`;
    case 'supply_closed': return `${getItemDefinition(entry.item).displayName} ${entry.quantity}개 보급 요청 마감`;
    case 'idle_production': {
      const results: string[] = [];
      if (entry.ingots) results.push(`주괴 ${countFormat.format(entry.ingots)}개 제련`);
      if (entry.batteries) results.push(`배터리 ${entry.batteries}대 충전 (${entry.chargedWs < 1 ? '1Ws 미만' : `+${countFormat.format(entry.chargedWs)}Ws`})`);
      if (entry.crops) results.push(`작물 ${countFormat.format(entry.crops)}칸 다 자람`);
      if (entry.drones) results.push(`드론 채집 ${countFormat.format(entry.drones)}개`);
      return `빈 방 생산 정산 · ${results.join(' · ')}`;
    }
    case 'mining_completed': return '철광석 채굴 의뢰 달성 · 협동 보드에서 보상 받기';
    case 'mining_claimed': return '철광석 채굴 의뢰 보상 수령';
    case 'expedition_started': return '유적 합동 원정 수락';
    case 'expedition_completed': return '유적 합동 원정 완료 · 협동 보드에서 보상 받기';
    case 'expedition_claimed': return '유적 합동 원정 보상 수령';
    case 'raid_damage': return '습격으로 구조물 파괴';
    case 'wire_down': return '습격 중 전선 단선';
    case 'ammo_empty': return '포탑 탄약 소진';
  }
}

export class RoomJournalPanel {
  public readonly button = document.createElement('button');
  private readonly dialog = document.createElement('dialog');
  private readonly heading = document.createElement('h2');
  private readonly close = document.createElement('button');
  private readonly showAll = document.createElement('button');
  private readonly note = document.createElement('p');
  private readonly project = document.createElement('p');
  private readonly list = document.createElement('ol');
  private entries: RoomJournalEntry[] = [];
  private after: number | null = null;
  private settlementId?: number;
  private all = false;

  constructor(root: HTMLElement, private readonly openMap: (coord: TileCoord, label: string) => void,
    private readonly explored: (coord: TileCoord) => boolean) {
    this.button.className = 'panel hud-control journal-button';
    this.button.textContent = '서버 일지';
    this.button.hidden = true;
    this.button.setAttribute('aria-haspopup', 'dialog');
    this.button.onclick = () => this.open(true);
    this.dialog.className = 'panel journal-dialog';
    this.heading.id = 'room-journal-heading';
    this.dialog.setAttribute('aria-labelledby', this.heading.id);
    this.close.className = this.showAll.className = 'hud-control';
    this.close.textContent = '닫기';
    this.close.onclick = () => this.dialog.close();
    this.dialog.addEventListener('close', () => {
      if (!this.button.hidden && document.activeElement === document.body) this.button.focus();
    });
    this.showAll.textContent = '서버 일지 보기';
    this.showAll.onclick = () => { this.open(true); this.close.focus(); };
    const header = document.createElement('header');
    header.append(this.heading, this.close);
    this.project.hidden = true;
    this.dialog.append(header, this.note, this.project, this.list, this.showAll);
    root.append(this.dialog);
  }

  public get isOpen(): boolean { return this.dialog.open; }

  public reset(data?: RoomJournalWelcome): void {
    this.button.hidden = !data;
    this.dialog.close();
    this.entries = data?.entries.slice() ?? [];
    this.after = data?.after ?? null;
    this.settlementId = data?.settlementId;
    this.setProject(null);
  }

  public setProject(project: OutpostView | null): void {
    this.project.textContent = project ? `정찰 전초기지 · ${project.current.length === OUTPOST_STEPS.length ? '가동 중' : `${project.current.length}/${OUTPOST_STEPS.length} 충족`}` : '';
    this.project.hidden = this.all || !project;
  }

  public add(entry: RoomJournalEntry): void {
    this.entries.push(entry);
    if (this.entries.length > ROOM_JOURNAL_LIMIT) this.entries.shift();
    if (!this.isOpen || !this.all) return;
    this.note.textContent = '거점의 최근 기록이에요.';
    this.list.prepend(this.renderEntry(entry));
    if (this.list.childElementCount > ROOM_JOURNAL_LIMIT) this.list.lastElementChild?.remove();
  }

  public open(all = false): void {
    if (this.button.hidden) return;
    this.all = all;
    this.project.hidden = all || !this.project.textContent;
    this.heading.textContent = all ? '서버 일지' : '복귀 한눈에 보기';
    const after = this.after;
    const changes = this.entries.filter(entry => entry.id === this.settlementId || (after !== null && entry.id > after));
    const missingOlder = after !== null && after + 1 < (this.entries[0]?.id ?? 0);
    this.note.textContent = all
      ? this.entries.length ? '거점의 최근 기록이에요.' : '아직 남겨진 기록이 없어요.'
      : this.after === null ? this.settlementId === undefined ? '이 방에 처음 오셨네요. 이전 기록은 서버 일지에서 볼 수 있어요.'
        : '아무도 없던 동안의 안전 생산을 이번 접속에서 정산했어요.'
        : changes.length === 0 ? '지난 방문 이후 기록된 변화가 없어요.'
        : missingOlder || changes.length > 5 ? '지난 방문 이후 주요 변화 중 최근 5건이에요.' : '지난 방문 이후 거점에 생긴 변화예요.';
    this.showAll.hidden = all;
    // 습격과 전초기지 소식이 설치 기록에 밀리지 않게 먼저 담는다.
    const news = changes.filter(entry => entry.kind === 'news').slice(-5);
    const others = news.length < 5 ? changes.filter(entry => entry.kind !== 'news').slice(news.length - 5) : [];
    const visible = all ? this.entries : [...news, ...others].sort((a, b) => a.id - b.id);
    this.list.replaceChildren(...visible.slice().reverse().map(entry => this.renderEntry(entry)));
    if (!this.isOpen) { this.dialog.showModal(); this.close.focus(); }
  }

  private renderEntry(entry: RoomJournalEntry): HTMLLIElement {
    const title = journalTitle(entry);
    const li = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = title;
    const time = document.createElement('time');
    time.dateTime = new Date(entry.at).toISOString();
    time.textContent = dateFormat.format(entry.at);
    li.append(time, label);
    if ('coord' in entry && this.explored(entry.coord)) {
      const button = document.createElement('button');
      button.className = 'hud-control';
      button.textContent = '지도에서 보기';
      button.setAttribute('aria-label', `${title} — 지도에서 보기`);
      button.onclick = () => { this.dialog.close(); this.openMap(entry.coord, title); };
      li.append(button);
    }
    return li;
  }
}
