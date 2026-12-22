import type { TransportMode } from '../core';

const RESUME_KEY = 'coredown-resume';
const RELOADED_KEY = 'coredown-reloaded-for';
const BOOT_KEY = 'coredown-boot-retry';
const ENTRY = /\/assets\/index-[\w-]+\.js/;

/** 첫 화면 HTML이 지금 실행 중인 것과 다른 게임 파일을 가리키면 그 파일 주소를 돌려준다. 개발 서버에서는 늘 null. */
export function newerBuild(html: string, running: string): string | null {
  const latest = ENTRY.exec(html)?.[0];
  return latest && ENTRY.test(running) && latest !== ENTRY.exec(running)![0] ? latest : null;
}

export async function findNewerBuild(): Promise<string | null> {
  const running = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src ?? '';
  if (!ENTRY.test(running)) return null;
  try {
    const response = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return response.ok ? newerBuild(await response.text(), running) : null;
  } catch {
    return null;
  }
}

/** 새로고침한 뒤 바로 돌아갈 곳. 같은 탭에서 한 번만 쓰고 지운다. */
export type ResumePoint =
  | { kind: 'local'; worldId: string }
  | { kind: Extract<TransportMode, 'websocket'>; roomCode: string; wsUrl?: string; /** 초대받은 계정으로 들어가는 '우리 방'. */ crew?: boolean };

export function takeResumePoint(): ResumePoint | null {
  try {
    const raw = sessionStorage.getItem(RESUME_KEY);
    sessionStorage.removeItem(RESUME_KEY);
    return raw ? JSON.parse(raw) as ResumePoint : null;
  } catch {
    return null;
  }
}

/** 새 버전으로 새로고침한다. 자동일 때는 같은 버전으로 두 번 시도하지 않아 무한 새로고침을 막는다. */
export function reloadInto(build: string, resume: ResumePoint | null, automatic: boolean): boolean {
  try {
    if (automatic && sessionStorage.getItem(RELOADED_KEY) === build) return false;
    sessionStorage.setItem(RELOADED_KEY, build);
    if (resume) sessionStorage.setItem(RESUME_KEY, JSON.stringify(resume));
  } catch {
    // 저장소가 막혀 있으면 반복을 막을 수 없으므로 자동으로는 하지 않는다.
    if (automatic) return false;
  }
  window.location.reload();
  return true;
}

/** 시작 도중 배포로 옛 파일이 사라졌을 때 한 번만 다시 불러온다. */
export function retryBoot(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(BOOT_KEY) ?? 0) < 60_000) return false;
    sessionStorage.setItem(BOOT_KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** 화면 위쪽 가운데의 연결·업데이트 알림. 한 번에 하나만 보인다. */
export class SystemNotice {
  private readonly root = document.createElement('div');
  private shown = '';

  constructor(parent: HTMLElement) {
    this.root.className = 'system-notice';
    this.root.setAttribute('role', 'status');
    this.root.hidden = true;
    parent.append(this.root);
  }

  public show(kind: 'connection' | 'update', message: string, actions: readonly (readonly [string, () => void])[]): void {
    const signature = `${kind}|${message}`;
    if (this.shown === signature) return;
    this.shown = signature;
    const text = document.createElement('span');
    text.textContent = message;
    this.root.replaceChildren(text, ...actions.map(([label, run]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn';
      button.textContent = label;
      button.onclick = run;
      return button;
    }));
    this.root.hidden = false;
  }

  public hide(kind: 'connection' | 'update'): void {
    if (!this.shown.startsWith(kind)) return;
    this.shown = '';
    this.root.hidden = true;
  }
}
