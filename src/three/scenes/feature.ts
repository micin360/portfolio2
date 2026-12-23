/**
 * FEATURE – jeden výrazný „designérský“ objekt: skleněný uzel (2,3) s proměnlivým
 * eliptickým průřezem a zkrutem, uvnitř tenké svítící vlákno (modrá → krátký úsek akcentu).
 * Sklo má transmisi, tloušťku, útlum do modra a střídmou disperzi/iridescenci,
 * takže vlákno je přes sklo vidět lomené. Uzel se natáčí za kurzorem a s posunem stránky.
 */
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  type Object3D,
} from 'three';
import { createClosedTube, torusKnotCurve } from '../geometry';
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
  setOptional,
  smoothstep,
} from '../kit';
import type { FrameState, SlotKit, SlotScene } from '../types';

const FIT_RADIUS = 2.05;

export function createFeature(kit: SlotKit): SlotScene {
  const { quality } = kit;
  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const root = new Group();
  const pivot = new Group();
  const spinner = new Group();
  pivot.add(spinner);
  root.add(pivot);

  const curve = torusKnotCurve(2, 3, 1);
  const twoPi = Math.PI * 2;

  // sklo: tři „nádechy“ tloušťky po obvodu, průřez zploštělý a zkroucený o 1,5 otáčky
  const glassGeometry = createClosedTube(curve, {
    tubularSegments: seg(quality, 480, 200),
    radialSegments: seg(quality, 56, 24),
    section: (t) => {
      const r = 0.13 + 0.11 * (0.5 + 0.5 * Math.cos(twoPi * 3 * t + 0.6));
      return { a: r * 1.25, b: r * 0.74 };
    },
    twist: (t) => Math.PI * 3 * t,
  });
  // hlavní skleněný objekt: transmisi si ponechá i na dotyku (v polovičním rozlišení)
  const glass = createMaterial('glass', quality, { preferTransmission: true });
  if (glass.transmission > 0) {
    glass.roughness = 0.05;
    glass.thickness = 0.4;
    glass.attenuationColor = new Color('#9fd3ff');
    glass.attenuationDistance = 0.9;
    glass.iridescence = 0.28;
    if (quality.transmission === 'full') setOptional(glass, 'dispersion', 0.3);
  }
  const knot = new Mesh(glassGeometry, glass);
  spinner.add(knot);

  // svítící vlákno uvnitř – barva po délce, krátký úsek v akcentu
  const blue = new Color(PALETTE.blue);
  const accent = new Color(PALETTE.accent);
  const filamentGeometry = createClosedTube(curve, {
    tubularSegments: seg(quality, 360, 160),
    radialSegments: 10,
    section: () => ({ a: 0.026, b: 0.026 }),
    color: (t, out) => {
      const d = Math.min(Math.abs(t - 0.68), 1 - Math.abs(t - 0.68));
      return out.copy(blue).lerp(accent, 1 - smoothstep(0.015, 0.075, d));
    },
  });
  const filamentMaterial = new MeshBasicMaterial({ vertexColors: true, color: new Color(2.6, 2.6, 2.6) });
  const filament = new Mesh(filamentGeometry, filamentMaterial);
  spinner.add(filament);

  const shadow = createContactShadow(kit.radial, 0.5);
  shadow.position.y = -2.05;
  shadow.scale.set(3.8, 1.5, 1);
  root.add(shadow);

  const glow = createBackdropGlow(kit.radial, PALETTE.blue, 0.16);
  glow.position.set(0.3, 0.2, -3.5);
  glow.scale.setScalar(8.5);
  root.add(glow);

  const yaw = new Spring(0, 28, 8);
  const pitch = new Spring(0, 28, 8);
  const lift = new Spring(0, 20, 7);
  let idle = 0;

  return {
    root,
    camera,
    resize(width, height) {
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      camera.position.set(0, 0.15, fitDistance(camera, FIT_RADIUS));
      camera.lookAt(0, -0.05, 0);
    },
    update(frame: FrameState) {
      const { pointer, dt, time } = frame;
      const reach = pointer.hasMouse ? 1 : pointer.weight;
      const px = clamp(pointer.x, -1.4, 1.4) * reach;
      const py = clamp(pointer.y, -1.4, 1.4) * reach;
      const scroll = frame.progress - 0.5;
      // bez myši (dotyk) se uzel pomalu sám pohupuje
      const sway = quality.coarse ? Math.sin(time * 0.35) * 0.25 : 0;
      const targetYaw = px * 0.55 + scroll * 1.6 + sway;
      const targetPitch = -0.38 - py * 0.32 + scroll * 0.35;
      const targetLift = Math.sin(time * 0.8) * 0.06;

      if (frame.settle) {
        yaw.snap(targetYaw);
        pitch.snap(targetPitch);
        lift.snap(0);
      } else {
        yaw.step(targetYaw, dt);
        pitch.step(targetPitch, dt);
        lift.step(targetLift, dt);
        idle += dt * (0.09 + Math.abs(frame.scrollVelocity) * 0.25);
      }
      pivot.rotation.set(pitch.value, yaw.value, 0, 'YXZ');
      pivot.position.y = lift.value;
      spinner.rotation.z = idle; // uzel „teče“ ve své rovině
      filamentMaterial.color.setScalar(2.4 + Math.sin(time * 1.3) * (frame.settle ? 0 : 0.35));

      // stín reaguje na naklonění a výšku
      const s = 1 - Math.abs(pitch.value + 0.38) * 0.25 - lift.value * 0.8;
      shadow.scale.set(3.8 * s, 1.5 * s, 1);
      (shadow.material as MeshBasicMaterial).opacity = 0.5 * clamp(s, 0.6, 1.1);
    },
    dispose() {
      disposeObject(root as Object3D);
    },
  };
}
