import { getObjectDefinition, type TileCoord } from '../../core';
import { ROOM_JOURNAL_LIMIT, type RoomJournalEntry, type RoomJournalWelcome } from '../../core/net/roomJournal';

const dateFormat = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export class RoomJournalPanel {
  public readonly button = document.createElement('button');
  private readonly dialog = document.createElement('dialog');
  private readonly heading = document.createElement('h2');
  private readonly close = document.createElement('button');
  private readonly showAll = document.createElement('button');
  private readonly note = document.createElement('p');
  private readonly list = document.createElement('ol');
  private entries: RoomJournalEntry[] = [];
  private after: number | null = null;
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
    this.dialog.append(header, this.note, this.list, this.showAll);
    root.append(this.dialog);
  }

  public get isOpen(): boolean { return this.dialog.open; }

  public reset(data?: RoomJournalWelcome): void {
    this.button.hidden = !data;
    this.dialog.close();
    this.entries = data?.entries.slice() ?? [];
    this.after = data?.after ?? null;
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
    this.heading.textContent = all ? '서버 일지' : '복귀 한눈에 보기';
    const after = this.after;
    const changes = after === null ? [] : this.entries.filter(entry => entry.id > after);
    const missingOlder = after !== null && after + 1 < (this.entries[0]?.id ?? 0);
    this.note.textContent = all
      ? this.entries.length ? '거점의 최근 기록이에요.' : '아직 남겨진 기록이 없어요.'
      : this.after === null ? '이 방에 처음 오셨네요. 이전 기록은 서버 일지에서 볼 수 있어요.'
        : changes.length === 0 ? '지난 방문 이후 기록된 변화가 없어요.'
        : missingOlder || changes.length > 5 ? '지난 방문 이후 주요 변화 중 최근 5건이에요.' : '지난 방문 이후 거점에 생긴 변화예요.';
    this.showAll.hidden = all;
    const visible = all ? this.entries : changes.slice(-5);
    this.list.replaceChildren(...visible.slice().reverse().map(entry => this.renderEntry(entry)));
    if (!this.isOpen) { this.dialog.showModal(); this.close.focus(); }
  }

  private renderEntry(entry: RoomJournalEntry): HTMLLIElement {
    const title = entry.kind === 'built' ? `${getObjectDefinition(entry.object).displayName} 설치`
      : entry.kind === 'raid_cleared' ? `${entry.wave}차 습격 방어 완료`
        : entry.kind === 'raid_damage' ? '습격으로 구조물 파괴'
          : entry.kind === 'wire_down' ? '습격 중 전선 단선' : '포탑 탄약 소진';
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
