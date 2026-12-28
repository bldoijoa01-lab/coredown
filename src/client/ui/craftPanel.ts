import { BENCH_NAMES, BUILDINGS, BUILD_SECONDS, DIRECT_BUILDINGS, DRAG_BUILDINGS, ItemCategory, findBuilding, getItemDefinition, type GameSimulation, type ItemId } from '../../core';
import { isRecipeRevealed, nextMaterial } from '../../core/items/recipeReveal';
import { buildingNeeds, buildingStats, lackHints, whatIs, whereFrom } from './craftHints';
import { getItemIconUrl } from './pixelUiSprites';
import { orderDone, workStage, WORK_STAGES } from './workStages';

/** 받침이 있으면 '을', 없으면 '를'. */
const objectParticle = (word: string): string => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 === 0 ? '를' : '을';
};

/** 제작 창: 왼쪽 칸에서 물건을 고르면 오른쪽에 재료 칸과 만드는 과정이 보인다. */
export type CraftTab = 'all' | 'building' | 'gear' | 'food' | 'forge' | 'mod' | 'prep' | 'me';
type Group = 'building' | 'gear' | 'food';
const GROUP_NAMES: Record<Group, string> = { building: '건물', gear: '장비·탄약', food: '요리' };

export interface CraftEntry {
  readonly key: string;
  readonly id: string;
  readonly group: Group;
  readonly item: ItemId;
  readonly name: string;
  readonly cost: readonly { readonly id: ItemId; readonly count: number }[];
  readonly chips: number;
  /** 있어야 할 자리에 있지 않으면 그 제작대의 이름. */
  readonly away: string | null;
  readonly affordable: boolean;
  /** 만드는 데 걸리는 초. 0이면 바로. */
  readonly seconds: number;
  readonly note: string;
}

export interface CraftActions {
  craft(entry: CraftEntry, count: number, from: HTMLElement): void;
  cancel(id: string): void;
  help(item: ItemId): void;
  tab(tab: CraftTab): void;
  select(key: string): void;
  showAll(): void;
  close(): void;
}

const STATION_NAMES: Record<string, string> = { workshop: BENCH_NAMES[1], advanced: BENCH_NAMES[2], elite: BENCH_NAMES[3], cook: '조리대', alloy: '합금로', furnace: '용광로' };
const time = (seconds: number): string => seconds >= 60 ? `${Math.floor(seconds / 60)}분${seconds % 60 >= 1 ? ` ${Math.floor(seconds % 60)}초` : ''}` : `${Math.ceil(seconds)}초`;

/** 지금 만들 수 있거나 곧 만들 수 있는 것. 잠긴 것은 넣지 않는다. */
export function craftEntries(sim: GameSimulation, showAll: boolean): CraftEntry[] {
  const enough = (cost: CraftEntry['cost'], chips: number): boolean => cost.every((c) => sim.teamCount(c.id) >= c.count) && sim.chips >= chips;
  const tier = sim.benchTier(), stations = sim.nearStations();
  const buildings: CraftEntry[] = !sim.nights || !sim.coreCoord ? [] : BUILDINGS.filter((b) => !sim.lockedBy(b.id)).map((b) => {
    const direct = DIRECT_BUILDINGS.has(b.id), bench = b.bench ?? 1, chips = b.chips ?? 0, cost = sim.buildCost(b);
    return { key: `b:${b.id}`, id: b.id, group: 'building', item: b.item, name: b.name, cost, chips,
      away: direct || tier >= bench ? null : BENCH_NAMES[bench], affordable: enough(cost, chips), seconds: direct ? 0 : Math.round((BUILD_SECONDS[b.id] ?? 10) * sim.workPace('build')),
      note: b.size && b.size.w * b.size.h > 1 ? `${b.size.w}×${b.size.h}칸` : '' };
  });
  const making = new Set((sim.nights?.orders ?? []).filter((o) => o.owner === sim.player.id).map((o) => o.id));
  const recipes: CraftEntry[] = sim.crafting.recipes
    .filter((r) => !(r.requiredTech && !sim.unlockedTechs.has(r.requiredTech)) && !sim.coreLockedRecipe(r))
    .map((r) => ({ key: `r:${r.id}`, id: r.id, group: getItemDefinition(r.outputId).category === ItemCategory.Food ? 'food' as const : 'gear' as const,
      item: r.outputId, name: r.displayName, cost: r.ingredients, chips: r.chips ?? 0,
      away: r.station && !stations.has(r.station) ? STATION_NAMES[r.station] ?? '제작대' : null, affordable: enough(r.ingredients, r.chips ?? 0), seconds: sim.gearSeconds(r),
      note: r.outputCount > 1 ? `${r.outputCount}개씩` : '', shown: showAll || making.has(r.id) || isRecipeRevealed(r, sim.guideFlags, sim.unlockedTechs) }))
    .filter((e) => e.shown || (e.affordable && !e.away));
  const by = (group: Group): CraftEntry[] => recipes.filter((e) => e.group === group);
  // 제작소 곁에서는 건물을, 그 밖에서는 도구·무기(창)를 앞에 둔다.
  return tier > 0 ? [...buildings, ...by('gear'), ...by('food')] : [...by('gear'), ...buildings, ...by('food')];
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};
const image = (id: ItemId, className: string): HTMLImageElement => {
  const img = el('img', className);
  img.src = getItemIconUrl(id); img.alt = ''; img.draggable = false;
  return img;
};
/** 만들어지는 물건: 흐린 밑그림 위로 아래부터 색이 차오른다. `--done`은 0~1. */
export function growingItem(id: ItemId): HTMLElement {
  const box = el('span', 'growing');
  box.append(image(id, 'growing-plan'), image(id, 'growing-real'));
  return box;
}

export function renderCraftPanel(sim: GameSimulation, state: { tab: CraftTab; selected: string; showAll: boolean }, bench: { readonly forge: () => HTMLElement; readonly mod: () => HTMLElement; readonly prep: () => HTMLElement; readonly me: () => HTMLElement } | null, on: CraftActions): HTMLElement {
  const panel = el('div', 'panel craft-col store-crate');
  const head = el('div', 'panel-header');
  const close = el('button', 'btn', 'X');
  close.setAttribute('aria-label', '제작 창 닫기');
  close.onclick = () => on.close();
  head.append(el('span', '', '만들기'), close);

  const entries = craftEntries(sim, state.showAll);
  const special = (tab: CraftTab): tab is 'forge' | 'mod' | 'prep' | 'me' => tab === 'forge' || tab === 'mod' || tab === 'prep' || tab === 'me';
  const tab = special(state.tab) && !bench ? 'all' : state.tab;
  const tabs = el('div', 'craft-tabs');
  for (const [id, label] of [['forge', '골라 만들기'], ['mod', '개조'], ['all', '전체'], ['building', '건물'], ['gear', '장비·탄약'], ['food', '요리'], ['prep', '손질'], ['me', '캐릭터']] as const) {
    if (special(id) ? !bench : id !== 'all' && !entries.some((e) => e.group === id)) continue;
    const button = el('button', id === tab ? 'on' : '', label);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(id === tab));
    button.onclick = () => on.tab(id);
    tabs.append(button);
  }
  panel.append(head, tabs);
  if (special(tab)) { panel.append(bench![tab]()); return panel; }

  const shown = entries.filter((e) => tab === 'all' || e.group === tab);
  const chosen = shown.find((e) => e.key === state.selected) ?? shown.find((e) => e.affordable && !e.away) ?? shown[0];
  const body = el('div', 'craft-body');
  const list = el('div', 'craft-list');
  const orders = sim.nights?.orders ?? [];
  let group: Group | null = null, grid = el('div');
  for (const e of shown) {
    if (e.group !== group) {
      group = e.group;
      grid = el('div', 'craft-grid');
      if (tab === 'all') list.append(el('div', 'craft-group', GROUP_NAMES[group]));
      list.append(grid);
    }
    const cell = el('button', `craft-cell${e === chosen ? ' on' : ''}${e.affordable && !e.away ? '' : ' short'}`);
    cell.type = 'button';
    cell.title = e.name;
    cell.setAttribute('aria-label', `${e.name}${e.away ? ` · ${e.away} 곁에서` : e.affordable ? '' : ' · 재료 부족'}`);
    cell.setAttribute('aria-pressed', String(e === chosen));
    cell.append(image(e.item, ''));
    const mine = orders.filter((o) => o.id === e.id && o.owner === sim.player.id).length;
    if (mine) cell.append(el('i', '', String(mine)));
    cell.onclick = () => on.select(e.key);
    grid.append(cell);
  }
  const hidden = sim.crafting.recipes.filter((r) => !isRecipeRevealed(r, sim.guideFlags, sim.unlockedTechs)).length;
  if (hidden > 0) {
    const next = nextMaterial(sim.crafting.recipes, sim.guideFlags, sim.unlockedTechs);
    const more = el('button', 'craft-more', state.showAll ? '지금 쓸 것만 보기' : `${next ? `${next.name}${objectParticle(next.name)} 얻으면 ${next.opens}개 더 열려요 · ` : ''}모두 보기 +${hidden}`);
    more.type = 'button';
    more.onclick = () => on.showAll();
    list.append(more);
  }
  body.append(list);
  if (chosen) body.append(detail(sim, chosen, on));
  panel.append(body);
  return panel;
}

function detail(sim: GameSimulation, e: CraftEntry, on: CraftActions): HTMLElement {
  const box = el('div', 'craft-detail');
  const orders = (sim.nights?.orders ?? []).filter((o) => o.id === e.id && o.owner === sim.player.id);
  const stand = el('div', 'craft-stand');
  if (orders.length) { stand.dataset.order = e.id; stand.append(growingItem(e.item)); }
  else stand.append(image(e.item, 'craft-item'));
  const title = el('div', 'craft-name', e.name);
  const help = el('button', 'recipe-help', '?');
  help.type = 'button';
  help.setAttribute('aria-label', `${e.name} 안내서에서 보기`);
  help.onclick = () => on.help(e.item);
  title.append(help);
  const facts = el('div', 'craft-facts', [e.seconds ? `${time(e.seconds)} 걸려요${e.group === 'building' ? '' : ' · 만드는 동안 못 움직여요'}` : '바로 만들어요', e.note].filter(Boolean).join(' · '));
  box.append(stand, title, facts);
  const spec = e.group === 'building' ? findBuilding(e.id) : undefined, stats = spec && buildingStats(spec);
  if (stats) box.append(el('div', 'craft-stats', stats));

  if (orders.length) {
    const steps = el('ol', 'craft-steps');
    steps.append(...WORK_STAGES.map((name) => el('li', '', name)));
    box.append(steps, el('div', 'craft-wait'));
  } else {
    box.append(el('p', 'craft-what', spec ? spec.desc : whatIs(e.item)));
    const needs = spec && buildingNeeds(spec);
    if (needs) box.append(el('p', 'craft-needs', needs));
  }

  const mats = el('div', 'craft-mats');
  for (const c of e.cost) {
    const owned = sim.teamCount(c.id), name = getItemDefinition(c.id).displayName;
    const cell = el('div', `craft-mat${owned >= c.count ? '' : ' lack'}`);
    cell.dataset.item = String(c.id);
    cell.title = `${name} ${owned}/${c.count} — ${whereFrom(c.id)}`;
    cell.append(image(c.id, ''), el('b', '', `${owned > 999 ? '999+' : owned}/${c.count}`), el('span', '', name));
    mats.append(cell);
  }
  if (e.chips) {
    const cell = el('div', `craft-mat${sim.chips >= e.chips ? '' : ' lack'}`);
    cell.append(el('em', '', '칩'), el('b', '', `${sim.chips}/${e.chips}`), el('span', '', '고대 칩'));
    mats.append(cell);
  }
  const buttons = el('div', 'craft-buttons');
  const add = (label: string, enabled: boolean, run: (button: HTMLElement) => void, className = ''): void => {
    const button = el('button', className, label);
    button.type = 'button';
    button.classList.toggle('off', !enabled);
    button.onclick = () => run(button);
    buttons.append(button);
  };
  const can = e.affordable && !e.away;
  // 못 만들 때도 누를 수 있어야 까닭을 알림으로 들려준다.
  add(e.away ? `${e.away} 곁에서` : !e.affordable ? '재료 부족' : orders.length ? '하나 더' : '만들기', can, () => on.craft(e, 1, box), 'go');
  if (e.group === 'building' && DRAG_BUILDINGS.has(e.id) && !e.away) add('×10', can, () => on.craft(e, 10, box));
  if (orders.length) add('취소', true, () => on.cancel(e.id));
  box.append(mats);
  const lack = lackHints(e.cost.filter((c) => sim.teamCount(c.id) < c.count).map((c) => c.id));
  if (lack) box.append(lack);
  box.append(buttons);
  return box;
}

/** 창을 다시 그리지 않고 만드는 과정만 움직인다. */
export function updateCraftProgress(root: HTMLElement, sim: GameSimulation): void {
  const stand = root.querySelector<HTMLElement>('.craft-stand[data-order]');
  if (!stand) return;
  const id = stand.dataset.order!, orders = sim.nights?.orders ?? [];
  const hand = sim.handOrders().some((o) => o.id === id);
  const own = sim.making(), jobs = hand ? own ? [{ order: own, helpers: [] }] : [] : sim.workJobs();
  const job = jobs.find((j) => j.order.id === id && j.order.owner === sim.player.id);
  const mine = orders.filter((o) => o.id === id && o.owner === sim.player.id).length;
  const done = job ? orderDone(sim, job.order) : 0;
  stand.classList.toggle('working', !!job);
  stand.style.setProperty('--done', done.toFixed(3));
  const stage = job ? workStage(done) : -1;
  root.querySelectorAll('.craft-steps li').forEach((li, i) => {
    li.classList.toggle('now', i === stage);
    li.classList.toggle('done', i < stage);
  });
  const wait = root.querySelector('.craft-wait');
  if (!wait) return;
  const waiting = (hand ? sim.handOrders() : orders.filter((o) => findBuilding(o.id))).filter((o) => !jobs.some((j) => j.order === o));
  const ahead = jobs.length + waiting.findIndex((o) => o.id === id && o.owner === sim.player.id);
  const speed = job?.helpers.length ? sim.helpSpeed : 1;
  const text = !job ? (jobs.length ? `앞에 ${Math.max(1, ahead)}개 기다려요` : '제작소가 없어 멈췄어요')
    : `${time(Math.max(0, job.order.left / speed))} 남음${job.helpers.length ? ' · 거드는 중' : hand ? '' : ' · 곁에 있으면 빨라요'}${mine > 1 ? ` · ${mine}개` : ''}`;
  if (wait.textContent !== text) wait.textContent = text;
}
