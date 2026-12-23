/** 채집 창: 캐는 물건을 가운데 육각형에 두고, 나오는 재료를 벌집처럼 둘레에 붙인다. */
import { getItemDefinition } from '../../core/items/itemTypes';
import { TRAITS, type Yield } from '../../core/simulation/gathering';
import { getItemIconUrl } from './pixelUiSprites';

/** 육각형의 반지름과 칸 사이 틈(화면 픽셀). */
const R = 46, GAP = 5;
const STEP = R * Math.sqrt(3) + GAP;
const corners = (r: number): string => Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 - 120) * Math.PI / 180;
  return `${(Math.cos(a) * r + R).toFixed(1)},${(Math.sin(a) * r + R).toFixed(1)}`;
}).join(' ');

function hex(className: string, angle: number | null): HTMLElement {
  const el = document.createElement('div');
  el.className = `hex ${className}`;
  const a = (angle ?? 0) * Math.PI / 180, d = angle === null ? 0 : STEP;
  el.style.left = `${Math.round(Math.cos(a) * d)}px`; el.style.top = `${Math.round(Math.sin(a) * d)}px`;
  el.innerHTML = `<svg viewBox="0 0 ${R * 2} ${R * 2}"><polygon class="hex-face" points="${corners(R - 2)}"/><polygon class="hex-line" points="${corners(R - 6)}"/></svg>`;
  return el;
}

/** side: 재료를 펼칠 쪽(1 오른쪽, -1 왼쪽). 내 캐릭터를 가리지 않게 반대쪽으로 펼친다. */
export function gatherHexes(title: string, items: readonly Yield[], side: 1 | -1): HTMLElement[] {
  const angles = side > 0 ? [-30, 30, -90, 90, 210, 150] : [210, 150, -90, 90, -30, 30];
  const core = hex('hex-core', null);
  core.querySelector('svg')!.insertAdjacentHTML('beforeend', `<polygon class="hex-fill" pathLength="100" points="${corners(R - 2)}"/>`);
  const plate = document.createElement('div'); plate.className = side > 0 ? 'hex-title' : 'hex-title hex-title-left';
  const name = document.createElement('b'); name.textContent = title;
  const percent = document.createElement('span');
  plate.append(name, percent);
  const cells = items.slice(0, 6).map(({ id, count, chance }, i) => {
    const el = hex(chance === undefined ? 'hex-item' : 'hex-item hex-rare', angles[i]!);
    el.style.setProperty('--i', String(i));
    const icon = document.createElement('img'); icon.src = getItemIconUrl(id); icon.alt = '';
    const amount = document.createElement('i'); amount.textContent = chance === undefined ? `×${count}` : '가끔';
    const label = document.createElement('span'); label.textContent = getItemDefinition(id).displayName;
    el.append(icon, amount, label);
    const trait = TRAITS[id];
    if (trait) { const tag = document.createElement('em'); tag.textContent = trait; el.append(tag); }
    return el;
  });
  // 빈 칸도 두 개는 흐리게 그려 벌집처럼 이어 보이게 한다.
  const empty = angles.slice(cells.length, Math.min(4, cells.length + 2)).filter((a) => a !== 90).map((a) => hex('hex-empty', a));
  return [...empty, core, ...cells, plate];
}

export function setGatherProgress(root: HTMLElement, done: number): void {
  const fill = root.querySelector<SVGPolygonElement>('.hex-fill'), percent = root.querySelector('.hex-title span');
  if (fill) fill.style.strokeDashoffset = String(100 - done);
  if (percent) percent.textContent = `${Math.round(done)}%`;
}
