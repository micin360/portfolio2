/**
 * Smlouva na model dvojníka (public/models/twin.glb): jména uzlů a tvarů, materiály a rozpočet.
 * Jediné místo – čte ho web (rig.ts, look.ts) i kontrola souboru (scripts/check-twin.mjs).
 * Návod pro majitele: docs/dvojnik.md.
 */

/** Jeden kloub: přijímaná jména (na velikosti písmen nezáleží). První je to doporučené. */
export const JOINTS: Record<'head' | 'neck' | 'neck2' | 'eyeLeft' | 'eyeRight', readonly string[]> = {
  head: ['head'],
  neck: ['neck_01', 'neck'],
  /** druhý krční obratel, nepovinný */
  neck2: ['neck_02'],
  // levé = vlevo z pohledu postavy (kladné X, když se model dívá na +Z)
  eyeLeft: ['eye_L', 'eyeLeft', 'FACIAL_L_Eye'],
  eyeRight: ['eye_R', 'eyeRight', 'FACIAL_R_Eye'],
};
export type Joint = keyof typeof JOINTS;
export const REQUIRED_JOINTS: readonly Joint[] = ['head', 'neck', 'eyeLeft', 'eyeRight'];

/** Tvary obličeje (názvy ARKit), které web používá. Chybějící tvar jen vypne svou funkci. */
export const SHAPES = [
  'eyeBlinkLeft',
  'eyeBlinkRight',
  'mouthSmileLeft',
  'mouthSmileRight',
  'browInnerUp',
  'browOuterUpLeft',
  'browOuterUpRight',
] as const;
/** Nepovinné: víčka jdou s pohledem. */
export const LOOK_SHAPES = [
  'eyeLookUpLeft',
  'eyeLookUpRight',
  'eyeLookDownLeft',
  'eyeLookDownRight',
  'eyeLookInLeft',
  'eyeLookInRight',
  'eyeLookOutLeft',
  'eyeLookOutRight',
] as const;
export type Shape = (typeof SHAPES)[number] | (typeof LOOK_SHAPES)[number];

/** Sjednocené jméno tvaru: bez předpony („Head.eyeBlinkLeft“) a s Left/Right („eyeBlink_L“). */
export const shapeKey = (name: string): string =>
  name
    .replace(/^.*[.:|]/, '')
    .replace(/_L$/i, 'Left')
    .replace(/_R$/i, 'Right')
    .toLowerCase();

/** Druh povrchu podle jména materiálu; ostatní materiály (oblečení) zůstanou, jak jsou. */
export function surfaceOf(material: string): 'skin' | 'eye' | 'hair' | 'other' {
  if (/hair|beard|brow|lash|stubble|groom/i.test(material)) return 'hair';
  if (/eye|iris|sclera|cornea/i.test(material)) return 'eye';
  if (/skin|face|head|neck|body/i.test(material)) return 'skin';
  return 'other';
}

export const BUDGET = {
  bytes: 3 * 1024 * 1024,
  triangles: 60_000,
  /** delší strana textury v pixelech */
  texture: 1024,
} as const;
