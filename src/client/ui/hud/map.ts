import { loadPins, savePins, togglePin, type MapPin } from '../mapPins';
import { type GameSimulation, type TileCoord } from '../../../core';
import { MINIMAP_TILES, raidDirections, raidMapLabel } from './shared';
import { HudPrompts } from './prompts';

/** 미니맵과 큰 지도. */
export abstract class HudMap extends HudPrompts {
  protected mapPins(sim: GameSimulation): MapPin[] {
    if (this.pinSeed !== sim.world.seed) { this.pinSeed = sim.world.seed; this.pins = loadPins(sim.world.seed); }
    return this.pins;
  }

  /** 큰 지도에서 타일 하나의 크기. 짧은 쪽에 140칸 × 확대 단계가 들어간다. */
  protected mapScale(): number {
    return Math.max(1, Math.min(this.fullMapCanvas.clientWidth, this.fullMapCanvas.clientHeight)) / (140 * this.mapZoom);
  }

  protected mapCenter(sim: GameSimulation): { x: number; y: number; layer: number } {
    return this.mapPan ?? sim.player;
  }

  protected toggleMapPin(event: MouseEvent): void {
    const sim = this.transport.getSimulation(), box = this.fullMapCanvas.getBoundingClientRect(), px = this.mapScale(), center = this.mapCenter(sim);
    const at = { x: Math.floor(center.x + (event.clientX - box.left - box.width / 2) / px), y: Math.floor(center.y + (event.clientY - box.top - box.height / 2) / px) };
    this.pins = togglePin(this.mapPins(sim), at, 14 / px);
    savePins(sim.world.seed, this.pins);
    this.renderFullMap(sim);
  }

  /** 끌면 둘러보고, 끌지 않고 누르면 핀이다. */
  protected wireMapDrag(): void {
    const canvas = this.fullMapCanvas;
    let from: { id: number; x: number; y: number; moved: boolean } | null = null;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || from) return;
      from = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!from) { this.nameUnder(event); return; }
      if (event.pointerId !== from.id) return;
      const dx = event.clientX - from.x, dy = event.clientY - from.y;
      if (!from.moved && Math.hypot(dx, dy) < 6) return;
      const sim = this.transport.getSimulation(), px = this.mapScale(), center = this.mapCenter(sim);
      this.mapPan = { x: center.x - dx / px, y: center.y - dy / px, layer: center.layer };
      Object.assign(from, { x: event.clientX, y: event.clientY, moved: true });
      this.renderFullMap(sim);
    });
    canvas.addEventListener('pointerup', (event) => {
      if (!from || event.pointerId !== from.id) return;
      if (!from.moved) this.toggleMapPin(event);
      from = null;
    });
    canvas.addEventListener('pointercancel', () => { from = null; });
    canvas.addEventListener('pointerleave', () => { this.mapHover.textContent = ''; });
  }

  /** 마우스를 댄 것의 이름을 알려 준다. */
  private nameUnder(event: PointerEvent): void {
    const sim = this.transport.getSimulation(), box = this.fullMapCanvas.getBoundingClientRect(), px = this.mapScale(), center = this.mapCenter(sim);
    const name = this.mapView.nameAt(sim, Math.floor(center.x + (event.clientX - box.left - box.width / 2) / px), Math.floor(center.y + (event.clientY - box.top - box.height / 2) / px), center.layer);
    if (this.mapHover.textContent !== name) this.mapHover.textContent = name;
    this.mapHover.style.transform = `translate(${event.clientX - box.left + 14}px, ${event.clientY - box.top + 14}px)`;
  }

  protected focusMap(coord: TileCoord, label: string): void {
    if (!this.showFullMap) this.toggleFullMap();
    this.mapFocus = { coord, label };
    this.mapPan = { x: coord.x + .5, y: coord.y + .5, layer: coord.layer };
    this.renderFullMap(this.transport.getSimulation());
    this.mapReset.focus();
  }

  protected renderMinimap(sim: GameSimulation): void {
    const size = this.minimapCanvas.clientWidth;
    if (!size) return;
    this.mapView.render(this.minimapCanvas, {
      width: size, height: size, px: size / MINIMAP_TILES, center: sim.player, layer: sim.player.layer, full: false, pins: this.mapPins(sim), raids: raidDirections(sim),
    }, sim, 3);
  }

  protected renderFullMap(sim: GameSimulation, budget = 6): void {
    const label = this.mapFocus?.label ?? '';
    if (this.mapFocusLabel.textContent !== label) this.mapFocusLabel.textContent = label;
    const spoken = label || raidMapLabel(sim), canvasLabel = spoken ? `행성 탐사 지도 · ${spoken}` : '행성 탐사 지도';
    if (this.fullMapCanvas.getAttribute('aria-label') !== canvasLabel) this.fullMapCanvas.setAttribute('aria-label', canvasLabel);
    this.mapReset.hidden = !this.mapPan;
    const center = this.mapCenter(sim);
    this.mapView.render(this.fullMapCanvas, {
      width: this.fullMapCanvas.clientWidth, height: this.fullMapCanvas.clientHeight, px: this.mapScale(), center, layer: center.layer, full: true,
      pins: this.mapPins(sim), raids: raidDirections(sim), ...(this.mapFocus ? { target: this.mapFocus.coord } : {}),
    }, sim, budget);
  }
}
