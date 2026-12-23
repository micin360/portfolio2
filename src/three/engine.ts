/**
 * Engine jednoho místa: renderer, studio, smyčka, vstup, viditelnost, adaptivní kvalita a úklid.
 * Načítá se líně z index.ts, takže three.js nikdy není v úvodním JS stránky.
 */
import {
  AgXToneMapping,
  BackSide,
  Color,
  DirectionalLight,
  DoubleSide,
  SRGBColorSpace,
  Scene,
  Texture,
  WebGLRenderTarget,
  WebGLRenderer,
  type Camera,
  type Fog,
  type Material,
  type Mesh,
  type MeshPhysicalMaterial,
  type Object3D,
} from 'three';
import { createStudioEnvironment, type StudioOptions } from './environment';
import { PALETTE, clamp, createRadialTexture, damp, detectQuality, disposeObject, type Quality } from './kit';
import type { MountOptions, SlotHandle, SlotName, SlotState } from './index';
import type { FrameState, LoadedModel, SlotKit, SlotScene } from './types';
import { createRecorder } from './stats';
import { createHero } from './scenes/hero';
import { createFeature } from './scenes/feature';
import { createOutro } from './scenes/outro';
import { createHeroFromModel, createModelStage, topLevelPieces } from './scenes/model';

const STUDIO: Record<SlotName, StudioOptions> = {
  hero: { key: 1, strips: 1, rim: 1, accent: 1 },
  feature: { key: 1.1, strips: 1.1, rim: 1.25, accent: 1 },
  outro: { key: 1.4, strips: 1.25, rim: 0.9, accent: 0.8 },
};
const EXPOSURE: Record<SlotName, number> = { hero: 1.05, feature: 1.1, outro: 1.2 };

export const STATE_ATTR = 'data-slot-state';

function setState(container: HTMLElement, state: SlotState): void {
  container.setAttribute(STATE_ATTR, state);
}

/** Rozloží CSS barvu z getComputedStyle na sRGB složky 0–1 + alfu; neznámý zápis = null. */
function parseCssColor(css: string): number[] | null {
  const rgb = css.match(/^rgba?\(([^)]+)\)$/i);
  const srgb = css.match(/^color\(srgb\s+([^)]+)\)$/i);
  let rgba: number[] | null = null;
  if (rgb) {
    const p = rgb[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
    rgba = [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1];
  } else if (srgb) {
    const p = srgb[1].split(/[\s/]+/).filter(Boolean).map(parseFloat);
    rgba = [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  return rgba && rgba.every((v) => Number.isFinite(v)) ? rgba : null;
}

/**
 * Barva, se kterou má canvas splynout: CSS proměnná `--slot-bg` na kontejneru, jinak barva
 * statického fallbacku uvnitř kontejneru (poslední vrstva jeho `background`), jinak první
 * neprůhledný předek, jinak barva pozadí webu.
 */
function resolveBackground(container: HTMLElement): Color {
  const fromCss = (css: string): Color | null => {
    const rgba = parseCssColor(css.trim());
    return rgba && rgba[3] > 0.5 ? new Color().setRGB(rgba[0], rgba[1], rgba[2], SRGBColorSpace) : null;
  };
  const custom = getComputedStyle(container).getPropertyValue('--slot-bg').trim();
  if (custom) {
    const probe = document.createElement('span');
    probe.style.display = 'none';
    probe.style.color = custom;
    container.appendChild(probe);
    const resolved = fromCss(getComputedStyle(probe).color);
    probe.remove();
    if (resolved) return resolved;
  }
  const own = fromCss(getComputedStyle(container).backgroundColor);
  if (own) return own;
  for (const child of Array.from(container.children)) {
    if (child.tagName === 'CANVAS') continue;
    const cs = getComputedStyle(child);
    if (cs.position !== 'absolute' && cs.position !== 'fixed') continue;
    const fill = fromCss(cs.backgroundColor);
    if (fill) return fill;
  }
  for (let node = container.parentElement; node; node = node.parentElement) {
    const css = getComputedStyle(node).backgroundColor.trim();
    if (!css || css === 'transparent') continue;
    const rgba = parseCssColor(css);
    if (!rgba) break; // neznámý zápis → výchozí barva
    if (rgba[3] > 0.5) return new Color().setRGB(rgba[0], rgba[1], rgba[2], SRGBColorSpace);
  }
  return new Color(PALETTE.bg);
}

function buildScene(slot: SlotName, kit: SlotKit, model: LoadedModel | null): SlotScene {
  if (model) {
    if (slot === 'hero' && model.animations.length === 0) {
      const pieces = topLevelPieces(model);
      if (pieces.length >= 2) return createHeroFromModel(kit, model, pieces);
    }
    return createModelStage(kit, model, slot);
  }
  switch (slot) {
    case 'hero':
      return createHero(kit);
    case 'feature':
      return createFeature(kit);
    case 'outro':
      return createOutro(kit);
  }
}

/** Sledování kurzoru a prstu. Jen pasivní posluchače, nikdy preventDefault. */
class PointerTracker {
  clientX = 0;
  clientY = 0;
  mouse = false;
  touch = false;
  /** performance.now() posledního pohybu kurzoru nebo prstu. */
  lastInput = -Infinity;
  private readonly off: (() => void)[] = [];

  constructor(container: HTMLElement) {
    const opts: AddEventListenerOptions = { passive: true };
    const on = (target: EventTarget, type: string, fn: (e: Event) => void): void => {
      target.addEventListener(type, fn, opts);
      this.off.push(() => target.removeEventListener(type, fn, opts));
    };
    on(window, 'pointermove', (e) => {
      const p = e as PointerEvent;
      if (p.pointerType === 'touch') return; // dotyk řeší touch události níže (fungují i během posunu)
      this.clientX = p.clientX;
      this.clientY = p.clientY;
      this.mouse = true;
      this.lastInput = performance.now();
    });
    on(document.documentElement, 'mouseleave', () => {
      this.mouse = false;
    });
    on(window, 'blur', () => {
      this.mouse = false;
      this.touch = false;
    });
    const touch = (e: Event): void => {
      const t = (e as TouchEvent).touches[0];
      if (!t) return;
      this.clientX = t.clientX;
      this.clientY = t.clientY;
      this.touch = true;
      this.lastInput = performance.now();
    };
    on(container, 'touchstart', touch);
    on(container, 'touchmove', touch);
    const end = (e: Event): void => {
      if ((e as TouchEvent).touches.length === 0) this.touch = false;
    };
    on(container, 'touchend', end);
    on(container, 'touchcancel', end);
  }

  dispose(): void {
    this.off.forEach((fn) => fn());
    this.off.length = 0;
  }
}

/* ------------------------------------------------------------ plánování práce */

/**
 * Posun stránky sleduje jeden pasivní posluchač pro všechna místa: poloha se pak počítá
 * z uložených hodnot, nikdy z getBoundingClientRect v každém snímku.
 */
const scroll = { y: 0, lastAt: -Infinity, listening: false };
function listenScroll(): void {
  if (scroll.listening) return;
  scroll.listening = true;
  scroll.y = window.scrollY;
  addEventListener(
    'scroll',
    () => {
      scroll.y = window.scrollY;
      scroll.lastAt = performance.now();
    },
    { passive: true },
  );
}
/** Posun se považuje za skončený po 160 ms bez události scroll. */
const isScrolling = (now: number): boolean => now - scroll.lastAt < 160;

type IdleWindow = Window & {
  requestIdleCallback?: (cb: () => void, options?: { timeout: number }) => number;
};
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const idle = (timeout: number): Promise<void> =>
  new Promise((resolve) => {
    const w = window as IdleWindow;
    if (typeof w.requestIdleCallback === 'function') w.requestIdleCallback(() => resolve(), { timeout });
    else setTimeout(resolve, 16);
  });

/** Počká, až stránka nejede (nejvýš 1,5 s), a pak na volnou chvíli hlavního vlákna. */
async function calm(): Promise<void> {
  const until = performance.now() + 1500;
  while (isScrolling(performance.now()) && performance.now() < until) await sleep(60);
  await idle(300);
}

let heavyQueue: Promise<unknown> = Promise.resolve();
/**
 * Jeden těžký krok spouštění (WebGL kontext, environment, geometrie, kompilace, první snímek):
 * vždy ve vlastní úloze, mimo posun stránky a nikdy souběžně s krokem jiného místa.
 * Mezi kroky se ke slovu dostane stránka, takže žádný blok nespojuje víc kroků dohromady.
 */
function slice<T>(fn: () => T): Promise<T> {
  const run = heavyQueue.then(async () => {
    await calm();
    return fn();
  });
  heavyQueue = run.catch(() => undefined);
  return run;
}

/* ---------------------------------------------------------------- kompilace */

function materialsOf(obj: Object3D): Material[] {
  const mat = (obj as Mesh).material as Material | Material[] | undefined;
  return Array.isArray(mat) ? mat : mat ? [mat] : [];
}
const isTransmissive = (m: Material): boolean => ((m as MeshPhysicalMaterial).transmission ?? 0) > 0;

/**
 * Objekty, které pokryjí všechny varianty shaderů vybraných materiálů: materiál × druh objektu
 * (instancovaný, skinovaný, s barvami vrcholů, s morfováním) jen jednou.
 */
function objectsWithMaterials(scene: Scene, filter: (m: Material) => boolean): Object3D[] {
  const seen = new Set<string>();
  const objects: Object3D[] = [];
  scene.traverseVisible((obj) => {
    const o = obj as Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };
    const geometry = o.geometry;
    const variant = [
      o.isInstancedMesh ? 'i' : '',
      o.isSkinnedMesh ? 's' : '',
      geometry?.attributes?.color ? 'c' : '',
      geometry?.morphAttributes && Object.keys(geometry.morphAttributes).length ? 'm' : '',
    ].join('');
    const keys = materialsOf(obj)
      .filter(filter)
      .map((m) => `${m.id}|${variant}`);
    if (keys.length === 0 || keys.every((k) => seen.has(k))) return;
    keys.forEach((k) => seen.add(k));
    objects.push(obj);
  });
  return objects;
}

/** Shadery jednoho průchodu: s rozšířením paralelně, bez něj po jednom objektu v samostatných krocích. */
async function compilePass(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  objects: Object3D[],
  stop: () => boolean,
  target: WebGLRenderTarget | null,
): Promise<void> {
  const withTarget = <T,>(fn: () => T): T => {
    renderer.setRenderTarget(target);
    try {
      return fn();
    } finally {
      renderer.setRenderTarget(null);
    }
  };
  if (renderer.extensions.has('KHR_parallel_shader_compile')) {
    // compile() jen založí programy, překlad běží v ovladači mimo hlavní vlákno;
    // na dokončení se čeká mimo frontu, ať mezitím můžou pracovat ostatní místa
    const pending = await slice(() => {
      if (stop()) return [];
      // bez cíle celá scéna najednou; pro průchod transmise jen vybrané objekty
      return withTarget(() =>
        target === null ? [renderer.compileAsync(scene, camera)] : objects.map((obj) => renderer.compileAsync(obj, camera, scene)),
      );
    });
    await Promise.all(pending).catch(() => undefined);
    return;
  }
  for (const obj of objects) {
    if (stop()) return;
    await slice(() => {
      if (stop()) return;
      try {
        withTarget(() => renderer.compile(obj, camera, scene));
      } catch {
        /* zkompiluje se při prvním snímku */
      }
    });
  }
}

/**
 * Předkompilace všeho, co bude potřeba v prvním snímku:
 *  1. běžné varianty všech materiálů,
 *  2. u scén se sklem s transmisí i varianty pro průchod do cíle transmise: three.js v něm
 *     kreslí neprůhledné objekty bez tone mappingu do lineárního cíle (jiný program) a u
 *     oboustranného skla ještě jeho zadní stranu. Bez tohohle se to v prvním snímku
 *     kompiluje synchronně – to byl nejdelší blok hlavního vlákna při načtení.
 */
async function precompile(renderer: WebGLRenderer, scene: Scene, camera: Camera, stop: () => boolean): Promise<void> {
  await compilePass(renderer, scene, camera, objectsWithMaterials(scene, () => true), stop, null);
  const glass = objectsWithMaterials(scene, isTransmissive);
  if (glass.length === 0 || stop()) return;
  const target = new WebGLRenderTarget(1, 1);
  try {
    const opaque = objectsWithMaterials(scene, (m) => !isTransmissive(m) && !m.transparent);
    await compilePass(renderer, scene, camera, opaque, stop, target);
    if (renderer.extensions.has('WEBGL_multisampled_render_to_texture') || stop()) return;
    const doubleSided = new Set<Material>();
    glass.forEach((obj) => materialsOf(obj).forEach((m) => isTransmissive(m) && m.side === DoubleSide && doubleSided.add(m)));
    if (doubleSided.size === 0) return;
    doubleSided.forEach((m) => (m.side = BackSide));
    try {
      await compilePass(renderer, scene, camera, glass, stop, target);
    } finally {
      doubleSided.forEach((m) => {
        m.side = DoubleSide;
        m.needsUpdate = true;
      });
    }
  } finally {
    target.dispose();
  }
}

/**
 * Softwarové WebGL: vypne nákladné vrstvy materiálů (clearcoat, sheen, iridescence, disperze),
 * shader je pak výrazně menší a rychleji se kompiluje i kreslí.
 */
function simplifyForSoftware(scene: Scene): void {
  scene.traverse((obj) => {
    for (const m of materialsOf(obj)) {
      const p = m as Material & Partial<Record<'clearcoat' | 'sheen' | 'iridescence' | 'dispersion', number>>;
      if (p.clearcoat) p.clearcoat = 0;
      if (p.sheen) p.sheen = 0;
      if (p.iridescence) p.iridescence = 0;
      if (p.dispersion) p.dispersion = 0;
    }
  });
}

export interface EngineEnvironment {
  /** WebGL běží softwarově (zjištěno při zkušebním kontextu v index.ts). */
  software: boolean;
  /** Novější mountSlot na stejném kontejneru – rozdělanou práci zahodit. */
  cancelled?: () => boolean;
  /** performance.now() při volání mountSlot (měření `?perf=1`). */
  mountedAt?: number;
}

export async function createSlot(
  container: HTMLElement,
  options: MountOptions,
  environment: EngineEnvironment = { software: false },
): Promise<SlotHandle | null> {
  const slotName = options.slot;
  const quality: Quality = detectQuality(environment.software);
  const cancelled = environment.cancelled ?? (() => false);
  const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
  const stats = createRecorder(container, slotName, environment.mountedAt ?? performance.now());
  stats?.phase('import');
  if (stats) stats.data.quality = quality.label;
  container.setAttribute('data-slot-quality', quality.label);
  listenScroll();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-slot-canvas', slotName);
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    touchAction: 'pan-y',
  } satisfies Partial<CSSStyleDeclaration>);

  // --- krok 1: WebGL kontext ---
  const created = await slice((): WebGLRenderer | null | 'cancelled' => {
    if (cancelled()) return 'cancelled';
    try {
      return new WebGLRenderer({
        canvas,
        antialias: quality.antialias,
        alpha: false,
        stencil: false,
        powerPreference: 'high-performance',
      });
    } catch (err) {
      console.info('[3d] WebGL nejde vytvořit, zůstává statický obsah.', err);
      return null;
    }
  });
  if (created === 'cancelled' || created === null) return null;
  const renderer = created;
  stats?.phase('kontext');

  // --- stav, který uvolní dispose ---
  let disposed = false;
  let slot: SlotScene | null = null;
  let envTarget: { texture: Texture; dispose(): void } | null = null;
  const radial = createRadialTexture();
  const scene = new Scene();
  const cleanups: (() => void)[] = [];
  const stop = (): boolean => disposed || cancelled();

  const teardown = (): void => {
    disposed = true;
    cleanups.forEach((fn) => {
      try {
        fn();
      } catch {
        /* úklid nesmí vyhodit */
      }
    });
    cleanups.length = 0;
    try {
      slot?.dispose();
      disposeObject(scene);
      envTarget?.dispose();
      radial.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    } catch {
      /* kontext už mohl být ztracen */
    }
    canvas.remove();
  };
  const abandon = (): null => {
    teardown();
    return null;
  };

  try {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = EXPOSURE[slotName];
    renderer.transmissionResolutionScale = quality.transmissionScale;
    const background = resolveBackground(container);
    renderer.setClearColor(background, 1);

    // --- krok 2: studio (PMREM) ---
    await slice(() => {
      if (stop()) return;
      envTarget = createStudioEnvironment(renderer, STUDIO[slotName]);
      scene.environment = envTarget.texture;
    });
    if (stop()) return abandon();
    stats?.phase('prostředí');

    const key = new DirectionalLight(0xffffff, slotName === 'outro' ? 1.1 : 1.3);
    key.position.set(-3, 5, 4);
    scene.add(key);

    const kit: SlotKit = { quality, radial };

    let model: LoadedModel | null = null;
    if (options.modelUrl) {
      try {
        model = await (await import('./loader')).loadModel(options.modelUrl);
      } catch (err) {
        console.warn(`[3d] Model ${options.modelUrl} se nepodařilo načíst, zobrazuji zástupný objekt.`, err);
      }
      if (stop()) {
        if (model) disposeObject(model.scene);
        return abandon();
      }
      stats?.phase('model');
    }

    // --- krok 3: scéna a geometrie ---
    const loaded = model;
    const built = await slice((): { scene: SlotScene; model: LoadedModel | null } | null => {
      if (stop()) return null;
      try {
        return { scene: buildScene(slotName, kit, loaded), model: loaded };
      } catch (err) {
        if (!loaded) throw err;
        console.warn(`[3d] Model ${options.modelUrl} nejde použít, zobrazuji zástupný objekt.`, err);
        disposeObject(loaded.scene);
        return { scene: buildScene(slotName, kit, null), model: null };
      }
    });
    if (built) slot = built.scene;
    if (stop() || !built) return abandon();
    stats?.phase('scéna');
    const usedModel = built.model;
    const usingModel = usedModel !== null;
    if (usedModel) {
      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      usedModel.scene.traverse((obj) => {
        for (const m of materialsOf(obj))
          for (const v of Object.values(m)) if (v instanceof Texture) v.anisotropy = maxAniso;
      });
    }
    const activeSlot: SlotScene = built.scene;
    scene.add(activeSlot.root);
    const fog = (activeSlot as SlotScene & { fog?: Fog }).fog;
    if (fog) {
      fog.color.copy(background);
      scene.fog = fog;
    }
    const camera = activeSlot.camera;

    // --- velikost a poměr pixelů ---
    const deviceDpr = window.devicePixelRatio || 1;
    const maxDpr = Math.min(deviceDpr, quality.maxDpr);
    const minDpr = Math.min(maxDpr, quality.minDpr);
    let dpr = Math.min(maxDpr, quality.startDpr);
    let appliedDpr = 0;
    let width = 0;
    let height = 0;
    /** Nastaví velikost canvasu; beze změny nic nedělá (přiřazení velikosti canvas vymaže). */
    const applySize = (): boolean => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w < 2 || h < 2) return false;
      const changed = w !== width || h !== height;
      if (!changed && dpr === appliedDpr) return true;
      width = w;
      height = h;
      appliedDpr = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      if (changed) activeSlot.resize(w, h);
      if (stats) {
        stats.data.dpr = dpr;
        stats.data.maxDpr = maxDpr;
      }
      return true;
    };

    // --- poloha místa: uložená, obnovuje se z observerů a posunu, ne v každém snímku ---
    const geo = { docTop: 0, left: 0, width: 1, height: 1, vh: 1 };
    const measure = (): void => {
      const rect = container.getBoundingClientRect();
      scroll.y = window.scrollY;
      geo.vh = window.innerHeight || 1;
      geo.docTop = rect.top + scroll.y;
      geo.left = rect.left;
      geo.width = rect.width || 1;
      geo.height = rect.height || 1;
    };

    // --- vstup a průchod viewportem ---
    const tracker = new PointerTracker(container);
    cleanups.push(() => tracker.dispose());
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, weight: 0, hasMouse: false };
    let pointerWasActive = false;
    let prevTop: number | null = null;
    let scrollVelocity = 0;
    let time = 0;

    const frameState = (dt: number, settle: boolean): FrameState => {
      const top = geo.docTop - scroll.y;
      const vh = geo.vh;
      const rh = geo.height;
      const progress = clamp((vh - top) / (vh + rh), 0, 1);

      if (!settle && dt > 0) {
        if (prevTop !== null) {
          const v = -(top - prevTop) / rh / dt;
          scrollVelocity = damp(scrollVelocity, clamp(v, -6, 6), 10, dt);
        }
        prevTop = top;

        const active = tracker.mouse || tracker.touch;
        if (active) {
          const x = clamp(((tracker.clientX - geo.left) / geo.width) * 2 - 1, -2, 2);
          const y = clamp(-(((tracker.clientY - top) / rh) * 2 - 1), -2, 2);
          if (pointerWasActive) {
            pointer.vx = damp(pointer.vx, (x - pointer.x) / dt, 14, dt);
            pointer.vy = damp(pointer.vy, (y - pointer.y) / dt, 14, dt);
          } else {
            pointer.vx = pointer.vy = 0;
          }
          pointer.x = x;
          pointer.y = y;
        } else {
          pointer.vx = damp(pointer.vx, 0, 8, dt);
          pointer.vy = damp(pointer.vy, 0, 8, dt);
        }
        pointerWasActive = active;
        const inside = active && Math.abs(pointer.x) <= 1.05 && Math.abs(pointer.y) <= 1.05;
        pointer.weight = damp(pointer.weight, inside ? 1 : 0, 6, dt);
        pointer.hasMouse = tracker.mouse;
      } else {
        prevTop = null;
        scrollVelocity = 0;
      }
      return {
        time,
        dt: settle ? 0 : dt,
        pointer: settle ? { x: 0, y: 0, vx: 0, vy: 0, weight: 0, hasMouse: false } : pointer,
        progress,
        scrollVelocity: settle ? 0 : scrollVelocity,
        settle,
      };
    };

    const render = (dt: number, settle: boolean): void => {
      activeSlot.update(frameState(dt, settle));
      renderer.render(scene, camera);
    };

    // --- smyčka jen když je místo vidět, záložka je aktivní a pohyb je povolen ---
    let reduced = reducedQuery.matches;
    let intersecting = false;
    let contextLost = false;
    let sizeDirty = false;
    let raf = 0;
    let last = 0;
    let frames = 0;
    let ema = 1;
    let sampled = 0;
    let slowStreak = 0;
    let goodWindows = 0;
    let raises = 0;

    const setDpr = (value: number): void => {
      if (value === dpr) return;
      dpr = value;
      applySize();
    };

    /**
     * Adaptivní rozlišení. Měří se poměr skutečného intervalu snímku k očekávanému (strop
     * snímků nebo 60 Hz), takže nižší frekvence při posunu ani strop 60 na 120Hz displeji
     * nevypadají jako pomalé snímky. Tři výrazně pomalé snímky po sobě = snížit hned,
     * jinak se rozhoduje po oknech (dotyk 20 snímků, počítač 45).
     */
    const adapt = (ms: number, budget: number): void => {
      if (quality.software || frames <= 8) return; // první snímky po startu nic neříkají
      const ratio = Math.min(ms, 100) / budget;
      ema = ema * 0.85 + ratio * 0.15;
      slowStreak = ratio > 2.2 ? slowStreak + 1 : 0;
      if (slowStreak >= 3 && dpr > minDpr) {
        setDpr(Math.max(minDpr, dpr - 0.25));
        slowStreak = 0;
        sampled = 0;
        goodWindows = 0;
        ema = 1;
        return;
      }
      if (++sampled < quality.adaptWindow) return;
      sampled = 0;
      const capped = quality.frameInterval > 0;
      if (ema > (capped ? 1.3 : 1.5) && dpr > minDpr) {
        setDpr(Math.max(minDpr, dpr - 0.25));
        goodWindows = 0;
      } else if (ema < (capped ? 1.08 : 0.87) && dpr < maxDpr && raises < 2) {
        if (++goodWindows >= 4) {
          setDpr(Math.min(maxDpr, dpr + 0.25));
          raises++;
          goodWindows = 0;
        }
      } else goodWindows = 0;
    };

    let lastScrollSeen = -Infinity;
    const tick = (now: number): void => {
      raf = 0;
      if (!shouldRun()) return;
      raf = requestAnimationFrame(tick);
      const scrolling = isScrolling(now);
      if (stats) stats.data.scrolling = scrolling;
      let interval = quality.frameInterval;
      if (quality.software) {
        // Softwarové WebGL (bez GPU) kreslí procesorem: kreslíme jen když se něco děje –
        // při pohybu kurzoru/prstu 30 snímků za sekundu, při posunu stránky 8, v klidu nic.
        if (scrolling) lastScrollSeen = now;
        if (now - tracker.lastInput < 1500) interval = quality.frameInterval;
        else if (now - lastScrollSeen < 1500) interval = 1000 / 8;
        else {
          last = now;
          return;
        }
      } else if (scrolling && quality.scrollInterval > interval) {
        // při posunu stránky (dotyk) méně snímků: stránka má přednost
        interval = quality.scrollInterval;
      }
      if (interval && now - last < interval - 2) return; // strop snímků
      const ms = now - last;
      last = now;
      const dt = clamp(ms / 1000, 0, 1 / 20);
      time += dt;
      // polohu občas ověřit (animace předků přes transform observery nehlásí)
      if (++frames % 30 === 0) measure();
      if (!scrolling) adapt(ms, Math.max(interval, 1000 / 60));
      const cpuStart = stats ? performance.now() : 0;
      render(dt, false);
      stats?.frame(now, ms, performance.now() - cpuStart);
    };
    const shouldRun = (): boolean =>
      !disposed && !contextLost && !reduced && intersecting && document.visibilityState === 'visible';
    const sync = (): void => {
      const run = shouldRun();
      if (stats) stats.data.running = run;
      if (run) {
        if (!raf) {
          last = performance.now();
          ema = 1;
          frames = 0;
          sampled = 0;
          slowStreak = 0;
          prevTop = null;
          raf = requestAnimationFrame(tick);
        }
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    cleanups.push(() => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    });

    // --- krok 4: předkompilace shaderů (mimo hlavní vlákno, kde to jde) ---
    measure();
    applySize();
    if (width === 0) activeSlot.resize(300, 150);
    if (quality.software && !usingModel) simplifyForSoftware(scene);
    try {
      await precompile(renderer, scene, camera, stop);
    } catch {
      /* není podstatné – zkompiluje se při prvním snímku */
    }
    if (stop()) return abandon();
    stats?.phase('shadery');

    // --- krok 5: zahřívací snímek do canvasu mimo stránku (nahrání geometrie, textur, cíle transmise) ---
    await slice(() => {
      if (stop()) return;
      measure();
      applySize();
      const programs = renderer.info.programs?.length ?? 0;
      render(0, true);
      if (stats) stats.data.firstFramePrograms = (renderer.info.programs?.length ?? 0) - programs;
    });
    if (stop()) return abandon();
    stats?.phase('zahřátí');

    // --- krok 6: vložení canvasu a první snímek v jednom kroku: žádný prázdný snímek ---
    await slice(() => {
      if (stop()) return;
      container.querySelectorAll('canvas[data-slot-canvas]').forEach((c) => c.remove());
      container.appendChild(canvas);
      measure();
      applySize();
      render(0, true);
      setState(container, usingModel ? 'model' : 'placeholder');
    });
    if (stop()) return abandon();
    if (stats) {
      stats.phase('1. snímek');
      stats.data.firstFrameAt = performance.now();
    }

    // velikost: místo mimo obraz jen poznamená změnu, překreslí se až před zobrazením
    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed || contextLost) return;
      measure(); // callback běží po rozvržení, čtení polohy nic nevynucuje
      if (!entries.some((e) => e.target === container)) return;
      if (!intersecting) {
        sizeDirty = true;
        return;
      }
      // změna velikosti canvas vymaže – překreslíme hned, ať neprobliká prázdný snímek
      if (applySize()) render(0, !raf);
    });
    resizeObserver.observe(container);
    resizeObserver.observe(document.body); // posun rozvržení nad místem mění jeho polohu
    cleanups.push(() => resizeObserver.disconnect());

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        intersecting = entries[entries.length - 1].isIntersecting;
        measure();
        if (intersecting && sizeDirty && !disposed && !contextLost) {
          sizeDirty = false;
          if (applySize()) render(0, true);
        }
        sync();
      },
      { rootMargin: '80px 0px' },
    );
    intersectionObserver.observe(container);
    cleanups.push(() => intersectionObserver.disconnect());

    const onWindowResize = (): void => {
      if (!disposed) measure();
    };
    addEventListener('resize', onWindowResize, { passive: true });
    cleanups.push(() => removeEventListener('resize', onWindowResize));

    const onVisibility = (): void => sync();
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

    const onReduced = (): void => {
      reduced = reducedQuery.matches;
      if (reduced && !disposed && !contextLost) render(0, true);
      sync();
    };
    reducedQuery.addEventListener('change', onReduced);
    cleanups.push(() => reducedQuery.removeEventListener('change', onReduced));

    const onContextLost = (): void => {
      if (disposed) return;
      contextLost = true;
      sync();
      setState(container, 'unsupported');
      console.info('[3d] Kontext WebGL byl ztracen, zůstává statický obsah.');
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    cleanups.push(() => canvas.removeEventListener('webglcontextlost', onContextLost));

    sync();

    let handleDisposed = false;
    return {
      dispose() {
        if (handleDisposed) return;
        handleDisposed = true;
        teardown();
        container.removeAttribute(STATE_ATTR);
        container.removeAttribute('data-slot-quality');
        if (stats) stats.data.running = false;
      },
    };
  } catch (err) {
    teardown();
    throw err;
  }
}
