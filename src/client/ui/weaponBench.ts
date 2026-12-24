import { ItemId, getItemDefinition, type GameSimulation } from '../../core';
import { BINDINGS, BLADES, CRAFTED, HAFTS, MASTERY_XP, PART_TABLES, PREPS, assembleCost, durabilityOf, repairCost, type CraftedType } from '../../core/combat/crafted';
import { MATERIALS, TRAIT_NAMES, forgeText, weaponFor } from '../../core/combat/forge';
import { getWeaponByItemId } from '../../core/combat/weaponCatalog';
import { getItemIconUrl } from './pixelUiSprites';

/** 무기 만들기: 종류를 고르고 날·자루·끈 재료를 골라 조합한다. */
export interface BenchState { type: CraftedType; picks: ItemId[]; prep: number; name: string }
export const newBenchState = (): BenchState => ({ type: 'spear', picks: [ItemId.Stone, ItemId.Wood, ItemId.Fiber], prep: 0, name: '' });
const armOrders = (sim: GameSimulation) => (sim.nights?.orders ?? []).filter((o) => o.owner === sim.player.id && o.id.startsWith('arm:'));
export const benchSignature = (s: BenchState, sim: GameSimulation): string => `${s.type}:${s.picks.join('.')}:${s.prep}:${armOrders(sim).map((o) => o.id).join()}`;

export interface BenchActions {
  repaint(): void;
  assemble(type: CraftedType, mats: ItemId[], prep: number, name: string): void;
  repair(slot: number): void;
  cancel(orderId: string): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
const icon = (id: ItemId): HTMLImageElement => {
  const img = el('img', 'hud-px-icon-sm');
  img.src = getItemIconUrl(id); img.alt = '';
  return img;
};
const itemName = (id: ItemId): string => getItemDefinition(id).displayName;

/** 그 부품에 넣으면 무엇이 달라지는지 한 줄로. */
function partHint(slot: number, id: ItemId): string {
  const bits: string[] = [];
  if (slot === 0) bits.push(`피해 ×${BLADES[id]!.damage}`);
  if (slot === 1) { const h = HAFTS[id]!; if (h.speed !== 1) bits.push(h.speed < 1 ? '빠름' : '느림'); if (h.reach) bits.push('긺'); }
  if (slot === 2) bits.push(`내구 ${BINDINGS[id]!.dur}`);
  const trait = MATERIALS[id]?.trait;
  if (trait) bits.push(TRAIT_NAMES[trait]);
  return bits.join(' · ') || '기본';
}

export function renderWeaponBench(sim: GameSimulation, state: BenchState, on: BenchActions): HTMLElement {
  const box = el('div', 'forge-box weapon-bench');
  const level = sim.craftLevel(), xp = sim.nights?.mastery?.[sim.player.name] ?? 0, next = MASTERY_XP[level];
  box.append(el('div', 'inv-section-label', `제작 숙련 ${level}단계${next === undefined ? '' : ` · 다음까지 ${next - xp}번`}`));

  const stations = sim.nearStations();
  const open = CRAFTED.filter((c) => stations.has(c.station) && !(sim.nights && c.era && sim.era < c.era));
  const spec = open.find((c) => c.id === state.type) ?? open[0]!;
  const types = el('div', 'forge-row');
  for (const c of open) {
    const button = el('button', `btn${c === spec ? ' btn-primary' : ''}`);
    button.append(icon(c.item), el('span', '', c.name));
    button.title = c.desc;
    button.addEventListener('click', () => { state.type = c.id; on.repaint(); });
    types.append(button);
  }
  box.append(types);

  const mats = state.picks.map((id, i) => (PART_TABLES[i]![id] ? id : (Object.keys(PART_TABLES[i]!)[0] as unknown as number) as ItemId));
  spec.parts.forEach((part, i) => {
    const row = el('div', 'bench-part');
    const select = el('select');
    select.setAttribute('aria-label', part);
    // 가진 재료를 먼저 보여 준다.
    const ids = (Object.keys(PART_TABLES[i]!).map(Number) as ItemId[]).sort((a, b) => Number(sim.teamCount(b) > 0) - Number(sim.teamCount(a) > 0));
    for (const id of ids) select.add(new Option(`${itemName(id)} (${sim.teamCount(id)}) — ${partHint(i, id)}`, String(id)));
    select.value = String(mats[i]);
    select.addEventListener('change', () => { state.picks[i] = Number(select.value) as ItemId; on.repaint(); });
    const prep = PREPS[i]!, locked = level < prep.level;
    const label = el('label', `bench-prep${locked ? ' muted' : ''}`);
    const check = el('input');
    check.type = 'checkbox'; check.disabled = locked; check.checked = !locked && !!(state.prep & (1 << i));
    check.addEventListener('change', () => { state.prep = check.checked ? state.prep | (1 << i) : state.prep & ~(1 << i); on.repaint(); });
    label.append(check, document.createTextNode(locked ? `${prep.name} 🔒${prep.level}` : prep.name));
    label.title = prep.effect;
    row.append(el('b', '', part), select, label);
    box.append(row);
  });

  // 숙련이 모자란 가공은 빼고 계산한다.
  const usable = PREPS.reduce((bits, p, i) => (level >= p.level ? bits | (state.prep & (1 << i)) : bits), 0);
  const max = durabilityOf(mats, usable, level);
  const forge = { mats, by: '', part: { prep: usable, level, dur: max, max } };
  const made = weaponFor({ id: spec.item, count: 1, forge })!;
  const stats = [`피해 ${made.damage}`, `초당 ${Math.round(10 / made.cooldown) / 10}번`, made.kind === 'ranged' ? `사거리 ${Math.round(made.range)}` : `길이 ${Math.round(made.range * 10) / 10}`, `내구 ${max}`];
  box.append(el('p', 'forge-compare', stats.join(' · ')), el('p', 'muted', forgeText(forge) || '특성 없음'));

  const cost = assembleCost(spec, mats, usable);
  const need = el('p', 'bench-cost');
  for (const c of cost) {
    const have = sim.teamCount(c.id);
    const chip = el('span', have >= c.count ? '' : 'ing-missing');
    chip.append(icon(c.id), document.createTextNode(`${itemName(c.id)} ${have}/${c.count}`));
    need.append(chip);
  }
  const name = el('input', 'forge-name');
  name.maxLength = 12; name.placeholder = '무기 이름 짓기 (선택)'; name.value = state.name;
  name.addEventListener('input', () => { state.name = name.value; });
  name.addEventListener('keydown', (event) => event.stopPropagation());
  const make = el('button', 'btn btn-primary', `${spec.name} 만들기`);
  make.disabled = cost.some((c) => sim.teamCount(c.id) < c.count);
  make.addEventListener('click', () => { on.assemble(spec.id, mats, usable, state.name); state.name = ''; });
  box.append(need, name, make);

  for (const order of armOrders(sim)) {
    const spec = sim.orderSpec(order.id)!;
    const row = el('div', 'bench-own');
    const stop = el('button', 'btn', '취소');
    stop.addEventListener('click', () => on.cancel(order.id));
    row.append(icon(spec.item), el('span', '', `${spec.name} 만드는 중 — 곁에 있으면 빨라요`), stop);
    box.append(row);
  }

  const worn = sim.player.inventory.getSlotsSnapshot().map((stack, slot) => ({ stack, slot })).filter((w) => w.stack.forge?.part);
  if (worn.length) box.append(el('div', 'inv-section-label', '내 무기'));
  for (const { stack, slot } of worn) {
    const part = stack.forge!.part!, kind = CRAFTED.find((c) => c.item === stack.id)!;
    const row = el('div', 'bench-own');
    row.append(icon(stack.id), el('span', '', `${stack.forge!.name ?? getWeaponByItemId(stack.id)!.displayName} · ${part.dur}/${part.max}`));
    if (part.dur < part.max) {
      const fix = el('button', 'btn', `고치기 (${repairCost(kind, stack.forge!).map((c) => `${itemName(c.id)} ${c.count}`).join(', ')})`);
      fix.addEventListener('click', () => on.repair(slot));
      row.append(fix);
    }
    box.append(row);
  }
  return box;
}
