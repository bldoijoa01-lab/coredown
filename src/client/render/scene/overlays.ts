import {
  BALANCE,
  GamePhase,
  ItemCategory,
  ItemId,
  NEST_MODIFIERS,
  TileObjectType,
  getItemDefinition,
  isStorageObject,
  offsetTile,
  tileKey,
  type GameSimulation,
  type TileCoord,
  DEFENSE,
  findBuilding,
  footprintCenter,
  buildingForItem,
  TURRET_STATS,
  VEIN_ORES,
} from '../../../core';
import { TILE_PX } from '../pixelSprites';
import { SIGNAL_CHANNELS } from '../../ui/signalPresentation';
import { EVENT_COLORS } from './shared';
import { SceneThings } from './things';

/** 맵 위에 겹쳐 그리는 표시: 건설 영역·연결선·체력바·화면 가장자리 화살표. */
export abstract class SceneOverlays extends SceneThings {
  protected drawSignalSources(sim: GameSimulation, hovered: TileCoord, halfX: number, halfY: number): void {
    const gfx = this.signalGraphics;
    gfx.clear();
    if (!this.showSignalOverlay || sim.phase === GamePhase.GameOver || sim.phase === GamePhase.Victory) return;
    for (const source of sim.threat.signalSources) {
      const { x, y, layer } = source.coord;
      if (layer !== hovered.layer || Math.abs(this.camX - x) > halfX + 1 || Math.abs(this.camY - y) > halfY + 1 ||
          !sim.isWorldExplored(x, y, layer)) continue;
      const px = x * TILE_PX, py = y * TILE_PX;
      if (x === hovered.x && y === hovered.y) {
        gfx.rect(px + 1, py + 1, TILE_PX - 2, TILE_PX - 2).stroke({ color: '#ffedbf', width: 1 });
      }
      gfx.rect(px + 1, py + TILE_PX - 5, TILE_PX - 2, 5).fill({ color: '#101b26', alpha: .92 });
      for (const [i, { key, color }] of SIGNAL_CHANNELS.entries()) {
        if (source[key] > 0) gfx.rect(px + 2 + i * 4, py + TILE_PX - 4, 4, 2).fill(color);
      }
    }
  }

  protected drawBuildAreaAndLinks(
    sim: GameSimulation,
    hovered: TileCoord,
    inReach: boolean,
    heldDef: ReturnType<typeof getItemDefinition>,
  ): void {
    const planned = this.buildPreview ? findBuilding(this.buildPreview.buildingId) : inReach ? buildingForItem(heldDef.id) : undefined;
    this.buildAreaGraphics.clear();
    if (this.showSignalOverlay) {
      for (const c of sim.threat.signalCircles) {
        if (c.layer !== sim.player.layer) continue;
        this.buildAreaGraphics.circle(c.x * TILE_PX, c.y * TILE_PX, c.radius * TILE_PX)
          .fill({ color: 0xe0b568, alpha: .06 }).stroke({ color: 0xffcd81, alpha: .72, width: 1.5 });
      }
      for (const n of sim.nests) {
        if (n.layer !== sim.player.layer || !(n.agitation || n.signalWarning !== undefined)) continue;
        this.buildAreaGraphics.circle(n.x * TILE_PX, n.y * TILE_PX, (n.radius + 1) * TILE_PX)
          .stroke({ color: 0xff866c, alpha: .85, width: 2 });
      }
    }

    const buildOverlayOn =
      this.showBuildOverlay ||
      this.buildPreview !== null ||
      heldDef.id === ItemId.CoreKit ||
      heldDef.id === ItemId.RelayItem ||
      heldDef.category === ItemCategory.Placeable ||
      sim.coreProposal !== null;

    const oxygenOverlayOn =
      this.showOxygenOverlay ||
      heldDef.id === ItemId.OxygenGeneratorItem ||
      heldDef.id === ItemId.OxygenTank ||
      sim.player.inLowOxygenZone;

    if (buildOverlayOn) {
      if (sim.coreCoord) {
        const cx = (sim.coreCoord.x + 0.5) * TILE_PX;
        const cy = (sim.coreCoord.y + 0.5) * TILE_PX;
        this.buildAreaGraphics
          .circle(cx, cy, sim.coreBuildRadius * TILE_PX)
          .fill({ color: 0x4be0ff, alpha: this.showBuildOverlay ? 0.05 : 0.02 })
          .stroke({ width: 1.5, color: 0x4be0ff, alpha: this.showBuildOverlay ? 0.65 : 0.42 });
      }
      {
        const hubs = sim.connectorHubs();
        // 코어와 이어진 연결기의 연결 거리. 끊긴 연결기는 붉게 둔다.
        for (const n of sim.power.nodes.values()) {
          if (n.kind !== 'relay' && n.kind !== 'core') continue;
          const linked = hubs.some((h) => h.x === n.x && h.y === n.y);
          this.buildAreaGraphics.circle(n.x * TILE_PX, n.y * TILE_PX, sim.connectRadius * TILE_PX)
            .fill({ color: linked ? 0x58e6ff : 0xff6859, alpha: 0.05 }).stroke({ width: 1.2, color: linked ? 0x58e6ff : 0xff6859, alpha: 0.55 });
        }
      }
      
    }

    if (oxygenOverlayOn) {
      for (const [key, coord] of sim.oxygenGenerators) {
        const powered = sim.power.satisfactionOf(key) >= BALANCE.POWER_MIN_OPERATING_SATISFACTION;
        const col = powered ? 0x4df0ff : 0xff6b59;
        this.buildAreaGraphics
          .circle((coord.x + 0.5) * TILE_PX, (coord.y + 0.5) * TILE_PX, BALANCE.OXYGEN_GENERATOR_RADIUS * TILE_PX)
          .fill({ color: col, alpha: powered ? 0.08 : 0.04 })
          .stroke({ width: 1.6, color: col, alpha: powered ? 0.72 : 0.5 });
      }
      if (heldDef.id === ItemId.OxygenGeneratorItem && inReach) {
        this.buildAreaGraphics
          .circle((hovered.x + 0.5) * TILE_PX, (hovered.y + 0.5) * TILE_PX, BALANCE.OXYGEN_GENERATOR_RADIUS * TILE_PX)
          .stroke({ width: 1.4, color: 0x5ef2ff, alpha: 0.5 });
      }
    }

    if (!sim.coreCoord && sim.coreProposal) {
      const px = (sim.coreProposal.coord.x + 0.5) * TILE_PX;
      const py = (sim.coreProposal.coord.y + 0.5) * TILE_PX;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTime * 4);
      this.buildAreaGraphics
        .circle(px, py, sim.coreProposal.okRadius * TILE_PX)
        .fill({ color: 0xffe066, alpha: 0.05 + pulse * 0.03 })
        .stroke({ width: 1.8, color: 0xffe066, alpha: 0.65 + pulse * 0.25 });
      // Candidate beacon flag marker
      this.buildAreaGraphics
        .circle(px, py, 5)
        .fill({ color: 0xffe066, alpha: 0.92 })
        .stroke({ width: 1.5, color: 0x101822, alpha: 1 });
      this.buildAreaGraphics
        .moveTo(px, py - 2)
        .lineTo(px, py - 14)
        .stroke({ width: 1.8, color: 0xffffff, alpha: 0.95 });
      this.buildAreaGraphics
        .poly([px, py - 14, px + 8, py - 11, px, py - 8])
        .fill({ color: 0x45e8ff, alpha: 0.95 });
    } else if (!sim.coreCoord && heldDef.id === ItemId.CoreKit && inReach) {
      const px = (hovered.x + 0.5) * TILE_PX;
      const py = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(px, py, sim.coreBuildRadius * TILE_PX)
        .stroke({ width: 1.2, color: 0x58e6ff, alpha: 0.32 });
    }

    if (sim.shieldUp && sim.coreCoord && sim.coreCoord.layer === sim.player.layer) {
      this.buildAreaGraphics
        .circle((sim.coreCoord.x + 0.5) * TILE_PX, (sim.coreCoord.y + 0.5) * TILE_PX, DEFENSE.SHIELD_RADIUS * TILE_PX)
        .fill({ color: 0x58c8ff, alpha: 0.14 })
        .stroke({ width: 3, color: 0x9fe4ff, alpha: 0.85 });
    }

    // 광맥은 손이 닿지 않는 거리에 있어도 미리 보여 준다.
    if (this.buildPreview?.buildingId === 'miner' || buildingForItem(heldDef.id)?.id === 'miner') this.drawMinerFaces(sim);

    // Turret range & chest supply link preview (when placing Turret or hovering existing Turret)
    this.hoveredRelay = sim.world.isInBounds(hovered) ? hovered : null;
    const hoveringTurret = sim.turrets.has(tileKey(hovered));
    const placingTurret = !!planned && (planned.id === 'turret' || (planned.kind ?? '') in TURRET_STATS);
    if (placingTurret || hoveringTurret) {
      const offset = footprintCenter(planned?.size);
      const mid = hoveringTurret ? sim.buildingCenter(hovered) : { x: hovered.x + offset.x, y: hovered.y + offset.y };
      const planRange = sim.turretRange * TURRET_STATS[(planned?.kind ?? 'arrow') as keyof typeof TURRET_STATS]?.range / TURRET_STATS.arrow.range;
      const tx = mid.x * TILE_PX;
      const ty = mid.y * TILE_PX;
      this.buildAreaGraphics
        .circle(tx, ty, (hoveringTurret ? sim.turretRangeAt(hovered) : planRange) * TILE_PX)
        .fill({ color: 0x45e8ff, alpha: 0.05 })
        .stroke({ width: 1.2, color: 0x45e8ff, alpha: 0.45 });

      // 탄약을 끄면 상자와 잇는 선도 없다.
      const sr = -1;
      for (let dy = -sr; sr >= 0 && dy <= sr; dy++) {
        for (let dx = -sr; dx <= sr; dx++) {
          const nc = offsetTile(hovered, dx, dy);
          if (isStorageObject(sim.world.getTile(nc).object)) {
            this.buildAreaGraphics
              .moveTo(tx, ty)
              .lineTo((nc.x + 0.5) * TILE_PX, (nc.y + 0.5) * TILE_PX)
              .stroke({ width: 1.6, color: 0x62f58a, alpha: 0.85 });
          }
        }
      }
    }

    // Stage 7: Assembler radius-2 I/O supply links & box preview
    const hoveringAssembler = sim.assemblers.has(tileKey(hovered));
    const placingAssembler = heldDef.id === ItemId.AssemblerItem && inReach;
    if (placingAssembler || hoveringAssembler) {
      const ax = (hovered.x + 0.5) * TILE_PX;
      const ay = (hovered.y + 0.5) * TILE_PX;
      const ar = BALANCE.ASSEMBLER_IO_RADIUS;
      this.buildAreaGraphics
        .rect((hovered.x - ar) * TILE_PX, (hovered.y - ar) * TILE_PX, (ar * 2 + 1) * TILE_PX, (ar * 2 + 1) * TILE_PX)
        .fill({ color: 0xffce54, alpha: 0.04 })
        .stroke({ width: 1.1, color: 0xffce54, alpha: 0.52 });
      for (let dy = -ar; dy <= ar; dy++) {
        for (let dx = -ar; dx <= ar; dx++) {
          const nc = offsetTile(hovered, dx, dy);
          if (isStorageObject(sim.world.getTile(nc).object)) {
            this.buildAreaGraphics
              .moveTo(ax, ay)
              .lineTo((nc.x + 0.5) * TILE_PX, (nc.y + 0.5) * TILE_PX)
              .stroke({ width: 1.6, color: 0x62f58a, alpha: 0.85 });
          }
        }
      }
    }

    // Stage 7: Vibration Sensor 12t detection & 6t forced-surface rings
    const hoveringSensor = sim.vibrationSensors.has(tileKey(hovered));
    const placingSensor = heldDef.id === ItemId.VibrationSensorItem && inReach;
    if (placingSensor || hoveringSensor) {
      const sx = (hovered.x + 0.5) * TILE_PX;
      const sy = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(sx, sy, BALANCE.VIBRATION_SENSOR_RADIUS * TILE_PX)
        .fill({ color: 0xffd54a, alpha: 0.04 })
        .stroke({ width: 1.2, color: 0xffd54a, alpha: 0.45 });
      this.buildAreaGraphics
        .circle(sx, sy, BALANCE.VIBRATION_SENSOR_FORCE_SURFACE_RADIUS * TILE_PX)
        .stroke({ width: 1.3, color: 0xffb03b, alpha: 0.65 });
    }

    // Stage 7: Decoy Beacon 16t violet lure ring
    const hoveringDecoy = sim.decoyBeacons.has(tileKey(hovered));
    const placingDecoy = heldDef.id === ItemId.DecoyBeaconItem && inReach;
    if (placingDecoy || hoveringDecoy) {
      const dx = (hovered.x + 0.5) * TILE_PX;
      const dy = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(dx, dy, BALANCE.DECOY_BEACON_LURE_RADIUS * TILE_PX)
        .fill({ color: 0xe066ff, alpha: 0.04 })
        .stroke({ width: 1.2, color: 0xe066ff, alpha: 0.5 });
    }

    // Stage 7: Electric Lamp 10t light radius ring
    const hoveringLamp = sim.world.getTile(hovered).object === TileObjectType.ElectricLamp;
    const placingLamp = heldDef.id === ItemId.ElectricLampItem && inReach;
    if (placingLamp || hoveringLamp) {
      const lx = (hovered.x + 0.5) * TILE_PX;
      const ly = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(lx, ly, BALANCE.ELECTRIC_LAMP_LIGHT_RADIUS * TILE_PX)
        .fill({ color: 0xdcf4ff, alpha: 0.04 })
        .stroke({ width: 1.1, color: 0xdcf4ff, alpha: 0.45 });
    }

    // v0.7: Discharge Coil 4t friendly-fire blast radius ring
    const hoveringCoil = sim.world.getTile(hovered).object === TileObjectType.DischargeCoil;
    const placingCoil = heldDef.id === ItemId.DischargeCoilItem && inReach;
    if (placingCoil || hoveringCoil) {
      const cx = (hovered.x + 0.5) * TILE_PX;
      const cy = (hovered.y + 0.5) * TILE_PX;
      this.buildAreaGraphics
        .circle(cx, cy, BALANCE.COIL_SHOCK_RADIUS * TILE_PX)
        .fill({ color: 0xdec6ff, alpha: 0.05 })
        .stroke({ width: 1.2, color: 0xdec6ff, alpha: 0.55 });
    }
  }

  protected drawBarsAndReviveArcs(sim: GameSimulation, dt: number): void {
    this.hpBarGraphics.clear();

    this.objectLayer.updateJolts(dt);
    this.lootStepTimer -= dt;
    if (this.lootStepTimer <= 0) this.lootStep = 0;
    if (this.miningFx.update(dt, sim.player.x * TILE_PX, (sim.player.y - 0.35) * TILE_PX) > 0) {
      this.onLootArrived?.(this.lootStep++);
      this.lootStepTimer = 0.5;
    }
    if (this.damagedTimer <= 0) this.miningFx.clearCracks();
    if (this.damagedTimer > 0 && this.damagedTile && this.damagedMaxHp > 0) {
      const box = this.boxOf(sim, this.damagedTile);
      this.miningFx.drawCracks(box.x + (box.w - TILE_PX) / 2, box.y + (box.h - TILE_PX) / 2, this.damagedHp / this.damagedMaxHp);
      this.damagedTimer -= dt;
      const ratio = Math.max(0, Math.min(1, this.damagedHp / this.damagedMaxHp));
      const bx = box.x + 1;
      const by = box.y - 7;
      this.hpBarGraphics.rect(bx, by, box.w - 2, 3).fill({ color: 0x000000, alpha: 0.8 });
      this.hpBarGraphics.rect(bx + 1, by + 1, (box.w - 4) * ratio, 1.4).fill({ color: 0xf7c948, alpha: 1 });
    }

    for (const e of sim.enemies) {
      if (e.layer === sim.player.layer && e.hp < e.maxHp) {
        const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const bx = e.x * TILE_PX - 7;
        const by = e.y * TILE_PX - 14;
        this.hpBarGraphics.rect(bx, by, 14, 2.5).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics.rect(bx + 0.5, by + 0.5, 13 * ratio, 1.5).fill({ color: 0xff5252, alpha: 1 });
      }
    }

    for (const n of sim.nests) {
      if (n.layer !== sim.player.layer) continue;
      const topY = n.y * TILE_PX - (n.sizeTier === 'large' ? 20 : n.sizeTier === 'medium' ? 16 : 13);
      if (n.hp < n.maxHp) {
        const w = n.sizeTier === 'large' ? 26 : 20;
        const ratio = Math.max(0, Math.min(1, n.hp / Math.max(1, n.maxHp)));
        const bx = n.x * TILE_PX - w * 0.5;
        this.hpBarGraphics.rect(bx, topY, w, 3).fill({ color: 0x000000, alpha: 0.82 });
        this.hpBarGraphics.rect(bx + 0.5, topY + 0.5, (w - 1) * ratio, 2).fill({ color: 0xff5cd6, alpha: 1 });
      }
      if (n.modifiers.length > 0) {
        const pipStartX = n.x * TILE_PX - (n.modifiers.length * 4 - 1) * 0.5;
        const pipY = topY - 4;
        for (let i = 0; i < n.modifiers.length; i++) {
          const col = parseInt(NEST_MODIFIERS[n.modifiers[i]].color.slice(1), 16);
          this.hpBarGraphics
            .rect(pipStartX + i * 4, pipY, 3, 3)
            .fill({ color: col, alpha: 0.95 })
            .stroke({ width: 0.6, color: 0x0b1018, alpha: 0.9 });
        }
      }
    }

    // Escape Rocket HP & Charging progress bars
    if (sim.rocketState && sim.rocketState.coord.layer === sim.player.layer) {
      const r = sim.rocketState;
      const w = 28;
      const bx = (r.coord.x + 0.5) * TILE_PX - w * 0.5;
      const by = (r.coord.y - (sim.world.getTile(r.coord).size ? 4.6 : 1.35)) * TILE_PX;
      const hpRatio = Math.max(0, Math.min(1, r.hp / Math.max(1, r.maxHp)));
      this.hpBarGraphics.rect(bx, by, w, 3.2).fill({ color: 0x000000, alpha: 0.82 });
      this.hpBarGraphics.rect(bx + 0.5, by + 0.5, (w - 1) * hpRatio, 2.2).fill({ color: 0xffd447, alpha: 0.96 });
      if (r.status === 'charging' || r.status === 'ready_to_launch' || r.status === 'launching') {
        const cRatio = Math.max(0, Math.min(1, r.chargeSeconds / Math.max(1, r.chargeTargetSeconds)));
        const cy = by + 4;
        this.hpBarGraphics.rect(bx, cy, w, 2.6).fill({ color: 0x000000, alpha: 0.82 });
        this.hpBarGraphics
          .rect(bx + 0.5, cy + 0.5, (w - 1) * cRatio, 1.6)
          .fill({ color: r.powerPaused ? 0xff9f43 : 0x4be8ff, alpha: 0.96 });
      }
    }

    if (this.buildPreview) {
      const { buildingId, x, y } = this.buildPreview;
      const ok = !sim.buildProblem(buildingId, { x, y, layer: sim.player.layer });
      const color = ok ? 0x7dff9a : 0xff5a4d;
      const size = findBuilding(buildingId)?.size;
      const mid = footprintCenter(size), w = size?.w ?? 1, h = size?.h ?? 1;
      this.hpBarGraphics.rect((x + mid.x - w / 2) * TILE_PX, (y + mid.y - h / 2) * TILE_PX, w * TILE_PX, h * TILE_PX).fill({ color, alpha: 0.25 }).stroke({ width: 1.5, color, alpha: 0.95 });
      if (buildingId === 'connector') this.hpBarGraphics.circle((x + .5) * TILE_PX, (y + .5) * TILE_PX, sim.connectRadius * TILE_PX).stroke({ width: 1.2, color, alpha: 0.6 });
    }
    {
      // 끊긴 설비는 어두워지고 붉은 점이 깜빡인다. 줄이 꽉 찬 포탑은 주황 점이다.
      const hubs = sim.connectorHubs();
      const full = sim.overloadedTurrets(hubs);
      const blink = (Math.floor(this.animTime * 3) & 1) === 0;
      for (const coord of [...sim.turrets.values(), ...sim.miners.values(), ...sim.furnaces.values(), ...sim.assemblers.values()].map((s) => s.coord)) {
        if (coord.layer !== sim.player.layer) continue;
        const cut = !sim.isLinked(coord, hubs);
        if (!cut && !full.has(tileKey(coord))) continue;
        const box = this.boxOf(sim, coord);
        this.hpBarGraphics.rect(box.x, box.y, box.w, box.h).fill({ color: 0x05080c, alpha: 0.5 });
        if (blink) this.hpBarGraphics.circle(box.x + box.w / 2, box.y - 3, 4).fill({ color: cut ? 0xff4d42 : 0xffa53a }).stroke({ width: 1, color: 0x2a0a08 });
      }
      // 창고가 가득 차 멈춘 채굴기·채집기 위에 가끔 글자를 띄운다.
      if (this.animTime - this.fullNoticeAt > 1.6) {
        this.fullNoticeAt = this.animTime;
        for (const m of sim.miners.values()) {
          if (m.coord.layer === sim.player.layer && sim.isLinked(m.coord, hubs) && sim.minerFull(m)) this.spawnFloatingText((m.coord.x + .5) * TILE_PX, m.coord.y * TILE_PX - 4, '창고 가득', '#ffd25a', 1.5);
        }
      }
      for (const [key, mod] of Object.entries(sim.nights?.mods ?? {})) {
        const [x, y, layer] = key.split(',').map(Number) as [number, number, number];
        if (mod.kind === 'armored' && layer === sim.player.layer) this.hpBarGraphics.rect(x * TILE_PX + 1, y * TILE_PX + 1, TILE_PX - 2, TILE_PX - 2).stroke({ width: 2.5, color: 0xb8b8c8, alpha: 0.9 });
      }
      // 추락선의 격벽과 상자(파수꾼이 있으면 흐리다), 동굴의 광맥.
      for (const m of sim.player.layer === 0 ? sim.siteMarks : []) {
        const x = m.x * TILE_PX, y = m.y * TILE_PX, g = this.hpBarGraphics;
        const alpha = m.locked ? 0.45 : 1;
        if (m.kind === 'trap') {
          // 바닥의 가시. 눈여겨보면 피할 수 있다.
          for (const [ox, oy] of [[-5, 2], [0, -3], [5, 3]] as const) g.poly([x + ox - 2.5, y + oy + 3, x + ox, y + oy - 3, x + ox + 2.5, y + oy + 3]).fill({ color: 0x9a8f86, alpha: 0.75 }).stroke({ width: 1, color: 0x3a2420, alpha: 0.7 });
        } else if (m.kind === 'stash') {
          g.circle(x, y, TILE_PX * 0.75).stroke({ width: 1.5, color: 0xffd76a, alpha: alpha * 0.6 });
          g.roundRect(x - 7, y - 6, 14, 13, 4).fill({ color: 0xb98a4a, alpha }).stroke({ width: 2, color: 0x3a2a12 });
          g.rect(x - 7, y - 1, 14, 2).fill({ color: 0x3a2a12, alpha });
        } else if (m.kind === 'vein') {
          g.poly([x - 9, y + 6, x - 5, y - 5, x - 1, y + 2, x + 2, y - 10, x + 6, y, x + 9, y + 6]).fill(0xd8ccff).stroke({ width: 1.5, color: 0x5a4a9a });
          g.circle(x, y - 2, TILE_PX * 0.8).stroke({ width: 1.5, color: 0xf4f0ff, alpha: 0.45 });
        } else if (m.kind === 'hatch') {
          g.rect(x - 7, y - 7, 14, 14).fill({ color: 0xffa23a, alpha }).stroke({ width: 2, color: 0x3a2a12 });
          g.rect(x - 1, y - 5, 2, 10).fill({ color: 0x3a2a12, alpha });
        } else {
          g.circle(x, y, TILE_PX * 0.7).stroke({ width: 1.5, color: 0x6fd6ff, alpha: alpha * 0.6 });
          g.rect(x - 8, y - 6, 16, 12).fill({ color: 0x6fd6ff, alpha }).stroke({ width: 2, color: 0x12303a });
          g.rect(x - 8, y - 1, 16, 2).fill({ color: 0x12303a, alpha });
        }
      }
      // 낮 사건은 색이 다른 표식으로 그린다.
      for (const e of sim.player.layer === 0 ? sim.dayEvents : []) {
        const x = e.x * TILE_PX, y = e.y * TILE_PX, g = this.hpBarGraphics;
        const color = EVENT_COLORS[e.kind];
        g.circle(x, y, TILE_PX * 0.75).stroke({ width: 1.5, color, alpha: 0.5 });
        if (e.kind === 'cargo') g.rect(x - 8, y - 6, 16, 12).fill(color).stroke({ width: 2, color: 0x3a2a12 });
        else if (e.kind === 'seed') g.circle(x, y, 7).fill(color).circle(x, y, 3).fill(0x2a0a2a);
        else if (e.kind === 'robot') g.rect(x - 6, y - 7, 12, 13).fill(color).rect(x - 4, y - 4, 3, 3).rect(x + 1, y - 4, 3, 3).fill(0x10202a);
        else if (e.kind === 'meteor') g.poly([x - 8, y + 4, x - 4, y - 6, x + 5, y - 7, x + 9, y + 3, x + 1, y + 8]).fill(0x5a4a55).circle(x, y, 3).fill(color);
        else if (e.kind === 'bug') g.ellipse(x, y, 7, 5).fill(color).circle(x + 7, y, 2.5).fill(color);
        else g.circle(x, y - 6, 4).fill(0xf0c9a0).rect(x - 6, y - 2, 12, 12).fill(color);
      }
      // 연결기를 가리키면, 끊길 때 멈추는 건물을 미리 보여 준다.
      if (this.hoveredRelay && sim.world.getTile(this.hoveredRelay).object === TileObjectType.Relay) {
        for (const { x, y, w, h } of sim.dependentsOf(this.hoveredRelay).map((at) => this.boxOf(sim, at))) this.hpBarGraphics.rect(x, y, w, h).stroke({ width: 2, color: 0xffd25a, alpha: 0.95 });
      }
    }

    // Turret ammo bar under placed turrets
    const blinkEmpty = (Math.floor(this.animTime * 4) & 1) === 0;
    

    // Active Furnace smelt progress bars
    for (const f of sim.furnaces.values()) {
      if (f.coord.layer !== sim.player.layer) continue;
      if (f.fuel > 0 && f.inputCount > 0) {
        const ratio = Math.max(0, Math.min(1, f.progress / Math.max(0.1, BALANCE.FURNACE_SMELT_SECONDS)));
        const bx = f.coord.x * TILE_PX + 2;
        const by = f.coord.y * TILE_PX + TILE_PX - 2;
        this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.4).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, (TILE_PX - 5) * ratio, 1.4)
          .fill({ color: 0xffa63d, alpha: 0.95 });
      }
    }

    // Active Assembler progress & warning bars
    for (const a of sim.assemblers.values()) {
      if (a.coord.layer !== sim.player.layer || a.recipeId === null) continue;
      const bx = a.coord.x * TILE_PX + 2;
      const by = a.coord.y * TILE_PX + TILE_PX - 2;
      if (a.status === 'working') {
        const ratio = Math.max(0, Math.min(1, a.progress / Math.max(0.1, a.craftSeconds)));
        this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.4).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, (TILE_PX - 5) * ratio, 1.4)
          .fill({ color: 0x62f58a, alpha: 0.95 });
      } else if ((a.status === 'no_power' || a.status === 'output_full') && blinkEmpty) {
        this.hpBarGraphics.rect(bx, by, TILE_PX - 4, 2.4).fill({ color: 0x000000, alpha: 0.78 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, TILE_PX - 5, 1.4)
          .fill({ color: a.status === 'no_power' ? 0xff6b59 : 0xffd54a, alpha: 0.95 });
      }
    }

    // Remote teammate mini HP bars & downed revive progress arc
    for (const p of sim.getConnectedPlayers()) {
      if (p.id !== sim.localPlayerId && p.layer === sim.player.layer && p.lifeState !== 'respawning') {
        const bx = p.x * TILE_PX - 7;
        const by = p.y * TILE_PX - 19;
        const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
        this.hpBarGraphics.rect(bx, by, 14, 2.6).fill({ color: 0x000000, alpha: 0.75 });
        this.hpBarGraphics
          .rect(bx + 0.5, by + 0.5, 13 * ratio, 1.6)
          .fill({ color: parseInt(p.color.slice(1), 16), alpha: 1 });
      }

      if (p.lifeState === 'downed') {
        const px = p.x * TILE_PX;
        const py = p.y * TILE_PX;
        const pulse = 0.55 + 0.45 * Math.sin(this.animTime * 6);
        this.hpBarGraphics
          .circle(px, py, 10)
          .stroke({ width: 1.4, color: 0xff6b63, alpha: pulse });
        if (p.reviveProgress > 0) {
          const pct = Math.min(1, p.reviveProgress / sim.reviveSeconds);
          this.hpBarGraphics
            .arc(px, py, 12, -Math.PI * 0.5, -Math.PI * 0.5 + pct * Math.PI * 2)
            .stroke({ width: 2.2, color: 0x62f58a, alpha: 1 });
        }
      }
    }

    if (sim.coreState && (sim.coreState.hp < sim.coreState.maxHp || sim.coreState.lastDamagedTimer > 0)) {
      const ratio = Math.max(0, Math.min(1, sim.coreState.hp / sim.coreState.maxHp));
      const bx = sim.coreState.coord.x * TILE_PX - 2;
      const by = sim.coreState.coord.y * TILE_PX - 10;
      this.hpBarGraphics.rect(bx, by, 20, 3.5).fill({ color: 0x000000, alpha: 0.82 });
      this.hpBarGraphics.rect(bx + 1, by + 1, 18 * ratio, 1.6).fill({ color: 0x45dcff, alpha: 1 });
    }
  }

  protected drawEdgeArrow(
    viewW: number,
    viewH: number,
    targetAngle: number,
    fillColor: number,
    strokeColor: number,
  ): { cx: number; cy: number } {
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
      .fill({ color: fillColor, alpha: pulse })
      .stroke({ width: 2, color: strokeColor, alpha: pulse });
    return { cx, cy };
  }

  protected drawRadarAndEdgeIndicators(sim: GameSimulation, viewW: number, viewH: number): void {
    this.radarGraphics.clear();
    this.screenOverlayGraphics.clear();
    this.proposalBannerText.visible = false;

    // Co-op Core Proposal direction arrow if outside OK radius
    if (sim.coreProposal) {
      const dx = sim.coreProposal.coord.x + 0.5 - sim.player.x;
      const dy = sim.coreProposal.coord.y + 0.5 - sim.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > sim.coreProposal.okRadius) {
        const ang = Math.atan2(dy, dx);
        const pos = this.drawEdgeArrow(viewW, viewH, ang, 0xffe066, 0x101822);
        this.proposalBannerText.visible = true;
        this.proposalBannerText.text = `후보 ${Math.ceil(dist)}타일`;
        this.proposalBannerText.x = pos.cx;
        this.proposalBannerText.y = pos.cy - 20;
      }
    }

    // Off-screen downed teammate rescue arrow
    for (const p of sim.getConnectedPlayers()) {
      if (p.id !== sim.localPlayerId && p.lifeState === 'downed') {
        const dx = p.x - sim.player.x;
        const dy = p.y - sim.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          this.drawEdgeArrow(viewW, viewH, Math.atan2(dy, dx), 0x62f58a, 0x0b1018);
        }
      }
    }

    // Wave warning pulse & enemy direction arrow
    const foes = sim.enemies.filter((e) => !e.wild);
    const showWarning = sim.threat.isWarningActive || foes.length > 0;
    if (!showWarning) return;

    if (sim.threat.isWarningActive) {
      const phase = (this.animTime * 1.1) % 1;
      const r = (1.5 + phase * 6.5) * TILE_PX;
      this.radarGraphics
        .circle(sim.player.x * TILE_PX, sim.player.y * TILE_PX, r)
        .stroke({ width: 1.5, color: 0xff574a, alpha: (1 - phase) * 0.6 });
    }

    let targetAngle = sim.threat.upcomingDirectionRad;
    if (foes.length > 0) {
      const e = foes[0]!;
      targetAngle = Math.atan2(e.y - sim.player.y, e.x - sim.player.x);
    } else {
      // 두 방향에서 오는 밤에는 화살표도 두 개다.
      for (const a of sim.nights?.attacks.slice(1) ?? []) this.drawEdgeArrow(viewW, viewH, a.directionRad, 0xff574a, 0xffe0b2);
    }
    this.drawEdgeArrow(viewW, viewH, targetAngle, 0xff574a, 0xffe0b2);
  }

  /** 채굴기를 들면 둘레 광맥의 네 면을 보여 준다. 초록은 놓을 수 있는 칸. */
  protected drawMinerFaces(sim: GameSimulation): void {
    const at = { x: Math.floor(sim.player.x), y: Math.floor(sim.player.y), layer: sim.player.layer };
    for (let dy = -12; dy <= 12; dy++) {
      for (let dx = -16; dx <= 16; dx++) {
        const vein = { x: at.x + dx, y: at.y + dy, layer: at.layer };
        if (!sim.world.isInBounds(vein) || VEIN_ORES[sim.world.getTile(vein).object] === undefined) continue;
        for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const face = { x: vein.x + sx, y: vein.y + sy, layer: vein.layer };
          if (!sim.world.isInBounds(face) || sim.world.getTile(face).object !== TileObjectType.None) continue;
          this.buildAreaGraphics
            .rect(face.x * TILE_PX + 2, face.y * TILE_PX + 2, TILE_PX - 4, TILE_PX - 4)
            .fill({ color: 0x62f58a, alpha: 0.18 })
            .stroke({ width: 1.2, color: 0x62f58a, alpha: 0.9 });
        }
      }
    }
  }
}
