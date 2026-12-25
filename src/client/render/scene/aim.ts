import { isGatherable } from '../../../core/simulation/gathering';
import { standsOut } from '../../input/gatherWalk';
import { ItemCategory, getItemDefinition, getWeaponByItemId, type GameSimulation, type TileCoord } from '../../../core';
import { TILE_PX } from '../pixelSprites';
import { GATHER_GLOW } from './shared';
import { SceneCreatures } from './creatures';

/** 겨눈 칸과 채집물 테두리, 놓기 미리보기. */
export abstract class SceneAim extends SceneCreatures {
  /** 곁의 채집물에는 옅게, 가리킨 것과 걸어가는 것에는 또렷하게 테두리를 두른다. */
  protected markGatherables(sim: GameSimulation, aimX: number, aimY: number): void {
    const p = sim.player, marks = new Map<string, { x: number; y: number; alpha: number }>();
    if (p.lifeState === 'alive' && !p.gather && this.showGatherables) {
      const glow = 0.4 + Math.sin(performance.now() / 420) * 0.08, r = Math.ceil(GATHER_GLOW);
      for (let y = Math.floor(p.y) - r; y <= Math.floor(p.y) + r; y++) for (let x = Math.floor(p.x) - r; x <= Math.floor(p.x) + r; x++) {
        const d = Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y);
        if (d < GATHER_GLOW && standsOut(sim, x, y, p.layer)) marks.set(`${x},${y}`, { x, y, alpha: glow * Math.min(1, (GATHER_GLOW - d) / 1.5) });
      }
      const aimed = { x: Math.floor(aimX), y: Math.floor(aimY), layer: p.layer };
      const pointed = sim.world.isInBounds(aimed) && isGatherable(sim.world.getTile(aimed).object) ? aimed : this.gatherableAt(aimX, aimY);
      for (const at of [pointed, this.gatherGoal]) if (at) marks.set(`${at.x},${at.y}`, { x: at.x, y: at.y, alpha: 0.95 });
    }
    // 밑동 앞쪽에만 둥근 띠를 둘러 줄기를 가리지 않는다.
    const g = this.gatherGraphics;
    g.clear();
    for (const { x, y, alpha } of marks.values()) {
      const cx = (x + 0.5) * TILE_PX, cy = (y + 0.55) * TILE_PX - this.rise(x + 0.5, y + 0.5), bright = alpha > 0.9;
      for (const [width, color, fade] of [[bright ? 3.4 : 2.6, 0x1a140a, 0.35], [bright ? 1.8 : 1.2, 0xfff3b8, 1]] as const) g.moveTo(cx + Math.cos(0.25) * 8.6, cy + Math.sin(0.25) * 8.6).arc(cx, cy, 8.6, 0.25, Math.PI - 0.25).stroke({ width, color, alpha: alpha * fade });
      if (bright) g.circle(cx, cy, 8.6).stroke({ width: 1, color: 0xfff3b8, alpha: 0.35 });
    }
  }

  /** 화면의 그 자리에 보이는 채집물의 칸. */
  public gatherableAt(x: number, y: number): { x: number; y: number } | null {
    return this.stage.plantAt(x, y, isGatherable);
  }

  protected drawAimAndPreviews(
    sim: GameSimulation,
    _hovered: TileCoord,
    _inReach: boolean,
    heldDef: ReturnType<typeof getItemDefinition>,
  ): void {
    this.aimGraphics.clear();
    if (!sim.player.isAlive) return;

    const aimDist = 1.7 * TILE_PX;
    const ax = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * aimDist;
    const ay = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * aimDist;

    // 활의 조준선
    if (heldDef.category === ItemCategory.Weapon) {
      const weapon = getWeaponByItemId(heldDef.id);
      if (weapon?.kind === 'ranged') {
        if ((weapon.pelletCount ?? 1) > 1 && (weapon.spreadRad ?? 0) > 0) {
          const px = sim.player.x * TILE_PX;
          const py = sim.player.y * TILE_PX;
          const halfSpread = (weapon.spreadRad ?? 0) * 0.5;
          const rPx = weapon.range * TILE_PX;
          const a0 = sim.player.aimAngleRad - halfSpread;
          const a1 = sim.player.aimAngleRad + halfSpread;
          this.aimGraphics
            .moveTo(px, py)
            .lineTo(px + Math.cos(a0) * rPx, py + Math.sin(a0) * rPx)
            .moveTo(px, py)
            .lineTo(px + Math.cos(a1) * rPx, py + Math.sin(a1) * rPx)
            .stroke({ width: 0.9, color: 0xffd07a, alpha: 0.36 });
          this.aimGraphics
            .arc(px, py, rPx, a0, a1)
            .stroke({ width: 0.9, color: 0xffd07a, alpha: 0.36 });
        } else {
          const endX = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * Math.min(weapon.range, 9) * TILE_PX;
          const endY = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * Math.min(weapon.range, 9) * TILE_PX;
          this.aimGraphics
            .moveTo(ax, ay)
            .lineTo(endX, endY)
            .stroke({ width: 0.8, color: 0x8ee6ff, alpha: 0.28 });
        }
      }
    }

    // 도구와 물건은 가리킨 칸의 테두리로 충분하다. 무기만 조준점을 보여 준다.
    if (heldDef.category === ItemCategory.Weapon) {
      this.aimGraphics.rect(ax - 1.5, ay - 1.5, 3, 3).fill({ color: 0x15202b, alpha: 0.55 });
      this.aimGraphics.rect(ax - 0.75, ay - 0.75, 1.5, 1.5).fill({ color: 0xffe86e, alpha: 0.95 });
    }
  }
}
