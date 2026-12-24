/** 채집 창: 캐는 물건을 가운데 육각형에 두고, 나오는 재료를 벌집처럼 둘레에 붙인다. 칸을 누르면 그 재료를 하나씩 캔다. */
import { getItemDefinition, type ItemId } from '../../core/items/itemTypes';
import { TRAITS, findsOf, leftOf, sureOf, type GatherState, type Yield } from '../../core/simulation/gathering';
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

/** side: 재료를 펼칠 쪽(1 오른쪽, -1 왼쪽). 내 캐릭터를 가리지 않게 반대쪽으로 펼친다. */
export function gatherHexes(title: string, items: readonly Yield[], gather: Pick<GatherState, 'base' | 'pick' | 'got'>, side: 1 | -1, pick: (id: ItemId) => void): HTMLElement[] {
  const angles = side > 0 ? [-30, 30, -90, 90, 210, 150] : [210, 150, -90, 90, -30, 30];
  const core = hex('hex-core', null);
  const plate = document.createElement('div'); plate.className = side > 0 ? 'hex-title' : 'hex-title hex-title-left';
  const name = document.createElement('b'); name.textContent = title;
  const percent = document.createElement('span'); percent.textContent = gather.pick === null ? '칸을 눌러 캐기' : '하나씩 캐는 중';
  plate.append(name, percent);
  const finds = findsOf(items);
  if (finds.length) {
    const luck = document.createElement('small');
    luck.append('운 좋으면 ', ...finds.map(({ id }) => { const img = document.createElement('img'); img.src = getItemIconUrl(id); img.alt = getItemDefinition(id).displayName; img.title = img.alt; return img; }));
    plate.append(luck);
  }
  const cells = sureOf(items).slice(0, 6).map((y, i) => {
    const { id } = y, left = leftOf(y, gather.got);
    const el = hex('hex-item', angles[i]!) as HTMLButtonElement;
    el.type = 'button';
    el.classList.toggle('picked', gather.pick === id);
    el.disabled = left <= 0;
    el.dataset.item = String(id);
    // 좌클릭이든 우클릭이든 누르는 순간 고른다.
    el.addEventListener('pointerdown', (event) => { event.preventDefault(); pick(id); });
    el.addEventListener('contextmenu', (event) => event.preventDefault());
    el.style.setProperty('--i', String(i));
    const icon = document.createElement('img'); icon.src = getItemIconUrl(id); icon.alt = '';
    const amount = document.createElement('i'); amount.textContent = `×${left}`;
    const label = document.createElement('span'); label.textContent = getItemDefinition(id).displayName;
    el.append(icon, amount, label);
    const trait = TRAITS[id];
    if (trait) { const tag = document.createElement('em'); tag.textContent = trait; el.append(tag); }
    return el;
  });
  // 세 칸이 안 되면 빈 칸을 흐리게 그려 벌집처럼 이어 보이게 한다.
  const empty = angles.slice(cells.length, 3).map((a) => hex('hex-empty', a));
  return [...empty, core, ...cells, plate];
}

/** done이 null이면 아직 고르지 않았다. */
export function setGatherProgress(root: HTMLElement, done: number | null): void {
  const fill = root.querySelector<SVGPolygonElement>('.picked .hex-fill');
  if (done === null) return;
  if (fill) fill.style.strokeDashoffset = String(100 - done);
}
