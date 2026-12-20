import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import {
  ItemCategory,
  ItemId,
  getItemDefinition,
  getObjectDefinition,
  isStackEmpty,
  type GameSimulation,
  type TileBrokenEvent,
  type TileCoord,
  type TileDamagedEvent,
} from '../../core';
import { AtmosphereLayer } from './atmosphereLayer';
import { ChunkLayer } from './chunkLayer';
import { ObjectLayer } from './objectLayer';
import { PixelSpriteAtlas, TILE_PX } from './pixelSprites';

interface BurstParticle {
  readonly graphic: Graphics;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  gravity: number;
}

interface FloatingPopup {
  readonly text: Text;
  life: number;
  maxLife: number;
}

export class PixiRenderer {
  public app!: Application;
  public canvas!: HTMLCanvasElement;
  public readonly atmosphere = new AtmosphereLayer();

  private readonly worldContainer = new Container();
  private readonly buildAreaGraphics = new Graphics();
  private readonly hoverGraphics = new Graphics();
  private readonly hpBarGraphics = new Graphics();
  private readonly aimGraphics = new Graphics();
  private readonly fxContainer = new Container();

  private atlas!: PixelSpriteAtlas;
  private chunkLayer!: ChunkLayer;
  private objectLayer!: ObjectLayer;
  private playerSprite!: Sprite;

  private sim: GameSimulation | null = null;
  private unsubscribers: Array<() => void> = [];

  private zoom = 3.0;
  private targetZoom = 3.0;
  private camX = 0.5;
  private camY = 0.5;
  private walkAnimTime = 0;
  private footstepTimer = 0;

  private damagedTile: TileCoord | null = null;
  private damagedHp = 0;
  private damagedMaxHp = 0;
  private damagedTimer = 0;

  private readonly particles: BurstParticle[] = [];
  private readonly popups: FloatingPopup[] = [];

  public async init(container: HTMLElement, sim: GameSimulation): Promise<void> {
    this.app = new Application();
    await this.app.init({
      resizeTo: container,
      backgroundColor: 0x0d1520,
      antialias: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      roundPixels: true,
    });
    this.canvas = this.app.canvas;
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.imageRendering = 'pixelated';
    container.appendChild(this.canvas);

    this.atlas = new PixelSpriteAtlas();
    this.chunkLayer = new ChunkLayer(sim.world, this.atlas);
    this.objectLayer = new ObjectLayer(this.atlas);

    // Put the player sprite inside ObjectLayer so it Y-sorts cleanly behind/in front of tall trees!
    this.playerSprite = new Sprite(this.atlas.playerTexture);
    this.playerSprite.anchor.set(0.5, 0.88);
    this.objectLayer.container.addChild(this.playerSprite);

    this.worldContainer.addChild(this.chunkLayer.container);
    this.worldContainer.addChild(this.buildAreaGraphics);
    this.worldContainer.addChild(this.hoverGraphics);
    this.worldContainer.addChild(this.objectLayer.container);
    this.worldContainer.addChild(this.atmosphere.worldFxContainer);
    this.worldContainer.addChild(this.aimGraphics);
    this.worldContainer.addChild(this.hpBarGraphics);
    this.worldContainer.addChild(this.fxContainer);

    this.app.stage.addChild(this.worldContainer);
    this.app.stage.addChild(this.atmosphere.screenFxContainer);
    this.bindSimulation(sim);
  }

  public bindSimulation(sim: GameSimulation): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.sim = sim;
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.damagedTile = null;
    this.damagedTimer = 0;

    this.chunkLayer.setWorld(sim.world);
    this.objectLayer.clear();
    // Re-attach player sprite since clear() only destroys object sprites in map
    if (this.playerSprite.parent !== this.objectLayer.container) {
      this.objectLayer.container.addChild(this.playerSprite);
    }
    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.unsubscribers.push(
      sim.onTileDamaged((ev) => this.handleTileDamaged(ev)),
      sim.onTileBroken((ev) => this.handleTileBroken(ev)),
    );
  }

  public adjustZoom(delta: number): void {
    this.targetZoom = Math.max(1.5, Math.min(5.0, this.targetZoom + delta));
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const worldX = (sx - this.worldContainer.x) / (TILE_PX * this.zoom);
    const worldY = (sy - this.worldContainer.y) / (TILE_PX * this.zoom);
    return { x: worldX, y: worldY };
  }

  public render(dt: number, aimWorldX: number, aimWorldY: number): void {
    const sim = this.sim;
    if (!sim) {
      return;
    }

    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 10);
    const lerpFactor = 1 - Math.exp(-10 * dt);
    this.camX += (sim.player.x - this.camX) * lerpFactor;
    this.camY += (sim.player.y - this.camY) * lerpFactor;

    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;
    this.worldContainer.scale.set(this.zoom);
    this.worldContainer.x = Math.round(viewW * 0.5 - this.camX * TILE_PX * this.zoom);
    this.worldContainer.y = Math.round(viewH * 0.5 - this.camY * TILE_PX * this.zoom);

    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    const halfTilesX = viewW / (2 * TILE_PX * this.zoom);
    const halfTilesY = viewH / (2 * TILE_PX * this.zoom);
    this.objectLayer.update(
      dt,
      sim.world,
      this.camX,
      this.camY,
      sim.player.layer,
      halfTilesX,
      halfTilesY,
      this.atmosphere.effectsEnabled,
    );

    // Player visual + subtle walk bob + Y-sort zIndex + dash tint + footstep dust
    if (sim.player.isMoving) {
      this.walkAnimTime += dt * (sim.player.isDashing ? 22 : 12);
      if (this.atmosphere.effectsEnabled) {
        this.footstepTimer -= dt;
        if (this.footstepTimer <= 0) {
          this.spawnFootstepDust(sim.player.x, sim.player.y, sim.player.isDashing);
          this.footstepTimer = sim.player.isDashing ? 0.045 : 0.16;
        }
      }
    } else {
      this.walkAnimTime = 0;
      this.footstepTimer = 0.05;
    }

    const bob = sim.player.isMoving ? Math.sin(this.walkAnimTime) * 1.15 : 0;
    this.playerSprite.x = sim.player.x * TILE_PX;
    this.playerSprite.y = (sim.player.y + 0.15) * TILE_PX + bob;
    this.playerSprite.zIndex = (sim.player.y + 0.15) * 100;
    this.playerSprite.tint = sim.player.isDashing ? 0x8cf2ff : 0xffffff;
    this.playerSprite.alpha = sim.player.isDashing ? 0.82 : 1.0;

    // 360-degree aim dot
    const aimDist = 0.85 * TILE_PX;
    const ax = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * aimDist;
    const ay = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * aimDist;
    this.aimGraphics.clear();
    this.aimGraphics.circle(ax, ay, 2.2).fill({ color: 0xffe86e, alpha: 0.9 });
    this.aimGraphics.circle(ax, ay, 1.0).fill({ color: 0xffffff, alpha: 1.0 });

    // Core build area ring
    this.buildAreaGraphics.clear();
    const hovered = sim.getAimedTile(aimWorldX, aimWorldY);
    const inReach = sim.isWithinReach(hovered);
    const held = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    if (sim.coreCoord) {
      const cx = (sim.coreCoord.x + 0.5) * TILE_PX;
      const cy = (sim.coreCoord.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(cx, cy, sim.coreBuildRadius * TILE_PX)
        .stroke({ width: 1.4, color: 0x4be0ff, alpha: 0.42 });
    } else if (!isStackEmpty(held) && heldDef.id === ItemId.CoreKit && inReach) {
      const px = (hovered.x + 0.5) * TILE_PX;
      const py = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(px, py, sim.coreBuildRadius * TILE_PX)
        .stroke({ width: 1.2, color: 0x58e6ff, alpha: 0.32 });
    }

    // Hover tile highlight
    let boxColor = inReach ? 0xffeb57 : 0x8b95a6;
    let boxAlpha = inReach ? 0.85 : 0.36;
    if (!isStackEmpty(held) && heldDef.category === ItemCategory.Placeable && inReach) {
      const valid = sim.canPlaceObjectAt(hovered, heldDef.placesObject);
      boxColor = valid ? 0x52f273 : 0xf24d47;
      boxAlpha = 0.92;
    }
    this.hoverGraphics.clear();
    this.hoverGraphics
      .rect(hovered.x * TILE_PX + 0.5, hovered.y * TILE_PX + 0.5, TILE_PX - 1, TILE_PX - 1)
      .stroke({ width: 1, color: boxColor, alpha: boxAlpha });

    // Mining HP bar
    this.hpBarGraphics.clear();
    if (this.damagedTimer > 0 && this.damagedTile && this.damagedMaxHp > 0) {
      this.damagedTimer -= dt;
      const ratio = Math.max(0, Math.min(1, this.damagedHp / this.damagedMaxHp));
      const bx = this.damagedTile.x * TILE_PX + 1;
      const by = this.damagedTile.y * TILE_PX - 7;
      this.hpBarGraphics.rect(bx, by, TILE_PX - 2, 3).fill({ color: 0x000000, alpha: 0.8 });
      this.hpBarGraphics.rect(bx + 1, by + 1, (TILE_PX - 4) * ratio, 1.4).fill({ color: 0xf7c948, alpha: 1 });
    }

    // Update atmospheric lighting, god rays, bloom, fireflies, rain, and vignette
    this.atmosphere.update(
      dt,
      viewW,
      viewH,
      this.camX,
      this.camY,
      this.zoom,
      sim.player.x,
      sim.player.y,
      this.objectLayer.visibleLights,
    );

    this.updateFx(dt);
  }

  private spawnFootstepDust(worldX: number, worldY: number, isDashing: boolean): void {
    const g = new Graphics();
    const color = isDashing ? 0x99f0ff : 0xd9e8c8;
    const sz = isDashing ? 2.4 : 1.7;
    g.rect(-sz * 0.5, -sz * 0.5, sz, sz).fill({ color, alpha: isDashing ? 0.72 : 0.48 });
    g.x = worldX * TILE_PX + (Math.random() - 0.5) * 4;
    g.y = (worldY + 0.16) * TILE_PX + (Math.random() - 0.5) * 2;
    this.fxContainer.addChild(g);
    this.particles.push({
      graphic: g,
      vx: (Math.random() - 0.5) * 10,
      vy: -6 - Math.random() * 8,
      life: isDashing ? 0.28 : 0.22,
      maxLife: isDashing ? 0.28 : 0.22,
      gravity: 0,
    });
  }

  private handleTileDamaged(ev: TileDamagedEvent): void {
    if (ev.hp <= 0 || ev.maxHp <= 0) {
      this.damagedTimer = 0;
      this.damagedTile = null;
      return;
    }
    this.damagedTile = ev.coord;
    this.damagedHp = ev.hp;
    this.damagedMaxHp = ev.maxHp;
    this.damagedTimer = 1.6;
  }

  private handleTileBroken(ev: TileBrokenEvent): void {
    const cx = (ev.coord.x + 0.5) * TILE_PX;
    const cy = (ev.coord.y + 0.5) * TILE_PX;
    const def = getObjectDefinition(ev.objectType);
    const baseColor =
      def.primaryDrop !== 0
        ? parseInt(getItemDefinition(def.primaryDrop).color.slice(1), 16)
        : 0xf0c954;

    for (let i = 0; i < 8; i++) {
      const g = new Graphics();
      g.rect(-1.2, -1.2, 2.4, 2.4).fill({ color: baseColor });
      g.x = cx;
      g.y = cy;
      this.fxContainer.addChild(g);
      const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
      const speed = 18 + Math.random() * 24;
      this.particles.push({
        graphic: g,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 8,
        life: 0.35 + Math.random() * 0.15,
        maxLife: 0.5,
        gravity: 65,
      });
    }

    ev.drops.forEach((drop, idx) => {
      const itemDef = getItemDefinition(drop.id);
      const t = new Text({
        text: `+${drop.count} ${itemDef.displayName}`,
        style: {
          fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif',
          fontSize: 8,
          fontWeight: 'bold',
          fill: itemDef.color,
          stroke: { color: 0x0b1018, width: 2 },
        },
      });
      t.anchor.set(0.5);
      t.x = cx;
      t.y = cy - 6 - idx * 8;
      this.fxContainer.addChild(t);
      this.popups.push({ text: t, life: 0.9, maxLife: 0.9 });
    });
  }

  private updateFx(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fxContainer.removeChild(p.graphic);
        p.graphic.destroy();
        this.particles.splice(i, 1);
      } else {
        p.graphic.x += p.vx * dt;
        p.graphic.y += p.vy * dt;
        p.vy += p.gravity * dt;
        p.graphic.alpha = p.life / p.maxLife;
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.fxContainer.removeChild(pop.text);
        pop.text.destroy();
        this.popups.splice(i, 1);
      } else {
        pop.text.y -= 16 * dt;
        pop.text.alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
      }
    }
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.chunkLayer.dispose();
    this.objectLayer.dispose();
    this.atmosphere.dispose();
    this.atlas.dispose();
    this.app.destroy(true, { children: true });
  }
}
