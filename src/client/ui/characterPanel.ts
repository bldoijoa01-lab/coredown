/** 캐릭터 탭: 왼쪽은 지금 모습과 입은 것, 오른쪽은 스탯 넷과 요리 숙련. */
import { COOK, COOK_TOP, ItemId, STATS, STAT_IDS, STAT_TOP, getItemDefinition, statBoost, statXpFor, type GameSimulation } from '../../core';
import { packFor, wearFor, wornSlot } from '../../core/combat/forge';
import type { Outfit } from '../../core/combat/outfit';
import { BAG } from '../../core/items/bag';
import { finePlayer } from '../render/fineCreatures';
import { lookOf } from '../render/outfitLook';
import { unlockLine } from './jobPanel';
import { getItemIconUrl } from './pixelUiSprites';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

/** 그 옷차림을 한 내 캐릭터. */
export function portrait(sim: GameSimulation, outfit: Outfit, facing: 'down' | 'up' = 'down'): HTMLCanvasElement {
  const { color, visorColor } = sim.player;
  const canvas = finePlayer(visorColor ? color : undefined, visorColor, facing, 0, lookOf(outfit));
  canvas.classList.add('portrait');
  return canvas;
}

/** 펼쳐 둔 해금 표. 창을 다시 그려도 그대로 둔다. */
const opened = new Set<string>();

export const characterSignature = (sim: GameSimulation): string => `${STAT_IDS.map((id) => Math.floor(sim.statXp(id))).join()}|${sim.cookXp()}|${sim.jobOf() ?? ''}|${sim.player.color}${sim.player.visorColor ?? ''}`;

export function renderCharacterPanel(sim: GameSimulation, chooseJob: () => void): HTMLElement {
  const body = el('div', 'craft-body character'), me = el('div', 'me'), looks = el('div', 'me-looks');
  looks.append(portrait(sim, sim.player.outfit), portrait(sim, sim.player.outfit, 'up'));
  me.append(looks);
  const job = sim.jobOf();
  if (job) me.append(el('div', 'me-job', `직업 ${STATS[job].icon} ${STATS[job].name}`));
  else { const pick = el('button', 'me-job pick', '직업 고르기'); pick.type = 'button'; pick.onclick = chooseJob; me.append(pick); }
  const slots = sim.player.inventory.getSlotsSnapshot(), worn = slots[wornSlot(slots)];
  const row = (id: ItemId | null, name: string, note: string): void => {
    const line = el('div', `me-worn${id === null ? ' none' : ''}`), text = el('span');
    if (id !== null) { const img = el('img'); img.src = getItemIconUrl(id); img.alt = ''; img.draggable = false; line.append(img); }
    text.append(el('b', '', name), el('small', '', note));
    line.append(text);
    me.append(line);
  };
  if (worn) row(worn.id, worn.forge?.name ?? getItemDefinition(worn.id).displayName, `받는 피해 −${Math.round(wearFor(worn)!.cut * 100)}%${worn.forge?.part ? ` · 내구 ${worn.forge.part.dur}/${worn.forge.part.max}` : ''}`);
  else row(null, '옷 없음', '가죽옷을 만들어 가방에 두면 입어요');
  if (sim.player.tools.includes(ItemId.Backpack)) row(ItemId.Backpack, getItemDefinition(ItemId.Backpack).displayName, `가방 +${BAG.PACK}칸 · 멀리서 캔 것 ×${Math.round(packFor(sim.player.packForge) * 100) / 100}`);

  const list = el('div', 'skills');
  const meter = (from: number, xp: number, next: number | undefined): HTMLElement => {
    const bar = el('div', 'skill-bar'), fill = el('i');
    fill.style.width = `${next === undefined ? 100 : Math.floor(((xp - from) / (next - from)) * 100)}%`;
    bar.append(fill, el('span', '', next === undefined ? '가장 높아요' : `${Math.floor(xp - from)}/${next - from}`));
    return bar;
  };
  for (const id of STAT_IDS) {
    const spec = STATS[id], level = sim.statLevel(id), card = el('details', `skill${job === id ? ' mine' : ''}`), top = el('summary'), head = el('div', 'skill-head');
    const next = spec.unlocks.find((x) => x.level > level), gains = spec.gains(statBoost(level));
    head.append(el('b', '', `${spec.icon} ${spec.name}`), el('b', 'level', String(level)));
    top.append(head, meter(statXpFor(level), sim.statXp(id), level < STAT_TOP ? statXpFor(level + 1) : undefined), el('small', '', gains || spec.how));
    if (next) top.append(el('small', 'next', `${next.level}에 열려요: ${next.name}${next.soon ? ' (준비 중)' : ''}`));
    const unlocks = el('ul', 'unlocks');
    unlocks.append(...spec.unlocks.map((x) => unlockLine(x, level, true)));
    card.open = opened.has(id);
    card.ontoggle = () => { if (card.open) opened.add(id); else opened.delete(id); };
    card.append(top, ...(gains ? [el('small', 'how', spec.how)] : []), unlocks);
    list.append(card);
  }
  const level = sim.cookLevel(), xp = sim.cookXp(), card = el('div', 'skill'), head = el('div', 'skill-head'), pips = el('span', 'skill-pips');
  for (let i = 1; i <= COOK_TOP; i++) pips.append(el('i', i <= level ? 'on' : ''));
  head.append(el('b', '', `${COOK.icon} 요리 숙련 ${level}단계`), pips);
  card.append(head, meter(COOK.xp[level - 1]!, xp, COOK.xp[level]), el('small', '', level > 1 ? COOK.gains(level - 1) : COOK.how));
  list.append(card);
  body.append(me, list);
  return body;
}
