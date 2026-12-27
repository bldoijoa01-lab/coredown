import { Application, Sprite, Text } from 'pixi.js';
import { CABIN,
  CARD_FX,
  CROPS,
  ItemCategory,
  ItemId,
  SMELTING,
  TileObjectType,
  findBuilding,
  getItemDefinition,
  getObjectDefinition,
  isStackEmpty,
  tileKey,
  type GameSimulation,
  TURRET_STATS,
} from '../../core';
import type { Lamp } from '../three/lamps';
import { TILT } from '../three/shade';
import { Stage, type Detail } from '../three/stage';
import type { Workings } from '../three/structures';
import { HeldEquipment } from './heldEquipment';
import { PixelSpriteAtlas, TILE_PX } from './pixelSprites';
import { NightWatch } from './nightWatch';
import { CrashLanding } from './crashLanding';
import { SLOW_LIMIT_SEC } from './scene/shared';
import { personOf } from './scene/bodies';
import { SceneOverlays } from './scene/overlays';

/** 빛나지 않는 탄: 화살, 박격포탄, 던지는 돌. */
const DULL = new Set<string>([TURRET_STATS.arrow.color, TURRET_STATS.mortar.color, '#c9b99a']);

/** 구조선 안의 시각. */
const CABIN_TIME = 0.4;

/**
 * 게임 화면. 준비와 한 장면의 순서(`render`)만 여기에 둔다. 땅·건물·불빛은 3D 화면(`../three/stage`)이 그리고,
 * 사람과 적의 자세, 그 위에 겹치는 표시와 글자는 `scene/`의 묶음이 차례로 물려받는다.
 */
export class PixiRenderer extends SceneOverlays {
  /** 구조선 객실의 불빛과 창밖. */
  private lookUp = 0;
  /** 구조선의 칸 사이 문이 움직이기 시작할 때. */
  /** 화면이 다가가 비출 곳(직업 고르기). 없으면 나를 따라간다. */
  public lookAt: { x: number; y: number } | null = null;
  private lookedAt = { x: 0, y: 0 };
  private leanIn = 0;

  public onDoor: ((x: number, open: boolean) => void) | null = null;
  private tension = 1;
  /** 첫 밤의 어둠과 눈. */
  public readonly nightWatch = new NightWatch();
  private closeUp = 1;
  /** 로딩 화면에서 이어 내려앉는 중: 0은 멀리서 기다림, 1은 다 내려앉음. */
  private descent = 1;

  /** 함선이 접히기 시작한 지 지난 시간(초)과 마지막으로 알린 단계. */
  private folding = -1;
  private foldStage = -1;

  public async init(container: HTMLElement, sim: GameSimulation): Promise<void> {
    this.stage = new Stage(container);
    // 처음 켤 때의 월드는 메인 화면 뒤에 가려져 있다.
    this.stage.hurry = true;
    this.app = new Application();
    await this.app.init({
      resizeTo: container,
      backgroundAlpha: 0,
      antialias: false,
      // 폰은 화면을 축소해 보여 주므로 실제로 보이는 만큼만 그린다.
      resolution: Math.min((window.devicePixelRatio || 1) * Math.min(1, window.visualViewport?.scale ?? 1), 2),
      autoDensity: true,
      roundPixels: true,
      // 3D 화면과 같은 순간에 그리려고 `render`가 직접 부른다.
      autoStart: false,
    });
    this.canvas = this.app.canvas;
    Object.assign(this.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' });
    container.appendChild(this.canvas);

    this.atlas = new PixelSpriteAtlas();
    this.playerSprite = new Sprite();
    this.playerSprite.anchor.set(0.5, 0.88);
    this.heldEquipment = new HeldEquipment();
    this.actors.addChild(this.playerSprite);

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

    this.worldContainer.addChild(this.flight.view, this.nightWatch.view);
    this.worldContainer.addChild(this.buildAreaGraphics, this.radarGraphics, this.gatherGraphics, this.hoverGraphics, this.bossGraphics, this.powerGraphics,
      this.signalGraphics, this.atmosphere.worldFxContainer, this.entityFxGraphics, this.fxContainer, this.miningFx.container);
    this.crispWorld.addChild(this.aimGraphics, this.hpBarGraphics);
    this.app.stage.addChild(this.worldContainer, this.atmosphere.screenFxContainer, this.crispWorld, this.screenOverlayGraphics, this.overlayLabelContainer);
    this.stage.onFold = () => { this.folding = 0; this.foldStage = -1; };
    this.stage.onDoor = (x, open) => this.onDoor?.(x, open);
    this.stage.onRaise = (x, y, object) => {
      if (object !== TileObjectType.BuildingPart && getObjectDefinition(object).isPlayerBuilt && this.atmosphere.effectsEnabled) this.puffs((x + 0.5) * TILE_PX, (y + 0.95) * TILE_PX, 6, 7, 0xd8d2bd, 0.4);
    };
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
    this.folding = -1;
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
    this.miningFx.clear();
    this.shakeIntensity = 0;

    this.nightWatch.reset();
    this.stage.bind(sim, this.workings(sim));
    this.clearArrivals();
    this.heldEquipment.reset();
    this.unsubscribers.push(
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

  /** 건물이 지금 어떻게 돌아가는지. 3D 화면이 불빛과 모양을 고를 때 묻는다. */
  private workings(sim: GameSimulation): Workings {
    return {
      lit: ({ x, y, layer }, object) => {
        const key = tileKey({ x, y, layer });
        if (object === TileObjectType.Generator) return (sim.generators.get(key)?.fuelSeconds ?? 0) > 0;
        return !sim.furnaces.has(key) || SMELTING.RECIPES.some(([ore]) => (sim.stock.get(ore) ?? 0) > 0);
      },
      frame: (coord) => {
        const crop = sim.planters.get(tileKey(coord));
        if (crop) return CROPS[crop.crop] ? (crop.crop === ItemId.Spore ? 3 : crop.crop === ItemId.Herb ? 6 : 0) + (crop.progress >= 1 ? 3 : crop.progress >= 0.4 ? 2 : 1) : 0;
        const r = sim.rocketState;
        if (!r || r.coord.x !== coord.x || r.coord.y !== coord.y || r.coord.layer !== coord.layer) return 0;
        if (r.status === 'launching' || r.status === 'launched') return 7;
        if (r.status === 'charging') return r.powerPaused ? Math.min(5, r.stage) : 6;
        return Math.max(0, Math.min(5, r.stage));
      },
      cut: (key) => {
        const at = (sim.turrets.get(key) ?? sim.miners.get(key) ?? sim.furnaces.get(key) ?? sim.assemblers.get(key))?.coord;
        return at !== undefined && !sim.isLinked(at);
      },
      recoil: (key) => (this.turretRecoilTimers.get(key) ?? 0) / 0.12,
    };
  }

  /** 로딩 화면이 덮고 있는 동안. 땅과 건물을 서둘러 만들고, 느려도 그림의 단계를 낮추지 않는다. */
  public get loading(): boolean { return this.stage.hurry; }
  public set loading(on: boolean) { this.stage.hurry = on; this.slowSec = 0; }
  /** 로딩 화면 뒤에서 멀찍이 물러나 기다린다. 이어서 `descend`를 부르면 땅으로 내려앉는다. */
  public hover(): void { this.descent = 0; this.descending = false; }
  public descend(smooth: boolean): void { this.descending = smooth; if (!smooth) this.descent = 1; }
  private descending = false;
  public get readiness(): number { return this.stage.readiness; }

  public jolt(power: number): void { this.shakeIntensity = Math.max(this.shakeIntensity, power); }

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
    // 순간이동은 훑어 가지 않고 바로 그 자리로 옮긴다.
    if (Math.hypot((watched ?? me).x - this.camX, (watched ?? me).y - this.camY) > 24) { this.camX = (watched ?? me).x; this.camY = (watched ?? me).y; }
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
    const wreck = this.landingRequest && this.stage.wreck();
    if (this.landingRequest && wreck) {
      this.landing = new CrashLanding(wreck, this.landingRequest, this.actors, (walker) => personOf(walker, sim.player));
      this.landingRequest = null;
      this.worldContainer.addChild(this.landing.container);
    }
    const cabin = sim.inCabin();
    if (cabin && this.shakeEnabled) { shakeX += (Math.random() - 0.5) * this.flight.shake * 2; shakeY += (Math.random() - 0.5) * this.flight.shake * 2; }
    this.flight.view.visible = cabin;
    if (cabin) this.flight.update(dt, sim.player.x);
    this.syncCrew(cabin, sim, dt);
    this.syncDodam(sim, dt);
    this.aftermath.update(sim);
    this.nightWatch.update(sim, dt, (x, y) => this.rise(x, y));
    this.quiet = this.nightWatch.act !== null;
    let viewX = this.camX;
    // 구조선에서는 위의 창과 아래의 벽이 함께 보이게, 앞뒤로 걸어도 통로 쪽에 머문다.
    this.lookUp += ((cabin ? (this.camY - CABIN.y + 0.4) * 0.65 : 0) - this.lookUp) * (cabin ? Math.min(1, dt * 6) : 1);
    let viewY = this.camY - this.lookUp;
    // 시작 이야기에서는 바짝 당겨 보이다가(낮은 화면에서도 창은 다 보이게), 눈을 뜬 뒤 천천히 물러난다.
    this.closeUp += ((cabin ? Math.min(1.3, viewH / (12.4 * TILE_PX * TILT * this.zoom)) * (this.flight.tear === undefined ? 1 : 0.84) : 1) - this.closeUp) * Math.min(1, dt * (this.flight.tear !== undefined ? 0.8 : cabin ? 6 : 0.7));
    this.tension += (this.nightWatch.closeUp - this.tension) * Math.min(1, dt * 0.9);
    if (this.descending) { this.descent = Math.min(1, this.descent + dt / 2.1); if (this.descent >= 1) this.descending = false; }
    // 직업을 고르는 동안에는 연 장비함 쪽으로 다가간다.
    if (this.lookAt) this.lookedAt = this.lookAt;
    this.leanIn += ((this.lookAt ? 1 : 0) - this.leanIn) * Math.min(1, dt * 3.2);
    viewX += (this.lookedAt.x - viewX) * this.leanIn; viewY += (this.lookedAt.y - viewY) * this.leanIn;
    let zoom = this.zoom * (1 + 0.4 * this.leanIn) * this.closeUp * this.aftermath.closeUp * this.tension * (1 - 0.34 * (1 - this.descent) ** 3);
    if (this.landing) {
      const frame = this.landing.update(dt,
        { x: sim.player.x * TILE_PX, y: (sim.player.y + 0.15) * TILE_PX });
      viewX += (this.landing.center.x - viewX) * frame.focus;
      viewY += (this.landing.center.y - viewY) * frame.focus;
      zoom *= frame.zoomScale;
      if (this.shakeEnabled) {
        shakeX += (Math.random() - 0.5) * frame.shake * 2;
        shakeY += (Math.random() - 0.5) * frame.shake * 2;
      }
      if (this.landing.done) this.stopCrashLanding();
    }
    this.worldContainer.scale.set(zoom, zoom * TILT);
    this.worldContainer.x = viewW * 0.5 - viewX * TILE_PX * zoom + shakeX;
    this.worldContainer.y = viewH * 0.5 - viewY * TILE_PX * zoom * TILT + shakeY;
    this.crispWorld.scale.copyFrom(this.worldContainer.scale); this.crispWorld.position.copyFrom(this.worldContainer.position);
    // 착륙 연출 중에는 해치에서 걸어 나오는 그림이 캐릭터를 대신한다.
    this.hiddenBeforeLanding = !!this.landing;

    const halfTilesX = viewW / (2 * TILE_PX * this.zoom);
    const halfTilesY = viewH / (2 * TILE_PX * this.zoom * TILT);
    const hovered = sim.getAimedTile(aimWorldX, aimWorldY);
    const inReach = sim.isWithinReach(hovered);
    const held = sim.player.inventory.getSlot(sim.player.selectedHotbarSlot);
    const heldDef = getItemDefinition(held.id);

    if (this.folding >= 0) {
      this.folding += dt;
      const stage = Math.min(3, Math.floor(this.folding / 0.55));
      if (stage !== this.foldStage) { this.foldStage = stage; this.onShipTransform?.(stage); }
      if (stage >= 3) this.folding = -1;
    }

    if (this.atmosphere.effectsEnabled) {
      this.spawnFurnaceParticles(sim, dt);
    }

    this.syncArrivals(sim, dt);
    this.findWorkers(sim);
    this.syncPlayerVisual(sim, dt);
    this.work(sim.player, this.heldEquipment, dt);
    this.syncRemotePlayers(sim, dt);
    this.syncEnemies(sim, dt);
    this.syncPets(sim, dt);
    this.drawBossWarnings(sim);
    this.syncNests(sim);
    this.coolTurrets(dt);
    this.syncDropBags(sim);
    this.syncCarcasses(sim);
    this.drawProjectilesAndGrenades(sim);
    this.syncCoreModulesAndShieldVfx(sim);

    // 구조선 안은 늘 같은 때다.
    const indoors = sim.player.layer > 0;
    const time = indoors ? CABIN_TIME : sim.timeOfDay;
    this.atmosphere.timeOfDay = time;
    this.atmosphere.weather = indoors ? 'clear' : sim.weather;
    this.atmosphere.underground = sim.player.layer < 0 || sim.inDarkCave();
    // 숨죽이는 밤에는 반딧불도 꺼진다.
    this.atmosphere.worldFxContainer.alpha = 1 - this.nightWatch.gloom;
    this.atmosphere.update(dt, viewW, viewH, viewX, viewY, zoom, sim.player.x, sim.player.y);
    this.drawStage(sim, dt, { x: viewX, y: viewY, unit: TILE_PX * zoom, width: viewW, height: viewH, shakeX, shakeY }, time);

    if (!this.aftermath.dazed) this.markGatherables(sim, aimWorldX, aimWorldY);
    this.drawAimAndPreviews(sim, hovered, inReach, heldDef);
    this.drawBuildAreaAndLinks(sim, hovered, inReach, heldDef);
    this.drawSignalSources(sim, hovered, halfTilesX, halfTilesY);
    this.drawRadarAndEdgeIndicators(sim, viewW, viewH);

    // 가리킨 칸의 네 귀퉁이
    this.hoverGraphics.clear();
    if (sim.player.isAlive && !cabin && !this.aftermath.dazed && (isStackEmpty(held) || heldDef.category !== ItemCategory.Weapon)) {
      let boxColor = inReach ? 0xffeb57 : 0x8b95a6;
      let boxAlpha = inReach ? 0.85 : 0.36;
      if (!isStackEmpty(held) && heldDef.category === ItemCategory.Placeable) {
        const valid = inReach && sim.canPlaceObjectAt(hovered, heldDef.placesObject);
        if (inReach) {
          boxColor = valid ? 0x52f273 : 0xf24d47;
          boxAlpha = 0.92;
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

    this.updateFx(dt);
    this.app.render();
  }

  private drawStage(sim: GameSimulation, dt: number, view: Parameters<Stage['render']>[1], time: number): void {
    const { structures } = this.stage, plan = this.buildPreview, spec = plan && findBuilding(plan.buildingId), { player } = sim;
    structures.preview(plan && spec ? { object: spec.object, ...(spec.kind ? { kind: spec.kind } : {}), ...(spec.size ? { size: spec.size } : {}), x: plan.x, y: plan.y, ok: !sim.buildProblem(plan.buildingId, { x: plan.x, y: plan.y, layer: player.layer }) } : null);
    structures.place(player.layer !== 0 ? [] : [
      ...sim.siteMarks.filter((m) => m.kind !== 'dodam' && Math.hypot(m.x - view.x, m.y - view.y) < 40).map((m) => ({ id: `s${m.index}:${m.x}:${m.y}`, kind: m.kind, x: m.x, y: m.y })),
      ...this.dodamRoom(sim),
      ...this.aftermath.debris(sim),
      ...sim.dayEvents.map((e) => ({ id: `e${e.id}`, kind: e.kind, x: e.x, y: e.y })),
    ]);
    this.stage.lampScale = (sim.hasCard('dim') ? CARD_FX.DIM_LIGHT : 1) * (this.atmosphere.effectsEnabled ? this.nightWatch.lamp : 1);
    const lamps: Lamp[] = this.emberLights(sim).map((l) => ({ x: l.worldX, z: l.worldY, radius: l.radiusTiles, color: l.colorHex, power: l.intensity, seed: l.flickerSeed, fire: true }));
    // 날아가는 포탄과 광선은 지나는 땅을 밝힌다. 화살과 돌은 빛나지 않는다.
    for (const p of sim.projectiles) if (p.source === 'turret' && p.layer === player.layer && !DULL.has(p.color)) lamps.push({ x: p.x, z: p.y, radius: 2.4, color: p.color, power: 0.6, seed: p.id, fire: true });
    // 버섯 스튜의 밤눈과 광부 헬멧의 머리등: 내 캐릭터 둘레가 밝아진다.
    if (player.foodBuff === 'stew' || player.inventory.countOf(ItemId.MinerHelmet) > 0) lamps.push({ x: player.x, z: player.y, radius: 8, color: '#9ff5df', power: 0.75, seed: 1 });

    // 어두운 지하에서도 발밑은 어렴풋이 보인다.
    if (this.atmosphere.underground) lamps.push({ x: player.x, z: player.y, radius: 4, color: '#c8d4e8', power: 0.3, seed: 2 });

    if (sim.inCabin()) lamps.push(...this.flight.lamps());

    // 느린 기기에서는 이번 접속 동안 그림의 단계를 하나씩 낮춘다. `dt`는 잘려 들어오므로 실제 시간을 재고, 다른 창에 다녀온 긴 공백은 0.5초로 친다.
    const now = performance.now(), took = Math.min(0.5, (now - this.lastDrawMs) / 1000), wanted = { low: 0, medium: 1, high: 2 }[this.atmosphere.quality];
    this.lastDrawMs = now;
    this.slowSec = this.loading ? 0 : Math.max(0, this.slowSec + (took > 1 / 32 ? took : -took));
    if (this.slowSec > SLOW_LIMIT_SEC && this.lean < 2) { this.lean++; this.slowSec = 0; }
    const detail = (['low', 'medium', 'high'] as const)[Math.max(0, wanted - this.lean)] as Detail;
    this.stage.render(dt, view, { time, night: this.atmosphere.darkness, golden: this.atmosphere.golden, gray: this.atmosphere.overcast, dark: this.atmosphere.underground, gloom: this.nightWatch.gloom, ...(sim.inCabin() ? { cabin: this.flight.power, speed: this.flight.speed, fall: this.flight.phase === 'fall' ? 1 : 0, tear: this.flight.tear, roll: this.shakeEnabled ? this.flight.roll : 0 } : {}) }, this.actors, lamps, detail);
  }

  protected clearDynamicSprites(): void {
    this.clips.clear();
    this.dying.clear();
    for (const vis of this.remotePlayerVisuals.values()) {
      this.actors.removeChild(vis.sprite);
      vis.sprite.destroy();
      vis.label.destroy({ children: true });
    }
    this.remotePlayerVisuals.clear();
    for (const [id, vis] of this.petVisuals) this.dropPet(id, vis);
    for (const vis of this.enemyVisuals.values()) {
      vis.tag?.destroy({ children: true });
      this.actors.removeChild(vis.sprite);
      vis.sprite.destroy();
    }
    this.enemyVisuals.clear();
    this.turretRecoilTimers.clear();
    for (const sp of this.dropBagSprites.values()) {
      this.actors.removeChild(sp);
      sp.destroy();
    }
    this.dropBagSprites.clear();
    for (const sp of this.nestSprites.values()) {
      this.actors.removeChild(sp);
      sp.destroy();
    }
    this.nestSprites.clear();
    for (const sp of this.repairDroneSprites) {
      this.actors.removeChild(sp);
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
    this.stage.dispose();
    this.atmosphere.dispose();
    this.atlas.dispose();
    this.app.destroy(true, { children: true });
  }
}
