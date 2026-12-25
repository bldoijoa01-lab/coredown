import { CROPS } from '../../core/simulation/farming';
import { Application, RendererType, Sprite, Text } from 'pixi.js';
import {
  BALANCE,
  ItemCategory,
  ItemId,
  TileObjectType,
  getItemDefinition,
  getObjectDefinition,
  isStackEmpty,
  tileKey,
  type GameSimulation,
  CARD_FX,
  SMELTING,
} from '../../core';
import { ChunkLayer } from './chunkLayer';
import { HeldEquipment } from './heldEquipment';
import { ObjectLayer } from './objectLayer';
import { DioramaFilter, HearthLayer } from './diorama';
import { landscape } from './landscape';
import { PixelSpriteAtlas, TILE_PX } from './pixelSprites';
import { CrashLanding } from './crashLanding';
import { SLOW_LIMIT_SEC, airOf } from './scene/shared';
import { SceneOverlays } from './scene/overlays';

/**
 * 게임 화면. 준비와 한 장면의 순서(`render`)만 여기에 두고, 그리는 일은 `scene/`의 묶음이 차례로 물려받는다.
 */
export class PixiRenderer extends SceneOverlays {
  public async init(container: HTMLElement, sim: GameSimulation): Promise<void> {
    this.app = new Application();
    await this.app.init({
      resizeTo: container,
      backgroundColor: 0x0d1520,
      antialias: false,
      // 폰은 화면을 축소해 보여 주므로 실제로 보이는 만큼만 그린다.
      resolution: Math.min((window.devicePixelRatio || 1) * Math.min(1, window.visualViewport?.scale ?? 1), 2),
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
    this.chunkLayer = new ChunkLayer(sim.world);
    this.objectLayer = new ObjectLayer(this.atlas);
    this.objectLayer.onShipTransform = (stage) => this.onShipTransform?.(stage);

    this.playerSprite = new Sprite(this.atlas.playerTexture);
    this.playerSprite.anchor.set(0.5, 0.88);
    this.heldEquipment = new HeldEquipment();
    this.objectLayer.container.addChild(this.playerSprite, this.heldEquipment.sprite);

    this.proposalBannerText = new Text({
      text: '',
      style: {
        fontFamily: '"Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif',
        fontSize: 12,
        fontWeight: 'bold',
        fill: '#ffe99c',
        stroke: { color: 0x0b1018, width: 3 },
      },
    });
    this.proposalBannerText.anchor.set(0.5);
    this.proposalBannerText.visible = false;
    this.overlayLabelContainer.addChild(this.proposalBannerText);

    this.worldContainer.addChild(this.chunkLayer.container, this.groundTone.container);
    this.worldContainer.addChildAt(this.ponds.container, 1);
    this.worldContainer.addChildAt(this.river.container, 2);
    this.objectLayer.isWater = (x, y) => this.ponds.covers(x, y) || (landscape()?.isWater(x, y) ?? false);
    this.worldContainer.addChild(this.castShadows.container);
    this.worldContainer.addChild(this.buildAreaGraphics);
    this.worldContainer.addChild(this.radarGraphics);
    this.worldContainer.addChild(this.hoverGraphics);
    this.worldContainer.addChild(this.bossGraphics);
    this.worldContainer.addChild(this.powerGraphics);
    this.worldContainer.addChild(this.objectLayer.container);
    this.hearths = new HearthLayer(this.atmosphere.bloomTexture);
    this.worldContainer.addChild(this.hearths.smoke);
    this.worldContainer.addChild(this.signalGraphics);
    this.placementGhostSprite = new Sprite();
    this.placementGhostSprite.visible = false;
    this.worldContainer.addChild(this.placementGhostSprite);
    this.worldContainer.addChild(this.atmosphere.worldFxContainer);
    this.worldContainer.addChild(this.entityFxGraphics);
    this.worldContainer.addChild(this.fxContainer);
    this.worldContainer.addChild(this.miningFx.container);

    this.view.addChild(this.worldContainer, this.atmosphere.screenFxContainer, this.hearths.windows);
    this.crispWorld.addChild(this.aimGraphics, this.hpBarGraphics);
    this.app.stage.addChild(this.view, this.crispWorld);
    if (this.app.renderer.type === RendererType.WEBGL) this.diorama = new DioramaFilter(this.app.renderer.resolution);
    this.view.filterArea = this.app.screen;
    this.app.stage.addChild(this.screenOverlayGraphics);
    this.app.stage.addChild(this.overlayLabelContainer);
    this.bindSimulation(sim);
  }

  /** 다음 화면부터 함선이 떨어지는 연출을 시작한다. 함선이 없는 월드에서는 아무 일도 없다. */
  public playCrashLanding(onTouchdown: () => void): void {
    this.landingRequest = onTouchdown;
  }

  public stopCrashLanding(): void {
    this.landingRequest = null;
    this.landing?.destroy();
    this.landing = null;
  }

  public bindSimulation(sim: GameSimulation): void {
    this.stopCrashLanding();
    this.objectLayer.bigShip = null;
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.clearDynamicSprites();
    if (this.placementGhostSprite) {
      this.placementGhostSprite.visible = false;
    }

    this.sim = sim;
    this.camX = sim.player.x;
    this.camY = sim.player.y;
    this.damagedTile = null;
    this.damagedTimer = 0;
    this.miningFx.clear();
    this.shakeIntensity = 0;

    this.chunkLayer.setWorld(sim.world);
    this.ponds.setWorld(sim.world);
    this.objectLayer.clear();
    this.clearArrivals();
    this.heldEquipment.reset();
    if (this.playerSprite.parent !== this.objectLayer.container) {
      this.objectLayer.container.addChild(this.playerSprite);
    }
    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.unsubscribers.push(
      sim.world.onTileChanged((delta) => {
        const { x, y, layer } = delta.coord;
        if (layer !== sim.player.layer) return;
        this.objectLayer.refreshRocks(x, y);
        const object = delta.newTile.object;
        if (object === TileObjectType.None || object === TileObjectType.BuildingPart || !this.objectLayer.popIn(x, y)) return;
        if (getObjectDefinition(object).isPlayerBuilt && this.atmosphere.effectsEnabled) this.puffs((x + 0.5) * TILE_PX, (y + 0.95) * TILE_PX, 6, 7, 0xd8d2bd, 0.4);
      }),
      sim.onTileDamaged((ev) => this.handleTileDamaged(ev)),
      sim.onTileBroken((ev) => this.handleTileBroken(ev)),
      sim.onMeleeSwing((ev) => this.handleMeleeSwing(ev)),
      sim.onShot((ev) => this.handleShot(ev)),
      sim.onExplosion((ev) => this.handleExplosion(ev)),
      sim.onCorePulse((ev) => this.handleCorePulse(ev)),
      sim.onEnemyDamaged((ev) => this.handleEnemyDamaged(ev)),
      sim.onPlayerDamaged((ev) => this.handlePlayerDamaged(ev)),
      sim.onStructureRepaired((ev) => this.handleStructureRepaired(ev)),
      sim.onPlayerRevived((ev) => this.handlePlayerRevived(ev)),
      sim.onPing((ev) => this.handlePing(ev)),
      sim.onRocketEvent((ev) => { if (ev.kind === 'stage_complete' && sim.rocketState) this.fireworks(sim.rocketState.coord); }),
    );
  }

  public render(dt: number, aimWorldX: number, aimWorldY: number): void {
    const sim = this.sim;
    if (!sim) return;
    this.animTime += dt;

    this.zoom += (this.targetZoom - this.zoom) * Math.min(1, dt * 10);
    const lerpFactor = 1 - Math.exp(-10 * dt);
    // 쓰러져 기다리는 동안에는 살아 있는 동료를 따라가 지켜본다.
    const me = sim.player;
    const watched = me.lifeState === 'downed' && sim.nights && !sim.fastForward && me.reviveProgress <= 0
      ? sim.getConnectedPlayers().find((o) => o.id !== me.id && o.isAlive && o.layer === me.layer) : undefined;
    this.camX += ((watched ?? me).x - this.camX) * lerpFactor;
    this.camY += ((watched ?? me).y - this.camY) * lerpFactor;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeEnabled && this.shakeIntensity > 0.05) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity * 2;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity * 2;
      this.shakeIntensity *= Math.exp(-12 * dt);
    } else {
      this.shakeIntensity = 0;
    }

    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;
    if (this.landingRequest && this.objectLayer.bigShip) {
      this.landing = new CrashLanding(this.objectLayer.bigShip, this.landingRequest);
      this.landingRequest = null;
      this.worldContainer.addChild(this.landing.container);
    }
    let viewX = this.camX;
    let viewY = this.camY;
    let zoom = this.zoom;
    if (this.landing) {
      const frame = this.landing.update(dt,
        { x: sim.player.x * TILE_PX, y: (sim.player.y + 0.15) * TILE_PX },
        this.atlas.getPlayerTexture(sim.player.color, sim.player.visorColor));
      viewX += (this.landing.center.x - viewX) * frame.focus;
      viewY += (this.landing.center.y - viewY) * frame.focus;
      zoom *= frame.zoomScale;
      if (this.shakeEnabled) {
        shakeX += (Math.random() - 0.5) * frame.shake * 2;
        shakeY += (Math.random() - 0.5) * frame.shake * 2;
      }
      if (this.landing.done) this.stopCrashLanding();
    }
    this.worldContainer.scale.set(zoom);
    this.worldContainer.x = Math.round(viewW * 0.5 - viewX * TILE_PX * zoom + shakeX);
    this.worldContainer.y = Math.round(viewH * 0.5 - viewY * TILE_PX * zoom + shakeY);
    for (const layer of [this.crispWorld, this.hearths.windows]) { layer.scale.set(zoom); layer.position.copyFrom(this.worldContainer.position); }
    // 착륙 연출 중에는 해치에서 걸어 나오는 그림이 캐릭터를 대신한다.
    this.hiddenBeforeLanding = !!this.landing;

    this.chunkLayer.updateAround(sim.player.currentTileCoord);

    this.groundTone.update(dt, this.camX * TILE_PX, this.camY * TILE_PX, viewW / this.zoom, viewH / this.zoom,
      this.atmosphere.effectsEnabled && sim.player.layer >= 0 && !sim.isNight());

    const halfTilesX = viewW / (2 * TILE_PX * this.zoom);
    const halfTilesY = viewH / (2 * TILE_PX * this.zoom);
    const hovered = sim.getAimedTile(aimWorldX, aimWorldY);
    const inReach = sim.isWithinReach(hovered);
    const held = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    this.objectLayer.walkers = [...sim.getConnectedPlayers(), ...sim.enemies].filter((w) => w.layer === sim.player.layer);
    this.objectLayer.gust = (x, y) => this.groundTone.gust(x, y);
    this.objectLayer.peek = hovered;
    this.ponds.setWorld(sim.world);
    {
      const halfW = viewW / this.zoom / TILE_PX / 2, halfH = viewH / this.zoom / TILE_PX / 2;
      this.ponds.update(dt, this.camX - halfW, this.camY - halfH, this.camX + halfW, this.camY + halfH, sim.player.layer, this.objectLayer.walkers);
      this.river.update(dt, this.camX - halfW, this.camY - halfH, this.camX + halfW, this.camY + halfH, sim.player.layer, this.atmosphere.effectsEnabled, this.objectLayer.walkers);
    }
    this.objectLayer.planterFrame = (wx, wy) => {
      const c = sim.planters.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
      if (!c || !CROPS[c.crop]) return 0;
      return (c.crop === ItemId.Spore ? 3 : 0) + (c.progress >= 1 ? 3 : c.progress >= 0.4 ? 2 : 1);
    };
    // 이어진 용광로·공장은 불이 켜진다.
    const hubs = sim.connectorHubs();
    const hasOre = SMELTING.RECIPES.some(([ore]) => (sim.stock.get(ore) ?? 0) > 0);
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
        return Boolean(f && hasOre && sim.isLinked(f.coord, hubs));
      },
      (wx, wy) => {
        const g = sim.generators.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
        return Boolean(g && g.fuelSeconds > 0);
      },
      () => !sim.isNight(),
      (wx, wy) => {
        const k = tileKey({ x: wx, y: wy, layer: sim.player.layer });
        return sim.power.satisfactionOf(k) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
      },
      (wx, wy) => {
        const r = sim.rocketState;
        if (!r || r.coord.x !== wx || r.coord.y !== wy || r.coord.layer !== sim.player.layer) return 0;
        if (r.status === 'launching' || r.status === 'launched') return 7;
        if (r.status === 'charging') return r.powerPaused ? Math.min(5, r.stage) : 6;
        return Math.max(0, Math.min(5, r.stage));
      },
      (wx, wy) => {
        const a = sim.assemblers.get(tileKey({ x: wx, y: wy, layer: sim.player.layer }));
        return Boolean(a && sim.isLinked(a.coord, hubs));
      },
    );

    if (this.atmosphere.effectsEnabled) {
      this.spawnFurnaceParticles(sim, dt);
    }

    this.syncArrivals(sim, dt);
    this.findWorkers(sim);
    this.syncPlayerVisual(sim, dt);
    this.work(sim.player, this.heldEquipment, this.playerSprite, dt);
    this.heldEquipment.sprite.y -= airOf(sim.player);
    if (this.playerMotion.rolling) this.heldEquipment.sprite.visible = false;
    this.syncRemotePlayers(sim, dt);
    this.syncEnemies(sim, dt);
    this.syncPets(sim, dt);
    this.drawBossWarnings(sim);
    this.syncNests(sim);
    this.syncTurretBarrels(sim, dt);
    this.syncDropBags(sim);
    this.syncCarcasses(sim);
    this.drawProjectilesAndGrenades(sim);
    this.syncCoreModulesAndShieldVfx(sim);

    this.markGatherables(sim, aimWorldX, aimWorldY);
    this.drawAimAndPreviews(sim, hovered, inReach, heldDef);
    this.drawBuildAreaAndLinks(sim, hovered, inReach, heldDef);
    this.drawSignalSources(sim, hovered, halfTilesX, halfTilesY);
    this.drawRadarAndEdgeIndicators(sim, viewW, viewH);

    // Hover tile highlight & translucent placement ghost sprite
    this.hoverGraphics.clear();
    this.placementGhostSprite.visible = false;
    if (sim.player.isAlive && (isStackEmpty(held) || heldDef.category !== ItemCategory.Weapon)) {
      let boxColor = inReach ? 0xffeb57 : 0x8b95a6;
      let boxAlpha = inReach ? 0.85 : 0.36;
      if (!isStackEmpty(held) && heldDef.category === ItemCategory.Placeable) {
        const valid = inReach && sim.canPlaceObjectAt(hovered, heldDef.placesObject);
        if (inReach) {
          boxColor = valid ? 0x52f273 : 0xf24d47;
          boxAlpha = 0.92;
        }
        if (heldDef.placesObject !== TileObjectType.None) {
          const ghostTex = this.atlas.getObjectTexture(heldDef.placesObject, hovered.x, hovered.y, 0);
          if (ghostTex) {
            this.placementGhostSprite.texture = ghostTex;
            this.placementGhostSprite.visible = true;
            if (heldDef.placesObject === TileObjectType.Torch || heldDef.placesObject === TileObjectType.ElectricLamp) {
              this.placementGhostSprite.anchor.set(0.5, 0.9);
              this.placementGhostSprite.x = (hovered.x + 0.5) * TILE_PX;
              this.placementGhostSprite.y = (hovered.y + 0.9) * TILE_PX;
            } else if (heldDef.placesObject === TileObjectType.RocketPad) {
              this.placementGhostSprite.anchor.set(0.5, 0.92);
              this.placementGhostSprite.x = (hovered.x + 0.5) * TILE_PX;
              this.placementGhostSprite.y = (hovered.y + 0.98) * TILE_PX;
            } else {
              this.placementGhostSprite.anchor.set(0.5, 0.82);
              this.placementGhostSprite.x = (hovered.x + 0.5) * TILE_PX;
              this.placementGhostSprite.y = (hovered.y + 1.0) * TILE_PX;
            }
            this.placementGhostSprite.alpha = inReach ? 0.62 : 0.26;
            this.placementGhostSprite.tint = inReach ? (valid ? 0x8dffaa : 0xff6e66) : 0xa0b4cc;
          }
        }
      }
      // 네 귀퉁이만 그려 가리킨 물건을 덜 가린다. 어두운 밑줄로 밝은 땅에서도 보인다.
      const box = this.boxOf(sim, hovered), hx = box.x, hy = box.y, arm = 4;
      for (const [grow, color, alpha] of [[0.5, 0x0d1520, boxAlpha * 0.5], [0, boxColor, boxAlpha]] as const) {
        for (const [cx, sx] of [[hx, 1], [hx + box.w, -1]] as const) for (const [cy, sy] of [[hy, 1], [hy + box.h, -1]] as const) {
          this.hoverGraphics
            .rect(Math.min(cx, cx + sx * arm) - grow, Math.min(cy, cy + sy) - grow, arm + grow * 2, 1 + grow * 2).fill({ color, alpha })
            .rect(Math.min(cx, cx + sx) - grow, Math.min(cy, cy + sy * arm) - grow, 1 + grow * 2, arm + grow * 2).fill({ color, alpha });
        }
      }
    }

    this.drawBarsAndReviveArcs(sim, dt);

    // 훈련장은 늘 맑은 낮이다.
    const indoors = sim.player.layer > 0, time = indoors ? 0.4 : sim.timeOfDay;
    this.atmosphere.timeOfDay = time;
    this.objectLayer.lightScale = sim.hasCard('dim') ? CARD_FX.DIM_LIGHT : 1;
    this.atmosphere.weather = indoors ? 'clear' : sim.weather;
    this.atmosphere.underground = sim.player.layer < 0 || sim.inDarkCave();
    this.atmosphere.update(
      dt,
      viewW,
      viewH,
      this.camX,
      this.camY,
      this.zoom,
      sim.player.x,
      sim.player.y,
      // 버섯 스튜의 밤눈과 광부 헬멧의 머리등: 내 캐릭터 둘레가 밝아진다.
      [...this.objectLayer.visibleLights, ...this.emberLights(sim), ...(sim.player.foodBuff === 'stew' || sim.player.inventory.countOf(ItemId.MinerHelmet) > 0
        ? [{ worldX: sim.player.x, worldY: sim.player.y, radiusTiles: 8, colorHex: '#9ff5df', bloomHex: 0x6fe8cc, intensity: 0.75, flickerSeed: 1 }] : [])],
    );
    if (this.atmosphere.effectsEnabled) {
      this.castShadows.update(this.objectLayer.container, this.objectLayer.visibleLights, time, this.atmosphere.darkness,
        this.atmosphere.overcast, sim.player.layer < 0, this.objectLayer.flat);
    } else this.castShadows.hide();
    const night = this.atmosphere.darkness;
    this.hearths.update(dt, this.objectLayer.hearths, Math.max(night, this.atmosphere.golden * 0.45), this.atmosphere.effectsEnabled);
    const deep = this.diorama !== null && this.atmosphere.quality === 'high' && this.slowSec < SLOW_LIMIT_SEC;
    // `dt`는 느린 화면에서 잘려 들어오므로 실제 시간을 잰다. 다른 창에 다녀온 긴 공백은 0.5초로 친다.
    const now = performance.now(), took = Math.min(0.5, (now - this.lastDrawMs) / 1000);
    this.lastDrawMs = now;
    if (deep) this.slowSec = Math.max(0, this.slowSec + (took > 1 / 32 ? took : -took));
    if (deep !== this.dioramaOn) { this.dioramaOn = deep; this.view.filters = deep ? [this.diorama!] : []; }
    this.diorama?.tune(this.atmosphere.golden, night, sim.player.layer < 0 ? 0 : 1, this.zoom);

    this.updateFx(dt);
  }

  protected clearDynamicSprites(): void {
    this.clips.clear();
    this.dying.clear();
    this.turretAngles.clear();
    for (const vis of this.remotePlayerVisuals.values()) {
      this.objectLayer.container.removeChild(vis.sprite);
      this.objectLayer.container.removeChild(vis.label);
      vis.sprite.destroy();
      vis.held.dispose();
      vis.label.destroy({ children: true });
    }
    this.remotePlayerVisuals.clear();
    for (const [id, vis] of this.petVisuals) this.dropPet(id, vis);
    for (const vis of this.enemyVisuals.values()) {
      vis.tag?.destroy({ children: true });
      this.objectLayer.container.removeChild(vis.sprite);
      vis.sprite.destroy();
    }
    this.enemyVisuals.clear();
    for (const sp of this.turretBarrelSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.turretBarrelSprites.clear();
    this.turretRecoilTimers.clear();
    for (const sp of this.dropBagSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.dropBagSprites.clear();
    for (const sp of this.nestSprites.values()) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.nestSprites.clear();
    for (const sp of this.repairDroneSprites) {
      this.objectLayer.container.removeChild(sp);
      sp.destroy();
    }
    this.repairDroneSprites.length = 0;
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers = [];
    this.clearDynamicSprites();
    this.chunkLayer.dispose();
    this.heldEquipment.dispose();
    this.groundTone.dispose();
    this.objectLayer.dispose();
    this.castShadows.dispose();
    this.ponds.dispose();
    this.river.dispose();
    this.hearths.dispose();
    this.diorama?.destroy();
    this.atmosphere.dispose();
    this.atlas.dispose();
    this.app.destroy(true, { children: true });
  }
}
