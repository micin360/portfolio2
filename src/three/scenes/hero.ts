/**
 * HERO – skupina zaoblených těles, která krouží kolem klidného středu.
 * Kurzor/prst je odstrkuje (pružina + tlumení + vzájemné odpuzování), pak se vracejí.
 *
 * Výkon: každá dvojice tvar × materiál je jeden InstancedMesh, takže celá scéna je
 * zhruba deset draw callů bez ohledu na počet těles. Na slabém zařízení méně těles a hrubší dělení.
 * Čitelnost textu: tělesa drží eliptické mezikruží (střed zůstává volný) a mlha v barvě
 * pozadí utlumí vzdálenější kusy.
 */
import {
  CapsuleGeometry,
  Fog,
  Group,
  InstancedMesh,
  Matrix4,
  PerspectiveCamera,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
  type MeshPhysicalMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BodySystem, createBody, type Body, type Pusher } from '../bodies';
import {
  PALETTE,
  clamp,
  createBackdropGlow,
  createMaterial,
  createRng,
  damp,
  disposeObject,
  smoothstep,
  seg,
  viewHalfExtents,
  type MaterialKind,
} from '../kit';
import type { FrameState, SlotKit, SlotScene } from '../types';

type ShapeKind = 'box' | 'capsule' | 'torus' | 'sphere';

/** Poloměr opsané koule jednotlivých tvarů při měřítku 1 (pro srážky). */
const SHAPE_RADIUS: Record<ShapeKind, number> = { box: 0.72, capsule: 0.62, torus: 0.6, sphere: 0.46 };

const CAMERA_Z = 11;

/** Klidová zóna pro jméno a titul vlevo dole (normalizované souřadnice záběru). */
function inCalmZone(u: number, v: number, margin: number): boolean {
  return u < 0.2 + margin && v < 0.04 + margin;
}

interface BodySpec {
  body: Body;
  mesh: InstancedMesh;
  index: number;
  /** domovská poloha v normalizovaných souřadnicích záběru (mezikruží) */
  u: number;
  v: number;
  z: number;
  phase: number;
  baseScale: Vector3;
  scale: Vector3;
  shapeRadius: number;
}

export function createHero(kit: SlotKit): SlotScene & { fog: Fog } {
  const { quality } = kit;
  const rng = createRng(20250917);
  const camera = new PerspectiveCamera(32, 1, 0.1, 60);
  camera.position.set(0, 0, CAMERA_Z);

  const root = new Group();
  const fog = new Fog(PALETTE.bg, CAMERA_Z - 1, CAMERA_Z + 9);

  const geometries: Record<ShapeKind, BufferGeometry> = {
    box: new RoundedBoxGeometry(1, 1, 1, seg(quality, 5, 3), 0.2),
    capsule: new CapsuleGeometry(0.3, 0.62, seg(quality, 12, 6), seg(quality, 36, 16)),
    torus: new TorusGeometry(0.42, 0.17, seg(quality, 36, 16), seg(quality, 96, 40)),
    sphere: new SphereGeometry(0.46, seg(quality, 64, 28), seg(quality, 40, 18)),
  };
  const materials = new Map<MaterialKind, MeshPhysicalMaterial>();
  const material = (kind: MaterialKind): MeshPhysicalMaterial => {
    let m = materials.get(kind);
    if (!m) {
      m = createMaterial(kind, quality);
      materials.set(kind, m);
    }
    return m;
  };

  /*
   * ---- rozmístění: zlatý úhel kolem středu lehce vpravo nahoře, hloubka náhodně ----
   * Jméno a titul jsou na webu vlevo dole, proto je tam klidová zóna bez těles
   * (normalizované souřadnice záběru: u doprava, v nahoru, obojí −1…1).
   */
  const count = quality.bodies; // počítač 26, telefon 20, slabé zařízení 16, bez GPU 12
  const homes: { u: number; v: number; z: number }[] = [];
  const expected = count / 0.62; // zhruba tolik kandidátů padne mimo klidovou zónu
  for (let i = 0; homes.length < count && i < count * 6; i++) {
    const angle = i * 2.39996 + rng() * 0.45;
    const r = 0.12 + 1.02 * Math.sqrt(Math.min(1, (i + 0.5) / expected)) + (rng() - 0.5) * 0.08;
    const u = 0.14 + Math.cos(angle) * r * 1.05;
    const v = 0.1 + Math.sin(angle) * r * 0.95;
    if (inCalmZone(u, v, 0.1) || Math.abs(u) > 1.12 || Math.abs(v) > 1.08) continue;
    homes.push({ u, v, z: -3.4 + rng() * 4.6 });
  }
  while (homes.length < count) homes.push({ u: 0.55 + rng() * 0.5, v: 0.2 + rng() * 0.7, z: -3.4 + rng() * 2 });

  const kinds: MaterialKind[] = [];
  const glowCount = quality.tier === 'high' ? 3 : 2;
  const glassCount = Math.round(count * 0.22);
  const chromeCount = Math.round(count * 0.22);
  const satinCount = Math.round(count * 0.18);
  for (let i = 0; i < glowCount; i++) kinds.push('glow');
  for (let i = 0; i < glassCount; i++) kinds.push('glass');
  for (let i = 0; i < chromeCount; i++) kinds.push('chrome');
  for (let i = 0; i < satinCount; i++) kinds.push('satin');
  while (kinds.length < count - 1) kinds.push('matte');
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  // akcent: jeden výrazný kus vpředu vpravo dole, kde nepřekáží textu
  let accentIndex = 0;
  let best = Infinity;
  homes.forEach((h, i) => {
    const d = Math.hypot(h.u - 0.72, h.v + 0.42) + Math.max(0, -h.z) * 0.3;
    if (d < best) {
      best = d;
      accentIndex = i;
    }
  });
  kinds.splice(accentIndex, 0, 'accent');

  const pickShape = (kind: MaterialKind): ShapeKind => {
    const x = rng();
    if (kind === 'glow') return x < 0.6 ? 'capsule' : 'sphere';
    if (kind === 'accent') return 'torus';
    if (kind === 'glass') return x < 0.4 ? 'sphere' : x < 0.7 ? 'torus' : 'capsule';
    return x < 0.36 ? 'box' : x < 0.6 ? 'capsule' : x < 0.8 ? 'sphere' : 'torus';
  };

  interface Draft {
    shape: ShapeKind;
    kind: MaterialKind;
    home: { u: number; v: number; z: number };
    scale: Vector3;
    quaternion: Quaternion;
    spin: Vector3;
  }
  const drafts: Draft[] = homes.map((home, i) => {
    const kind = kinds[i];
    const shape = pickShape(kind);
    const size = kind === 'accent' ? 0.95 : 0.55 + rng() * 0.5;
    const scale = new Vector3(size, size, size);
    if (shape === 'box' && rng() < 0.5) scale.y *= 0.42 + rng() * 0.3; // dlaždice
    const quaternion = new Quaternion().setFromAxisAngle(
      new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize(),
      rng() * Math.PI * 2,
    );
    const spin = new Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5)
      .normalize()
      .multiplyScalar(0.08 + rng() * 0.16);
    return { shape, kind, home, scale, quaternion, spin };
  });

  // jeden InstancedMesh na dvojici tvar × materiál
  const groups = new Map<string, Draft[]>();
  for (const d of drafts) {
    const key = `${d.shape}|${d.kind}`;
    const list = groups.get(key) ?? [];
    list.push(d);
    groups.set(key, list);
  }
  const specs: BodySpec[] = [];
  const meshes: InstancedMesh[] = [];
  for (const list of groups.values()) {
    const { shape, kind } = list[0];
    const mesh = new InstancedMesh(geometries[shape], material(kind), list.length);
    mesh.frustumCulled = false; // tělesa se hýbou, statická obálka instancí by je ořezávala
    meshes.push(mesh);
    root.add(mesh);
    list.forEach((d, index) => {
      const depth = clamp((1.2 - d.home.z) / 4.6, 0, 1);
      const body = createBody(new Vector3(), 1, depth);
      body.quaternion.copy(d.quaternion);
      body.baseSpin.copy(d.spin);
      body.angularVelocity.copy(d.spin);
      specs.push({
        body,
        mesh,
        index,
        u: d.home.u,
        v: d.home.v,
        z: d.home.z,
        phase: rng() * Math.PI * 2,
        baseScale: d.scale.clone(),
        scale: d.scale.clone(),
        shapeRadius: SHAPE_RADIUS[shape],
      });
    });
  }
  const system = new BodySystem(specs.map((s) => s.body));

  /* ---- záře v pozadí: měkké modré světlo vpravo nahoře (mimo text), slabý akcent vpravo dole ---- */
  const glowBlue = createBackdropGlow(kit.radial, PALETTE.blue, 0.2);
  const glowAccent = createBackdropGlow(kit.radial, PALETTE.accent, 0.06);
  root.add(glowBlue, glowAccent);

  /* ---- interakce ---- */
  const pointerPusher: Pusher = {
    origin: new Vector3(),
    direction: new Vector3(0, 0, -1),
    velocity: new Vector3(),
    weight: 0,
    radius: 1.3,
  };
  const ghostPusher: Pusher = {
    origin: new Vector3(),
    direction: new Vector3(0, 0, -1),
    velocity: new Vector3(),
    weight: 0,
    radius: 1.1,
  };
  const pushers = [pointerPusher, ghostPusher];
  const ghostPrev = { x: 0, y: 0 };

  let halfW = 5;
  let halfH = 3;
  let frameScale = 1;
  const camTarget = new Vector3();
  const matrix = new Matrix4();
  const ndc = new Vector3();

  const applyScale = (): void => {
    for (const s of specs) {
      s.scale.copy(s.baseScale).multiplyScalar(frameScale);
      s.body.radius = s.shapeRadius * Math.max(s.scale.x, s.scale.y, s.scale.z);
    }
  };

  const aimPusher = (pusher: Pusher, x: number, y: number): void => {
    ndc.set(x, y, 0.5).unproject(camera);
    pusher.origin.copy(camera.position);
    pusher.direction.subVectors(ndc, camera.position).normalize();
  };

  const writeInstances = (): void => {
    for (const s of specs) {
      matrix.compose(s.body.position, s.body.quaternion, s.scale);
      s.mesh.setMatrixAt(s.index, matrix);
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
  };

  return {
    root,
    camera,
    fog,
    resize(width, height) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      ({ halfW, halfH } = viewHalfExtents(camera, CAMERA_Z));
      frameScale = clamp(Math.min(halfW, halfH * 1.15) / 3.1, 0.55, 1.05);
      applyScale();
      pointerPusher.radius = 1.35 * frameScale + 0.25;
      ghostPusher.radius = 1.1 * frameScale;
      const far = viewHalfExtents(camera, CAMERA_Z + 7);
      glowBlue.position.set(far.halfW * 0.3, far.halfH * 0.25, -7);
      glowBlue.scale.setScalar(Math.max(far.halfW, far.halfH) * 2.2);
      glowAccent.position.set(far.halfW * 0.6, -far.halfH * 0.5, -7);
      glowAccent.scale.setScalar(Math.max(far.halfW, far.halfH) * 1.3);
    },
    update(frame: FrameState) {
      const { time, dt, pointer } = frame;
      // odjezd sekce nahoru: tělesa se rozestoupí a odplují do hloubky
      const leave = smoothstep(0.5, 1, frame.progress);

      // jemná paralaxa kamery
      const autoX = quality.coarse ? Math.sin(time * 0.11) * 0.25 : 0;
      const autoY = quality.coarse ? Math.cos(time * 0.09) * 0.15 : 0;
      camTarget.set(
        autoX + (pointer.hasMouse ? clamp(pointer.x, -1.5, 1.5) * 0.3 : 0),
        autoY + (pointer.hasMouse ? clamp(pointer.y, -1.5, 1.5) * 0.18 : 0) - leave * 0.6,
        CAMERA_Z,
      );
      if (frame.settle) camera.position.copy(camTarget);
      else {
        camera.position.x = damp(camera.position.x, camTarget.x, 2.5, dt);
        camera.position.y = damp(camera.position.y, camTarget.y, 2.5, dt);
      }
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      root.rotation.z = leave * 0.18;

      // domovské polohy: pomalé houpání kolem středu (bez vjezdu do klidové zóny) + vznášení
      const orbit = Math.sin(time * 0.045) * 0.07;
      const co = Math.cos(orbit);
      const so = Math.sin(orbit);
      const spread = 1 + leave * 0.3;
      for (const s of specs) {
        const u = 0.14 + (s.u - 0.14) * co - (s.v - 0.1) * so;
        const v = 0.1 + (s.u - 0.14) * so + (s.v - 0.1) * co;
        const z = s.z - leave * 2.2;
        const persp = (CAMERA_Z - z) / CAMERA_Z; // ať drží stejné místo na obrazovce v každé hloubce
        const bob = Math.sin(time * 0.55 + s.phase);
        s.body.home.set(
          u * halfW * spread * persp + Math.cos(time * 0.4 + s.phase * 1.3) * 0.07,
          v * halfH * spread * persp + bob * 0.1,
          z + bob * 0.08,
        );
      }

      if (frame.settle) {
        system.settle();
      } else {
        aimPusher(pointerPusher, pointer.x, pointer.y);
        pointerPusher.velocity.set(pointer.vx * halfW, pointer.vy * halfH, 0);
        pointerPusher.weight = pointer.weight;

        // na dotyku bez prstu: neviditelný „host“ pomalu prochází scénou
        if (quality.coarse) {
          const gx = Math.sin(time * 0.21) * 0.78;
          const gy = Math.sin(time * 0.33 + 1.1) * 0.6;
          aimPusher(ghostPusher, gx, gy);
          const inv = dt > 0 ? 1 / dt : 0;
          ghostPusher.velocity.set((gx - ghostPrev.x) * inv * halfW, (gy - ghostPrev.y) * inv * halfH, 0);
          ghostPusher.weight = 0.45 * (1 - pointer.weight);
          ghostPrev.x = gx;
          ghostPrev.y = gy;
        }

        // setrvačnost při posunu stránky: tělesa se krátce opozdí a dorovnají
        system.params.scrollForce = clamp(-frame.scrollVelocity * halfH * 7, -30, 30);
        system.step(dt, pushers);
      }
      writeInstances();
    },
    dispose() {
      disposeObject(root);
      Object.values(geometries).forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

