/**
 * Scény pro dodané modely (.glb). Model dostane stejné studio, světlo, stín i interakci
 * jako zástupný objekt daného místa:
 *  - `createModelStage`: jeden objekt vycentrovaný a přeškálovaný do rámu; natáčí se
 *    za kurzorem a s posunem stránky, jemně se vznáší (feature, outro, hero s jedním dílem
 *    nebo s animací),
 *  - `createHeroFromModel`: hero.glb s více díly nejvyšší úrovně – každý díl je samostatné
 *    těleso, kurzor je odstrkuje a pružina je vrací na místo z modelu.
 */
import {
  AnimationMixer,
  Box3,
  Group,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  Sphere,
  Vector3,
  type Object3D,
} from 'three';
import { BodySystem, createBody, type Body, type Pusher } from '../bodies';
import {
  PALETTE,
  Spring,
  clamp,
  createBackdropGlow,
  createContactShadow,
  damp,
  disposeObject,
  fitDistance,
  viewHalfExtents,
} from '../kit';
import type { SlotName } from '../index';
import type { FrameState, LoadedModel, SlotKit, SlotScene } from '../types';

interface StagePreset {
  fov: number;
  fitRadius: number;
  scrollYaw: number;
  pointerYaw: number;
  pointerPitch: number;
}

const PRESETS: Record<SlotName, StagePreset> = {
  hero: { fov: 32, fitRadius: 2.4, scrollYaw: 0.5, pointerYaw: 0.35, pointerPitch: 0.2 },
  feature: { fov: 30, fitRadius: 1.9, scrollYaw: 1.6, pointerYaw: 0.55, pointerPitch: 0.32 },
  outro: { fov: 30, fitRadius: 2.1, scrollYaw: 0.6, pointerYaw: 0.3, pointerPitch: 0.22 },
};

function measure(object: Object3D): { box: Box3; sphere: Sphere } {
  object.updateMatrixWorld(true);
  const box = new Box3().setFromObject(object);
  if (box.isEmpty()) throw new Error('Model neobsahuje žádnou viditelnou geometrii.');
  return { box, sphere: box.getBoundingSphere(new Sphere()) };
}

const hasMesh = (obj: Object3D): boolean => {
  let found = false;
  obj.traverse((o) => {
    if ((o as Object3D & { isMesh?: boolean }).isMesh) found = true;
  });
  return found;
};

/** Díly nejvyšší úrovně (obaly s jediným potomkem přeskočí). */
export function topLevelPieces(model: LoadedModel): Object3D[] {
  let node = model.scene;
  while (node.children.length === 1 && !(node as Object3D & { isMesh?: boolean }).isMesh) node = node.children[0];
  return node.children.filter(hasMesh);
}

export function createModelStage(kit: SlotKit, model: LoadedModel, slot: SlotName): SlotScene {
  const preset = PRESETS[slot];
  const camera = new PerspectiveCamera(preset.fov, 1, 0.05, 80);
  const root = new Group();
  const pivot = new Group();
  const holder = new Group();
  pivot.add(holder);
  root.add(pivot);

  const { box, sphere } = measure(model.scene);
  const scale = preset.fitRadius / Math.max(sphere.radius, 1e-6);
  model.scene.position.sub(sphere.center);
  holder.add(model.scene);
  holder.scale.setScalar(scale);
  const bottom = (box.min.y - sphere.center.y) * scale;

  const shadow = createContactShadow(kit.radial, 0.45);
  shadow.position.y = bottom - 0.02;
  const footprint = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * scale;
  shadow.scale.set(footprint * 1.35, footprint * 0.7, 1);
  root.add(shadow);

  const glow = createBackdropGlow(kit.radial, PALETTE.blue, slot === 'outro' ? 0.22 : 0.16);
  glow.position.set(0, 0, -preset.fitRadius * 1.8);
  glow.scale.setScalar(preset.fitRadius * 4.5);
  root.add(glow);

  const mixer = model.animations.length ? new AnimationMixer(model.scene) : null;
  if (mixer) for (const clip of model.animations) mixer.clipAction(clip).play();

  const yaw = new Spring(0, 26, 8);
  const pitch = new Spring(0, 26, 8);
  let clock = 0;

  return {
    root,
    camera,
    resize(width, height) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      camera.position.set(0, preset.fitRadius * 0.08, fitDistance(camera, preset.fitRadius * 1.08));
      camera.lookAt(0, 0, 0);
    },
    update(frame: FrameState) {
      const { pointer, dt } = frame;
      const w = pointer.hasMouse ? 1 : pointer.weight;
      const sway = kit.quality.coarse ? Math.sin(clock * 0.35) * 0.2 : 0;
      const targetYaw = clamp(pointer.x, -1.4, 1.4) * w * preset.pointerYaw + (frame.progress - 0.5) * preset.scrollYaw + sway;
      const targetPitch = -clamp(pointer.y, -1.4, 1.4) * w * preset.pointerPitch;
      if (frame.settle) {
        yaw.snap(targetYaw);
        pitch.snap(targetPitch);
        mixer?.setTime(0);
      } else {
        clock += dt;
        yaw.step(targetYaw, dt);
        pitch.step(targetPitch, dt);
        mixer?.update(dt);
      }
      pivot.rotation.set(pitch.value, yaw.value, 0, 'YXZ');
      pivot.position.y = frame.settle ? 0 : Math.sin(clock * 0.8) * preset.fitRadius * 0.02;
      (shadow.material as MeshBasicMaterial).opacity = 0.45 - pivot.position.y * 0.5;
    },
    dispose() {
      mixer?.stopAllAction();
      mixer?.uncacheRoot(model.scene);
      disposeObject(root);
    },
  };
}

const CAMERA_Z = 11;

export function createHeroFromModel(kit: SlotKit, model: LoadedModel, pieces: Object3D[]): SlotScene {
  const camera = new PerspectiveCamera(32, 1, 0.05, 80);
  camera.position.set(0, 0, CAMERA_Z);
  const root = new Group();
  const bodiesGroup = new Group();
  root.add(bodiesGroup);

  const { box } = measure(model.scene);
  const center = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());

  interface Piece {
    object: Object3D;
    body: Body;
    basePosition: Vector3;
    baseScale: Vector3;
    radius: number;
  }
  const decomposed = new Matrix4();
  const list: Piece[] = pieces.map((object) => {
    const p = new Vector3();
    const q = new Quaternion();
    const s = new Vector3();
    decomposed.copy(object.matrixWorld).decompose(p, q, s);
    const r = new Box3().setFromObject(object).getBoundingSphere(new Sphere()).radius;
    p.sub(center);
    const depth = clamp(0.5 - p.z / Math.max(size.z, 1e-6), 0, 1);
    const body = createBody(p, r, depth, q);
    return { object, body, basePosition: p, baseScale: s, radius: r };
  });
  // přesun dílů do světového prostoru (uchováme jejich transformaci z modelu)
  for (const piece of list) bodiesGroup.add(piece.object);
  const system = new BodySystem(
    list.map((p) => p.body),
    { stiffness: 9, damping: 4.2 },
  );

  const glow = createBackdropGlow(kit.radial, PALETTE.blue, 0.18);
  root.add(glow);

  const pusher: Pusher = {
    origin: new Vector3(),
    direction: new Vector3(0, 0, -1),
    velocity: new Vector3(),
    weight: 0,
    radius: 1.3,
  };
  const ndc = new Vector3();
  let fit = 1;
  let halfW = 5;
  let halfH = 3;

  return {
    root,
    camera,
    resize(width, height) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      ({ halfW, halfH } = viewHalfExtents(camera, CAMERA_Z));
      fit = Math.min((halfW * 0.82) / Math.max(size.x / 2, 1e-6), (halfH * 0.82) / Math.max(size.y / 2, 1e-6));
      for (const p of list) p.body.radius = p.radius * fit * 0.9;
      pusher.radius = clamp(Math.min(halfW, halfH) * 0.4, 0.8, 1.6);
      const far = viewHalfExtents(camera, CAMERA_Z + 7);
      glow.position.set(0, 0, -7);
      glow.scale.setScalar(Math.max(far.halfW, far.halfH) * 2);
    },
    update(frame: FrameState) {
      const { pointer, dt, time } = frame;
      camera.position.x = frame.settle ? 0 : damp(camera.position.x, pointer.hasMouse ? clamp(pointer.x, -1.5, 1.5) * 0.3 : 0, 2.5, dt);
      camera.position.y = frame.settle ? 0 : damp(camera.position.y, pointer.hasMouse ? clamp(pointer.y, -1.5, 1.5) * 0.18 : 0, 2.5, dt);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      list.forEach((p, i) => {
        const bob = frame.settle ? 0 : Math.sin(time * 0.6 + i * 1.7) * 0.06;
        p.body.home.copy(p.basePosition).multiplyScalar(fit);
        p.body.home.y += bob;
      });
      if (frame.settle) system.settle();
      else {
        ndc.set(pointer.x, pointer.y, 0.5).unproject(camera);
        pusher.origin.copy(camera.position);
        pusher.direction.subVectors(ndc, camera.position).normalize();
        pusher.velocity.set(pointer.vx * halfW, pointer.vy * halfH, 0);
        pusher.weight = pointer.weight;
        system.params.scrollForce = clamp(-frame.scrollVelocity * halfH * 6, -25, 25);
        system.step(dt, [pusher]);
      }
      for (const p of list) {
        p.object.position.copy(p.body.position);
        p.object.quaternion.copy(p.body.quaternion);
        p.object.scale.copy(p.baseScale).multiplyScalar(fit);
      }
    },
    dispose() {
      disposeObject(root);
      disposeObject(model.scene);
    },
  };
}
