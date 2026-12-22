import { isTouchDevice, keyLabel } from '../input/touchControls';
import { CHAT_MAX_LENGTH } from '../../core/simulation/gameSimulation';
import type { ChatEvent } from '../../core/simulation/entities';

const KEEP = 30;
const FADE_MS = 12000;

/** 협동 채팅. Enter로 열어 보내고 Esc로 닫는다. 지난 대화는 이 접속 동안만 남는다. */
export class ChatBox {
  private readonly root = document.createElement('section');
  private readonly log = document.createElement('ul');
  private readonly input = document.createElement('input');
  private readonly button = document.createElement('button');
  private enabled = false;

  constructor(parent: HTMLElement, private readonly send: (text: string) => void) {
    this.root.className = 'chat-box';
    this.root.setAttribute('aria-label', '팀 채팅');
    this.root.hidden = true;
    this.log.setAttribute('role', 'log');
    this.input.type = 'text';
    this.input.maxLength = CHAT_MAX_LENGTH;
    this.input.placeholder = isTouchDevice() ? '팀에게 보내기' : '팀에게 보내기 · Enter 전송 · Esc 닫기';
    this.input.setAttribute('aria-label', '채팅 입력');
    this.input.hidden = true;
    this.button.type = 'button';
    this.button.className = 'hud-control';
    this.button.textContent = keyLabel('채팅 (Enter)');
    this.button.onclick = () => this.open();
    this.root.append(this.log, this.input, this.button);
    parent.append(this.root);

    this.input.addEventListener('keydown', (event) => {
      // 게임 단축키와 Esc 메뉴로 넘어가지 않게 한다. 한글 조합 중의 Enter는 글자 확정이다.
      event.stopPropagation();
      if (event.isComposing) return;
      if (event.key === 'Escape') this.close();
      if (event.key === 'Enter') {
        event.preventDefault();
        if (this.input.value.trim()) this.send(this.input.value);
        this.close();
      }
    });
    window.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.repeat || !this.enabled) return;
      const target = event.target;
      // 화면 위 작은 버튼에 선택이 남아도 채팅이 열리게 하고, 창과 입력란에서만 양보한다.
      if (target instanceof Element && target.closest('input, textarea, select, dialog, .lobby-card, .side-modal, .integrated-modal, .threat-banner, .center-banner')) return;
      event.preventDefault();
      this.open();
    });
  }

  /** 협동 게임 화면에서만 켠다. */
  public setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.root.hidden = !enabled;
    if (!enabled) this.close();
  }

  public add(message: ChatEvent): void {
    const line = document.createElement('li');
    const name = document.createElement('strong');
    name.textContent = message.name;
    name.style.color = message.color;
    line.append(name, ` ${message.text}`);
    this.log.append(line);
    while (this.log.childElementCount > KEEP) this.log.firstElementChild!.remove();
    this.log.scrollTop = this.log.scrollHeight;
    window.setTimeout(() => line.classList.add('faded'), FADE_MS);
  }

  public clear(): void {
    this.log.replaceChildren();
    this.close();
  }

  private open(): void {
    this.input.hidden = false;
    this.button.hidden = true;
    this.root.classList.add('typing');
    this.input.focus();
    this.log.scrollTop = this.log.scrollHeight;
  }

  private close(): void {
    this.input.value = '';
    this.input.blur();
    this.input.hidden = true;
    this.button.hidden = false;
    this.root.classList.remove('typing');
  }
}
