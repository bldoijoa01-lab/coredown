import { unlockText } from '../../core/simulation/skillBook';
import type { ModSpec } from '../../core/combat/mods';
/** 개조: 왼쪽에서 물건과 개조를 차례로 고르고, 오른쪽에서 달라지는 것을 보고 한다(듀랑고처럼). */
import { ItemId, MODS, canMod, findMod, fitsMod, forgeName, modText, type GameSimulation } from '../../core';
import { craftedByItem } from '../../core/combat/crafted';
import { button, el, head, icon, itemName, levelTag, lotsOf, mastery, results, stand, type BenchActions, type BenchState } from './assembleBench';

export function renderModBench(sim: GameSimulation, state: BenchState, on: BenchActions): HTMLElement {
  const body = el('div', 'craft-body'), left = el('div', 'craft-list'), box = el('div', 'craft-detail bench');
  body.append(left, box);
  const mine = sim.player.inventory.getSlotsSnapshot().map((stack, slot) => ({ stack, slot })).filter(({ stack }) => canMod(stack));
  if (!mine.length) {
    left.append(el('div', 'craft-group', '개조할 물건이 없어요'));
    box.append(el('p', 'mod-empty', '‘골라 만들기’로 만든 근접 무기, 옷, 배낭을 가방에 넣어 오세요. 멘 배낭은 벗어야 해요.'));
    return body;
  }
  const now = mine.find((x) => x.slot === state.mod.slot && x.stack.id === state.mod.item);
  if (!now) {
    left.append(el('div', 'craft-group', '내 물건'));
    for (const { stack, slot } of mine) {
      const row = button('lot-row', '', () => { state.mod = { slot, item: stack.id, id: null, lv: 0 }; on.repaint(); });
      const text = el('span'), mod = findMod(stack.forge!.mod?.id);
      text.append(el('b', '', forgeName(stack)), el('small', '', mod ? `🔧 ${mod.name}` : '개조 안 함'));
      row.append(icon(stack.id), text);
      left.append(row);
    }
    box.append(el('p', 'mod-empty', '개조할 물건을 고르세요. 물건 하나에 개조는 하나예요.'));
    return body;
  }
  const { stack, slot } = now, spec = craftedByItem(stack.id)!, forge = stack.forge!, had = findMod(forge.mod?.id);
  const open = (need: ModSpec['need']): boolean => sim.hasUnlock(...need);
  const choices = MODS.filter((m) => fitsMod(spec, m)), pick = choices.find((m) => m.id === state.mod.id) ?? had ?? choices[0]!;
  const first = pick.cost[0]!, lots = lotsOf(sim, first.id).sort((a, b) => b.lv - a.lv);
  const lot = lots.find((l) => l.lv === state.mod.lv) ?? lots.find((l) => l.have >= first.count) ?? lots[0]!;
  const choose = (id: string, lv = 0): void => { state.mod = { slot, item: stack.id, id, lv }; on.repaint(); };
  left.append(button('craft-more', '← 다른 물건 고르기', () => { state.mod = { slot: -1, item: ItemId.None, id: null, lv: 0 }; on.repaint(); }), el('div', 'craft-group', `${forgeName(stack)} 개조`));
  for (const m of choices) {
    const row = button(`lot-row${m === pick ? ' on' : ''}${open(m.need) ? '' : ' short'}`, '', () => choose(m.id));
    row.setAttribute('aria-pressed', String(m === pick));
    const text = el('span');
    text.append(el('b', '', m.name), el('small', '', open(m.need) ? modText(m, m === had ? forge.mod!.lv : 1) : unlockText(...m.need)));
    row.append(icon(m.cost[0]!.id), text, el('i', '', m === had ? '지금' : ''));
    left.append(row);
  }

  // 지금과 달라지는 줄에만 색을 입힌다.
  const before = results(spec, forge), after = results(spec, { ...forge, mod: { id: pick.id, lv: lot.lv } });
  const top = head(stand(stack.id, null), el('div', 'craft-name', forgeName(stack)), after);
  top.querySelectorAll('.bench-facts span').forEach((node, i) => node.classList.toggle('better', !before.includes(after[i]!)));
  const effect = el('ul', 'part-traits');
  effect.append(el('li', 'combo', `🔧 ${pick.name}`), ...modText(pick, lot.lv).split(' · ').map((line) => el('li', '', line)));
  box.append(top, effect);
  // 레벨이 여럿일 때만 고르게 한다.
  if (lots.length > 1) {
    const levels = el('div', 'mod-lots');
    for (const l of lots) {
      const chip = button(l === lot ? 'on' : '', '', () => choose(pick.id, l.lv));
      chip.setAttribute('aria-pressed', String(l === lot));
      chip.append(levelTag(l.lv), `${l.have}개`);
      levels.append(chip);
    }
    box.append(el('small', 'mod-hint', `${itemName(first.id)}: 레벨이 높을수록 세져요`), levels);
  }
  const mats = el('div', 'craft-mats');
  pick.cost.forEach((c, i) => {
    const have = i ? sim.teamCount(c.id) : lot.have, cell = el('div', `craft-mat${have >= c.count ? '' : ' lack'}`);
    cell.append(icon(c.id), el('b', '', `${have > 999 ? '999+' : have}/${c.count}`), el('span', '', itemName(c.id)));
    mats.append(cell);
  });
  const tool = sim.modTool(sim.player) >= 0, knife = el('div', `craft-mat${tool ? '' : ' lack'}`);
  knife.append(icon(ItemId.StoneKnife), el('b', '', tool ? '있음' : '없음'), el('span', '', '칼·도끼'));
  mats.append(knife);
  box.append(mats);
  if (had && had !== pick) box.append(el('small', 'craft-luck', `지금의 ‘${had.name}’는 사라져요`));

  const away = !sim.nearStations().has('workshop'), locked = !open(pick.need), done = had === pick && forge.mod!.lv === lot.lv;
  const short = !!sim.shortOf(pick.cost.map((c, i) => (i ? c : { ...c, lv: lot.lv })));
  const go = button('go', away ? '제작소 곁에서' : locked ? '스킬 창에서 배우기' : done ? '이미 했어요' : !tool ? '칼이 필요해요' : short ? '재료 부족' : '개조하기', () => on.modify(slot, pick.id, lot.lv));
  go.classList.toggle('off', away || locked || done || !tool || short);
  const buttons = el('div', 'craft-buttons');
  buttons.append(go);
  box.append(buttons, mastery(sim, pick.on === 'weapon' ? 'smith' : 'tailor'));
  return body;
}
