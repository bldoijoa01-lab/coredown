import * as THREE from 'three';
import type { EnemyEntity, GameSimulation, PlayerState } from '../../core';
import * as art from '../render/fineCreatures';
import { facingOf } from '../render/pixelSprites';
import { pixelMap } from './shade';
import type { Ground } from './terrain';

/** 도트 그림이 화면에서 납작해 보이지 않도록 세로로 늘리는 몫. 카메라 각도에 맞춘다. */
export const PITCH = 0.82, STRETCH = 1 / Math.cos(PITCH);
const PX = 32, maps = new Map<string, THREE.CanvasTexture>();
const picture = (key: string, draw: () => HTMLCanvasElement): THREE.CanvasTexture => { let map = maps.get(key); if (!map) maps.set(key, map = pixelMap(draw())); return map; };
const BEASTS: Record<EnemyEntity['kind'], (frame: number) => HTMLCanvasElement> = {
  charger: art.fineCharger, burrower: art.fineBurrower, attracted: art.fineAttracted, flyer: art.fineFlyer, tank: art.fineTank, spore: art.fineSpore, grazer: art.fineGrazer, beast: art.fineBeast,
  rockback: art.fineRockback, spitter: art.fineSpitter, firemane: art.fineFiremane, cavebear: art.fineCavebear, frosthorn: art.fineFrosthorn, magmaw: art.fineMagmaw,
};

const sheet = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
// 세운 그림도 위에서 오는 볕을 받게 한다.
for (let k = 0, n = sheet.getAttribute('normal'); k < n.count; k++) n.setXYZ(k, 0, 0.86, 0.5);

/** 언제나 카메라를 보는 도트 그림 하나. 그림자는 해를 보고 선 보이지 않는 판이 만든다. */
class Figure {
  public readonly node = new THREE.Group();
  private readonly face = new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
  private readonly shade = new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide, colorWrite: false, depthWrite: false });
  private readonly front = new THREE.Mesh(sheet, this.face);
  private readonly back = new THREE.Mesh(sheet, this.shade);
  constructor() { this.back.castShadow = true; this.node.add(this.front, this.back); }
  public show(map: THREE.CanvasTexture, yaw: number, sun: number, flip: boolean, scale: number, hurt: boolean): void {
    if (this.face.map !== map) { this.face.map = this.shade.map = map; this.face.needsUpdate = this.shade.needsUpdate = true; }
    const image = map.image as HTMLCanvasElement, w = image.width / PX * scale, h = image.height / PX * scale;
    this.front.scale.set(flip ? -w : w, h * STRETCH, 1); this.front.rotation.y = yaw;
    this.back.scale.set(w, h * STRETCH, 1); this.back.rotation.y = sun;
    this.face.color.set(hurt ? '#ff7a70' : '#ffffff');
  }
  public drop(): void { this.face.dispose(); this.shade.dispose(); }
}

const slashShape = new THREE.RingGeometry(0.55, 1, 14, 1, -0.9, 1.8).rotateX(-Math.PI / 2), spearShape = new THREE.BoxGeometry(1.1, 0.05, 0.05), tipShape = new THREE.ConeGeometry(0.08, 0.26, 5).rotateZ(-Math.PI / 2);

export class Actors {
  public readonly group = new THREE.Group();
  private readonly figures = new Map<string, Figure>();
  private readonly spear = new THREE.Group();
  private readonly slash = new THREE.Mesh(slashShape, new THREE.MeshBasicMaterial({ color: '#fff1c4', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  private swing = 0;
  private readonly shots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial(), 200);
  private readonly puffs: { readonly mesh: THREE.Mesh; readonly velocity: THREE.Vector3; life: number; readonly span: number }[] = [];
  private smoke = 0;
  private readonly ends: (() => void)[] = [];

  constructor(private readonly sim: GameSimulation, private readonly ground: Ground) {
    const pole = new THREE.Mesh(spearShape, new THREE.MeshLambertMaterial({ color: '#a8744a' })), tip = new THREE.Mesh(tipShape, new THREE.MeshLambertMaterial({ color: '#eaf2f8' }));
    tip.position.x = 0.66; this.spear.add(pole, tip);
    this.shots.frustumCulled = false; this.shots.setColorAt(0, new THREE.Color('#fff'));
    this.group.add(this.spear, this.slash, this.shots);
    this.ends.push(sim.onMeleeSwing((event) => { this.swing = 0.22; this.slash.position.set(event.x, this.stand(event.x, event.y) + 0.55, event.y); this.slash.rotation.y = -event.angleRad; this.slash.scale.setScalar(event.range); }));
  }

  /** 물에서는 무릎까지 잠긴다. */
  public stand(x: number, y: number): number { return Math.max(this.ground.height(x, y), this.ground.flow(x, y) > -0.5 ? this.ground.surface(x, y) - 0.34 : -99); }

  private figure(key: string): Figure {
    let figure = this.figures.get(key);
    if (!figure) { this.figures.set(key, figure = new Figure()); this.group.add(figure.node); }
    return figure;
  }

  public puff(at: THREE.Vector3, tone: string, size: number, rise: number, span: number): void {
    if (this.puffs.length > 90) return;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshLambertMaterial({ color: tone, transparent: true, opacity: 0.8 }));
    mesh.position.copy(at); mesh.rotation.y = Math.random() * 3;
    this.puffs.push({ mesh, velocity: new THREE.Vector3((Math.random() - 0.3) * 0.5, rise, (Math.random() - 0.5) * 0.4), life: span, span }); this.group.add(mesh);
  }

  /** yaw: 카메라가 도는 각. 캐릭터의 앞·옆·뒤는 화면에서 보이는 쪽으로 고른다. */
  public update(dt: number, time: number, yaw: number, sun: number, chimneys: Iterable<THREE.Vector3>): void {
    const seen = new Set<string>(), sim = this.sim;
    const person = (p: PlayerState): void => {
      if (p.layer !== 0 || p.lifeState === 'respawning') return;
      const aim = p.aimAngleRad + yaw, facing = facingOf(aim), step = p.isMoving ? 1 + (Math.floor(time * 5.5) & 1) : 0, key = `p:${p.id}`, figure = this.figure(key);
      figure.show(picture(`p:${p.color}:${p.visorColor}:${facing}:${step}`, () => art.finePlayer(p.color, p.visorColor, facing, step)), yaw, sun, facing === 'side' && Math.cos(aim) < 0, 1, p.hurtFlashTimer > 0);
      const y = this.stand(p.x, p.y);
      figure.node.position.set(p.x, y + (p.isMoving ? Math.abs(Math.sin(time * 5.5 * Math.PI)) * 0.06 : 0), p.y); seen.add(key);
      if (p.id === sim.localPlayerId) {
        const reach = 0.18 + Math.max(0, this.swing) * 3;
        this.spear.position.set(p.x + Math.cos(p.aimAngleRad) * reach + Math.sin(yaw) * 0.16, y + 0.62, p.y + Math.sin(p.aimAngleRad) * reach + Math.cos(yaw) * 0.16); this.spear.rotation.y = -p.aimAngleRad;
      }
      if (p.isMoving && Math.random() < dt * 9 && this.ground.flow(p.x, p.y) > 0) this.puff(new THREE.Vector3(p.x, this.ground.surface(p.x, p.y), p.y), '#dff7ee', 0.07, 0.9, 0.35);
    };
    for (const p of sim.getConnectedPlayers()) person(p);
    for (const e of sim.enemies) {
      if (e.layer !== 0 || Math.hypot(e.x - sim.player.x, e.y - sim.player.y) > 34) continue;
      const key = `e:${e.id}`, figure = this.figure(key), moving = Math.hypot(e.vx, e.vy) > 0.15, frame = moving ? Math.floor(time * (e.kind === 'flyer' ? 11 : 6) + e.id) & 1 : 0;
      figure.show(picture(`${e.kind}:${frame}`, () => BEASTS[e.kind](frame)), yaw, sun, Math.cos(Math.atan2(e.vy, e.vx) + yaw) < -0.05, e.leader ? 1.4 : 1, e.hurtFlashTimer > 0);
      figure.node.position.set(e.x, this.stand(e.x, e.y) + (e.kind === 'flyer' ? 1.1 + Math.sin(time * 3 + e.id) * 0.15 : 0), e.y); seen.add(key);
    }
    for (const [key, figure] of this.figures) if (!seen.has(key)) { this.group.remove(figure.node); figure.drop(); this.figures.delete(key); }

    this.swing -= dt; this.slash.visible = this.swing > 0; (this.slash.material as THREE.MeshBasicMaterial).opacity = Math.max(0, this.swing / 0.22);
    const place = new THREE.Matrix4(), tone = new THREE.Color();
    let shots = 0;
    for (const s of sim.projectiles) if (s.layer === 0 && shots < 200) { this.shots.setMatrixAt(shots, place.makeTranslation(s.x, this.ground.step(s.x, s.y) + 0.75, s.y)); this.shots.setColorAt(shots++, tone.set(s.color)); }
    this.shots.count = shots; this.shots.instanceMatrix.needsUpdate = true; if (this.shots.instanceColor) this.shots.instanceColor.needsUpdate = true;

    this.smoke -= dt;
    if (this.smoke < 0) { this.smoke = 0.28; for (const at of chimneys) this.puff(at, '#d8d2cc', 0.24, 0.8, 2.4); }
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const p = this.puffs[k]!; p.life -= dt; p.mesh.position.addScaledVector(p.velocity, dt); p.mesh.scale.setScalar(1 + (1 - p.life / p.span) * 0.9); (p.mesh.material as THREE.MeshLambertMaterial).opacity = Math.max(0, p.life / p.span) * 0.7;
      if (p.life <= 0) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); this.puffs.splice(k, 1); }
    }
  }
}
