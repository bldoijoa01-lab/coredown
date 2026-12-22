import type { CrewAvatar } from '../../core/net/crew';
import { buildPlayerCanvas } from '../render/pixelSprites';

const WIDTH = 480;
const HEIGHT = 240;
/** 발이 다닐 수 있는 바닥. */
const FLOOR = { left: 24, right: WIDTH - 24, top: 96, bottom: HEIGHT - 14 };
const SPEED = 130;
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

interface Walker { x: number; y: number; toX: number; toY: number; suit: string; visor: string; sprite: HTMLCanvasElement; step: number }

/** 대기실: 방장이 시작하기 전까지 함선 안을 돌아다닌다. 게임에는 영향이 없다. */
export class WaitingDeck {
  readonly canvas = document.createElement('canvas');
  private readonly walkers = new Map<string, Walker>();
  private readonly held = new Set<string>();
  private me = '';
  private send: (avatar: CrewAvatar) => void = () => {};
  private frame = 0;
  private last = 0;
  private sentAt = 0;
  private sent = '';

  constructor() {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.canvas.className = 'crew-deck';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', '대기실. WASD나 방향키, 또는 바닥을 눌러 돌아다녀요.');
    const walkTo = (event: PointerEvent) => {
      const walker = this.walkers.get(this.me);
      const box = this.canvas.getBoundingClientRect();
      if (!walker || !box.width) return;
      walker.toX = clamp((event.clientX - box.left) / box.width * WIDTH, FLOOR.left, FLOOR.right);
      walker.toY = clamp((event.clientY - box.top) / box.height * HEIGHT, FLOOR.top, FLOOR.bottom);
    };
    this.canvas.addEventListener('pointerdown', (event) => { this.canvas.setPointerCapture(event.pointerId); walkTo(event); });
    this.canvas.addEventListener('pointermove', (event) => { if (event.buttons) walkTo(event); });
  }

  private readonly onKey = (event: KeyboardEvent): void => {
    if (!KEYS[event.code]) return;
    event.preventDefault();
    if (event.type === 'keydown') this.held.add(event.code);
    else this.held.delete(event.code);
  };
  private readonly onBlur = (): void => this.held.clear();

  get running(): boolean { return this.frame !== 0; }

  start(me: string, colors: { suit: string; visor: string }, send: (avatar: CrewAvatar) => void): void {
    this.stop();
    this.me = me;
    this.send = send;
    this.sent = '';
    this.set(me, { x: 0.3 + Math.random() * 0.4, y: 0.7, ...colors });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('blur', this.onBlur);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('blur', this.onBlur);
    this.held.clear();
    this.walkers.clear();
  }

  set(name: string, avatar: CrewAvatar): void {
    const toX = clamp(avatar.x * WIDTH, FLOOR.left, FLOOR.right);
    const toY = clamp(avatar.y * HEIGHT, FLOOR.top, FLOOR.bottom);
    const before = this.walkers.get(name);
    if (before && before.suit === avatar.suit && before.visor === avatar.visor) {
      before.toX = toX;
      before.toY = toY;
      return;
    }
    this.walkers.set(name, { x: before?.x ?? toX, y: before?.y ?? toY, toX, toY, suit: avatar.suit, visor: avatar.visor,
      sprite: buildPlayerCanvas(avatar.suit, avatar.visor), step: 0 });
  }

  /** 대기실을 나간 사람을 지우고, 새로 온 사람이 나를 볼 수 있게 위치를 다시 보낸다. */
  keep(present: readonly string[]): void {
    for (const name of this.walkers.keys()) if (name !== this.me && !present.includes(name)) this.walkers.delete(name);
    this.sent = '';
  }

  private readonly tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const mine = this.walkers.get(this.me);
    if (mine && this.held.size) {
      let dx = 0;
      let dy = 0;
      for (const code of this.held) { dx += KEYS[code]![0]; dy += KEYS[code]![1]; }
      const length = Math.hypot(dx, dy) || 1;
      mine.toX = clamp(mine.x + dx / length * SPEED * 0.1, FLOOR.left, FLOOR.right);
      mine.toY = clamp(mine.y + dy / length * SPEED * 0.1, FLOOR.top, FLOOR.bottom);
    }
    for (const walker of this.walkers.values()) {
      const dx = walker.toX - walker.x;
      const dy = walker.toY - walker.y;
      const distance = Math.hypot(dx, dy);
      const move = Math.min(distance, SPEED * dt);
      if (move > 0.01) {
        walker.x += dx / distance * move;
        walker.y += dy / distance * move;
        walker.step += dt * 10;
      } else walker.step = 0;
    }
    // 가려는 곳이 바뀌었을 때만 1초에 10번까지 알린다.
    if (mine && now - this.sentAt >= 100) {
      const x = mine.toX / WIDTH;
      const y = mine.toY / HEIGHT;
      const key = `${x.toFixed(3)},${y.toFixed(3)}`;
      if (key !== this.sent) {
        this.sent = key;
        this.sentAt = now;
        this.send({ x, y, suit: mine.suit, visor: mine.visor });
      }
    }
    this.draw(now);
    this.frame = requestAnimationFrame(this.tick);
  };

  private draw(now: number): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    const box = (color: string, x: number, y: number, w: number, h: number) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    box('#1b3138', 0, 0, WIDTH, HEIGHT);
    // 창밖으로 별이 천천히 흐른다.
    for (const left of [40, 190, 340]) {
      box('#537b75', left - 4, 14, 108, 56);
      box('#040c14', left, 18, 100, 48);
      for (let i = 0; i < 14; i++) box(i % 4 ? '#8fb7c9' : '#ffffff', left + (i * 37 + left - now * (i % 3 + 1) / 400 % 100 + 1000) % 100, 20 + (i * 23) % 44, 2, 2);
    }
    box('#2b4a4f', 0, 76, WIDTH, 6);
    for (let y = 82; y < HEIGHT; y += 32) for (let x = 0; x < WIDTH; x += 32) box((x + y - 82) / 32 % 2 ? '#22393f' : '#263f45', x, y, 32, 32);
    box('#a1fbce', 0, 82, WIDTH, 2);
    for (const [x, y] of [[8, 90], [444, 90], [450, 204]] as const) {
      box('#8a6a45', x, y, 26, 22); box('#b98d5b', x + 2, y + 2, 22, 6); box('#5d4730', x + 11, y + 2, 4, 18);
    }
    ctx.textAlign = 'center';
    ctx.font = '12px monospace';
    for (const [name, walker] of [...this.walkers].sort((a, b) => a[1].y - b[1].y)) {
      const bob = walker.step ? Math.round(Math.abs(Math.sin(walker.step)) * 3) : 0;
      box('#00000055', walker.x - 12, walker.y - 3, 24, 6);
      ctx.drawImage(walker.sprite, Math.round(walker.x - 20), Math.round(walker.y - 48 - bob), 40, 50);
      const width = ctx.measureText(name).width + 10;
      box('#071416cc', walker.x - width / 2, walker.y - 64 - bob, Math.ceil(width), 15);
      ctx.fillStyle = name === this.me ? '#f8dd82' : '#e8f3ef';
      ctx.fillText(name, Math.round(walker.x), Math.round(walker.y - 53 - bob));
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
