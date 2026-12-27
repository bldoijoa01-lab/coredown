/**
 * 재료 레벨(2026-12-24 사용자 결정: 모든 재료에). 멀고 위험한 곳에서 난 것일수록 높고,
 * 레벨이 높은 재료로 만든 물건이 더 좋다. 값은 초안이다.
 */
import type { ItemId, ItemStack } from './itemTypes';

export const TOP_LEVEL = 10;
/** 지상과 지하 1층에서 나는 가장 높은 레벨. 그 위는 지하 2층부터 나온다. */
export const SURFACE_TOP = 5;
/** 코어(없으면 착륙지)에서 이만큼 떨어질 때마다 한 단계 오른다. */
export const LEVEL_RINGS = [20, 38, 60, 95] as const;

export const clampLevel = (lv: unknown): number => (typeof lv === 'number' && Number.isFinite(lv) ? Math.max(1, Math.min(TOP_LEVEL, Math.floor(lv))) : 1);
export const ringLevel = (distance: number): number => 1 + LEVEL_RINGS.filter((r) => distance >= r).length;
export const levelOf = (stack: Pick<ItemStack, 'lv'>): number => stack.lv ?? 1;
/** 레벨 1은 적지 않는다. 옛 저장의 재료가 모두 레벨 1이 된다. */
export const withLevel = (id: ItemId, count: number, lv = 1): ItemStack => (lv > 1 ? { id, count, lv } : { id, count });

/** 같은 칸에 겹쳐지는가. 닳는 장비나 이름 붙인 것은 늘 따로 둔다. */
export function sameKind(a: ItemStack, b: ItemStack): boolean {
  if (a.id !== b.id || levelOf(a) !== levelOf(b)) return false;
  if (!a.forge && !b.forge) return true;
  if (!a.forge || !b.forge || a.forge.part || b.forge.part || a.forge.name || b.forge.name) return false;
  return a.forge.keen === b.forge.keen && a.forge.mod?.id === b.forge.mod?.id && a.forge.mod?.lv === b.forge.mod?.lv && (a.forge.cook ?? 1) === (b.forge.cook ?? 1) && String(a.forge.chef ?? '') === String(b.forge.chef ?? '') && a.forge.mats.join() === b.forge.mats.join() && (a.forge.lvs ?? []).join() === (b.forge.lvs ?? []).join();
}

/** 쓰거나 돌려준 재료 한 뭉치: [재료, 레벨, 수]. */
export type UsedLot = readonly [ItemId, number, number];
export interface LevelCost { readonly id: ItemId; readonly count: number; /** 적으면 그 레벨만 쓴다. */ readonly lv?: number }

/**
 * 팀 창고. 밖에서는 재료별 합계를 담은 Map으로 읽고 쓰지만 안에서는 레벨별로 나눠 둔다.
 * set으로 줄이면 낮은 레벨부터 빠지고, 늘리면 레벨 1로 들어온다. 건물·연구가 좋은 재료를 먹지 않게 하려는 것이다.
 */
export class Stock extends Map<ItemId, number> {
  private layers = new Map<ItemId, number[]>();

  public override set(id: ItemId, total: number): this {
    const diff = total - (this.get(id) ?? 0);
    super.set(id, total);
    if (diff > 0) this.row(id)[0]! += diff;
    else if (diff < 0) this.drain(id, -diff);
    return this;
  }

  public override delete(id: ItemId): boolean { this.layers.delete(id); return super.delete(id); }
  public override clear(): void { this.layers?.clear(); super.clear(); }

  /** 레벨 1부터 차례로 담긴 수. */
  public levels(id: ItemId): readonly number[] { return this.layers.get(id) ?? []; }
  public countAt(id: ItemId, lv: number): number { return this.levels(id)[lv - 1] ?? 0; }

  public put(id: ItemId, count: number, lv = 1): void {
    if (count <= 0) return;
    super.set(id, (this.get(id) ?? 0) + count);
    this.row(id)[lv - 1]! += count;
  }

  /** 낮은 레벨부터(또는 그 레벨만) 꺼내고 무엇을 꺼냈는지 돌려준다. */
  public take(id: ItemId, count: number, lv?: number): UsedLot[] {
    const lots = this.drain(id, count, lv);
    const taken = lots.reduce((sum, lot) => sum + lot[2], 0);
    if (taken) super.set(id, (this.get(id) ?? 0) - taken);
    return lots;
  }

  private row(id: ItemId): number[] {
    let row = this.layers.get(id);
    if (!row) this.layers.set(id, (row = new Array<number>(TOP_LEVEL).fill(0)));
    return row;
  }

  private drain(id: ItemId, count: number, lv?: number): UsedLot[] {
    const row = this.row(id), lots: UsedLot[] = [];
    for (let i = lv === undefined ? 0 : lv - 1; count > 0 && i < (lv ?? TOP_LEVEL); i++) {
      const take = Math.min(count, row[i]!);
      if (take <= 0) continue;
      row[i]! -= take;
      count -= take;
      lots.push([id, i + 1, take]);
    }
    return lots;
  }
}

/** 저장·전송용. 레벨 1뿐이면 예전처럼 [재료, 수]만 적는다. */
export type PackedStock = readonly (readonly [ItemId, number, (readonly number[])?])[];
export const packStock = (stock: Stock): PackedStock => Array.from(stock, ([id, total]) =>
  (stock.levels(id).slice(1).some((n) => n > 0) ? [id, total, [...stock.levels(id)]] as const : [id, total] as const));
export function unpackStock(stock: Stock, packed: PackedStock | undefined): void {
  stock.clear();
  for (const [id, total, levels] of packed ?? []) {
    stock.set(id, 0);
    if (levels) levels.forEach((n, i) => { if (i < TOP_LEVEL) stock.put(id, n, i + 1); });
    else stock.set(id, total);
  }
}
