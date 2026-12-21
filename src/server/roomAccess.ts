import { timingSafeEqual } from 'node:crypto';

const FORMAT = /^[0-9]{4}$/;
const WINDOW_MS = 60_000;
const encoder = new TextEncoder();
const isCode = (value: unknown): value is string => typeof value === 'string' && value.length === 4 && FORMAT.test(value);

/** A shared code is a small-group gate, not an account credential. Never log attempts or the code. */
export class RoomAccess {
  private readonly expected?: Uint8Array;
  private readonly failures = new Map<string, number>();
  private totalFailures = 0;
  private resetAt = 0;

  constructor(code?: string) {
    if (isCode(code)) this.expected = encoder.encode(code);
  }

  public check(code: unknown, connectionAddress?: string): string | undefined {
    if (!this.expected) return '상시 협동 접속 코드가 설정되지 않았어요. 운영자에게 문의해 주세요.';
    const now = Date.now();
    if (now >= this.resetAt) {
      this.resetAt = now + WINDOW_MS;
      this.failures.clear();
      this.totalFailures = 0;
    }
    const key = connectionAddress ?? 'unknown';
    const failures = this.failures.get(key) ?? 0;
    if (failures >= 5 || this.totalFailures >= 30) {
      return `실패가 많아요. ${Math.max(1, Math.ceil((this.resetAt - now) / 1000))}초 후 다시 시도해 주세요.`;
    }
    const valid = isCode(code);
    if (valid && timingSafeEqual(encoder.encode(code), this.expected)) return;
    this.failures.set(key, failures + 1);
    this.totalFailures++;
    return valid ? '접속 코드가 맞지 않아요. 다시 입력해 주세요.' : '공용 접속 코드 4자리를 입력해 주세요.';
  }
}
