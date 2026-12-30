/** 채집 창: 캐는 물건을 가운데 육각형에 두고, 나오는 재료를 벌집처럼 둘레에 붙인다. 칸을 누를 때마다 그 재료가 하나씩 예약되고 차례로 캔다. */
import { getItemDefinition, type ItemId } from '../../core/items/itemTypes';
import { TRAITS, findsOf, leftOf, sureOf, plannedOf, toolLabel, type GatherPick, type GatherState, type Yield } from '../../core/simulation/gathering';
import { getItemIconUrl } from './pixelUiSprites';

/** 육각형의 반지름과 칸 사이 틈(화면 픽셀). */
const R = 46, GAP = 5;
const STEP = R * Math.sqrt(3) + GAP;
const corners = (r: number): string => Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 - 120) * Math.PI / 180;
  return `${(Math.cos(a) * r + R).toFixed(1)},${(Math.sin(a) * r + R).toFixed(1)}`;
}).join(' ');

function hex(className: string, angle: number | null): HTMLElement {
  const el = document.createElement(className === 'hex-item' ? 'button' : 'div');
  el.className = `hex ${className}`;
  const a = (angle ?? 0) * Math.PI / 180, d = angle === null ? 0 : STEP;
  el.style.left = `${Math.round(Math.cos(a) * d)}px`; el.style.top = `${Math.round(Math.sin(a) * d)}px`;
  el.innerHTML = `<svg viewBox="0 0 ${R * 2} ${R * 2}"><polygon class="hex-face" points="${corners(R - 2)}"/><polygon class="hex-line" points="${corners(R - 6)}"/><polygon class="hex-fill" pathLength="100" points="${corners(R - 2)}"/></svg>`;
  return el;
}

/** 칸에 함께 보일 것: 잠겼는지와, 지금 도구로 캐면 나오는 레벨. */
export interface HexTool { readonly lock: string | null; readonly lv: number }

/** 예약한 차례. 이어진 같은 재료는 묶어 보이고, 누르면 그 재료를 하나 뺀다. */
function queueLine(gather: Pick<GatherState, 'pick' | 'queue'>, pick: (id: ItemId, how: GatherPick) => void): HTMLElement | null {
  if (gather.pick === null) return null;
  const runs: { id: ItemId; count: number }[] = [];
  for (const id of [gather.pick, ...gather.queue]) { const last = runs.at(-1); if (last?.id === id) last.count++; else runs.push({ id, count: 1 }); }
  const line = document.createElement('div'); line.className = 'hex-queue';
  line.append(...runs.slice(0, 6).map(({ id, count }) => {
    const chip = document.createElement('button'); chip.type = 'button';
    chip.title = `${getItemDefinition(id).displayName} 하나 빼기`;
    const icon = document.createElement('img'); icon.src = getItemIconUrl(id); icon.alt = getItemDefinition(id).displayName;
    chip.append(icon, String(count));
    chip.addEventListener('pointerdown', (event) => { event.preventDefault(); pick(id, 'drop'); });
    chip.addEventListener('contextmenu', (event) => event.preventDefault());
    return chip;
  }));
  if (runs.length > 6) line.append('…');
  return line;
}

/** side: 재료를 펼칠 쪽(1 오른쪽, -1 왼쪽). 내 캐릭터를 가리지 않게 반대쪽으로 펼친다. */
export function gatherHexes(title: string, items: readonly Yield[], gather: Pick<GatherState, 'base' | 'pick' | 'queue' | 'got'>, side: 1 | -1, raw: number, tools: ReadonlyMap<ItemId, HexTool>, pick: (id: ItemId, how: GatherPick) => void): HTMLElement[] {
  const angles = side > 0 ? [-30, 30, -90, 90, 210, 150] : [210, 150, -90, 90, -30, 30];
  const core = hex('hex-core', null);
  const plate = document.createElement('div'); plate.className = side > 0 ? 'hex-title' : 'hex-title hex-title-left';
  const name = document.createElement('b'); name.textContent = title;
  const percent = document.createElement('span'); percent.textContent = gather.pick === null ? '누른 만큼 캐기 · 가운데는 모두' : `${gather.queue.length + 1}개 캐는 중`;
  plate.append(name, percent);
  // 도구가 모자라 레벨이 깎이면 어떤 도구를 더 좋게 만들어야 하는지 알린다.
  const weak = sureOf(items).find((y) => y.tool && !y.scrap && !tools.get(y.id)?.lock && (tools.get(y.id)?.lv ?? raw) < raw);
  if (weak) { const warn = document.createElement('small'); warn.className = 'hex-weak'; warn.textContent = `더 높은 레벨의 ${toolLabel({ tool: weak.tool })} 필요`; plate.append(warn); }
  const finds = findsOf(items).filter((y) => !tools.get(y.id)?.lock);
  if (finds.length) {
    const luck = document.createElement('small');
    luck.append('운 좋으면 ', ...finds.map(({ id }) => { const img = document.createElement('img'); img.src = getItemIconUrl(id); img.alt = getItemDefinition(id).displayName; img.title = img.alt; return img; }));
    plate.append(luck);
  }
  // 지금 캘 수 있는 칸을 앞에 둔다.
  const order = sureOf(items).sort((a, b) => Number(!!tools.get(a.id)?.lock) - Number(!!tools.get(b.id)?.lock));
  const cells = order.slice(0, 6).map((y, i) => {
    const { id } = y, left = leftOf(y, gather.got), { lock, lv } = tools.get(id) ?? { lock: null, lv: raw };
    const el = hex('hex-item', angles[i]!) as HTMLButtonElement;
    el.type = 'button';
    el.classList.toggle('picked', gather.pick === id);
    el.classList.toggle('locked', !!lock);
    el.disabled = left <= 0;
    el.dataset.item = String(id);
    if (!lock) el.title = '누를 때마다 하나씩 더 캐요. Shift를 누른 채 누르면 있는 만큼.';
    // 좌클릭이든 우클릭이든 누르는 순간 고른다.
    el.addEventListener('pointerdown', (event) => { event.preventDefault(); pick(id, event.shiftKey ? 'all' : 'one'); });
    el.addEventListener('contextmenu', (event) => event.preventDefault());
    el.style.setProperty('--i', String(i));
    const planned = plannedOf(gather, id);
    const icon = document.createElement('img'); icon.src = getItemIconUrl(id); icon.alt = '';
    const amount = document.createElement('i'); amount.textContent = planned > left ? `${planned}개` : planned ? `${planned}/${left}` : `×${left}`;
    amount.classList.toggle('planned', planned > 0);
    const label = document.createElement('span'); label.textContent = getItemDefinition(id).displayName;
    el.append(icon, amount, label);
    const trait = TRAITS[id];
    if (lock) {
      const need = document.createElement('em'); need.className = 'hex-need'; need.textContent = lock;
      const bolt = document.createElement('b'); bolt.className = 'hex-lock';
      el.append(need, bolt);
      el.title = `${lock} 필요`;
      return el;
    }
    const level = document.createElement('u'); level.className = `lv lv${lv}`; level.textContent = `Lv${lv}`; el.append(level);
    if (trait) { const tag = document.createElement('em'); tag.textContent = trait; el.append(tag); }
    return el;
  });
  // 세 칸이 안 되면 빈 칸을 흐리게 그려 벌집처럼 이어 보이게 한다.
  const empty = angles.slice(cells.length, 3).map((a) => hex('hex-empty', a));
  const line = queueLine(gather, pick);
  if (!line) return [...empty, core, ...cells, plate];
  line.classList.toggle('left', side < 0);
  line.classList.toggle('low', cells.length > 3);
  return [...empty, core, ...cells, plate, line];
}

/** done이 null이면 아직 고르지 않았다. */
export function setGatherProgress(root: HTMLElement, done: number | null): void {
  const fill = root.querySelector<SVGPolygonElement>('.picked .hex-fill');
  if (done === null) return;
  if (fill) fill.style.strokeDashoffset = String(100 - done);
}
