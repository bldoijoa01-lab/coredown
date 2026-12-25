/** 전투 기술 칸: 열린 기술과 다시 쓸 때까지 남은 시간. 터치에서는 화면 버튼이 대신한다. */
import { SKILLS, type GameSimulation, type SkillId } from '../../core';
import { getHudIconUrl } from './pixelUiSprites';

/** 열린 기술마다 남은 초. */
export const skillWaits = (sim: GameSimulation): { id: SkillId; wait: number }[] =>
  sim.skillsOf().map((id) => ({ id, wait: id === 'slam' ? sim.player.slamCooldown : id === 'rush' ? sim.player.rushCooldown : sim.player.parryCooldown }));

/** 남은 만큼 어둡게 덮고 초를 적는다. */
export function shadeSkill(node: HTMLElement, id: SkillId, wait: number): void {
  const left = String(Math.ceil(wait)), shade = `${Math.round((wait / SKILLS[id].cooldown) * 100)}%`;
  if (node.dataset.left !== left) node.dataset.left = left;
  if (node.style.getPropertyValue('--wait') !== shade) node.style.setProperty('--wait', shade);
}

export class SkillBar {
  public readonly element = document.createElement('div');
  private readonly cells = new Map<SkillId, HTMLElement>();

  constructor() {
    this.element.className = 'arts-bar';
    this.element.hidden = true;
  }

  public update(sim: GameSimulation): void {
    const skills = skillWaits(sim);
    this.element.hidden = !skills.length;
    for (const [id, cell] of this.cells) if (!skills.some((s) => s.id === id)) { cell.remove(); this.cells.delete(id); }
    for (const { id, wait } of skills) {
      let cell = this.cells.get(id);
      if (!cell) {
        cell = document.createElement('span');
        cell.className = 'arts-cell';
        cell.title = SKILLS[id].name;
        const img = document.createElement('img'), key = document.createElement('b');
        img.src = getHudIconUrl(id); img.alt = SKILLS[id].name;
        key.textContent = SKILLS[id].key;
        cell.append(img, key);
        this.cells.set(id, cell);
        this.element.append(cell);
      }
      shadeSkill(cell, id, wait);
    }
  }
}
