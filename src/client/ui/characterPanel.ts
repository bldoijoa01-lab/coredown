/** 캐릭터 탭: 왼쪽은 지금 모습과 입은 것, 오른쪽은 스탯 넷과 요리 숙련. */
import { ANIMALS } from '../../core/simulation/wildlife';
import { PET_HELP, petFood } from '../../core/simulation/pets';
import { COOK, COOK_TOP, ItemId, PLAYER_LEVEL, levelXpFor, STATS, STAT_IDS, STAT_TOP, getItemDefinition, statXpFor, type GameSimulation } from '../../core';
import { CLIMATES, shelterText, type Climate } from '../../core/simulation/climate';
import { packFor, trimSlots, wearFor, wearShelter, wornSlot } from '../../core/combat/forge';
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

export const characterSignature = (sim: GameSimulation): string => `${Math.floor(sim.levelXp())}|${STAT_IDS.map((id) => Math.floor(sim.statXp(id))).join()}|${sim.cookXp()}|${sim.jobOf() ?? ''}|${JSON.stringify(sim.petOf())}|${sim.player.color}${sim.player.visorColor ?? ''}|${JSON.stringify(sim.treeOf())}`;

export function renderCharacterPanel(sim: GameSimulation, chooseJob: () => void, openTree: () => void): HTMLElement {
  const body = el('div', 'craft-body character'), me = el('div', 'me'), looks = el('div', 'me-looks');
  looks.append(portrait(sim, sim.player.outfit), portrait(sim, sim.player.outfit, 'up'));
  me.append(looks);
  const job = sim.jobOf();
  if (job) me.append(el('div', 'me-job', `직업 ${STATS[job].icon} ${STATS[job].name}`));
  else { const pick = el('button', 'me-job pick', '직업 고르기'); pick.type = 'button'; pick.onclick = chooseJob; me.append(pick); }
  const slots = sim.player.inventory.getSlotsSnapshot(), worn = slots[wornSlot(slots, sim.player.climate)];
  const row = (id: ItemId | null, name: string, note: string): void => {
    const line = el('div', `me-worn${id === null ? ' none' : ''}`), text = el('span');
    if (id !== null) { const img = el('img'); img.src = getItemIconUrl(id); img.alt = ''; img.draggable = false; line.append(img); }
    text.append(el('b', '', name), el('small', '', note));
    line.append(text);
    me.append(line);
  };
  const shelter = worn ? (Object.keys(CLIMATES) as Climate[]).map((c) => [c, wearShelter(worn, c)] as const).filter(([, g]) => g > 0).map(([c, g]) => ` · ${shelterText(g, c)}`).join('') : '';
  if (worn) row(worn.id, worn.forge?.name ?? getItemDefinition(worn.id).displayName, `받는 피해 −${Math.round(wearFor(worn)!.cut * 100)}%${shelter}${worn.forge?.part ? ` · 내구 ${worn.forge.part.dur}/${worn.forge.part.max}` : ''}`);
  else row(null, '옷 없음', '가죽옷을 만들어 가방에 두면 입어요');
  for (const i of trimSlots(slots)) {
    const it = slots[i]!, w = wearFor(it)!, bits = [w.cut > 0.004 ? `받는 피해 −${Math.round(w.cut * 100)}%` : '', w.gather ? `캐는 시간 −${Math.round(w.gather * 100)}%` : '', w.move > 1 ? `이동 +${Math.round((w.move - 1) * 100)}%` : ''].filter(Boolean);
    row(it.id, it.forge?.name ?? getItemDefinition(it.id).displayName, `${bits.join(' · ')}${it.forge?.part ? ` · 내구 ${it.forge.part.dur}/${it.forge.part.max}` : ''}`);
  }
  const pet = sim.petOf();
  if (pet) row(petFood(pet.kind)[0]!, `♥ ${ANIMALS[pet.kind].name} Lv${pet.lv}`, `따라다니며 도와요 · ${PET_HELP[pet.kind] ?? ''}`);
  if (sim.player.tools.includes(ItemId.Backpack)) row(ItemId.Backpack, getItemDefinition(ItemId.Backpack).displayName, `가방 +${BAG.PACK}칸 · 멀리서 캔 것 ×${Math.round(packFor(sim.player.packForge) * 100) / 100}`);

  const list = el('div', 'skills');
  const meter = (from: number, xp: number, next: number | undefined): HTMLElement => {
    const bar = el('div', 'skill-bar'), fill = el('i');
    fill.style.width = `${next === undefined ? 100 : Math.floor(((xp - from) / (next - from)) * 100)}%`;
    bar.append(fill, el('span', '', next === undefined ? '가장 높아요' : `${Math.floor(xp - from)}/${next - from}`));
    return bar;
  };
  const lv = sim.playerLevel(), whole = el('div', 'skill level-card'), crown = el('div', 'skill-head');
  crown.append(el('b', '', '⭐ 레벨'), el('b', 'level', String(lv)));
  whole.append(crown, meter(levelXpFor(lv), sim.levelXp(), lv < PLAYER_LEVEL.TOP ? levelXpFor(lv + 1) : undefined), el('small', '', `무엇을 해도 올라요. 레벨마다 최대 체력 +${PLAYER_LEVEL.HP}, 오를 때 체력이 가득 차요`));
  list.append(whole);
  const points = sim.treePoints(), tree = el('button', `me-job pick${points ? '' : ' calm'}`, points ? `스탯 트리 · 포인트 ${points}` : '스탯 트리');
  tree.type = 'button';
  tree.onclick = openTree;
  list.append(tree);
  for (const id of STAT_IDS) {
    const spec = STATS[id], level = sim.statLevel(id), card = el('div', `skill${job === id ? ' mine' : ''}`), top = el('div', 'skill-head');
    top.append(el('b', '', `${spec.icon} ${spec.name}`), el('b', 'level', String(level)));
    card.append(top, meter(statXpFor(level), sim.statXp(id), level < STAT_TOP ? statXpFor(level + 1) : undefined), el('small', '', spec.how));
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
