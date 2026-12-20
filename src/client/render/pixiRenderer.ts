import { Application, Container, Graphics, Sprite, Text } from 'pixi.js';
import {
  ItemCategory,
  ItemId,
  getItemDefinition,
  getObjectDefinition,
  isStackEmpty,
  tileKey,
  type CorePulseEvent,
  type ExplosionEvent,
  type GameSimulation,
  type MeleeSwingEvent,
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

interface RingWaveFx {
  readonly graphic: Graphics;
  x: number;
  y: number;
  maxRadius: number;
  color: number;
  life: number;
  maxLife: number;
}

interface MeleeVfx {
  readonly graphic: Graphics;
  life: number;
  maxLife: number;
}

export class PixiRenderer {
  public app!: Application;
  public canvas!: HTMLCanvasElement;
  public readonly atmosphere = new AtmosphereLayer();

  private readonly worldContainer = new Container();
  private readonly buildAreaGraphics = new Graphics();
  private readonly radarGraphics = new Graphics();
  private readonly hoverGraphics = new Graphics();
  private readonly entityFxGraphics = new Graphics();
  private readonly hpBarGraphics = new Graphics();
  private readonly aimGraphics = new Graphics();
  private readonly fxContainer = new Container();
  private readonly screenOverlayGraphics = new Graphics();

  private atlas!: PixelSpriteAtlas;
  private chunkLayer!: ChunkLayer;
  private objectLayer!: ObjectLayer;
  private playerSprite!: Sprite;

  private readonly enemySprites = new Map<number, Sprite>();
  private readonly turretBarrelSprites = new Map<string, Sprite>();
  private readonly dropBagSprites = new Map<number, Sprite>();

  private sim: GameSimulation | null = null;
  private unsubscribers: Array<() => void> = [];

  private zoom = 3.0;
  private targetZoom = 3.0;
  private camX = 0.5;
  private camY = 0.5;
  private walkAnimTime = 0;
  private animTime = 0;
  private footstepTimer = 0;

  private damagedTile: TileCoord | null = null;
  private damagedHp = 0;
  private damagedMaxHp = 0;
  private damagedTimer = 0;

  private readonly particles: BurstParticle[] = [];
  private readonly popups: FloatingPopup[] = [];
  private readonly ringWaves: RingWaveFx[] = [];
  private readonly meleeVfx: MeleeVfx[] = [];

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

    this.playerSprite = new Sprite(this.atlas.playerTexture);
    this.playerSprite.anchor.set(0.5, 0.88);
    this.objectLayer.container.addChild(this.playerSprite);

    this.worldContainer.addChild(this.chunkLayer.container);
    this.worldContainer.addChild(this.buildAreaGraphics);
    this.worldContainer.addChild(this.radarGraphics);
    this.worldContainer.addChild(this.hoverGraphics);
    this.worldContainer.addChild(this.objectLayer.container);
    this.worldContainer.addChild(this.atmosphere.worldFxContainer);
    this.worldContainer.addChild(this.entityFxGraphics);
    this.worldContainer.addChild(this.aimGraphics);
    this.worldContainer.addChild(this.hpBarGraphics);
    this.worldContainer.addChild(this.fxContainer);

    this.app.stage.addChild(this.worldContainer);
    this.app.stage.addChild(this.atmosphere.screenFxContainer);
    this.app.stage.addChild(this.screenOverlayGraphics);
    this.bindSimulation(sim);
  }

  public bindSimulation(sim: GameSimulation): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.clearDynamicSprites();

    this.sim = sim;
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.damagedTile = null;
    this.damagedTimer = 0;

    this.chunkLayer.setWorld(sim.world);
    this.objectLayer.clear();
    if (this.playerSprite.parent !== this.objectLayer.container) {
      this.objectLayer.container.addChild(this.playerSprite);
    }
    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.unsubscribers.push(
      sim.onTileDamaged((ev) => this.handleTileDamaged(ev)),
      sim.onTileBroken((ev) => this.handleTileBroken(ev)),
      sim.onMeleeSwing((ev) => this.handleMeleeSwing(ev)),
      sim.onExplosion((ev) => this.handleExplosion(ev)),
      sim.onCorePulse((ev) => this.handleCorePulse(ev)),
    );
  }

  public adjustZoom(delta: number): void {
    this.targetZoom = Math.max(1.5, Math.min(5.0, this.targetZoom + delta));
  }

  public screenToWorld(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.worldContainer.x) / (TILE_PX * this.zoom),
      y: (sy - this.worldContainer.y) / (TILE_PX * this.zoom),
    };
  }

  public render(dt: number, aimWorldX: number, aimWorldY: number): void {
    const sim = this.sim;
    if (!sim) return;
    this.animTime += dt;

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
      (wx, wy) => {
        const f = sim.furnaces.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
        return Boolean(f && f.fuel > 0 && f.inputCount > 0);
      },
    );

    this.syncPlayerVisual(sim, dt);
    this.syncEnemies(sim);
    this.syncTurretBarrels(sim);
    this.syncDropBags(sim);
    this.drawProjectilesAndGrenades(sim);
    this.drawRadarAndEdgeArrow(sim, viewW, viewH);

    // 360-degree aim dot
    const aimDist = 0.85 * TILE_PX;
    const ax = sim.player.x * TILE_PX + Math.cos(sim.player.aimAngleRad) * aimDist;
    const ay = sim.player.y * TILE_PX + Math.sin(sim.player.aimAngleRad) * aimDist;
    this.aimGraphics.clear();
    if (sim.player.isAlive) {
      this.aimGraphics.circle(ax, ay, 2.2).fill({ color: 0xffe86e, alpha: 0.9 });
      this.aimGraphics.circle(ax, ay, 1.0).fill({ color: 0xffffff, alpha: 1.0 });
    }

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

    // Hover tile highlight (hidden for non-placeable weapons)
    this.hoverGraphics.clear();
    if (sim.player.isAlive && (isStackEmpty(held) || heldDef.category !== ItemCategory.Weapon)) {
      let boxColor = inReach ? 0xffeb57 : 0x8b95a6;
      let boxAlpha = inReach ? 0.85 : 0.36;
      if (!isStackEmpty(held) && heldDef.category === ItemCategory.Placeable && inReach) {
        const valid = sim.canPlaceObjectAt(hovered, heldDef.placesObject);
        boxColor = valid ? 0x52f273 : 0xf24d47;
        boxAlpha = 0.92;
      }
      this.hoverGraphics
        .rect(hovered.x * TILE_PX + 0.5, hovered.y * TILE_PX + 0.5, TILE_PX - 1, TILE_PX - 1)
        .stroke({ width: 1, color: boxColor, alpha: boxAlpha });
    }

    // Mining HP bar & enemy HP bars
    this.hpBarGraphics.clear();
    if (this.damagedTimer > 0 && this.damagedTile && this.damagedMaxHp > 0) {
      this.damagedTimer -= dt;
      const ratio = Math.max(0, Math.min(1, this.damagedHp / this.damagedMaxHp));
      const bx = this.damagedTile.x * TILE_PX + 1;
      const by = this.damagedTile.y * TILE_PX - 7;
      this.hpBarGraphics.rect(bx, by, TILE_PX - 2, 3).fill({ color: 0x000000, alpha: 0.8 });
      this.hpBarGraphics.rect(bx + 1, by + 1, (TILE_PX - 4) * ratio, 1.4).fill({ color: 0xf7c948, alpha: 1 });
    }
    for (const e of sim.enemies) {
      if (e.hp < e.maxHp) {
        const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const bx = e.x * TILE_PX - 7;
        const by = e.y * TILE_PX - 14;
        this.hpBarGraphics.rect(bx, by, 14, 2.5).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics.rect(bx + 0.5, by + 0.5, 13 * ratio, 1.5).fill({ color: 0xff5252, alpha: 1 });
      }
    }
    if (sim.coreState && (sim.coreState.hp < sim.coreState.maxHp || sim.coreState.lastDamagedTimer > 0)) {
      const ratio = Math.max(0, Math.min(1, sim.coreState.hp / sim.coreState.maxHp));
      const bx = sim.coreState.coord.x * TILE_PX - 2;
      const by = sim.coreState.coord.y * TILE_PX - 10;
      this.hpBarGraphics.rect(bx, by, 20, 3.5).fill({ color: 0x000000, alpha: 0.82 });
      this.hpBarGraphics.rect(bx + 1, by + 1, 18 * ratio, 1.6).fill({ color: 0x45dcff, alpha: 1 });
    }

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

  private syncPlayerVisual(sim: GameSimulation, dt: number): void {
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
    this.playerSprite.visible = sim.player.lifeState !== 'respawning';
    this.playerSprite.x = sim.player.x * TILE_PX;
    this.playerSprite.y = (sim.player.y + 0.15) * TILE_PX + bob;
    this.playerSprite.zIndex = (sim.player.y + 0.15) * 100;
    this.playerSprite.rotation = sim.player.lifeState === 'downed' ? Math.PI * 0.45 : 0;

    if (sim.player.hurtFlashTimer > 0) {
      this.playerSprite.tint = 0xff7070;
    } else if (sim.player.isDashing) {
      this.playerSprite.tint = 0x8cf2ff;
    } else if (sim.player.lifeState === 'downed') {
      this.playerSprite.tint = 0x999999;
    } else {
      this.playerSprite.tint = 0xffffff;
    }
    this.playerSprite.alpha = sim.player.isDashing ? 0.8 : 1.0;
  }

  private syncEnemies(sim: GameSimulation): void {
    const frame = Math.floor(this.animTime * 7) & 1;
    const seen = new Set<number>();
    for (const e of sim.enemies) {
      seen.add(e.id);
      let sp = this.enemySprites.get(e.id);
      if (!sp) {
        sp = new Sprite(this.atlas.chargerTextures[frame]);
        sp.anchor.set(0.5, 0.82);
        this.objectLayer.container.addChild(sp);
        this.enemySprites.set(e.id, sp);
      }
      sp.texture = this.atlas.chargerTextures[frame];
      sp.x = e.x * TILE_PX;
      sp.y = (e.y + 0.18) * TILE_PX;
      sp.scale.x = e.facingX >= 0 ? 1 : -1;
      sp.zIndex = (e.y + 0.18) * 100;
      sp.tint = e.hurtFlashTimer > 0 ? 0xffb3b3 : 0xffffff;
    }

    for (const [id, sp] of this.enemySprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.enemySprites.delete(id);
      }
    }
  }

  private syncTurretBarrels(sim: GameSimulation): void {
    const seen = new Set<string>();
    for (const [key, t] of sim.turrets) {
      seen.add(key);
      let sp = this.turretBarrelSprites.get(key);
      if (!sp) {
        sp = new Sprite(this.atlas.turretBarrelTexture);
        sp.anchor.set(0.32, 0.5);
        this.objectLayer.container.addChild(sp);
        this.turretBarrelSprites.set(key, sp);
      }
      sp.x = (t.coord.x + 0.5) * TILE_PX;
      sp.y = (t.coord.y + 0.42) * TILE_PX;
      sp.rotation = t.aimAngleRad;
      sp.zIndex = (t.coord.y + 0.96) * 100;
    }

    for (const [key, sp] of this.turretBarrelSprites) {
      if (!seen.has(key)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.turretBarrelSprites.delete(key);
      }
    }
  }

  private syncDropBags(sim: GameSimulation): void {
    const seen = new Set<number>();
    const bob = Math.sin(this.animTime * 4) * 1.4;
    for (const bag of sim.dropBags) {
      seen.add(bag.id);
      let sp = this.dropBagSprites.get(bag.id);
      if (!sp) {
        sp = new Sprite(this.atlas.dropBagTexture);
        sp.anchor.set(0.5, 0.78);
        this.objectLayer.container.addChild(sp);
        this.dropBagSprites.set(bag.id, sp);
      }
      sp.x = bag.x * TILE_PX;
      sp.y = bag.y * TILE_PX + bob;
      sp.zIndex = bag.y * 100;
    }
    for (const [id, sp] of this.dropBagSprites) {
      if (!seen.has(id)) {
        this.objectLayer.container.removeChild(sp);
        sp.destroy();
        this.dropBagSprites.delete(id);
      }
    }
  }

  private drawProjectilesAndGrenades(sim: GameSimulation): void {
    this.entityFxGraphics.clear();

    // Recovery rings under death drop bags
    for (const bag of sim.dropBags) {
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 5);
      this.entityFxGraphics
        .circle(bag.x * TILE_PX, bag.y * TILE_PX, 7 + pulse * 3)
        .stroke({ width: 1, color: 0xffe066, alpha: 0.75 });
    }

    // Glowing bolts
    for (const p of sim.projectiles) {
      const col = parseInt(p.color.slice(1), 16);
      const px = p.x * TILE_PX;
      const py = p.y * TILE_PX;
      this.entityFxGraphics.circle(px, py, 2.8).fill({ color: col, alpha: 0.35 });
      this.entityFxGraphics.circle(px, py, 1.4).fill({ color: 0xffffff, alpha: 1 });
    }

    // Arcing grenades + blinking blast zone warning ring
    for (const g of sim.grenades) {
      const t = 1 - Math.max(0, g.fuseTimer / g.maxFuse);
      const arcH = Math.sin(t * Math.PI) * 18;
      const blink = Math.floor(this.animTime * 14) & 1;

      this.entityFxGraphics
        .circle(g.targetX * TILE_PX, g.targetY * TILE_PX, g.blastRadius * TILE_PX)
        .stroke({ width: 1, color: 0xff6e54, alpha: blink ? 0.55 : 0.25 });

      this.entityFxGraphics.circle(g.x * TILE_PX, g.y * TILE_PX, 2.5).fill({ color: 0x000000, alpha: 0.3 });
      this.entityFxGraphics.circle(g.x * TILE_PX, g.y * TILE_PX - arcH, 2.8).fill({ color: 0x3b424d });
      this.entityFxGraphics
        .circle(g.x * TILE_PX, g.y * TILE_PX - arcH, 1.4)
        .fill({ color: blink ? 0xffe066 : 0xff5240 });
    }
  }

  private drawRadarAndEdgeArrow(sim: GameSimulation, viewW: number, viewH: number): void {
    this.radarGraphics.clear();
    this.screenOverlayGraphics.clear();

    const showWarning = sim.threat.isWarningActive || sim.enemies.length > 0;
    if (!showWarning) return;

    // Floor radar pulse ring around player (v0.5 §7-1)
    if (sim.threat.isWarningActive) {
      const phase = (this.animTime * 1.1) % 1;
      const r = (1.5 + phase * 6.5) * TILE_PX;
      this.radarGraphics
        .circle(sim.player.x * TILE_PX, sim.player.y * TILE_PX, r)
        .stroke({ width: 1.5, color: 0xff574a, alpha: (1 - phase) * 0.6 });
    }

    // Screen-edge directional arrow toward upcoming wave or closest enemy
    let targetAngle = sim.threat.upcomingDirectionRad;
    if (sim.enemies.length > 0 && sim.coreCoord) {
      const e = sim.enemies[0];
      targetAngle = Math.atan2(e.y - sim.player.y, e.x - sim.player.x);
    }

    const radiusX = Math.max(80, viewW * 0.5 - 64);
    const radiusY = Math.max(80, viewH * 0.5 - 92);
    const cx = viewW * 0.5 + Math.cos(targetAngle) * Math.min(radiusX, 340);
    const cy = viewH * 0.5 + Math.sin(targetAngle) * Math.min(radiusY, 210);
    const tipX = cx + Math.cos(targetAngle) * 14;
    const tipY = cy + Math.sin(targetAngle) * 14;
    const leftX = cx + Math.cos(targetAngle + 2.4) * 11;
    const leftY = cy + Math.sin(targetAngle + 2.4) * 11;
    const rightX = cx + Math.cos(targetAngle - 2.4) * 11;
    const rightY = cy + Math.sin(targetAngle - 2.4) * 11;

    const pulse = 0.65 + 0.35 * Math.sin(this.animTime * 8);
    this.screenOverlayGraphics
      .poly([tipX, tipY, leftX, leftY, rightX, rightY])
      .fill({ color: 0xff574a, alpha: pulse })
      .stroke({ width: 2, color: 0xffe0b2, alpha: pulse });
  }

  private handleMeleeSwing(ev: MeleeSwingEvent): void {
    const g = new Graphics();
    const col = parseInt(ev.color.slice(1), 16);
    const cx = ev.x * TILE_PX;
    const cy = ev.y * TILE_PX;
    const r = ev.range * TILE_PX;

    if (ev.kind === 'thrust') {
      const ex = cx + Math.cos(ev.angleRad) * r;
      const ey = cy + Math.sin(ev.angleRad) * r;
      g.moveTo(cx, cy).lineTo(ex, ey).stroke({ width: 3.5, color: col, alpha: 0.95 });
      g.circle(ex, ey, 3.5).fill({ color: 0xffffff, alpha: 0.9 });
    } else {
      const start = ev.angleRad - ev.arcRad * 0.5;
      const end = ev.angleRad + ev.arcRad * 0.5;
      g.arc(cx, cy, r * 0.85, start, end).stroke({ width: 5, color: col, alpha: 0.85 });
      g.arc(cx, cy, r * 0.92, start, end).stroke({ width: 2, color: 0xffffff, alpha: 0.9 });
    }

    this.fxContainer.addChild(g);
    this.meleeVfx.push({ graphic: g, life: 0.16, maxLife: 0.16 });
  }

  private handleExplosion(ev: ExplosionEvent): void {
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: ev.x * TILE_PX,
      y: ev.y * TILE_PX,
      maxRadius: ev.radius * TILE_PX,
      color: 0xff7838,
      life: 0.42,
      maxLife: 0.42,
    });

    for (let i = 0; i < 16; i++) {
      const p = new Graphics();
      p.rect(-1.8, -1.8, 3.6, 3.6).fill({ color: i % 2 === 0 ? 0xffdd59 : 0xff6233 });
      p.x = ev.x * TILE_PX;
      p.y = ev.y * TILE_PX;
      this.fxContainer.addChild(p);
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 28 + Math.random() * 48;
      this.particles.push({
        graphic: p,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        life: 0.42,
        maxLife: 0.42,
        gravity: 40,
      });
    }
  }

  private handleCorePulse(ev: CorePulseEvent): void {
    const g = new Graphics();
    this.fxContainer.addChild(g);
    this.ringWaves.push({
      graphic: g,
      x: (ev.coord.x + 0.5) * TILE_PX,
      y: (ev.coord.y + 0.5) * TILE_PX,
      maxRadius: ev.radius * TILE_PX,
      color: 0x45e8ff,
      life: 0.45,
      maxLife: 0.45,
    });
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

    for (let i = this.meleeVfx.length - 1; i >= 0; i--) {
      const m = this.meleeVfx[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.fxContainer.removeChild(m.graphic);
        m.graphic.destroy();
        this.meleeVfx.splice(i, 1);
      } else {
        m.graphic.alpha = m.life / m.maxLife;
      }
    }

    for (let i = this.ringWaves.length - 1; i >= 0; i--) {
      const rw = this.ringWaves[i];
      rw.life -= dt;
      if (rw.life <= 0) {
        this.fxContainer.removeChild(rw.graphic);
        rw.graphic.destroy();
        this.ringWaves.splice(i, 1);
      } else {
        const progress = 1 - rw.life / rw.maxLife;
        rw.graphic.clear();
        rw.graphic
          .circle(rw.x, rw.y, Math.max(2, rw.maxRadius * progress))
          .fill({ color: rw.color, alpha: (1 - progress) * 0.16 })
          .stroke({ width: 2.5, color: rw.color, alpha: (1 - progress) * 0.9 });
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

  private clearDynamicSprites(): void {
    for (const sp of this.enemySprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.enemySprites.clear();
    for (const sp of this.turretBarrelSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.turretBarrelSprites.clear();
    for (const sp of this.dropBagSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.dropBagSprites.clear();
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.clearDynamicSprites();
    this.chunkLayer.dispose();
    this.objectLayer.dispose();
    this.atmosphere.dispose();
    this.atlas.dispose();
    this.app.destroy(true, { children: true });
  }
}
