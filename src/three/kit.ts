/**
 * Sdílené stavební kameny pro všechna tři místa: paleta, kvalita, materiály,
 * levné „zapečené“ textury (kontaktní stín, záře pozadí) a malé matematické pomůcky.
 * Nic z toho nezávisí na konkrétní scéně.
 */
import {
  AddEquation,
  CanvasTexture,
  CustomBlending,
  Color,
  DoubleSide,
  FrontSide,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  OneFactor,
  OneMinusSrcAlphaFactor,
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

/**
 * Úroveň kvality jednoho místa. Skládá se ze tří nezávislých zjištění:
 *  - vstup: `desktop` (myš) nebo `touch` (dotyk bez myši – telefon, tablet),
 *  - `low`: slabé zařízení (≤ 4 jádra, ≤ 3 GB paměti nebo úsporný režim dat),
 *  - `software`: WebGL bez grafické karty (jen s `?3d=software`).
 * Pro porovnání jde vstup vynutit adresou `?quality=touch` nebo `?quality=desktop`.
 */
export interface Quality {
  /** Popis úrovně pro přehled a testy, např. „touch“, „desktop low“, „touch software“. */
  readonly label: string;
  readonly tier: 'high' | 'low';
  /** Strop poměru pixelů. */
  readonly maxDpr: number;
  /** Výchozí poměr pixelů (adaptivní řízení ho pak zvedá nebo snižuje). */
  readonly startDpr: number;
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
  /** MSAA hlavního snímku. */
  readonly antialias: boolean;
  /**
   * Sklo: `full` = všechno sklo s transmisí (druhý průchod scénou), `reduced` = transmise jen
   * u jednoho hlavního objektu (feature) v polovičním rozlišení, ostatní sklo je levné
   * (odlesky prostředí + fresnel), `none` = všude levné sklo.
   */
  readonly transmission: 'full' | 'reduced' | 'none';
  /** Rozlišení cíle transmise vůči snímku. */
  readonly transmissionScale: number;
  /** Počet těles v hero. */
  readonly bodies: number;
  /** Nejkratší interval mezi snímky v ms (0 = podle displeje). */
  readonly frameInterval: number;
  /** Interval při posunu stránky (0 = beze změny): scéna nekrade snímky posunu. */
  readonly scrollInterval: number;
  /** Po kolika snímcích adaptivní řízení rozhoduje o DPR. */
  readonly adaptWindow: number;
}

function forcedInput(): 'touch' | 'desktop' | null {
  try {
    const q = new URLSearchParams(location.search).get('quality');
    return q === 'touch' || q === 'desktop' ? q : null;
  } catch {
    return null;
  }
}

export function detectQuality(software = false): Quality {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const forced = forcedInput();
  const coarse =
    forced !== null
      ? forced === 'touch'
      : matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 8;
  const saveData = nav.connection?.saveData === true;
  const low = cores <= 4 || memory <= 3 || saveData;

  // základ podle vstupu
  let q = coarse
    ? {
        // Telefon: displej má hustotu 3 a víc, rozdíl mezi DPR 1,25 a 2 je na malém
        // canvasu skoro neviditelný, cena za pixel ale roste s druhou mocninou.
        // Strop 60 snímků (i na 120Hz displeji) a 30 při posunu stránky.
        maxDpr: 1.5,
        startDpr: 1.25,
        minDpr: 0.85,
        detail: 0.8,
        antialias: true,
        transmission: 'reduced' as Quality['transmission'],
        transmissionScale: 0.5,
        bodies: 20,
        frameInterval: 1000 / 60,
        scrollInterval: 1000 / 30,
        adaptWindow: 20,
      }
    : {
        maxDpr: 2,
        startDpr: 2,
        minDpr: 1,
        detail: 1,
        antialias: true,
        transmission: 'full' as Quality['transmission'],
        transmissionScale: 1,
        bodies: 26,
        frameInterval: 0,
        scrollInterval: 0,
        adaptWindow: 45,
      };
  if (low) {
    q = {
      ...q,
      maxDpr: Math.min(q.maxDpr, 1.25),
      startDpr: Math.min(q.startDpr, 1),
      minDpr: 0.75,
      detail: 0.6,
      transmission: coarse ? 'none' : 'reduced',
      transmissionScale: 0.5,
      bodies: 16,
    };
  }
  if (software) {
    q = {
      ...q,
      maxDpr: 1,
      startDpr: 1,
      minDpr: 0.5,
      detail: 0.45,
      antialias: false,
      transmission: 'none',
      bodies: 12,
      frameInterval: 1000 / 30,
      scrollInterval: 0,
    };
  }
  const label = [coarse ? 'touch' : 'desktop', low ? 'low' : '', software ? 'software' : '']
    .filter(Boolean)
    .join(' ');
  return {
    ...q,
    startDpr: Math.min(q.startDpr, q.maxDpr),
    label,
    tier: low || software ? 'low' : 'high',
    coarse,
    software,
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
 * čisté sklo (s transmisí, nebo levné fresnelové podle kvality), leštěný chrom, saténový šedomodrý kov, matný plast,
 * svítivá modrá a lakovaný akcent.
 */
export interface MaterialOptions {
  /** Sklo hlavního objektu: v úrovni `reduced` si transmisi ponechá. */
  preferTransmission?: boolean;
}

/**
 * Levné sklo bez transmise (žádný druhý průchod scénou): odlesky prostředí a lak v plné síle,
 * tělo skla jen lehce tónuje pozadí a k okrajům (fresnel) houstne. Barva se skládá jako
 * předem vynásobená průhlednost: pozadí × (1 − α) + tělo × α + odlesky.
 */
function createSurfaceGlass(): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: '#d6ebff',
    metalness: 0,
    roughness: 0.05,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    specularIntensity: 1,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: FrontSide,
  });
  m.onBeforeCompile = (shader) => {
    const chunk = '#include <opaque_fragment>';
    if (!shader.fragmentShader.includes(chunk)) return; // jiná verze three.js: obyčejné průhledné sklo
    // předem vynásobená průhlednost – nastaví se jen spolu s upraveným shaderem
    m.blending = CustomBlending;
    m.blendEquation = AddEquation;
    m.blendSrc = OneFactor;
    m.blendDst = OneMinusSrcAlphaFactor;
    m.blendSrcAlpha = OneFactor;
    m.blendDstAlpha = OneMinusSrcAlphaFactor;
    shader.fragmentShader = shader.fragmentShader.replace(
      chunk,
      `float glassFresnel = pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 3.0 );
      float glassAlpha = mix( diffuseColor.a, 1.0, glassFresnel * 0.8 );
      vec3 glassHighlights = max( outgoingLight - totalDiffuse, vec3( 0.0 ) );
      gl_FragColor = vec4( totalDiffuse * glassAlpha + glassHighlights, glassAlpha );`,
    );
  };
  m.customProgramCacheKey = () => 'surface-glass-1';
  return m;
}

export function createMaterial(kind: MaterialKind, quality: Quality, options: MaterialOptions = {}): MeshPhysicalMaterial {
  switch (kind) {
    case 'glass': {
      const transmission =
        quality.transmission === 'full' || (quality.transmission === 'reduced' && options.preferTransmission === true);
      if (!transmission) return createSurfaceGlass();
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
        // zadní strana skla = další průchod do cíle transmise; jen v plné kvalitě
        side: quality.transmission === 'full' && quality.tier === 'high' ? DoubleSide : FrontSide,
      });
      // disperze vzorkuje cíl transmise třikrát; jen v plné kvalitě
      if (quality.transmission === 'full') setOptional(m, 'dispersion', 0.18);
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
