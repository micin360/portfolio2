/**
 * Náhradní hlava pro zkoušení chování (/lab/twin/ a testy). Celá vygenerovaná v kódu z koulí
 * a válců, nikomu se nepodobá a na úvodní stránku se nedostane. Drží smlouvu z contract.ts:
 * klouby jsou prázdné uzly, povrch visí pod nimi a výrazy jsou tvary s názvy ARKit.
 * Rozměry v metrech, dívá se na +Z.
 */
import {
  BufferAttribute,
  CapsuleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import type { LoadedModel } from '../types';

const material = (name: string, color: string, roughness: number) => {
  const m = new MeshStandardMaterial({ color, roughness, metalness: 0 });
  m.name = name;
  return m;
};

type Move = (v: Vector3) => void;

/** Přepíše vrcholy (tvar) a přidá pojmenované tvary jako rozdíly od základu. */
function shape(geometry: BufferGeometry, base: Move, targets: Record<string, Move> = {}): BufferGeometry {
  const position = geometry.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < position.count; i++) {
    base(v.fromBufferAttribute(position, i));
    position.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  const list = Object.entries(targets).map(([name, move]) => {
    const delta = new Float32Array(position.count * 3);
    const from = new Vector3();
    for (let i = 0; i < position.count; i++) {
      from.fromBufferAttribute(position, i);
      move(v.copy(from));
      v.sub(from).toArray(delta, i * 3);
    }
    const attribute = new BufferAttribute(delta, 3);
    attribute.name = name;
    return attribute;
  });
  if (list.length) {
    geometry.morphAttributes.position = list;
    geometry.morphTargetsRelative = true;
  }
  return geometry;
}

const add = (parent: Group, name: string, geometry: BufferGeometry, mat: MeshStandardMaterial, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(geometry, mat);
  mesh.name = name;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
};
const joint = (parent: Group, name: string, x: number, y: number, z: number) => {
  const g = new Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
};

export function createProxyHead(): LoadedModel {
  const skin = material('skin', '#b9805f', 0.55);
  const hair = material('hair', '#1a1412', 0.8);
  const white = material('eye', '#e8e4de', 0.1);
  const iris = material('eye_iris', '#3a2415', 0.1);
  const cloth = material('cloth', '#2b303b', 0.9);

  const scene = new Group();
  scene.name = 'twin';

  // ramena: zploštělá koule
  add(scene, 'shoulders', shape(new SphereGeometry(0.2, 40, 24), (v) => v.set(v.x * 1.15, v.y * 0.62, v.z * 0.62)), cloth, 0, -0.27, -0.03);

  const neck = joint(scene, 'neck_01', 0, -0.17, -0.02);
  add(neck, 'neck_surface', new CylinderGeometry(0.058, 0.068, 0.16, 32, 4), skin, 0, 0.05, 0);

  const head = joint(neck, 'head', 0, 0.15, 0.01);
  const face = shape(new SphereGeometry(0.1, 64, 48), (v) => {
    // vejce: širší temeno, užší brada, plošší tvář
    const down = Math.max(0, -v.y / 0.1);
    v.x *= 0.78 - 0.26 * down;
    v.z *= v.z > 0 ? 0.92 - 0.1 * down : 1.02;
    v.y *= 1.2;
  });
  add(head, 'face', face, skin, 0, 0.04, 0);
  add(head, 'nose', shape(new SphereGeometry(0.014, 24, 16), (v) => v.set(v.x * 0.9, v.y * 1.9, v.z * 1.25)), skin, 0, 0.027, 0.094);
  for (const side of [-1, 1]) {
    add(head, 'ear', shape(new SphereGeometry(0.022, 20, 14), (v) => v.set(v.x * 0.35, v.y * 1.35, v.z * 0.8)), skin, side * 0.076, 0.035, -0.005);
  }
  // krátké vlasy: větší skořepina nad čelem a vzadu
  const cap = new SphereGeometry(0.104, 56, 32, 0, Math.PI * 2, 0, Math.PI * 0.46);
  shape(cap, (v) => v.set(v.x * 0.8, v.y * 1.2, v.z * (v.z > 0 ? 0.94 : 1.04)));
  add(head, 'hair', cap, hair, 0, 0.043, -0.003).rotation.x = -0.32;

  const EYE = 0.0125;
  for (const [suffix, key, side] of [
    ['L', 'Left', 1],
    ['R', 'Right', -1],
  ] as const) {
    const eye = joint(head, `eye_${suffix}`, side * 0.031, 0.046, 0.074);
    add(eye, 'eyeball', new SphereGeometry(EYE, 28, 20), white);
    add(eye, 'iris', shape(new SphereGeometry(EYE * 1.02, 24, 12, 0, Math.PI * 2, 0, 0.5), (v) => v.set(v.x, -v.z, v.y)), iris);
    // víčko: horní polovina koule, tvar mrknutí ji otočí dolů přes oko
    const close: Move = (v) => {
      const y = v.y;
      const z = v.z;
      v.y = y * Math.cos(1.35) - z * Math.sin(1.35);
      v.z = y * Math.sin(1.35) + z * Math.cos(1.35);
    };
    const lid = new SphereGeometry(EYE * 1.16, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.42);
    add(head, 'lid', shape(lid, () => {}, { [`eyeBlink${key}`]: close }), skin, side * 0.031, 0.046, 0.074).rotation.x = -0.12;
    // obočí: vnitřní konec zvedá browInnerUp, vnější browOuterUp
    const brow = new CapsuleGeometry(0.0028, 0.028, 6, 14);
    const lift = (towards: number): Move => (v) => {
      v.y += 0.009 * Math.min(1, Math.max(0, 0.5 + (towards * side * v.x) / 0.03));
    };
    add(
      head,
      'brow',
      shape(brow, (v) => v.set(v.y, -v.x - 0.004 * (v.y / 0.015) ** 2, v.z), { browInnerUp: lift(-1), [`browOuterUp${key}`]: lift(1) }),
      hair,
      side * 0.032,
      0.071,
      0.083,
    );
  }

  // ústa: oblouk, koutky se úsměvem zvednou a rozšíří
  const corner = (side: number): Move => (v) => {
    const k = Math.max(0, (side * v.x) / 0.022) ** 2;
    v.y += 0.009 * k;
    v.x += side * 0.005 * k;
  };
  const mouth = shape(
    new TorusGeometry(0.06, 0.0032, 10, 32, 0.76),
    (v) => {
      // výsek kružnice otočit doprostřed dolů a položit na počátek
      const a = Math.atan2(v.y, v.x) - 0.38 - Math.PI / 2;
      const r = Math.hypot(v.x, v.y);
      v.set(Math.cos(a) * r, (Math.sin(a) * r + 0.06) * 0.35, v.z);
    },
    { mouthSmileLeft: corner(1), mouthSmileRight: corner(-1) },
  );
  add(head, 'mouth', mouth, material('lips_skin', '#8a4a3c', 0.45), 0, -0.022, 0.081);

  return { scene, animations: [] };
}
