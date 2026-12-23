/**
 * Engine jednoho místa: renderer, studio, smyčka, vstup, viditelnost, adaptivní kvalita a úklid.
 * Načítá se líně z index.ts, takže three.js nikdy není v úvodním JS stránky.
 */
import {
  AgXToneMapping,
  Color,
  DirectionalLight,
  SRGBColorSpace,
  Scene,
  Texture,
  WebGLRenderer,
  type Camera,
  type Fog,
  type Material,
  type Mesh,
  type Object3D,
} from 'three';
import { createStudioEnvironment, type StudioOptions } from './environment';
import { PALETTE, clamp, createRadialTexture, damp, detectQuality, disposeObject, type Quality } from './kit';
import type { MountOptions, SlotHandle, SlotName, SlotState } from './index';
import type { FrameState, LoadedModel, SlotKit, SlotScene } from './types';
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

const yieldToMain = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** Zkompiluje shadery scény po jednotlivých materiálech s pauzou pro hlavní vlákno mezi nimi. */
async function compileGradually(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  cancelled: () => boolean,
): Promise<void> {
  const seen = new Set<Material>();
  const objects: Object3D[] = [];
  scene.traverseVisible((obj) => {
    const mat = (obj as Mesh).material as Material | Material[] | undefined;
    if (!mat) return;
    const list = Array.isArray(mat) ? mat : [mat];
    if (list.every((m) => seen.has(m))) return;
    list.forEach((m) => seen.add(m));
    objects.push(obj);
  });
  for (const obj of objects) {
    await yieldToMain();
    if (cancelled()) return;
    try {
      renderer.compile(obj, camera, scene);
    } catch {
      /* zkompiluje se při prvním snímku */
    }
  }
  await yieldToMain();
}

/**
 * Softwarové WebGL: vypne nákladné vrstvy materiálů (clearcoat, sheen, iridescence, disperze),
 * shader je pak výrazně menší a rychleji se kompiluje i kreslí.
 */
function simplifyForSoftware(scene: Scene): void {
  scene.traverse((obj) => {
    const mat = (obj as Mesh).material as Material | Material[] | undefined;
    const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of list) {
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

  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas,
      antialias: !quality.software,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
  } catch (err) {
    console.info('[3d] WebGL nejde vytvořit, zůstává statický obsah.', err);
    return null;
  }

  // --- stav, který uvolní dispose ---
  let disposed = false;
  let slot: SlotScene | null = null;
  let envTarget: { texture: Texture; dispose(): void } | null = null;
  const radial = createRadialTexture();
  const scene = new Scene();
  const cleanups: (() => void)[] = [];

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

  try {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = EXPOSURE[slotName];
    const background = resolveBackground(container);
    renderer.setClearColor(background, 1);

    envTarget = createStudioEnvironment(renderer, STUDIO[slotName]);
    scene.environment = envTarget.texture;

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
      if (disposed || cancelled()) {
        if (model) disposeObject(model.scene);
        teardown();
        return null;
      }
    }

    try {
      slot = buildScene(slotName, kit, model);
    } catch (err) {
      if (!model) throw err;
      console.warn(`[3d] Model ${options.modelUrl} nejde použít, zobrazuji zástupný objekt.`, err);
      disposeObject(model.scene);
      model = null;
      slot = buildScene(slotName, kit, null);
    }
    const usingModel = model !== null;
    if (model) {
      const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      model.scene.traverse((obj) => {
        const mat = (obj as Mesh).material as Material | Material[] | undefined;
        const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const m of list)
          for (const v of Object.values(m)) if (v instanceof Texture) v.anisotropy = maxAniso;
      });
    }
    scene.add(slot.root);
    const fog = (slot as SlotScene & { fog?: Fog }).fog;
    if (fog) {
      fog.color.copy(background);
      scene.fog = fog;
    }
    const activeSlot = slot;
    const camera = activeSlot.camera;

    // --- velikost a poměr pixelů ---
    const deviceDpr = window.devicePixelRatio || 1;
    const maxDpr = Math.min(deviceDpr, quality.maxDpr);
    const minDpr = Math.min(maxDpr, quality.minDpr);
    let dpr = maxDpr;
    let width = 0;
    let height = 0;
    const applySize = (): boolean => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w < 2 || h < 2) return false;
      const changed = w !== width || h !== height;
      width = w;
      height = h;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      if (changed) activeSlot.resize(w, h);
      return true;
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
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const rh = rect.height || 1;
      const progress = clamp((vh - rect.top) / (vh + rh), 0, 1);

      if (!settle && dt > 0) {
        if (prevTop !== null) {
          const v = -(rect.top - prevTop) / rh / dt;
          scrollVelocity = damp(scrollVelocity, clamp(v, -6, 6), 10, dt);
        }
        prevTop = rect.top;

        const active = tracker.mouse || tracker.touch;
        if (active) {
          const x = clamp(((tracker.clientX - rect.left) / (rect.width || 1)) * 2 - 1, -2, 2);
          const y = clamp(-(((tracker.clientY - rect.top) / rh) * 2 - 1), -2, 2);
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
    let raf = 0;
    let last = 0;
    let ema = 16.7;
    let sampled = 0;
    let goodWindows = 0;
    let raises = 0;

    const adapt = (ms: number): void => {
      ema = ema * 0.9 + Math.min(ms, 100) * 0.1;
      if (++sampled < 45) return;
      sampled = 0;
      if (ema > 25 && dpr > minDpr && !quality.software) {
        dpr = Math.max(minDpr, dpr - 0.25);
        applySize();
        goodWindows = 0;
      } else if (ema < 14.5 && dpr < maxDpr && raises < 2 && !quality.software) {
        if (++goodWindows >= 4) {
          dpr = Math.min(maxDpr, dpr + 0.25);
          applySize();
          raises++;
          goodWindows = 0;
        }
      } else goodWindows = 0;
    };

    let lastTop = Number.NaN;
    let lastScroll = -Infinity;
    const tick = (now: number): void => {
      raf = 0;
      if (!shouldRun()) return;
      raf = requestAnimationFrame(tick);
      let interval = quality.frameInterval;
      if (quality.software) {
        // Softwarové WebGL (bez GPU) kreslí procesorem: kreslíme jen když se něco děje –
        // při pohybu kurzoru/prstu 30 snímků za sekundu, při posunu stránky 8, v klidu nic.
        const top = container.getBoundingClientRect().top;
        if (top !== lastTop) {
          lastTop = top;
          lastScroll = now;
        }
        if (now - tracker.lastInput < 1500) interval = quality.frameInterval;
        else if (now - lastScroll < 1500) interval = 1000 / 8;
        else {
          last = now;
          return;
        }
      }
      if (interval && now - last < interval - 2) return; // strop snímků
      const ms = now - last;
      last = now;
      const dt = clamp(ms / 1000, 0, 1 / 20);
      time += dt;
      adapt(ms); // případná změna rozlišení ještě před vykreslením, ať nebliká prázdný snímek
      render(dt, false);
    };
    const shouldRun = (): boolean =>
      !disposed && !contextLost && !reduced && intersecting && document.visibilityState === 'visible';
    const sync = (): void => {
      if (shouldRun()) {
        if (!raf) {
          last = performance.now();
          ema = 16.7;
          sampled = 0;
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

    // --- předkompilace shaderů mimo hlavní vlákno, kde to jde ---
    applySize();
    if (width === 0) activeSlot.resize(300, 150);
    if (quality.software && !usingModel) simplifyForSoftware(scene);
    if (renderer.extensions.has('KHR_parallel_shader_compile')) {
      try {
        await renderer.compileAsync(scene, camera);
      } catch {
        /* není podstatné – zkompiluje se při prvním snímku */
      }
    } else {
      // Bez rozšíření je kompilace synchronní (a compileAsync by jen varoval v konzoli).
      // Kompilujeme po jednom materiálu a mezi nimi pustíme hlavní vlákno ke slovu,
      // aby stránka nezamrzla na celé sekundy (softwarové WebGL, starší prohlížeče).
      await compileGradually(renderer, scene, camera, () => disposed || cancelled());
    }
    if (disposed || cancelled()) {
      teardown();
      return null;
    }

    // --- první snímek a vložení canvasu v jednom kroku: žádný prázdný snímek ---
    container.querySelectorAll('canvas[data-slot-canvas]').forEach((c) => c.remove());
    container.appendChild(canvas);
    applySize();
    render(0, true);
    setState(container, usingModel ? 'model' : 'placeholder');

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || contextLost) return;
      // změna velikosti canvas vymaže – překreslíme hned, ať neprobliká prázdný snímek
      if (applySize()) render(0, !raf);
    });
    resizeObserver.observe(container);
    cleanups.push(() => resizeObserver.disconnect());

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        intersecting = entries[entries.length - 1].isIntersecting;
        sync();
      },
      { rootMargin: '80px 0px' },
    );
    intersectionObserver.observe(container);
    cleanups.push(() => intersectionObserver.disconnect());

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
      },
    };
  } catch (err) {
    teardown();
    throw err;
  }
}
