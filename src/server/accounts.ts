import { timingSafeEqual } from 'node:crypto';
import type { SaveStore } from './roomHub';

const NAME = /^[\p{L}\p{N}_-]{2,12}$/u;
const PIN = /^[0-9]{4}$/;
const MAX_TOKENS = 5;
const MAX_WORLDS = 40;
export const ACCOUNT_BODY_LIMIT = 4_000_000;

interface AccountRecord {
  name: string;
  salt: string;
  hash: string;
  tokens: string[];
  fails: number;
  lockouts: number;
  lockUntil: number;
  profile: Record<string, unknown>;
  worlds: Record<string, { updatedAt: string; deleted?: boolean }>;
  /** 내가 속한 '우리 방' 코드. */
  crews?: string[];
}

const accountId = (name: string): string => `acct-${hex(encoder.encode(name.toLowerCase()))}`;

export interface AccountReply { status: number; body: Record<string, unknown> }

const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer | Uint8Array): string => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
const random = (length: number): string => hex(crypto.getRandomValues(new Uint8Array(length)));
const sha256 = async (text: string): Promise<string> => hex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
const fail = (status: number, message: string): AccountReply => ({ status, body: { error: message } });
const ok = (body: Record<string, unknown> = {}): AccountReply => ({ status: 200, body });
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 100_000 }, key, 256));
}

/**
 * 이름 + 숫자 4자리 계정. 비밀번호가 짧으므로 틀릴수록 오래 잠가 대입을 늦춘다.
 * 이름·비밀번호·토큰은 로그에 남기지 않는다.
 */
export class AccountService {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly ipCounts = new Map<string, { count: number; resetAt: number }>();

  constructor(private readonly store: SaveStore, private readonly now: () => number = Date.now) {}

  /** 같은 기록을 동시에 고쳐 쓰지 않도록 한 줄로 처리한다. */
  public handle(request: unknown, address = 'unknown'): Promise<AccountReply> {
    const run = this.queue.then(() => this.dispatch(request, address));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async load(raw: unknown): Promise<AccountRecord | null> {
    const name = typeof raw === 'string' ? raw.normalize('NFC').trim() : '';
    if (!NAME.test(name)) return null;
    const text = await this.store.read(accountId(name));
    return text ? JSON.parse(text) as AccountRecord : null;
  }

  /** 가입한 이름 그대로. 없는 계정이면 null. */
  public async find(name: unknown): Promise<string | null> {
    return (await this.load(name))?.name ?? null;
  }

  public async verify(auth: unknown): Promise<string | null> {
    if (!isObject(auth) || typeof auth.token !== 'string') return null;
    const account = await this.load(auth.name);
    return account?.tokens.includes(await sha256(auth.token)) ? account.name : null;
  }

  public async crewsOf(name: string): Promise<string[]> {
    return (await this.load(name))?.crews ?? [];
  }

  /** 계정의 방 목록을 바꾼다. 다른 계정 요청과 같은 줄에서 처리해 덮어쓰지 않는다. */
  public setCrew(name: string, code: string, member: boolean, limit = Infinity): Promise<boolean> {
    const run = this.queue.then(async () => {
      const account = await this.load(name);
      if (!account) return false;
      const rest = (account.crews ?? []).filter((c) => c !== code);
      if (member && rest.length >= limit) return false;
      account.crews = member ? [...rest, code] : rest;
      await this.store.write(accountId(account.name), JSON.stringify(account));
      return true;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private overLimit(key: string, max: number, windowMs: number): boolean {
    const now = this.now();
    const entry = this.ipCounts.get(key);
    if (!entry || now >= entry.resetAt) {
      if (this.ipCounts.size > 5000) this.ipCounts.clear();
      this.ipCounts.set(key, { count: 1, resetAt: now + windowMs });
      return false;
    }
    return ++entry.count > max;
  }

  private async dispatch(request: unknown, address: string): Promise<AccountReply> {
    if (!isObject(request)) return fail(400, '잘못된 요청이에요.');
    const name = typeof request.name === 'string' ? request.name.normalize('NFC').trim() : '';
    if (!NAME.test(name)) return fail(400, '이름은 2~12자의 글자·숫자·_·-만 쓸 수 있어요.');
    const id = accountId(name);
    const text = await this.store.read(id);
    const account = text ? JSON.parse(text) as AccountRecord : null;
    const save = (record: AccountRecord) => this.store.write(id, JSON.stringify(record));

    if (request.op === 'register' || request.op === 'login') {
      const pin = typeof request.pin === 'string' ? request.pin : '';
      if (!PIN.test(pin)) return fail(400, '비밀번호는 숫자 4자리예요.');
      if (request.op === 'register') {
        if (account) return fail(409, '이미 있는 이름이에요. 다른 이름을 쓰거나 로그인해 주세요.');
        if (this.overLimit(`new:${address}`, 5, 3_600_000)) return fail(429, '계정을 너무 많이 만들었어요. 잠시 뒤에 다시 해 주세요.');
        const salt = random(16);
        const token = random(32);
        const profile = isObject(request.profile) ? request.profile : {};
        await save({ name, salt, hash: await hashPin(pin, salt), tokens: [await sha256(token)], fails: 0, lockouts: 0, lockUntil: 0, profile, worlds: {} });
        return ok({ name, token, profile });
      }
      if (this.overLimit(`login:${address}`, 30, 600_000)) return fail(429, '시도가 너무 많아요. 10분 뒤에 다시 해 주세요.');
      if (!account) return fail(401, '이름이나 비밀번호가 맞지 않아요.');
      const wait = account.lockUntil - this.now();
      if (wait > 0) return fail(429, `여러 번 틀려서 잠겼어요. ${Math.ceil(wait / 60_000)}분 뒤에 다시 해 주세요.`);
      if (!timingSafeEqual(encoder.encode(await hashPin(pin, account.salt)), encoder.encode(account.hash))) {
        if (++account.fails >= 5) {
          account.fails = 0;
          account.lockUntil = this.now() + Math.min(++account.lockouts, 6) * 600_000;
        }
        await save(account);
        return fail(401, '이름이나 비밀번호가 맞지 않아요.');
      }
      const token = random(32);
      account.fails = account.lockouts = account.lockUntil = 0;
      account.tokens = [...account.tokens, await sha256(token)].slice(-MAX_TOKENS);
      await save(account);
      return ok({ name: account.name, token, profile: account.profile });
    }

    const tokenHash = typeof request.token === 'string' ? await sha256(request.token) : '';
    if (!account || !account.tokens.includes(tokenHash)) return fail(401, '로그인이 풀렸어요. 다시 로그인해 주세요.');
    const worldId = typeof request.worldId === 'string' && request.worldId.length <= 80 ? request.worldId : '';
    const worldKey = `${id}-w-${hex(encoder.encode(worldId))}`;
    const updatedAt = typeof request.updatedAt === 'string' ? request.updatedAt.slice(0, 40) : '';

    switch (request.op) {
      case 'index':
        return ok({ worlds: account.worlds });
      case 'get': {
        const saved = Object.hasOwn(account.worlds, worldId) && !account.worlds[worldId]!.deleted ? await this.store.read(worldKey) : null;
        return saved ? ok({ snapshot: JSON.parse(saved) as unknown }) : fail(404, '저장한 월드가 없어요.');
      }
      case 'put': {
        if (!worldId || !updatedAt || !isObject(request.snapshot)) return fail(400, '잘못된 저장이에요.');
        const known = Object.hasOwn(account.worlds, worldId) ? account.worlds[worldId] : undefined;
        // 다른 기기가 더 새로 저장했으면 덮어쓰지 않는다.
        if (known && known.updatedAt > updatedAt) return ok({ stale: true });
        if ((!known || known.deleted) && Object.values(account.worlds).filter((w) => !w.deleted).length >= MAX_WORLDS) {
          return fail(409, `계정에는 월드를 ${MAX_WORLDS}개까지 담을 수 있어요.`);
        }
        await this.store.write(worldKey, JSON.stringify(request.snapshot));
        account.worlds = { ...account.worlds, [worldId]: { updatedAt } };
        break;
      }
      case 'delete':
        if (!worldId || !updatedAt) return fail(400, '잘못된 요청이에요.');
        account.worlds = { ...account.worlds, [worldId]: { updatedAt, deleted: true } };
        await this.store.write(worldKey, '');
        break;
      case 'profile': {
        if (!isObject(request.profile)) return fail(400, '잘못된 요청이에요.');
        const keys = { ...(account.profile.roomKeys as object | undefined), ...(request.profile.roomKeys as object | undefined) };
        // 캐릭터 ID는 가입할 때 정해지고 바뀌지 않는다.
        account.profile = { ...account.profile, ...request.profile, playerId: account.profile.playerId, roomKeys: keys };
        break;
      }
      case 'logout':
        account.tokens = account.tokens.filter((t) => t !== tokenHash);
        break;
      default:
        return fail(400, '잘못된 요청이에요.');
    }
    await save(account);
    return ok();
  }
}
