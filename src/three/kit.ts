/**
 * Sdílené stavební kameny pro všechna tři místa: paleta, kvalita, materiály,
 * levné „zapečené“ textury (kontaktní stín, záře pozadí) a malé matematické pomůcky.
 * Nic z toho nezávisí na konkrétní scéně.
 */
import {
  CanvasTexture,
  Color,
  DoubleSide,
  FrontSide,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Texture,
  type BufferGeometry,
} from 'three';

export const PALETTE = {
  bg: '#191D28',
  surface: '#212837',
  slate: '#69788C',
  white: '#FFFFFF',
  blue: '#009AFF',
  accent: '#FF005B',
} as const;

/* ------------------------------------------------------------------ kvalita */

export interface Quality {
  readonly tier: 'high' | 'low';
  /** Strop poměru pixelů. */
  readonly maxDpr: number;
  /** Pod tuhle hranici adaptivní řízení nejde. */
  readonly minDpr: number;
  /** 1 = plné dělení geometrie, menší číslo = hrubší. */
  readonly detail: number;
  /** Dotykové zařízení bez myši. */
  readonly coarse: boolean;
  /**
   * WebGL běží softwarově (bez GPU, např. vypnutá akcelerace nebo headless prohlížeč):
   * bez MSAA a transmise, jednodušší shadery, DPR ≤ 1, nejvýš 30 snímků za sekundu
   * a kreslí se jen při pohybu kurzoru/prstu nebo posunu stránky.
   */
  readonly software: boolean;
  /** Nejkratší interval mezi snímky v ms (0 = podle displeje). */
  readonly frameInterval: number;
}

export function detectQuality(software = false): Quality {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 8;
  const saveData = nav.connection?.saveData === true;
  const low = software || cores <= 4 || memory <= 3 || saveData;
  return {
    tier: low ? 'low' : 'high',
    maxDpr: software ? 1 : low ? 1.25 : coarse ? 1.6 : 2,
    minDpr: software ? 0.5 : low ? 0.75 : 1,
    detail: software ? 0.45 : low ? 0.6 : 1,
    coarse,
    software,
    frameInterval: software ? 1000 / 30 : 0,
  };
}

/** Počet segmentů podle kvality, nikdy pod rozumné minimum. */
export function seg(quality: Quality, full: number, min = 6): number {
  return Math.max(min, Math.round(full * quality.detail));
}

/* --------------------------------------------------------------- materiály */

/** Nastaví vlastnost jen pokud ji nainstalovaná verze three.js zná (bez varování v konzoli). */
function setOptional(target: object, key: string, value: unknown): void {
  if (key in target) (target as Record<string, unknown>)[key] = value;
}

export type MaterialKind = 'glass' | 'chrome' | 'satin' | 'matte' | 'glow' | 'accent';

/**
 * Materiálová knihovna. Všechny scény berou materiály odsud, ať drží jeden rukopis:
 * čisté sklo s transmisí, leštěný chrom, saténový šedomodrý kov, matný plast,
 * svítivá modrá a lakovaný akcent.
 */
export function createMaterial(kind: MaterialKind, quality: Quality): MeshPhysicalMaterial {
  switch (kind) {
    case 'glass': {
      if (quality.software) {
        // bez transmise (ušetří celý průchod scény navíc): průhledné sklo s lakem a odlesky
        return new MeshPhysicalMaterial({
          color: '#cfe6ff',
          metalness: 0,
          roughness: 0.05,
          clearcoat: 1,
          clearcoatRoughness: 0.04,
          transparent: true,
          opacity: 0.38,
          depthWrite: false,
        });
      }
      const m = new MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0,
        roughness: 0.04,
        transmission: 1,
        thickness: 0.6,
        ior: 1.5,
        attenuationColor: new Color('#bfe2ff'),
        attenuationDistance: 2.5,
        specularIntensity: 1,
        iridescence: 0.18,
        iridescenceIOR: 1.3,
        side: quality.tier === 'high' ? DoubleSide : FrontSide,
      });
      setOptional(m, 'dispersion', 0.18);
      return m;
    }
    case 'chrome':
      return new MeshPhysicalMaterial({
        color: '#e6ebf2',
        metalness: 1,
        roughness: 0.1,
      });
    case 'satin':
      return new MeshPhysicalMaterial({
        color: PALETTE.slate,
        metalness: 0.85,
        roughness: 0.34,
        clearcoat: 0.35,
        clearcoatRoughness: 0.25,
      });
    case 'matte':
      return new MeshPhysicalMaterial({
        color: '#dfe4ec',
        metalness: 0,
        roughness: 0.62,
        sheen: quality.software ? 0 : 0.35,
        sheenRoughness: 0.6,
        sheenColor: new Color('#bcd2ee'),
      });
    case 'glow':
      return new MeshPhysicalMaterial({
        color: PALETTE.blue,
        emissive: new Color(PALETTE.blue),
        emissiveIntensity: 2.4,
        metalness: 0,
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.08,
      });
    case 'accent':
      return new MeshPhysicalMaterial({
        color: PALETTE.accent,
        emissive: new Color(PALETTE.accent),
        emissiveIntensity: 0.25,
        metalness: 0,
        roughness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      });
  }
}

export { setOptional };

/* ---------------------------------------------------- zapečené 2D textury */

/**
 * Měkký kruhový přechod (bílá → průhledná) jako textura. Slouží pro kontaktní stín
 * i pro záři za objektem. Křivka je hladká (smoothstep na druhou), takže okraj nemá hranu.
 */
export function createRadialTexture(size = 128): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = size / 2;
    const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
    const stops = 24;
    for (let i = 0; i <= stops; i++) {
      const t = i / stops;
      const s = 1 - t;
      const a = s * s * (3 - 2 * s);
      gradient.addColorStop(t, `rgba(255,255,255,${(a * a).toFixed(4)})`);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Levný kontaktní stín: plocha s radiálním přechodem pod objektem. */
export function createContactShadow(texture: Texture, opacity = 0.55): Mesh {
  const material = new MeshBasicMaterial({
    color: 0x000000,
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  return mesh;
}

/** Jemná barevná záře za scénou (měkké světlo, hloubka). Dithering proti pruhům. */
export function createBackdropGlow(texture: Texture, color: string, opacity: number): Mesh {
  const material = new MeshBasicMaterial({
    color: new Color(color),
    map: texture,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    dithering: true,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1), material);
  mesh.renderOrder = -2;
  return mesh;
}

/* ------------------------------------------------------------- matematika */

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Snímkově nezávislé tlumené dorovnání (exponenciální). */
export const damp = (current: number, target: number, lambda: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

/** Jednorozměrná pružina s tlumením (může lehce přestřelit, proto působí „fyzicky“). */
export class Spring {
  value: number;
  velocity = 0;
  constructor(
    value = 0,
    public stiffness = 40,
    public damping = 9,
  ) {
    this.value = value;
  }
  step(target: number, dt: number): number {
    // Semi-implicitní Euler, dt rozdělíme, ať pružina zůstane stabilní i při trhaném snímku.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = (target - this.value) * this.stiffness - this.velocity * this.damping;
      this.velocity += force * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
  snap(value: number): void {
    this.value = value;
    this.velocity = 0;
  }
}

/** Deterministický generátor (mulberry32), ať rozmístění vypadá pokaždé stejně. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Vzdálenost kamery, aby se koule o poloměru `radius` vešla do záběru v obou osách. */
export function fitDistance(camera: PerspectiveCamera, radius: number): number {
  const vHalf = (camera.fov * Math.PI) / 360;
  const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
  return radius / Math.sin(Math.min(vHalf, hHalf));
}

/** Poloviční výška a šířka viditelné plochy v rovině z = 0 pro kameru na ose z. */
export function viewHalfExtents(camera: PerspectiveCamera, distance: number): { halfW: number; halfH: number } {
  const halfH = distance * Math.tan((camera.fov * Math.PI) / 360);
  return { halfW: halfH * camera.aspect, halfH };
}

/* ---------------------------------------------------------------- úklid */

/** Uvolní geometrie, materiály a textury pod daným uzlem. */
export function disposeObject(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((obj) => {
    const mesh = obj as unknown as {
      geometry?: BufferGeometry;
      material?: Material | Material[];
      isInstancedMesh?: boolean;
      dispose?: () => void;
    };
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => materials.add(m));
    else if (mat) materials.add(mat);
    // InstancedMesh má vlastní dispose (instanceMatrix, instanceColor).
    if (mesh.isInstancedMesh && typeof mesh.dispose === 'function') mesh.dispose();
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => {
    for (const value of Object.values(m)) {
      if (value instanceof Texture) value.dispose();
    }
    m.dispose();
  });
}
