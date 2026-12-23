/**
 * OUTRO – klidná scéna u výzvy ke kontaktu: měkký saténový oblázek (superelipsoid)
 * se pomalu převaluje a kolem něj se jako gyroskop přelévají tři tenké prstence
 * (chrom, saténový kov, svítivá modrá). Po prostředním jezdí malá korálka v akcentu.
 * Méně objektů, víc světla: environment je tu jasnější a záře za scénou větší.
 */
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { createSuperellipsoid } from '../geometry';
import {
  PALETTE,
  Spring,
  clamp,
  createBackdropGlow,
  createContactShadow,
  createMaterial,
  disposeObject,
  fitDistance,
  seg,
  smoothstep,
} from '../kit';
import type { FrameState, SlotKit, SlotScene } from '../types';

const FIT_RADIUS = 2.25;

interface Ring {
  mesh: Mesh;
  radius: number;
  tilt: number;
  speed: number;
  phase: number;
}

export function createOutro(kit: SlotKit): SlotScene {
  const { quality } = kit;
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const root = new Group();
  const pivot = new Group();
  root.add(pivot);

  // oblázek
  const pebbleMaterial = createMaterial('matte', quality);
  pebbleMaterial.color.set('#edf1f7');
  pebbleMaterial.roughness = 0.36;
  pebbleMaterial.clearcoat = 0.7;
  pebbleMaterial.clearcoatRoughness = 0.12;
  pebbleMaterial.sheen = quality.software ? 0 : 0.6;
  const pebble = new Mesh(
    createSuperellipsoid(0.95, 0.74, 0.86, 2.8, seg(quality, 128, 48), seg(quality, 96, 32)),
    pebbleMaterial,
  );
  pivot.add(pebble);

  // prstence
  const ringDefs: { radius: number; tube: number; kind: 'chrome' | 'satin' | 'glow'; tilt: number; speed: number }[] =
    [
      { radius: 1.38, tube: 0.04, kind: 'chrome', tilt: 1.15, speed: 0.16 },
      { radius: 1.68, tube: 0.026, kind: 'satin', tilt: 0.55, speed: -0.11 },
      { radius: 1.95, tube: 0.014, kind: 'glow', tilt: 1.45, speed: 0.07 },
    ];
  const rings: Ring[] = ringDefs.map((d, i) => {
    const material = createMaterial(d.kind, quality);
    if (d.kind === 'glow') material.emissiveIntensity = 3;
    const mesh = new Mesh(
      new TorusGeometry(d.radius, d.tube, seg(quality, 20, 10), seg(quality, 220, 96)),
      material,
    );
    pivot.add(mesh);
    return { mesh, radius: d.radius, tilt: d.tilt, speed: d.speed, phase: i * 2.1 };
  });

  // korálka na prostředním prstenci
  const bead = new Mesh(new SphereGeometry(0.075, 32, 20), createMaterial('accent', quality));
  rings[1].mesh.add(bead);

  const shadow = createContactShadow(kit.radial, 0.42);
  shadow.position.y = -2.15;
  shadow.scale.set(3.6, 2.2, 1);
  root.add(shadow);

  const glow = createBackdropGlow(kit.radial, PALETTE.blue, 0.22);
  glow.position.set(0, 0.1, -3.5);
  glow.scale.setScalar(10);
  const glowWarm = createBackdropGlow(kit.radial, PALETTE.accent, 0.05);
  glowWarm.position.set(1.8, -1.2, -3.4);
  glowWarm.scale.setScalar(5);
  root.add(glow, glowWarm);

  const tiltX = new Spring(0, 18, 7);
  const tiltY = new Spring(0, 18, 7);
  const open = new Spring(0, 14, 6);
  const tumble = new Quaternion();
  const tumbleAxis = new Vector3(0.35, 1, 0.2).normalize();
  const tumbleStep = new Quaternion();
  const tmpQ = new Quaternion();
  const axisX = new Vector3(1, 0, 0);
  const axisY = new Vector3(0, 1, 0);
  let clock = 0;

  return {
    root,
    camera,
    resize(width, height) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      camera.position.set(0, 0.35, fitDistance(camera, FIT_RADIUS));
      camera.lookAt(0, -0.05, 0);
    },
    update(frame: FrameState) {
      const { pointer, dt } = frame;
      const reach = pointer.hasMouse ? 1 : pointer.weight;
      const px = clamp(pointer.x, -1.4, 1.4) * reach;
      const py = clamp(pointer.y, -1.4, 1.4) * reach;
      // prstence se „otevřou“, když sekce dojede do středu viewportu
      const targetOpen = smoothstep(0.15, 0.5, frame.progress);

      if (frame.settle) {
        tiltX.snap(-py * 0.22);
        tiltY.snap(px * 0.3);
        open.snap(targetOpen);
      } else {
        tiltX.step(-py * 0.22, dt);
        tiltY.step(px * 0.3, dt);
        open.step(targetOpen, dt);
        clock += dt;
        // převalování oblázku – pomalé, s jemnou změnou osy
        tumbleAxis.set(0.35 + Math.sin(clock * 0.13) * 0.3, 1, 0.2 + Math.cos(clock * 0.1) * 0.3).normalize();
        tumbleStep.setFromAxisAngle(tumbleAxis, dt * 0.22);
        tumble.premultiply(tumbleStep).normalize();
      }
      pivot.rotation.set(tiltX.value, tiltY.value, 0);
      pivot.position.y = frame.settle ? 0 : Math.sin(clock * 0.7) * 0.05;
      pebble.quaternion.copy(tumble);

      const o = open.value;
      rings.forEach((r, i) => {
        // gyroskop: osa prstence pomalu precesuje, sklon se s „otevřením“ rozevře
        const precession = r.phase + clock * r.speed;
        const tilt = r.tilt * (0.35 + 0.65 * o);
        r.mesh.quaternion.setFromAxisAngle(axisY, precession);
        tmpQ.setFromAxisAngle(axisX, tilt);
        r.mesh.quaternion.multiply(tmpQ);
        const breathe = 1 + (frame.settle ? 0 : Math.sin(clock * 0.5 + i) * 0.012);
        r.mesh.scale.setScalar((0.86 + 0.14 * o) * breathe);
      });
      const beadAngle = clock * 0.45 + 0.8;
      bead.position.set(Math.cos(beadAngle) * rings[1].radius, Math.sin(beadAngle) * rings[1].radius, 0);

      (shadow.material as MeshBasicMaterial).opacity = 0.42 - pivot.position.y * 0.6;
    },
    dispose() {
      disposeObject(root);
    },
  };
}
