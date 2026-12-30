import { Graphics } from 'pixi.js';
import { firstNightAct, TileObjectType, type FirstNightAct, type GameSimulation } from '../../core';
import { landscape } from './landscape';
import { TILE_PX } from './pixelSprites';
import { UPRIGHT } from './scene/shared';

interface Spot { readonly x: number; readonly y: number; readonly layer?: number }
/** 어둠 속의 한 쌍. `age`는 켜진 뒤, `gone`은 꺼지기 시작한 뒤의 시간(초). */
interface Eyes { readonly x: number; readonly y: number; readonly seed: number; readonly size: number; age: number; gone: number }
export type NightSound = 'call' | 'rustle' | 'heart' | 'charge';

/** 장면마다의 어둠. 밤의 밝기에서 덜어 낸다. */
const GLOOM: Record<FirstNightAct, number> = { hush: 0.35, eyes: 1, still: 1, fight: 0.45, lull: 0.8, calm: 0 };
/** 눈이 있을 자리가 불빛에서 이만큼(칸)은 떨어져야 한다. */
const LIT = 5.2, SHY = 4, AWAY = 14;
const rand = (n: number): number => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

/** 첫 밤의 연출: 어두워지고, 불빛 너머에 눈이 켜지고, 한꺼번에 꺼진 뒤 달려온다. 규칙은 모른다. */
export class NightWatch {
  public readonly view = new Graphics();
  public act: FirstNightAct | null = null;
  /** 0~1. 불빛 밖이 얼마나 더 어두운지. */
  public gloom = 0;
  /** 소리를 내 달라고 부른다. */
  public onSound: ((kind: NightSound, at: Spot | null) => void) | null = null;
  private readonly eyes: Eyes[] = [];
  private age = 0;
  private seed = 1;
  private nextEyes = 0;
  private nextSound = 0;
  private nextHeart = 0;

  /** 등불이 원래의 몇 배로 퍼지는지. 눈이 켜질 때와 꺼질 때 몇 번 꺼질 듯 줄어든다. */
  public get lamp(): number {
    const from = this.act === 'eyes' ? this.age - 1.6 : this.act === 'still' ? this.age : -1;
    if (from < 0 || from > 1.5) return 1;
    return [0.62, 0.9, 0.45, 0.8, 0.55, 0.92][Math.floor(from * 4)] ?? 1;
  }

  /** 숨죽이는 동안 화면을 조금 당긴다. */
  public get closeUp(): number { return this.act === 'eyes' ? 1 + Math.min(1, this.age / 25) * 0.1 : this.act === 'still' ? 1.14 : this.act === 'lull' ? 1.06 : 1; }

  public reset(): void { this.act = null; this.age = this.gloom = 0; this.eyes.length = 0; this.view.clear(); }

  public update(sim: GameSimulation, dt: number, rise: (x: number, y: number) => number): void {
    const act = firstNightAct(sim), { player } = sim;
    if (act !== this.act) {
      const before = this.act; this.act = act; this.age = 0; this.nextEyes = act === 'hush' ? 15 : act === 'eyes' ? 1 : 5; this.nextSound = act === 'hush' ? 9 : act === 'calm' ? 3 : 4; this.nextHeart = 1.2;
      if (act === 'fight' && before === 'still') this.onSound?.('charge', this.nearest(sim));
    }
    this.age += dt;
    this.gloom += ((act ? GLOOM[act] : 0) - this.gloom) * Math.min(1, dt * (act === 'fight' ? 2 : 0.35));
    if (act) this.breathe(sim, act);
    if (!act && !this.eyes.length) { if (this.view.visible) { this.view.clear(); this.view.visible = false; } return; }
    this.view.visible = true;
    // 숨죽일 때는 한꺼번에, 다가가면 그 한 쌍만 꺼진다.
    const hide = act === null || act === 'still' || act === 'fight' || (act === 'hush' && this.age > 20);
    const g = this.view.clear();
    for (let k = this.eyes.length - 1; k >= 0; k--) {
      const e = this.eyes[k]!, away = Math.hypot(e.x - player.x, e.y - player.y);
      e.age += dt;
      if (!e.gone && (hide || away < SHY || away > AWAY || (act === 'calm' && e.age > 2))) { e.gone = 0.001; if (away < SHY) this.onSound?.('rustle', e); }
      if (e.gone && (e.gone += dt) > 0.25) { this.eyes.splice(k, 1); continue; }
      this.draw(g, e, rise(e.x, e.y));
    }
  }

  private breathe(sim: GameSimulation, act: FirstNightAct): void {
    const toward = sim.nights?.attacks[0]?.directionRad ?? sim.threat.upcomingDirectionRad, { player } = sim;
    const room = act === 'hush' ? (this.age < 20 ? 1 : 0) : act === 'eyes' ? Math.min(14, 1 + Math.floor(this.age / 1.9)) : act === 'lull' ? Math.min(6, Math.floor(this.age / 3)) : 0;
    if (this.eyes.length < room && this.age >= this.nextEyes) {
      this.nextEyes = this.age + 0.5;
      // 처음에는 습격이 올 쪽에서만, 나중에는 사방에서 켜진다.
      const wide = act === 'eyes' ? 0.5 + Math.min(1, this.age / 18) * 2.6 : 0.5, seed = ++this.seed + sim.world.seed % 97;
      const angle = toward + (rand(seed) * 2 - 1) * wide, far = 6 + rand(seed + 0.3) * 3.2;
      const x = player.x + Math.cos(angle) * far * 1.25, y = player.y + Math.sin(angle) * far * 0.86;
      if (this.dark(sim, x, y)) this.eyes.push({ x, y, seed, size: 0.8 + rand(seed + 0.7) * 0.6, age: 0, gone: 0 });
    }
    if (act !== 'fight' && act !== 'still' && this.age >= this.nextSound) {
      const seed = ++this.seed, near = this.eyes[Math.floor(rand(seed) * this.eyes.length)];
      this.nextSound = act === 'calm' || act === 'hush' ? Infinity : this.age + 3.4 + rand(seed + 0.5) * 2.6;
      if (near && act !== 'calm' && seed % 3 === 0) this.onSound?.('rustle', near);
      else {
        const angle = toward + (act === 'eyes' && this.age > 8 ? (rand(seed + 0.2) * 2 - 1) * 2.4 : 0), far = act === 'eyes' ? 23 - Math.min(9, this.age / 3) : 25;
        this.onSound?.('call', { x: player.x + Math.cos(angle) * far, y: player.y + Math.sin(angle) * far, layer: player.layer });
      }
    }
    if (act === 'still' && this.age >= this.nextHeart) {
      const at = this.nearest(sim), far = at ? Math.hypot(at.x - player.x, at.y - player.y) : 40;
      this.nextHeart = this.age + Math.max(0.5, Math.min(1.25, far / 30));
      this.onSound?.('heart', null);
    }
  }

  private nearest(sim: GameSimulation): Spot | null {
    let best: Spot | null = null, far = Infinity;
    for (const e of sim.enemies) {
      if (e.isNestGuard || e.nightRoamer || e.layer !== sim.player.layer) continue;
      const d = Math.hypot(e.x - sim.player.x, e.y - sim.player.y);
      if (d < far) { far = d; best = e; }
    }
    return best;
  }

  /** 불빛과 건물, 바위 속이 아닌 자리인지. */
  private dark(sim: GameSimulation, x: number, y: number): boolean {
    const core = sim.coreCoord, at = { x: Math.floor(x), y: Math.floor(y), layer: sim.player.layer };
    if (core && Math.hypot(core.x + 0.5 - x, core.y + 0.5 - y) < LIT) return false;
    if (sim.world.isSolid(at) || landscape()?.isWater(x, y) || this.eyes.some((e) => Math.hypot(e.x - x, e.y - y) < 1.4)) return false;
    if (sim.getConnectedPlayers().some((p) => p.layer === at.layer && Math.hypot(p.x - x, p.y - y) < LIT)) return false;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (sim.world.getTile({ ...at, x: at.x + dx, y: at.y + dy }).object === TileObjectType.Torch) return false;
    return true;
  }

  private draw(g: Graphics, e: Eyes, up: number): void {
    const blink = (e.age * (0.8 + rand(e.seed) * 0.5) + e.seed) % 4.2 < 0.14 ? 0.1 : 1;
    const open = Math.min(1, e.age / 0.5) * (e.gone ? 1 - e.gone / 0.25 : 1) * blink;
    if (open <= 0.02) return;
    // 도트 하나(px)에 맞춰 천천히 좌우로 흔들린다.
    const u = 2.1 * e.size, x = Math.round((e.x * TILE_PX + Math.sin(e.age * 0.7 + e.seed) * 2.5) / 0.6) * 0.6, y = e.y * TILE_PX - up - 12 * UPRIGHT * e.size, tone = e.seed % 4 ? 0xff5a4a : 0xffc23a;
    g.ellipse(x, y, u * 5, u * 2.6).fill({ color: tone, alpha: 0.12 * open });
    for (const m of [-1, 1]) {
      const w = u * 1.9, h = u * 1.6 * open, cx = x + m * u * 1.75;
      g.rect(cx - w / 2 - u * 0.4, y - h / 2 - u * 0.35, w + u * 0.8, h + u * 0.7).fill({ color: tone, alpha: 0.28 * open });
      g.rect(cx - w / 2, y - h / 2, w, h).fill({ color: tone, alpha: 0.95 });
      // 안쪽 위를 깎아 노려보는 눈매가 된다.
      g.rect(m < 0 ? cx + w / 2 - u * 0.65 : cx - w / 2, y - h / 2, u * 0.65, h * 0.45).fill({ color: 0x120a14, alpha: 0.75 * open });
      g.rect(cx - u * 0.3, y - h * 0.1, u * 0.6, h * 0.4).fill({ color: 0xfff0c8, alpha: 0.9 * open });
    }
  }
}
