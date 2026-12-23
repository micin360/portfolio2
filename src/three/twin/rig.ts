/**
 * Napojení modelu podle smlouvy (contract.ts): klouby hlavy, krku a očí a tvary obličeje.
 * Nic není povinné: chybějící kloub nebo tvar jen vypne svou funkci (`missing`).
 *
 * Kosti z různých programů mají různě natočené osy. Otočení se proto počítá v osách modelu
 * (Y nahoru, Z dopředu) a do místních os kloubu se jen převede podle jeho výchozí polohy.
 */
import { Box3, Euler, Matrix4, Quaternion, Vector3, type Mesh, type Object3D } from 'three';
import type { Pose } from './behavior';
import { JOINTS, LOOK_SHAPES, SHAPES, shapeKey, type Joint, type Shape } from './contract';

interface Hinge {
  node: Object3D;
  rest: Quaternion;
  parent: Quaternion;
  parentInverse: Quaternion;
}

/** Krk převezme část otočení hlavy, zbytek udělá hlava. */
const NECK_SHARE = 0.35;
/** Úhel očí, při kterém mají tvary eyeLook* plnou sílu. */
const LOOK_FULL = 0.5;

const euler = new Euler();
const delta = new Quaternion();

export class Rig {
  readonly missing: string[] = [];
  /** Svislá vzdálenost od očí k temeni ve výchozí poloze (měřítko záběru). */
  readonly eyeToTop: number;
  readonly box: Box3;
  private readonly joints: Partial<Record<Joint, Hinge>> = {};
  private readonly shapes = new Map<string, { mesh: Mesh; index: number }[]>();
  private readonly model: Object3D;
  /** Náhradní střed očí vůči hlavě (nebo modelu), když oční klouby chybí. */
  private readonly eyeFallback = new Vector3();

  constructor(model: Object3D) {
    this.model = model;
    model.updateWorldMatrix(true, true);
    const toModel = new Matrix4().copy(model.matrixWorld).invert();
    const byName = new Map<string, Object3D>();
    model.traverse((o) => {
      if (o.name && !byName.has(o.name.toLowerCase())) byName.set(o.name.toLowerCase(), o);
      const mesh = o as Mesh;
      for (const [name, index] of Object.entries(mesh.morphTargetDictionary ?? {})) {
        const key = shapeKey(name);
        this.shapes.set(key, [...(this.shapes.get(key) ?? []), { mesh, index }]);
      }
    });

    const m = new Matrix4();
    const p = new Vector3();
    const s = new Vector3();
    for (const joint of Object.keys(JOINTS) as Joint[]) {
      const node = JOINTS[joint].map((n) => byName.get(n.toLowerCase())).find(Boolean);
      if (!node) {
        if (joint !== 'neck2') this.missing.push(joint);
        continue;
      }
      const parent = new Quaternion();
      if (node.parent && node !== model) m.multiplyMatrices(toModel, node.parent.matrixWorld).decompose(p, parent, s);
      this.joints[joint] = { node, rest: node.quaternion.clone(), parent, parentInverse: parent.clone().invert() };
    }
    // krk mimo řetěz hlavy by se otáčel zvlášť, oči mimo hlavu by v ní nedržely
    const above = (a: Object3D, b: Object3D) => {
      for (let n = b.parent; n; n = n.parent) if (n === a) return true;
      return false;
    };
    const head = this.joints.head?.node;
    for (const j of ['neck', 'neck2'] as const) if (!head || (this.joints[j] && !above(this.joints[j]!.node, head))) delete this.joints[j];
    for (const j of ['eyeLeft', 'eyeRight'] as const) if (head && this.joints[j] && !above(head, this.joints[j]!.node)) delete this.joints[j];
    for (const name of SHAPES) if (!this.shapes.has(name.toLowerCase())) this.missing.push(name);

    this.box = new Box3().setFromObject(model, true);
    if (this.box.isEmpty()) throw new Error('Model dvojníka neobsahuje žádnou viditelnou geometrii.');
    if (!this.joints.eyeLeft || !this.joints.eyeRight) {
      // bez očí: odhad podle kloubu hlavy, jinak podle celkové výšky
      const c = this.box.getCenter(new Vector3());
      const height = this.box.max.y - this.box.min.y;
      if (head) head.getWorldPosition(c).lerp(new Vector3(c.x, this.box.max.y, c.z), 0.3);
      else c.y = this.box.max.y - height * 0.25;
      this.eyeFallback.copy(c);
      (head ?? model).worldToLocal(this.eyeFallback);
    }
    this.eyeToTop = Math.max(1e-4, this.box.max.y - this.eyeMid(new Vector3()).y);
  }

  has(name: Shape): boolean {
    return this.shapes.has(name.toLowerCase());
  }

  /** Střed mezi očima ve světě v aktuální poloze. */
  eyeMid(out: Vector3): Vector3 {
    this.model.updateWorldMatrix(true, true);
    const { eyeLeft, eyeRight, head } = this.joints;
    if (eyeLeft && eyeRight) {
      const b = new Vector3();
      eyeRight.node.getWorldPosition(b);
      return eyeLeft.node.getWorldPosition(out).add(b).multiplyScalar(0.5);
    }
    return (head?.node ?? this.model).localToWorld(out.copy(this.eyeFallback));
  }

  private turn(joint: Joint, yaw: number, pitch: number, roll = 0) {
    const h = this.joints[joint];
    if (!h) return;
    delta.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));
    h.node.quaternion.copy(h.parentInverse).multiply(delta).multiply(h.parent).multiply(h.rest);
  }

  private set(name: Shape, value: number) {
    for (const { mesh, index } of this.shapes.get(name.toLowerCase()) ?? []) {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = Math.min(1, Math.max(0, value));
    }
  }

  /** @param bodyYaw natočení ramen ve světě – hlava se otáčí vůči nim */
  apply(pose: Pose, bodyYaw: number) {
    const yaw = pose.headYaw - bodyYaw;
    const necks = (['neck', 'neck2'] as const).filter((j) => this.joints[j]);
    const share = necks.length ? NECK_SHARE / necks.length : 0;
    for (const j of necks) this.turn(j, yaw * share, pose.headPitch * share, pose.headRoll * share);
    const rest = necks.length ? 1 - NECK_SHARE : 1;
    this.turn('head', yaw * rest, pose.headPitch * rest, pose.headRoll * rest);
    this.turn('eyeLeft', pose.eyeYaw, pose.eyePitch);
    this.turn('eyeRight', pose.eyeYaw, pose.eyePitch);

    this.set('eyeBlinkLeft', pose.blink);
    this.set('eyeBlinkRight', pose.blink);
    this.set('mouthSmileLeft', pose.smile);
    this.set('mouthSmileRight', pose.smile);
    this.set('browInnerUp', pose.brow);
    this.set('browOuterUpLeft', pose.brow);
    this.set('browOuterUpRight', pose.brow);

    // víčka jdou s pohledem (při zavřeném oku ne); doprava na obrazovce = doleva z pohledu postavy
    const open = 1 - pose.blink;
    const side = (pose.eyeYaw / LOOK_FULL) * open;
    const down = (pose.eyePitch / LOOK_FULL) * open;
    const look: Record<(typeof LOOK_SHAPES)[number], number> = {
      eyeLookOutLeft: side,
      eyeLookInRight: side,
      eyeLookInLeft: -side,
      eyeLookOutRight: -side,
      eyeLookDownLeft: down,
      eyeLookDownRight: down,
      eyeLookUpLeft: -down,
      eyeLookUpRight: -down,
    };
    for (const name of LOOK_SHAPES) this.set(name, look[name]);
  }
}
