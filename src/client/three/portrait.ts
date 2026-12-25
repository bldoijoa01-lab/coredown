import * as THREE from 'three';
import { hairOf } from '../hair';
import type { OutfitLook } from '../render/outfitLook';
import { stance } from './cast';
import { flesh } from './figures';
import { personRig, posePerson } from './people';
import { Puppet } from './rig';
import { shared } from './shade';

let studio: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera } | null | undefined;
/** 창에 넣을 그림을 찍는 작은 화면. 하나를 돌려쓴다. */
function open(): NonNullable<typeof studio> | null {
  if (studio !== undefined) return studio;
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: true }), scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-0.52, 0.52, 1.24, -0.06, 0.1, 20), sun = new THREE.DirectionalLight('#ffe0b0', 3.2);
    camera.position.set(0, 2.2, 8); camera.lookAt(0, 0, 0); sun.position.set(-3, 5, 6);
    scene.add(new THREE.HemisphereLight('#cfe4f0', '#8d7a68', 2.3), sun);
    studio = { renderer, scene, camera };
  } catch { studio = null; }
  return studio;
}

const shots = new Map<string, HTMLCanvasElement>();
/** 그 옷과 머리를 한 사람의 그림. 게임 속 3D 몸을 그대로 찍는다. `turn`은 정면에서 돌아선 각도(라디안). */
export function personShot(suit: string, visor: string | undefined, look: OutfitLook = {}, turn = 0.35, width = 64, height = 80): HTMLCanvasElement {
  const key = JSON.stringify([suit, visor, look, turn, width]), out = document.createElement('canvas');
  out.width = width; out.height = height;
  let shot = shots.get(key);
  if (!shot) {
    const s = open();
    if (!s) return out;
    const hair = hairOf(visor), rig = personRig({ shirt: suit, hair: hair.color, style: hair.style, look }), body = new Puppet(rig, flesh()), lamp = shared.uLampPower.value;
    body.rest(); posePerson(body.bones, stance()); body.mesh.matrix.makeRotationY(turn); body.mesh.matrixWorldNeedsUpdate = true;
    s.scene.add(body.mesh); s.renderer.setSize(width, height, false); shared.uLampPower.value = 0; s.renderer.render(s.scene, s.camera); shared.uLampPower.value = lamp;
    s.scene.remove(body.mesh); body.dispose(); rig.geometry.dispose();
    shot = document.createElement('canvas'); shot.width = width; shot.height = height; shot.getContext('2d')!.drawImage(s.renderer.domElement, 0, 0);
    if (shots.size > 60) shots.delete(shots.keys().next().value!);
    shots.set(key, shot);
  }
  out.getContext('2d')!.drawImage(shot, 0, 0);
  return out;
}
