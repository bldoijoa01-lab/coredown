/** 골라 만들기와 손질: 왼쪽에서 물건이나 재료를 고르고, 오른쪽 칸에 넣어 만든다(듀랑고처럼). */
import { benchCap } from '../../core/simulation/build';
import { ItemId, getItemDefinition, type GameSimulation, CATS, CAT_TOP, CRAFT_FX, processNeed, catXpFor, type CatId } from '../../core';
import type { Outfit } from '../../core/combat/outfit';
import { portrait } from './characterPanel';
import {
  BINDINGS, BLADES, BOSS_EDGES, CRAFTED, MASTERWORK, HAFTS, MEALS, PLATES, PROCESSES, PROCESS_MAX, PROPS, PROP_NAMES, SHEETS, assembleCost, craftedByItem, craftedItem, durabilityOf,
  forgeLevel, partCost, repairCost, stationOf, wearsOut, type CraftedKind, type CraftedSpec, type CraftedType, type Prop,
} from '../../core/combat/crafted';
import { MATERIALS, TRAIT_NAMES, TRIMS, bossEdge, combosOf, extraCost, fitsExtra, foodFor, packFor, toolFor, toolLevel, traitEffect, traitPoints, weaponFor, wearFor, wearShelter, withArrow, type WearStats, type Trait } from '../../core/combat/forge';
import type { Forge } from '../../core/items/itemTypes';
import { CLIMATES, SHELTER, shelterText, type Climate } from '../../core/simulation/climate';
import { TOP_LEVEL } from '../../core/items/materialLevel';
import { BUFF_NAMES } from '../../core/simulation/farming';
import { lackHints, partRole } from './craftHints';
import { growingItem } from './craftPanel';
import { getItemIconUrl } from './pixelUiSprites';
import { WORK_STAGES } from './workStages';

interface Lot { id: ItemId; lv: number }
export interface BenchState { type: CraftedType; /** 특성 칸(제작 30)에 넣은 재료. */ extras: Partial<Record<CraftedType, Lot>>; picks: Partial<Record<CraftedType, Lot[]>>; /** 재료를 고르는 중인 칸. null이면 물건을 고른다. */ slot: number | null; name: string; process: string; /** 개조할 물건의 칸과 고른 개조, 첫 재료의 레벨. */ mod: { slot: number; item: ItemId; id: string | null; lv: number }; from: Lot | null; times: number }
export const newBenchState = (): BenchState => ({ type: 'spear', extras: {}, picks: {}, slot: null, name: '', process: 'trim', from: null, times: 1, mod: { slot: -1, item: ItemId.None, id: null, lv: 0 } });
export const benchSignature = (s: BenchState): string => JSON.stringify([s.type, s.picks[s.type], s.extras[s.type], s.slot, s.process, s.from, s.times, s.mod]);

export interface BenchActions {
  repaint(): void;
  assemble(type: CraftedType, mats: ItemId[], lvs: number[], name: string, extra?: Lot): void;
  process(id: string, from: ItemId, lv: number, times: number): void;
  repair(slot: number): void;
  modify(slot: number, mod: string, lv: number): void;
  cancel(orderId: string): void;
}

const KIND_NAMES: readonly (readonly [CraftedKind, string])[] = [['weapon', '무기'], ['arrow', '화살'], ['tool', '도구'], ['wear', '옷·배낭'], ['food', '요리']];
const STATIONS = { workshop: '제작소', advanced: '고급 제작대', elite: '첨단 제작대' } as const;

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
export const icon = (id: ItemId): HTMLImageElement => {
  const img = el('img');
  img.src = getItemIconUrl(id); img.alt = ''; img.draggable = false;
  return img;
};
export const button = (className: string, text: string, run: () => void): HTMLButtonElement => {
  const node = el('button', className, text);
  node.type = 'button';
  node.onclick = run;
  return node;
};
export const itemName = (id: ItemId): string => getItemDefinition(id).displayName;
export const levelTag = (lv: number): HTMLElement => el('u', `lv lv${lv}`, `Lv${lv}`);

/** 그 칸에 넣으면 무엇이 달라지는지 짧게. */
function partHint(kind: CraftedKind, prop: Prop, id: ItemId, coat = false): string {
  const bits: string[] = [];
  const power = kind === 'tool' ? '캐는 힘' : '피해';
  if (prop === 'boss') return `${BOSS_EDGES[id]!.name} — ${BOSS_EDGES[id]!.effect}`;
  if (prop === 'hard') bits.push(`${power} ×${BLADES[id]!.damage}`);
  if (prop === 'long') { const h = HAFTS[id]!; if (h.speed !== 1) bits.push(h.speed < 1 ? '빠름' : '느림'); if (h.reach && kind !== 'tool') bits.push('긺'); }
  if (prop === 'string' && kind !== 'arrow') bits.push(`내구 ${BINDINGS[id]!.dur}`);
  if (prop === 'plate') bits.push(`보호 ×${PLATES[id]!.guard}`);
  if (prop === 'sheet') bits.push(`질김 ×${SHEETS[id]!.guard}`);
  const shelter = coat && SHELTER[id];
  if (shelter) bits.push(`${CLIMATES[shelter[0]].icon} ${CLIMATES[shelter[0]].name} 막음`);
  if (prop === 'food') { const m = MEALS[id]!; bits.push(`회복 +${m.heal}`); if (m.keep > 1) bits.push('효과가 오래감'); }
  const trait = kind === 'food' ? undefined : MATERIALS[id]?.trait;
  if (trait && traitEffect(kind, trait)) bits.push(TRAIT_NAMES[trait]);
  return bits.join(' · ') || '기본';
}

/** 그 재료를 레벨마다. 가진 것이 없으면 레벨 1 하나만 흐리게 보인다. */
export function lotsOf(sim: GameSimulation, id: ItemId): (Lot & { have: number })[] {
  const lots: (Lot & { have: number })[] = [];
  for (let lv = 1; lv <= TOP_LEVEL; lv++) { const have = sim.teamCount(id, undefined, lv); if (have) lots.push({ id, lv, have }); }
  return lots.length ? lots : [{ id, lv: 1, have: 0 }];
}
const fitting = (prop: Prop): ItemId[] => Object.keys(PROPS[prop]).map(Number) as ItemId[];

/** 가진 것이 모자랄 때 보여 줄, 맨손으로 줍는 재료. */
const FIRST: Partial<Record<Prop, ItemId>> = { hard: ItemId.Pebble, long: ItemId.Twig };
/** 처음 채워 둘 흔한 재료. */
const USUAL: Record<Prop, ItemId> = { boss: ItemId.ChargeHorn, hard: ItemId.Stone, long: ItemId.Wood, string: ItemId.Fiber, plate: ItemId.IronIngot, sheet: ItemId.Hide, food: ItemId.Mushroom };
/** 고른 재료. 처음에는 가진 것 가운데 넉넉한 것을 채워 둔다. */
function picksOf(sim: GameSimulation, state: BenchState, spec: CraftedSpec): Lot[] {
  const kept = state.picks[spec.id];
  if (kept) return kept;
  // 지금 제작대와 망치로 다룰 수 있는 레벨을 먼저 고른다.
  const top = spec.station ? sim.craftLimit(spec, []).lv : TOP_LEVEL;
  return (state.picks[spec.id] = spec.parts.map((p) => {
    const all = fitting(p.prop).flatMap((id) => lotsOf(sim, id)).sort((a, b) => Number(a.lv > top) - Number(b.lv > top));
    // 귀한 것을 모르고 쓰지 않게, 흔한 것이나 가장 많이 가진 것을 고른다.
    const usual = (l: Lot): number => Number(l.id === USUAL[p.prop]);
    const best = all.filter((l) => l.have >= partCost(p, l.id)).sort((a, b) => Number(a.lv > top) - Number(b.lv > top) || usual(b) - usual(a) || b.have - a.have)[0] ?? all.find((l) => l.id === (partCost(p, l.id) <= 2 ? FIRST[p.prop] : undefined)) ?? all.find((l) => usual(l)) ?? all[0]!;
    return { id: best.id, lv: best.lv };
  }));
}

export function renderAssembleBench(sim: GameSimulation, state: BenchState, on: BenchActions): HTMLElement {
  const body = el('div', 'craft-body');
  const open = CRAFTED.filter((c) => !sim.craftNeed(c));
  const spec = open.find((c) => c.id === state.type) ?? open[0]!;
  const picks = picksOf(sim, state, spec);
  const left = el('div', 'craft-list');
  const roomy = wearsOut(spec) && sim.hasUnlock('smith', CRAFT_FX.SLOT_AT);
  if (!roomy) delete state.extras[spec.id];
  if (state.slot !== null && state.slot >= spec.parts.length + (roomy ? 1 : 0)) state.slot = null;
  if (state.slot === null) typeList(left, sim, open, spec, state, on);
  else if (state.slot === spec.parts.length) extraList(left, sim, spec, state, on);
  else materialList(left, sim, spec, state.slot, picks, state, on);
  body.append(left, assembleDetail(sim, spec, picks, roomy, state, on));
  return body;
}

function typeList(left: HTMLElement, sim: GameSimulation, open: readonly CraftedSpec[], spec: CraftedSpec, state: BenchState, on: BenchActions): void {
  const stations = sim.nearStations(), orders = sim.nights?.orders ?? [];
  for (const [kind, label] of KIND_NAMES) {
    const grid = el('div', 'craft-grid');
    for (const c of open.filter((c) => c.kind === kind)) {
      const cell = button(`craft-cell${c === spec ? ' on' : ''}${c.station && !stations.has(c.station) ? ' short' : ''}`, '', () => { state.type = c.id; state.slot = null; on.repaint(); });
      cell.title = `${c.name} — ${c.desc}`;
      cell.setAttribute('aria-label', c.name);
      cell.setAttribute('aria-pressed', String(c === spec));
      cell.append(icon(c.item));
      const mine = orders.filter((o) => o.id === `arm:${c.id}` && o.owner === sim.player.id).length;
      if (mine) cell.append(el('i', '', String(mine)));
      grid.append(cell);
    }
    if (grid.childElementCount) left.append(el('div', 'craft-group', label), grid);
  }
  const worn = sim.player.inventory.getSlotsSnapshot().map((stack, slot) => ({ stack, slot })).filter((w) => w.stack.forge?.part && craftedByItem(w.stack.id));
  if (worn.length) left.append(el('div', 'craft-group', '내 물건 고치기'));
  for (const { stack, slot } of worn) {
    const part = stack.forge!.part!, need = repairCost(craftedByItem(stack.id)!, stack.forge!).map((c) => `${itemName(c.id)} ${c.count}`).join(', ');
    const row = button('lot-row', '', () => on.repair(slot));
    row.disabled = part.dur >= part.max;
    const text = el('span');
    text.append(el('b', '', stack.forge!.name ?? itemName(stack.id)), el('small', '', part.dur < part.max ? `내구 ${part.dur}/${part.max} · ${need}` : `내구 ${part.dur}/${part.max}`));
    row.append(icon(stack.id), text);
    left.append(row);
  }
}

function materialList(left: HTMLElement, sim: GameSimulation, spec: CraftedSpec, slot: number, picks: Lot[], state: BenchState, on: BenchActions): void {
  const p = spec.parts[slot]!;
  left.append(button('craft-more', '← 다른 물건 고르기', () => { state.slot = null; on.repaint(); }), el('div', 'craft-group', `${p.name}: ${PROP_NAMES[p.prop]}`), el('p', 'craft-role', partRole(spec, p.prop)));
  const lots = fitting(p.prop).flatMap((id) => lotsOf(sim, id)).sort((a, b) => Number(b.have > 0) - Number(a.have > 0) || b.lv - a.lv);
  const near = sim.benchTier() > 0;
  const hint = (lot: Lot): string | null => {
    const limit = near ? sim.craftLimit(spec, picks.map((old, i) => (i === slot ? lot.id : old.id))) : null;
    return !limit?.by || lot.lv <= limit.lv ? null : limit.by === 'hammer' ? `작업 망치 Lv${lot.lv - 1} 필요` : `제작대 Lv${Math.ceil(lot.lv / benchCap(1))} 필요`;
  };
  for (const lot of lots) left.append(lotRow(lot, partCost(p, lot.id), hint(lot) ?? partHint(spec.kind, p.prop, lot.id, spec.kind === 'wear' && spec.id !== 'backpack'), picks[slot]!.id === lot.id && picks[slot]!.lv === lot.lv, () => {
    state.picks[spec.id] = picks.map((old, i) => (i === slot ? { id: lot.id, lv: lot.lv } : old));
    // 고르면 다음 칸으로 넘어간다. 마지막 칸이면 머문다.
    if (slot + 1 < spec.parts.length) state.slot = slot + 1;
    on.repaint();
  }));
}

/** 특성 칸에 넣을 재료. 이 물건에서 듣는 특성만 보인다. */
function extraList(left: HTMLElement, sim: GameSimulation, spec: CraftedSpec, state: BenchState, on: BenchActions): void {
  const now = state.extras[spec.id];
  const pick = (lot: Lot | null): void => {
    if (lot) state.extras[spec.id] = { id: lot.id, lv: lot.lv }; else delete state.extras[spec.id];
    on.repaint();
  };
  left.append(button('craft-more', '← 다른 물건 고르기', () => { state.slot = null; on.repaint(); }), el('div', 'craft-group', '특성 칸: 특성만 얹어요'));
  if (now) left.append(button('craft-more', '비우기', () => pick(null)));
  const lots = (Object.keys(MATERIALS).map(Number) as ItemId[]).filter((id) => fitsExtra(spec, id)).flatMap((id) => lotsOf(sim, id))
    .sort((a, b) => Number(b.have > 0) - Number(a.have > 0) || b.lv - a.lv);
  for (const lot of lots) {
    const { trait, points } = MATERIALS[lot.id]!;
    left.append(lotRow(lot, extraCost(lot.id), `${TRAIT_NAMES[trait]}${points >= 1.5 ? ' ▲' : ''} — ${traitEffect(spec.kind, trait)}`, now?.id === lot.id && now.lv === lot.lv, () => pick(lot)));
  }
}

function lotRow(lot: Lot & { have: number }, need: number, hint: string, on: boolean, pick: () => void): HTMLElement {
  const row = button(`lot-row${on ? ' on' : ''}${lot.have >= need ? '' : ' short'}`, '', pick);
  row.setAttribute('aria-pressed', String(on));
  const text = el('span'), name = el('b', '', itemName(lot.id));
  name.append(levelTag(lot.lv));
  text.append(name, el('small', '', hint));
  row.append(icon(lot.id), text, el('i', '', `${lot.have}/${need}`));
  return row;
}

/** 그 재료로 만들면 어떤 물건이 되는지. */
export function results(spec: CraftedSpec, forge: Forge): string[] {
  const stack = { id: craftedItem(spec, forge.mats), count: 1, forge }, round = (n: number): number => Math.round(n * 10) / 10;
  const lasting = forge.part ? [`내구 ${forge.part.max}`] : [];
  if (spec.kind === 'weapon') {
    const made = weaponFor(stack)!;
    return [`피해 ${made.damage}`, `초당 ${round(1 / made.cooldown)}번`, ...(made.through ? [`${made.through + 1}마리 꿰뚫음`] : []), made.kind === 'ranged' ? `사거리 ${Math.round(made.range)}` : `길이 ${round(made.range)}`, ...lasting];
  }
  if (spec.kind === 'tool') {
    const t = toolFor(stack);
    if (spec.id === 'hammer') return [`Lv${Math.min(TOP_LEVEL, toolLevel(stack) + 1)} 재료까지`];
    return [spec.id === 'wrench' ? `고치는 힘 ${t.repair}` : `캐는 힘 ${t.power}`, ...(t.pace < 1 ? [`${Math.round((1 / t.pace - 1) * 100)}% 빠름`] : t.pace > 1 ? [`${Math.round((1 - 1 / t.pace) * 100)}% 느림`] : []), ...(spec.id === 'wrench' ? [] : [...(spec.id === 'pickaxe' ? [spec.metal === stack.id ? '티타늄까지' : '철까지'] : []), `재료 Lv${Math.min(TOP_LEVEL, toolLevel(stack) + 1)}까지`]), ...lasting];
  }
  const wearLines = (w: WearStats): string[] => [...(w.cut > 0.004 ? [`받는 피해 −${Math.round(w.cut * 100)}%`] : []), ...(w.gather ? [`캐는 시간 −${Math.round(w.gather * 100)}%`] : []), ...(TRIMS[stack.id]?.move ? [`이동 +${Math.round((w.move - 1) * 100)}%`] : [])];
  if (spec.id === 'backpack') return [`멀리서 캔 것 ×${Math.round(packFor(forge) * 100) / 100}`];
  if (spec.kind === 'wear') return [...wearLines(wearFor(stack)!), ...(Object.keys(CLIMATES) as Climate[]).flatMap((c) => { const g = wearShelter(stack, c); return g > 0 ? [shelterText(g, c)] : []; }), ...lasting];
  if (spec.kind === 'arrow') {
    const bow = weaponFor({ id: ItemId.Bow, count: 1 })!, shot = withArrow(bow, stack);
    return [`${spec.count}개`, `피해 ×${Math.round((shot.damage / bow.damage) * 100) / 100}`];
  }
  const food = foodFor(stack)!, was = foodFor({ id: spec.item, count: 1 })!;
  return [`체력 +${food.fullness}${food.fullness > was.fullness ? ' ▲' : ''}`, ...(food.buff ? [`${BUFF_NAMES[food.buff]} ${round(food.seconds / 60)}분`] : [])];
}

function assembleDetail(sim: GameSimulation, spec: CraftedSpec, picks: Lot[], roomy: boolean, state: BenchState, on: BenchActions): HTMLElement {
  const box = el('div', 'craft-detail bench');
  const mats = picks.map((l) => l.id), lvs = picks.map((l) => l.lv), craft = spec.kind === 'wear' ? 'tailor' : 'smith', level = sim.craftQuality(craft);
  const max = wearsOut(spec) ? durabilityOf(spec, { mats, lvs }, sim.craftLasting(craft)) : 0;
  const extra = roomy ? state.extras[spec.id] : undefined, keen = sim.hasUnlock('smith', CRAFT_FX.KEEN_AT);
  const forge: Forge = { mats, lvs, by: '', ...(keen && (max || spec.kind === 'arrow') ? { keen } : {}), ...(extra ? { extra } : {}), ...(spec.kind === 'food' ? { chef: [sim.perk('cook', 0), sim.perk('cook', 1)] as const } : {}), ...(max ? { part: { prep: 0, level, dur: max, max } } : {}) };
  const item = craftedItem(spec, mats), orderId = `arm:${spec.id}`;
  const busy = (sim.nights?.orders ?? []).some((o) => o.id === orderId && o.owner === sim.player.id);
  const title = el('div', 'craft-name', spec.metal === item ? `철 ${spec.name}` : spec.name);
  title.append(levelTag(Math.round(forgeLevel(forge))));
  box.append(head(stand(item, busy ? orderId : null), title, results(spec, forge)));
  box.append(busy ? steps() : el('p', 'craft-what', spec.desc));
  // 옷과 배낭은 입은 모습을 미리 보여 준다. 재료를 바꾸면 색도 바뀐다.
  if (spec.kind === 'wear') {
    const pack = spec.id === 'backpack', now = sim.player.outfit, tryOn = el('div', 'try-on');
    const [wear, main, lining, bag, bagMain, ...trims] = now, trimAt = [ItemId.Hat, ItemId.Gloves, ItemId.Shoes].indexOf(item);
    if (trimAt >= 0) trims[trimAt] = mats[0]!;
    const next: Outfit = trimAt >= 0 ? [wear, main, lining, bag, bagMain, trims[0] ?? ItemId.None, trims[1] ?? ItemId.None, trims[2] ?? ItemId.None] : pack ? [now[0], now[1], now[2], ItemId.Backpack, mats[0]!] : [item, mats[0]!, spec.id === 'hide_armor' ? ItemId.Fiber : mats[1]!, now[3], now[4]];
    tryOn.append(portrait(sim, next), ...(pack ? [portrait(sim, next, 'up')] : []));
    box.append(tryOn);
  }

  const slots = el('div', 'part-slots');
  spec.parts.forEach((p, i) => {
    const lot = picks[i]!, need = partCost(p, lot.id), have = sim.teamCount(lot.id, undefined, lot.lv);
    const cell = button(`part-slot${state.slot === i ? ' on' : ''}${have >= need ? '' : ' lack'}`, '', () => { state.slot = state.slot === i ? null : i; on.repaint(); });
    cell.title = `${p.name}: ${PROP_NAMES[p.prop]}`;
    cell.setAttribute('aria-pressed', String(state.slot === i));
    cell.append(el('small', '', p.name), icon(lot.id), levelTag(lot.lv), el('b', '', `${have > 999 ? '999+' : have}/${need}`), el('span', '', itemName(lot.id)));
    slots.append(cell);
  });
  if (roomy) {
    const need = extra ? extraCost(extra.id) : 0, have = extra ? sim.teamCount(extra.id, undefined, extra.lv) : 0, at = spec.parts.length;
    const cell = button(`part-slot extra${state.slot === at ? ' on' : ''}${have >= need ? '' : ' lack'}`, '', () => { state.slot = state.slot === at ? null : at; on.repaint(); });
    cell.title = '특성 칸: 특성만 얹는 재료 (비워도 돼요)';
    cell.setAttribute('aria-pressed', String(state.slot === at));
    cell.append(el('small', '', '특성'), ...(extra ? [icon(extra.id), levelTag(extra.lv), el('b', '', `${have > 999 ? '999+' : have}/${need}`), el('span', '', itemName(extra.id))] : [el('em', '', '+'), el('span', '', '빈칸')]));
    slots.append(cell);
  }
  const station = stationOf(spec, mats), away = station && !sim.nearStations().has(station) ? STATIONS[station] : null;
  const limit = sim.craftLimit(spec, mats), over = !away && Math.max(...lvs, extra?.lv ?? 1) > limit.lv;
  const lack = lackHints([...spec.parts.flatMap((p, i) => (sim.teamCount(mats[i]!) < partCost(p, mats[i]!) ? [mats[i]!] : [])), ...(spec.extra ?? []).filter((c) => sim.teamCount(c.id) < c.count).map((c) => c.id)]);
  // 고른 칸이 무엇을 바꾸는지 알린다. 고르기 전에는 모자란 재료를 얻는 법이 먼저다.
  const part = state.slot === null ? undefined : spec.parts[state.slot];
  box.append(slots, state.slot === null && lack ? lack : state.slot === null && !away && limit.by ? '' : el('p', 'craft-role', part ? `${part.name} — ${partRole(spec, part.prop)}` : state.slot === null ? '칸을 누르면 재료를 바꿔요. 재료 레벨이 높을수록 좋아져요' : '특성 — 비워 둬도 돼요'));

  if (!away && limit.by) box.append(el('p', `craft-limit${over ? ' over' : ''}`, limit.text));
  if (spec.kind !== 'food' && spec.id !== 'hammer') {
    const traits = el('ul', 'part-traits'), edge = bossEdge({ id: spec.item, forge });
    if (edge) traits.append(el('li', 'combo', `✦${edge.name} — ${edge.effect}`));
    for (const [trait, points] of Object.entries(traitPoints(forge)) as [Trait, number][]) {
      const effect = traitEffect(spec.kind, trait);
      if (effect && !(spec.kind === 'arrow' && MATERIALS[mats[0]!]?.trait !== trait)) traits.append(el('li', '', `${TRAIT_NAMES[trait]}${points >= 1.5 ? ' ▲' : ''} — ${effect}`));
    }
    if (spec.kind === 'weapon') for (const c of combosOf(forge)) traits.append(el('li', 'combo', `✦${c.name} — ${c.effect}`));
    if (traits.childElementCount) box.append(traits);
  }

  const cost = assembleCost(spec, mats, lvs, extra && { ...extra, count: extraCost(extra.id) }), foot = el('div', 'craft-mats');
  for (const e of spec.extra ?? []) {
    const have = sim.teamCount(e.id), cell = el('div', `craft-mat${have >= e.count ? '' : ' lack'}`);
    cell.append(icon(e.id), el('b', '', `${have}/${e.count}`), el('span', '', itemName(e.id)));
    foot.append(cell);
  }
  if (spec.chips) {
    const cell = el('div', `craft-mat${sim.chips >= spec.chips ? '' : ' lack'}`);
    cell.append(el('em', '', '칩'), el('b', '', `${sim.chips}/${spec.chips}`), el('span', '', '고대 칩'));
    foot.append(cell);
  }
  if (wearsOut(spec)) {
    const name = el('input', 'forge-name');
    name.maxLength = 12; name.placeholder = '이름 짓기 (선택)'; name.value = state.name;
    name.oninput = () => { state.name = name.value; };
    name.onkeydown = (event) => event.stopPropagation();
    foot.append(name);
  }
  if (wearsOut(spec) && sim.hasUnlock('smith', CRAFT_FX.MASTER_AT)) foot.append(el('small', 'craft-luck', `★ 다 만들면 ${Math.round(MASTERWORK.CHANCE * 100)}% 확률로 걸작`));
  const short = !!sim.shortOf(cost) || sim.chips < (spec.chips ?? 0);
  const buttons = el('div', 'craft-buttons');
  const make = button('go', away ? `${away} 곁에서` : over ? (limit.by === 'hammer' ? '작업 망치 필요' : '제작대 레벨 부족') : short ? '재료 부족' : busy ? '하나 더' : '만들기', () => { on.assemble(spec.id, mats, lvs, state.name, extra); if (!away && !short && !over) state.name = ''; });
  make.classList.toggle('off', !!away || short || over);
  buttons.append(make);
  if (busy) buttons.append(button('', '취소', () => on.cancel(orderId)));
  box.append(foot, buttons, mastery(sim, spec.kind === 'food' ? 'cook' : spec.kind === 'wear' ? 'tailor' : 'smith'));
  return box;
}

export const head = (picture: HTMLElement, name: HTMLElement, facts: readonly string[]): HTMLElement => {
  const row = el('div', 'bench-head'), text = el('div'), list = el('div', 'bench-facts');
  list.append(...facts.map((f) => el('span', '', f)));
  text.append(name, list);
  row.append(picture, text);
  return row;
};
export const stand = (item: ItemId, order: string | null): HTMLElement => {
  const box = el('div', 'craft-stand');
  if (order) { box.dataset.order = order; box.append(growingItem(item)); } else { const img = icon(item); img.className = 'craft-item'; box.append(img); }
  return box;
};
const steps = (): DocumentFragment => {
  const all = document.createDocumentFragment(), list = el('ol', 'craft-steps');
  list.append(...WORK_STAGES.map((name) => el('li', '', name)));
  all.append(list, el('div', 'craft-wait'));
  return all;
};
export function mastery(sim: GameSimulation, cat: CatId): HTMLElement {
  const level = sim.catLevel(cat), left = Math.ceil(catXpFor(level + 1) - sim.catXp(cat));
  return el('div', 'craft-mastery', `${CATS[cat].name} ${level}${level < CAT_TOP ? ` · 다음까지 ${left}` : ''}`);
}

/** 손질: 재료를 미리 다듬는다. 예약해 두고 다른 일을 해도 된다. */
export function renderProcessBench(sim: GameSimulation, state: BenchState, on: BenchActions): HTMLElement {
  const body = el('div', 'craft-body'), left = el('div', 'craft-list');
  const spec = PROCESSES.find((p) => p.id === state.process) ?? PROCESSES[0]!;
  for (const p of PROCESSES) {
    const closed = !sim.canProcess(p);
    const row = button(`lot-row${p === spec ? ' on' : ''}${closed ? ' short' : ''}`, '', () => { state.process = p.id; state.from = null; state.times = 1; on.repaint(); });
    row.setAttribute('aria-pressed', String(p === spec));
    const text = el('span');
    text.append(el('b', '', p.name), el('small', '', closed ? processNeed(p) : p.effect));
    row.append(icon(p.to), text);
    left.append(row);
  }
  const box = el('div', 'craft-detail bench'), orderId = `prep:${spec.id}`;
  const busy = (sim.nights?.orders ?? []).some((o) => o.id === orderId && o.owner === sim.player.id);
  const lots = spec.from.flatMap((id) => lotsOf(sim, id)).sort((a, b) => b.have - a.have);
  const from = lots.find((l) => l.id === state.from?.id && l.lv === state.from.lv) ?? lots[0]!;
  const also = (spec.also ?? []).map((a) => ({ ...a, have: sim.teamCount(a.id) }));
  const most = Math.min(PROCESS_MAX, Math.floor(from.have / spec.cost), ...also.map((a) => Math.floor(a.have / a.count))), times = Math.max(1, Math.min(state.times, most));
  box.append(head(stand(spec.to, busy ? orderId : null), el('div', 'craft-name', itemName(spec.to)), [`${Math.round(spec.seconds * times * sim.workPace('process') * 10) / 10}초`, `재료 ${also.reduce((sum, a) => sum + a.count * times, sim.processCost(spec, times))}개`]));
  box.append(busy ? steps() : el('p', 'craft-what', spec.effect));
  const list = el('div', 'process-from');
  for (const lot of lots) list.append(lotRow(lot, spec.cost * times, `→ ${itemName(spec.to)}`, lot === from, () => { state.from = { id: lot.id, lv: lot.lv }; on.repaint(); }));
  box.append(list);
  if (also.length) {
    const more = el('div', 'craft-mats');
    for (const a of also) {
      const cell = el('div', `craft-mat${a.have >= a.count * times ? '' : ' lack'}`);
      cell.append(icon(a.id), el('b', '', `${a.have > 999 ? '999+' : a.have}/${a.count * times}`), el('span', '', itemName(a.id)));
      more.append(cell);
    }
    box.append(more);
  }
  const count = el('div', 'process-count');
  const set = (n: number): void => { state.times = Math.max(1, Math.min(Math.max(1, most), n)); on.repaint(); };
  const minus = button('', '−', () => set(times - 1)), plus = button('', '+', () => set(times + 1)), all = button('', '최대', () => set(most));
  minus.setAttribute('aria-label', '하나 줄이기'); plus.setAttribute('aria-label', '하나 늘리기');
  count.append(minus, el('b', '', `${times}개`), plus, all);
  const away = !sim.nearStations().has('workshop'), locked = !sim.canProcess(spec), short = most < 1;
  const buttons = el('div', 'craft-buttons');
  const go = button('go', away ? '제작소 곁에서' : locked ? '스킬 창에서 배우기' : short ? '재료 부족' : '손질하기', () => on.process(spec.id, from.id, from.lv, times));
  go.classList.toggle('off', away || locked || short);
  buttons.append(go);
  if (busy) buttons.append(button('', '취소', () => on.cancel(orderId)));
  const lack = short ? lackHints([...(from.have < spec.cost ? [from.id] : []), ...also.filter((a) => a.have < a.count).map((a) => a.id)]) : null;
  box.append(...(lack ? [lack] : []), count, buttons, mastery(sim, spec.skill === 'cook' ? 'cook' : 'process'));
  body.append(left, box);
  return body;
}
