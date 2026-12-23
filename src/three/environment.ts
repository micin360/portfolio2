/**
 * Procedurální „fotostudio“ jako environment mapa. Žádné HDRI ani cizí textury:
 * tmavá kopule s jemným svislým přechodem a několik svítících panelů (softboxů),
 * které se přes PMREM rozmažou do mapy pro odrazy a difúzní světlo.
 *
 * Panely dávají čisté obdélníkové odlesky na kovu a skle; modrý pás vzadu
 * kreslí značkovou modrou do hran a malý růžový kicker drží akcent i v odrazech.
 */
import {
  BackSide,
  BufferAttribute,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  type BufferGeometry,
  type WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import { PALETTE, smoothstep } from './kit';

export interface StudioOptions {
  /** Násobek hlavního horního softboxu. */
  key?: number;
  /** Násobek bočních pásů. */
  strips?: number;
  /** Násobek modrého zadního pásu. */
  rim?: number;
  /** Násobek růžového kickeru. */
  accent?: number;
}

interface Panel {
  w: number;
  h: number;
  x: number;
  y: number;
  z: number;
  color: string;
  intensity: number;
}

export function createStudioEnvironment(renderer: WebGLRenderer, options: StudioOptions = {}): WebGLRenderTarget {
  const key = options.key ?? 1;
  const strips = options.strips ?? 1;
  const rim = options.rim ?? 1;
  const accent = options.accent ?? 1;

  const scene = new Scene();
  const radius = 20;

  // Kopule: nahoře lehce šedomodrá, dole skoro černá. Dává materiálům „podlahu“ a „strop“.
  const domeGeometry = new SphereGeometry(radius, 48, 24);
  const position = domeGeometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const top = new Color('#273044');
  const horizon = new Color('#141924');
  const bottom = new Color('#05070b');
  const tmp = new Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / radius;
    if (y >= 0) tmp.copy(horizon).lerp(top, smoothstep(0, 1, y));
    else tmp.copy(horizon).lerp(bottom, smoothstep(0, 0.6, -y));
    tmp.toArray(colors, i * 3);
  }
  domeGeometry.setAttribute('color', new BufferAttribute(colors, 3));
  const domeMaterial = new MeshBasicMaterial({ vertexColors: true, side: BackSide });
  scene.add(new Mesh(domeGeometry, domeMaterial));

  const panels: Panel[] = [
    // velký horní softbox – hlavní tvar odlesku
    { w: 14, h: 6, x: 0, y: 14, z: 5, color: '#ffffff', intensity: 4.2 * key },
    // úzké svislé pásy – dlouhé čisté odlesky na kovu
    { w: 2.4, h: 13, x: -14, y: 2, z: 5, color: '#eef4ff', intensity: 3.4 * strips },
    { w: 2, h: 11, x: 14.5, y: 0, z: -1, color: '#ffffff', intensity: 2.4 * strips },
    // malý ostrý zdroj – jiskra na lesku
    { w: 1.8, h: 1.8, x: 8, y: 9, z: 12, color: '#ffffff', intensity: 9 * key },
    // modrý zadní pás – obrys v barvě značky
    { w: 20, h: 3.5, x: 0, y: -1.5, z: -16, color: PALETTE.blue, intensity: 2.6 * rim },
    // slabé spodní dosvětlení zepředu
    { w: 10, h: 2.4, x: 0, y: -7, z: 14, color: '#c9d6ea', intensity: 0.8 },
    // akcent
    { w: 2.6, h: 2.6, x: 11, y: -8, z: 7, color: PALETTE.accent, intensity: 1.6 * accent },
  ];

  const geometries: BufferGeometry[] = [domeGeometry];
  const materials: MeshBasicMaterial[] = [domeMaterial];
  for (const p of panels) {
    const geometry = new PlaneGeometry(p.w, p.h);
    const material = new MeshBasicMaterial({
      color: new Color(p.color).multiplyScalar(p.intensity),
      side: DoubleSide,
    });
    const mesh = new Mesh(geometry, material);
    mesh.position.set(p.x, p.y, p.z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
    geometries.push(geometry);
    materials.push(material);
  }

  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.035, 0.1, 100);
  pmrem.dispose();
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  return target;
}
