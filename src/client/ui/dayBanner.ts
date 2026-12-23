const ORDINALS = ['첫', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];

/** 아침과 저녁에 띄울 문구. 열째 날 뒤로는 화면 위 날짜처럼 '11일차'로 적는다. */
export function dayBannerText(day: number, night: boolean): { label: string; title: string } {
  const name = ORDINALS[day - 1] ? `${ORDINALS[day - 1]}째 날` : `${day}일차`;
  return night ? { label: '해가 졌어요', title: `${name} 밤` } : { label: '아침이 밝았어요', title: name };
}

interface Clock { readonly day: number; isNight(): boolean }

/** 접속 직후에는 서버의 시각이 아직 안 왔을 수 있어, 이동안의 변화는 알리지 않는다. */
const SETTLE_MS = 2000;
const SHOW_MS = 4000;

/** 낮밤이 바뀌는 순간을 찾는다. 창이 열려 있으면 닫힐 때까지 미루고, 그사이 또 바뀌면 새것만 알린다. */
export class DayWatcher {
  private clock: Clock | null = null;
  private night = false;
  private since = 0;
  private pending = false;

  /** 지금 알릴 것이 있으면 true. now는 실제 시각(ms)이다. */
  public update(clock: Clock | null, now: number, blocked: boolean): boolean {
    if (!clock || clock !== this.clock) {
      this.clock = clock;
      this.since = now;
      this.pending = false;
      if (clock) this.night = clock.isNight();
      return false;
    }
    const night = clock.isNight();
    if (night !== this.night) {
      this.night = night;
      this.pending = now - this.since >= SETTLE_MS;
    }
    if (!this.pending || blocked) return false;
    this.pending = false;
    return true;
  }
}

/** 매일 아침과 저녁에 며칠째인지 화면 위쪽에 잠깐 크게 보여 준다. */
export class DayBanner {
  private readonly watcher = new DayWatcher();
  private el: HTMLElement | null = null;
  private until = 0;

  public constructor(private readonly root: HTMLElement) {}

  public update(clock: Clock | null, blocked: boolean): void {
    const now = performance.now();
    // 화면이 느린 기기에서도 제때 사라지게 실제 시간으로 지운다.
    if (this.el && (now >= this.until || !clock)) this.hide();
    if (this.watcher.update(clock, now, blocked) && clock) this.show(clock);
  }

  public show(clock: Clock): void {
    this.hide();
    const night = clock.isNight();
    const { label, title } = dayBannerText(clock.day, night);
    const el = document.createElement('div');
    el.className = `day-banner${night ? ' night' : ''}`;
    el.setAttribute('role', 'status');
    const small = document.createElement('small');
    small.textContent = label;
    const strong = document.createElement('strong');
    strong.textContent = title;
    el.append(small, strong);
    this.root.append(el);
    this.el = el;
    this.until = performance.now() + SHOW_MS;
  }

  private hide(): void {
    this.el?.remove();
    this.el = null;
  }
}
