import { ItemId, emptyStack, getItemDefinition, isStackEmpty, type ItemStack } from './itemTypes';
import { levelOf, sameKind, withLevel, type UsedLot } from './materialLevel';

/** 옮길 수량. 'all'은 옮기는 순간 칸에 있는 전부. */
export type MoveAmount = 'all' | number;

export class Inventory {
  private readonly slots: ItemStack[];
  private readonly listeners = new Set<() => void>();

  constructor(slotCount: number) {
    if (slotCount <= 0) {
      throw new RangeError('slotCount must be positive');
    }
    this.slots = new Array<ItemStack>(slotCount);
    for (let i = 0; i < slotCount; i++) {
      this.slots[i] = emptyStack();
    }
  }

  public get slotCount(): number {
    return this.slots.length;
  }

  public get isEmpty(): boolean {
    for (let i = 0; i < this.slots.length; i++) {
      if (!isStackEmpty(this.slots[i])) {
        return false;
      }
    }
    return true;
  }

  public onChanged(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSlot(index: number): ItemStack {
    const s = this.slots[index];
    return s ? { ...s } : emptyStack();
  }

  public getSlotsSnapshot(): ItemStack[] {
    return this.slots.map((s) => ({ ...s }));
  }

  public setSlot(index: number, stack: ItemStack): void {
    if (index < 0 || index >= this.slots.length) {
      return;
    }
    const next = stack.id === ItemId.None || stack.count <= 0
      ? emptyStack()
      : { ...stack };
    this.slots[index] = next;
    this.notifyChanged();
  }

  public replaceAllSlots(nextSlots: readonly ItemStack[]): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = nextSlots[i];
      this.slots[i] =
        s && s.id !== ItemId.None && s.count > 0 ? { ...s } : emptyStack();
    }
    this.notifyChanged();
  }

  /** lv를 주면 그 레벨만 센다. */
  public countOf(id: ItemId, lv?: number): number {
    if (id === ItemId.None) {
      return 0;
    }
    let total = 0;
    for (const s of this.slots) if (s.id === id && s.count > 0 && (lv === undefined || levelOf(s) === lv)) total += s.count;
    return total;
  }

  public canFit(id: ItemId, count: number, lv = 1): boolean {
    return this.canFitStack(withLevel(id, count, lv));
  }

  public canFitStack(stack: ItemStack): boolean {
    if (stack.id === ItemId.None || stack.count <= 0) {
      return true;
    }
    const maxStack = getItemDefinition(stack.id).maxStack;
    let capacity = 0;
    for (const s of this.slots) {
      if (isStackEmpty(s)) capacity += maxStack;
      else if (sameKind(s, stack)) capacity += Math.max(0, maxStack - s.count);
      if (capacity >= stack.count) {
        return true;
      }
    }
    return false;
  }

  public addItem(id: ItemId, count: number, lv = 1): number {
    return this.addStack(withLevel(id, count, lv));
  }

  /** 같은 레벨·같은 재료로 만든 것끼리만 겹친다. 못 넣은 수를 돌려준다. */
  public addStack(stack: ItemStack): number {
    if (stack.id === ItemId.None || stack.count <= 0) {
      return 0;
    }
    const maxStack = getItemDefinition(stack.id).maxStack;
    if (maxStack <= 0) {
      return stack.count;
    }
    let remaining = stack.count;
    for (const s of this.slots) {
      if (remaining <= 0) break;
      if (isStackEmpty(s) || s.count >= maxStack || !sameKind(s, stack)) continue;
      const add = Math.min(remaining, maxStack - s.count);
      s.count += add;
      remaining -= add;
    }
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      if (!isStackEmpty(this.slots[i]!)) continue;
      const add = Math.min(remaining, maxStack);
      this.slots[i] = { ...stack, count: add };
      remaining -= add;
    }
    if (remaining < stack.count) this.notifyChanged();
    return remaining;
  }

  public removeItem(id: ItemId, count: number): boolean {
    if (count <= 0) {
      return true;
    }
    if (id === ItemId.None || this.countOf(id) < count) {
      return false;
    }
    this.takeItem(id, count);
    return true;
  }

  /** 낮은 레벨부터(또는 그 레벨만), 뒤 칸부터 꺼내고 무엇을 꺼냈는지 돌려준다. */
  public takeItem(id: ItemId, count: number, lv?: number): UsedLot[] {
    const lots: UsedLot[] = [];
    const order = this.slots.map((s, i) => ({ s, i })).filter(({ s }) => s.id === id && s.count > 0 && (lv === undefined || levelOf(s) === lv))
      .sort((a, b) => levelOf(a.s) - levelOf(b.s) || b.i - a.i);
    for (const { s, i } of order) {
      if (count <= 0) break;
      const take = Math.min(count, s.count);
      lots.push([id, levelOf(s), take]);
      s.count -= take;
      count -= take;
      if (s.count <= 0) this.slots[i] = emptyStack();
    }
    if (lots.length) this.notifyChanged();
    return lots;
  }

  public removeAt(slotIndex: number, count: number): number {
    if (
      slotIndex < 0 ||
      slotIndex >= this.slots.length ||
      count <= 0 ||
      isStackEmpty(this.slots[slotIndex])
    ) {
      return 0;
    }
    const take = Math.min(count, this.slots[slotIndex].count);
    this.slots[slotIndex].count -= take;
    if (this.slots[slotIndex].count <= 0) {
      this.slots[slotIndex] = emptyStack();
    }
    this.notifyChanged();
    return take;
  }

  public transferSlotTo(slotIndex: number, destination: Inventory): number {
    if (slotIndex < 0 || slotIndex >= this.slots.length) {
      return 0;
    }
    const s = this.slots[slotIndex];
    if (isStackEmpty(s)) {
      return 0;
    }
    const leftover = destination.addStack(s);
    const moved = s.count - leftover;
    if (moved > 0) {
      if (leftover <= 0) {
        this.slots[slotIndex] = emptyStack();
      } else {
        this.slots[slotIndex] = { ...s, count: leftover };
      }
      this.notifyChanged();
    }
    return moved;
  }

  public swapSlots(indexA: number, indexB: number): void {
    if (!this.slots[indexA] || !this.slots[indexB] || indexA === indexB) return;
    const tmp = this.slots[indexA];
    this.slots[indexA] = this.slots[indexB];
    this.slots[indexB] = tmp;
    this.notifyChanged();
  }

  /**
   * 한 칸의 아이템을 원하는 칸으로 옮긴다. 빈 칸이면 놓고, 같은 아이템이면 합치며,
   * 다른 아이템이면 전부 옮길 때만 서로 바꾼다. 옮긴 수량을 돌려준다.
   */
  public moveTo(fromIndex: number, destination: Inventory, toIndex: number, amount: MoveAmount): number {
    const source = this.slots[fromIndex];
    const target = destination.slots[toIndex];
    if (!source || !target || isStackEmpty(source) || (destination === this && fromIndex === toIndex)) return 0;
    const wanted = amount === 'all' ? source.count : Math.min(amount, source.count);
    let moved: number;
    // 레벨이나 넣은 재료가 다르면 합치지 않고 자리를 바꾼다.
    if (!isStackEmpty(target) && !sameKind(target, source)) {
      if (wanted !== source.count) return 0;
      this.slots[fromIndex] = target;
      destination.slots[toIndex] = source;
      moved = source.count;
    } else {
      const space = getItemDefinition(source.id).maxStack - (isStackEmpty(target) ? 0 : target.count);
      moved = Math.min(wanted, space);
      if (moved <= 0) return 0;
      destination.slots[toIndex] = { ...source, count: (isStackEmpty(target) ? 0 : target.count) + moved };
      this.slots[fromIndex] = source.count > moved ? { ...source, count: source.count - moved } : emptyStack();
    }
    this.notifyChanged();
    if (destination !== this) destination.notifyChanged();
    return moved;
  }

  private notifyChanged(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
