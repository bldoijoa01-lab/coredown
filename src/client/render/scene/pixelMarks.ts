import type { Graphics } from 'pixi.js';

/** 적 머리 위 표식과 바닥의 공격 예고를 도트로 찍는다. */
export const MARKS = {
  /** 땅굴: 아래를 향한 삼각. */ dig: ['#######', '.#####.', '..###..', '...#...'],
  /** 유인: 마름모. */ lure: ['...#...', '..###..', '.#####.', '..###..', '...#...'],
  /** 포자: 둥근 알. */ spore: ['..###..', '.#####.', '.#####.', '..###..'],
  /** 중장갑: 방패. */ shield: ['#######', '#######', '.#####.', '..###..', '...#...'],
} as const;

const DOT = 1.4, EDGE = 0x10131a;
export function pixelMark(g: Graphics, x: number, y: number, rows: readonly string[], color: number): void {
  const left = x - rows[0]!.length * DOT / 2, top = y - rows.length * DOT / 2;
  const each = (draw: (px: number, py: number) => void): void => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') draw(left + i * DOT, top + j * DOT); });
  each((px, py) => g.rect(px - 1, py - 1, DOT + 2, DOT + 2));
  g.fill({ color: EDGE, alpha: 0.95 });
  each((px, py) => g.rect(px, py, DOT, DOT));
  g.fill({ color });
  g.rect(left + DOT, top, DOT * 2, DOT).fill({ color: 0xffffff, alpha: 0.55 });
}

const STEP = 2.5;
/** 원을 도트 줄로 채운다. */
function disc(g: Graphics, x: number, y: number, r: number): void {
  for (let j = -r; j < r; j += STEP) {
    const half = Math.round(Math.sqrt(Math.max(0, r * r - (j + STEP / 2) ** 2)) / STEP) * STEP;
    if (half > 0) g.rect(x - half, y + j, half * 2, STEP);
  }
}
/** 바닥의 공격 예고: 옅은 자리에 안쪽이 `full`(0~1)만큼 차오르고, 둘레는 끊어진 도트다. */
export function pixelZone(g: Graphics, x: number, y: number, r: number, alpha: number, full?: number, inner = 0xff3b30): void {
  disc(g, x, y, r);
  g.fill({ color: 0xff3b30, alpha: alpha * 0.45 });
  if (full !== undefined && full > 0) { disc(g, x, y, r * Math.min(1, full)); g.fill({ color: inner, alpha: 0.3 }); }
  const count = Math.max(12, Math.round(r * Math.PI * 2 / 8));
  for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2; g.rect(Math.round(x + Math.cos(a) * r) - 2, Math.round(y + Math.sin(a) * r) - 1.5, 4, 3); }
  g.fill({ color: 0xffd9a0, alpha: 0.9 });
}
