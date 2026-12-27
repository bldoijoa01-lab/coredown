/**
 * 로딩 화면의 작은 섬. 도트 그림을 층층이 쌓아(스프라이트 스태킹) 천천히 돌린다.
 * 게임 파일을 받기 전에 먼저 떠야 하므로 다른 파일을 불러오지 않고 스스로 그린다.
 */
export type Scene = 'ship' | 'base' | 'camp';

export const SIZE = 34;
export const LAYERS = 24;
/** 층의 색. 빈 자리는 0, 나머지는 `PALETTE`의 번호 + 1. */
export type Layers = readonly Uint8Array[];

export const PALETTE = [
  '#4b3a33', '#5d483b', '#6f5a45', // 0~2 흙
  '#5f8a3f', '#7aa648', '#9cc257', // 3~5 풀
  '#3c5f3c', '#4e7a43', '#6d9a4a', // 6~8 잎
  '#5b4230', // 9 나무줄기
  '#6d7480', '#8a919c', '#adb4bb', // 10~12 돌
  '#d9d4c3', '#b8b2a2', '#c8683f', '#454b57', // 13~16 선체, 주황 띠, 어두운 쇠
  '#ffd98a', '#ff9a3c', '#8df5d8', // 17~19 빛: 창, 불, 코어
  '#8b6a45', '#a9835a', // 20~21 널
  '#c25b4a', '#4a7f9c', '#e8b98e', '#3a2a26', // 22~25 사람
] as const;
/** 다 쌓이면 켜지는 색. 그 전에는 어둡다. */
export const GLOWING: ReadonlySet<number> = new Set([17, 18, 19]);

const mid = SIZE / 2 - 0.5;
/** 자리마다 정해진 0~1. 늘 같은 섬이 나온다. */
const grain = (x: number, y: number, z = 0): number => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };

export function buildPile(scene: Scene): Layers {
  const layers = Array.from({ length: LAYERS }, () => new Uint8Array(SIZE * SIZE));
  const put = (x: number, y: number, z: number, color: number): void => {
    const i = Math.round(x), j = Math.round(y);
    if (z >= 0 && z < LAYERS && i > 0 && j > 0 && i < SIZE - 1 && j < SIZE - 1) layers[z]![j * SIZE + i] = color + 1;
  };
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, color: number | ((i: number, j: number, k: number) => number)): void => {
    for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) put(x + i, y + j, z + k, typeof color === 'number' ? color : color(i, j, k));
  };
  // 떠 있는 섬: 아래로 갈수록 좁아지는 흙, 맨 위는 풀.
  for (let z = 0; z < 7; z++) for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const far = Math.hypot(x - mid, y - mid), edge = 15.4 - (6 - z) ** 1.7 * 0.25 + (grain(Math.floor(x / 3), Math.floor(y / 3)) - 0.5) * 2.2;
    if (far > edge) continue;
    const g = grain(x, y, z);
    put(x, y, z, z === 6 ? (g > 0.86 ? 5 : g > 0.35 ? 4 : 3) : z === 5 ? (g > 0.4 ? 3 : 2) : Math.min(2, Math.floor(g * 1.6 + z * 0.28)));
  }
  const tree = (cx: number, cy: number, tall: number): void => {
    for (let z = 7; z < 7 + tall; z++) { put(cx, cy, z, 9); put(cx + 1, cy, z, 9); }
    for (let z = 9; z < 9 + tall; z++) {
      const r = (1 - (z - 9) / tall) * 3.6 * ((z - 9) % 3 === 2 ? 0.72 : 1) + 0.5;
      for (let y = -4; y <= 4; y++) for (let x = -4; x <= 5; x++) if (Math.hypot(x - 0.5, y) <= r) put(cx + x, cy + y, z, 6 + Math.min(2, Math.floor(grain(cx + x, cy + y, z) * 1.7 + (z - 9) / tall * 1.4)));
    }
  };
  const rock = (cx: number, cy: number, r: number): void => {
    for (let z = 0; z < r; z++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.hypot(x, y) < r - z * 0.55 + (grain(x, y) - 0.5) * 0.7) put(cx + x, cy + y, 7 + z, 10 + Math.min(2, Math.floor(grain(cx + x, cy + y, z) * 1.6 + z * 0.5)));
  };
  const person = (cx: number, cy: number, shirt: number): void => {
    box(cx, cy, 7, 1, 2, 2, 16); box(cx, cy, 9, 2, 2, 3, shirt); box(cx, cy, 12, 2, 2, 2, 24); box(cx, cy, 14, 2, 2, 1, 25);
  };
  tree(8, 10, 12); tree(24, 7, 10); rock(26, 22, 3);
  if (scene === 'ship') {
    // 구조선: 뾰족한 코, 둥근 몸, 주황 띠, 날개와 불빛 창.
    for (let x = -10; x <= 9; x++) {
      const r = x > 3 ? 3.6 * Math.sqrt(Math.max(0, 1 - ((x - 3) / 7) ** 2)) : x < -8 ? 2.8 : 3.6;
      for (let z = -4; z <= 4; z++) for (let y = -4; y <= 4; y++) if (Math.hypot(y, z) <= r) {
        const side = Math.abs(z) < 1 && Math.abs(y) > r - 1;
        put(mid + x, 19 + y, 11 + z, x < -8 ? 16 : x === -5 || x === -4 ? 15 : x >= 4 && z > 0 && x < 7 ? 17 : side && x >= -2 && x <= 2 && x % 2 === 0 ? 17 : z < -1 || grain(x, y, z) > 0.86 ? 14 : 13);
      }
    }
    for (const y of [12, 13, 25, 26]) box(8, y, 9, 6 - Math.abs(y - 19) % 2, 1, 2, 15);
    box(9, 18, 14, 4, 2, 4, (_i, _j, k) => k === 3 ? 15 : 14);
    person(25, 16, 22);
  } else if (scene === 'base') {
    // 불 켜진 코어와 나무 벽, 포탑 하나.
    box(13, 15, 7, 8, 8, 2, (i, j) => (i + j) % 5 ? 16 : 10);
    box(14, 16, 9, 6, 6, 2, 11);
    box(15, 17, 11, 4, 4, 6, (i, j, k) => k === 5 ? 12 : i % 3 && j % 3 ? 19 : k % 3 ? 19 : 10);
    for (let k = 0; k < 7; k++) { const h = 5 + (k % 2); box(8 + k * 2, 27, 7, 2, 2, h, (_i, _j, z) => z === h - 1 ? 21 : 20); }
    box(5, 18, 7, 2, 2, 5, 20); box(5, 21, 7, 2, 2, 6, 20);
    box(23, 14, 7, 4, 4, 3, 10); box(24, 15, 10, 2, 2, 3, 16); box(25, 15, 12, 5, 2, 2, 11);
    person(21, 24, 23);
  } else {
    // 모닥불에 둘러선 세 사람.
    for (let a = 0; a < 10; a++) put(mid + Math.cos(a * 0.63) * 3, 19 + Math.sin(a * 0.63) * 3, 7, 11);
    box(15, 18, 7, 4, 2, 1, 9); box(16, 17, 7, 2, 4, 2, 9);
    for (let z = 8; z < 14; z++) { const w = z < 11 ? 2 : 1; box(16, 18, z, w, w, 1, z < 12 ? 18 : 17); }
    person(10, 19, 22); person(22, 18, 23); person(16, 25, 13);
    box(9, 24, 7, 6, 2, 2, 20);
  }
  return layers;
}

const TILT = 0.58, STEP = 4, DOT = 4;

/** 쌓은 층을 화면에 그린다. `grown`은 0~1: 아래층부터 그만큼 쌓여 있다. */
export class PileView {
  readonly canvas = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private sheets: { dark: HTMLCanvasElement; lit: HTMLCanvasElement }[] = [];
  private scene: Scene | null = null;

  constructor() {
    this.canvas.width = 168; this.canvas.height = 172;
    this.g = this.canvas.getContext('2d')!;
  }

  public show(scene: Scene): void {
    if (scene === this.scene) return;
    this.scene = scene;
    const layers = buildPile(scene);
    const paint = (z: number, lit: boolean): HTMLCanvasElement => {
      const sheet = document.createElement('canvas'); sheet.width = sheet.height = SIZE * DOT;
      const g = sheet.getContext('2d')!, cells = layers[z]!, above = layers[z + 1];
      cells.forEach((cell, k) => {
        if (!cell) return;
        g.fillStyle = PALETTE[cell - 1]!; g.fillRect(k % SIZE * DOT, Math.floor(k / SIZE) * DOT, DOT, DOT);
        // 옆면은 층마다 같은 만큼만 어둡게 해서 층의 경계가 줄로 보이지 않는다. 불빛은 다 쌓여야 켜진다.
        const dim = GLOWING.has(cell - 1) ? (lit ? 0 : 0.62) : above?.[k] ? 0.24 : 0;
        if (dim) { g.fillStyle = `rgba(14,20,34,${dim})`; g.fillRect(k % SIZE * DOT, Math.floor(k / SIZE) * DOT, DOT, DOT); }
      });
      return sheet;
    };
    this.sheets = layers.map((_, z) => ({ dark: paint(z, false), lit: paint(z, true) }));
  }

  public draw(turn: number, grown: number): void {
    const { g, canvas } = this, done = grown >= 1, top = grown * LAYERS;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingEnabled = false;
    const cos = Math.cos(turn), sin = Math.sin(turn), scale = STEP / DOT, half = SIZE * DOT / 2;
    for (let z = 0; z < LAYERS; z++) {
      const part = Math.min(1, top - z);
      if (part <= 0) break;
      // 새 층은 살짝 위에서 내려앉는다.
      const drop = done ? 0 : (1 - part) ** 2 * 14, sheet = this.sheets[z]![done ? 'lit' : 'dark'];
      g.globalAlpha = done ? 1 : Math.min(1, part * 1.6);
      for (let k = 0; k < STEP; k++) {
        g.setTransform(cos * scale, sin * TILT * scale, -sin * scale, cos * TILT * scale, canvas.width / 2, Math.round(canvas.height - 42 - (z * STEP + k) - drop));
        g.drawImage(sheet, -half, -half);
      }
    }
    g.globalAlpha = 1;
  }
}
