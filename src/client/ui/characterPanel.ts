/** 캐릭터 탭: 왼쪽은 지금 모습과 입은 것, 오른쪽은 숙련 넷(듀랑고처럼). */
import { ItemId, SKILLS, SKILL_IDS, SKILL_TOP, getItemDefinition, type GameSimulation } from '../../core';
import { packFor, wearFor, wornSlot } from '../../core/combat/forge';
import type { Outfit } from '../../core/combat/outfit';
import { BAG } from '../../core/items/bag';
import { finePlayer } from '../render/fineCreatures';
import { lookOf } from '../render/outfitLook';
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

export const characterSignature = (sim: GameSimulation): string => `${SKILL_IDS.map((id) => sim.skillXp(id)).join()}|${sim.player.color}${sim.player.visorColor ?? ''}`;

export function renderCharacterPanel(sim: GameSimulation): HTMLElement {
  const body = el('div', 'craft-body character'), me = el('div', 'me'), looks = el('div', 'me-looks');
  looks.append(portrait(sim, sim.player.outfit), portrait(sim, sim.player.outfit, 'up'));
  me.append(looks);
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
  for (const id of SKILL_IDS) {
    const spec = SKILLS[id], level = sim.skillLevel(id), xp = sim.skillXp(id), next = spec.xp[level], from = spec.xp[level - 1]!;
    const card = el('div', 'skill'), head = el('div', 'skill-head'), pips = el('span', 'skill-pips');
    for (let i = 1; i <= SKILL_TOP; i++) pips.append(el('i', i <= level ? 'on' : ''));
    head.append(el('b', '', `${spec.icon} ${spec.name} ${level}단계`), pips);
    const bar = el('div', 'skill-bar'), fill = el('i');
    fill.style.width = `${next === undefined ? 100 : Math.round(((xp - from) / (next - from)) * 100)}%`;
    bar.append(fill, el('span', '', next === undefined ? '가장 높아요' : `${xp - from}/${next - from}`));
    card.append(head, bar, el('small', '', level > 1 ? spec.gains(level - 1) : spec.how));
    if (next !== undefined) card.append(el('small', 'next', `다음: ${spec.gains(level)}`));
    list.append(card);
  }
  body.append(me, list);
  return body;
}
