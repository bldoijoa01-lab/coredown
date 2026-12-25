import * as THREE from 'three';
import { pile } from './dots';
import { Sculpt } from './shapes';

type V3 = readonly [number, number, number];
interface Joint { readonly name: string; readonly parent: number; readonly at: V3; readonly abs: V3 }

/** 마디마다 따로 움직이는 몸. `bone`을 부른 뒤에 붙이는 것은 모두 그 마디에 달린다. 앞은 +z, 발바닥은 y = 0이다. */
export class Rig extends Sculpt {
  public readonly joints: Joint[] = [];
  /** 넘어졌을 때의 두께와 키. */
  public girth = 0.35;
  public tall = 0.9;
  /** 도트 한 변의 길이(칸). 0이 아니면 도트를 층층이 쌓은 몸으로 만든다. */
  public dot = 0;
  /** 막대와 뿔의 가장 가는 반지름. 도트보다 가늘면 쌓을 때 끊긴다. */
  public slim = 0;
  private shape: THREE.BufferGeometry | null = null;

  /** `parent`가 비었으면 뿌리. 자리는 부모 마디에서 잰다. */
  public bone(name: string, parent: string, x: number, y: number, z: number): this {
    const above = parent ? this.joints.findIndex((j) => j.name === parent) : -1, from = above < 0 ? [0, 0, 0] as const : this.joints[above]!.abs;
    this.origin = [from[0] + x, from[1] + y, from[2] + z];
    this.limb = this.joints.length;
    this.joints.push({ name, parent: above, at: [x, y, z], abs: this.origin });
    return this;
  }
  public override limbTo(from: V3, to: V3, r0: number, r1: number, tint: string, sides = 6): this { return super.limbTo(from, to, Math.max(r0, this.slim), Math.max(r1, this.slim), tint, sides); }
  /** 이미 만든 마디로 돌아간다. */
  public on(name: string): this { this.limb = this.joints.findIndex((j) => j.name === name); this.origin = this.joints[this.limb]!.abs; return this; }

  public get geometry(): THREE.BufferGeometry {
    if (!this.shape && this.dot) { const smooth = this.done(); this.shape = pile(smooth, this.limbs, this.joints.map((j) => j.abs), this.dot); smooth.dispose(); }
    if (!this.shape) {
      const count = this.limbs.length, index = new Uint16Array(count * 4), weight = new Float32Array(count * 4);
      this.limbs.forEach((limb, k) => { index[k * 4] = limb; weight[k * 4] = 1; });
      this.shape = this.done();
      this.shape.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); this.shape.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    }
    return this.shape;
  }
}

export type Bones = Readonly<Record<string, THREE.Bone>>;

/** 한 마리(한 명)의 움직이는 몸. 모양은 함께 쓰고 마디의 각만 따로 갖는다. 그리기는 한 번이다. */
export class Puppet {
  public readonly mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  public readonly bones: Record<string, THREE.Bone> = {};
  constructor(public readonly rig: Rig, material: THREE.MeshLambertMaterial) {
    const list = rig.joints.map(({ name, at }) => { const bone = new THREE.Bone(); bone.position.set(...at); this.bones[name] = bone; return bone; });
    this.mesh = new THREE.SkinnedMesh(rig.geometry, material);
    rig.joints.forEach(({ parent }, k) => (parent < 0 ? this.mesh : list[parent]!).add(list[k]!));
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.matrixAutoUpdate = false; this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  /** 모든 마디를 처음 자세로 돌린다. */
  public rest(): void { this.rig.joints.forEach(({ name, at }) => { const b = this.bones[name]!; b.position.set(...at); b.rotation.set(0, 0, 0); b.scale.set(1, 1, 1); }); }
  public dispose(): void { this.mesh.skeleton.dispose(); this.mesh.material.dispose(); }
}
