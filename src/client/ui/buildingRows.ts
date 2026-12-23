import { BENCH_NAMES, BUILDINGS, BUILD_SECONDS, DIRECT_BUILDINGS, DRAG_BUILDINGS, getItemDefinition, type GameSimulation, type ItemId } from '../../core';
import { getItemIconUrl } from './pixelUiSprites';

const duration = (seconds: number): string => seconds >= 60 ? `${Math.ceil(seconds / 60)}분` : `${Math.ceil(seconds)}초`;

/** 제작 화면의 '건물' 칸. 지금 만들 수 있는 것만 보여 주고, 잠긴 것과 조건은 안내서에 있다. 그린 줄 수를 돌려준다. */
export function renderBuildingRows(panel: HTMLElement, sim: GameSimulation, filter: string,
  on: { order: (id: string, count: number) => void; cancel: (id: string) => void; help: (item: ItemId) => void }): number {
  if (!sim.nights || !sim.coreCoord || filter === 'equipment') return 0;
  const tier = sim.benchTier(), near = tier > 0;
  const orders = sim.nights.orders ?? [];
  const making = sim.nights.workshops?.length ?? 0;
  const rows = BUILDINGS.map((b) => {
    const direct = DIRECT_BUILDINGS.has(b.id);
    const affordable = b.cost.every((c) => sim.teamCount(c.id) >= c.count) && sim.chips >= (b.chips ?? 0);
    const bench = b.bench ?? 1, here = direct || tier >= bench;
    const mine = orders.map((o, i) => ({ o, i })).filter(({ o }) => o.id === b.id && o.owner === sim.player.id);
    return { b, direct, affordable, here, bench, can: affordable && here, mine };
  }).filter((r) => !sim.lockedBy(r.b.id) && (filter !== 'craftable' || r.can));
  if (!rows.length) return 0;

  const label = document.createElement('div');
  label.className = 'inv-section-label';
  label.textContent = near ? '건물 (만들면 가방에 들어와요)' : '건물 (제작소 곁에서 만들어요)';
  panel.appendChild(label);

  for (const { b, direct, affordable, here, bench, can, mine } of rows) {
    const row = document.createElement('div');
    row.className = 'recipe-row';
    const left = document.createElement('div');
    left.className = 'recipe-left';
    const icon = document.createElement('img');
    icon.className = 'recipe-icon';
    icon.src = getItemIconUrl(b.item);
    icon.alt = '';
    icon.draggable = false;
    const running = mine.find(({ i }) => i < making);
    const note = mine.length ? `만드는 중 ${mine.length}${running ? ` (${duration(running.o.left)})` : ''}` : direct ? '바로 만들어요' : duration(BUILD_SECONDS[b.id] ?? 10);
    const info = document.createElement('div');
    info.innerHTML = `<div class="recipe-name">${b.name} <small>${b.size && b.size.w * b.size.h > 1 ? `${b.size.w}×${b.size.h}칸 · ` : ''}${note}</small></div><div class="recipe-ings">${b.cost.map((c) => {
      const owned = sim.teamCount(c.id);
      return `<span class="${owned >= c.count ? 'ing-ok' : 'ing-missing'}">${getItemDefinition(c.id).displayName} ${owned}/${c.count}</span>`;
    }).join(' · ')}${b.chips ? ` · <span class="${sim.chips >= b.chips ? 'ing-ok' : 'ing-missing'}">고대 칩 ${sim.chips}/${b.chips}</span>` : ''}</div>`;
    const help = document.createElement('button');
    help.type = 'button';
    help.className = 'recipe-help';
    help.textContent = '?';
    help.setAttribute('aria-label', `${b.name} 안내서에서 보기`);
    help.onclick = () => on.help(b.item);
    info.querySelector('.recipe-name')!.append(' ', help);
    left.append(icon, info);

    const actions = document.createElement('div');
    actions.className = 'recipe-actions';
    const add = (text: string, enabled: boolean, run: () => void): void => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn ${enabled ? 'btn-primary' : 'btn-disabled'}`;
      button.textContent = text;
      button.onclick = run;
      actions.appendChild(button);
    };
    add(here ? '제작' : `${BENCH_NAMES[bench]} 곁에서`, can, () => on.order(b.id, 1));
    if (DRAG_BUILDINGS.has(b.id) && here) add('×10', affordable, () => on.order(b.id, 10));
    if (mine.length) add('취소', true, () => on.cancel(b.id));
    row.append(left, actions);
    panel.appendChild(row);
  }
  return rows.length;
}
