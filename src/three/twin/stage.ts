/**
 * Živý dvojník: vykreslí model přes statický render a řídí ho podle návštěvníka.
 *
 * Přechod: první snímek má hlavu ve stejné poloze, velikosti a natočení jako render
 * (TWIN_RENDER.frame). Canvas přes něj naběhne, render pod ním zmizí a teprve pak se hlava
 * otočí na návštěvníka a záběr plynule odjede na hlavu s rameny (TWIN_LIVE).
 *
 * Stejná pravidla jako src/scripts/gaze.ts (docs/animace.md): doby z tokenů, při posunu se nečte
 * rozvržení, smyčka běží jen ve viewportu, na viditelné kartě a dokud se něco mění. Do 5 s od
 * posledního pohybu návštěvníka je klid (WCAG 2.2.2). Omezený pohyb, ztráta WebGL nebo chyba
 * = zpět statický render.
 */
import { AgXToneMapping, Group, PerspectiveCamera, SRGBColorSpace, Scene, Vector3, WebGLRenderer } from 'three';
import { TWIN_LIVE, TWIN_RENDER, type TwinFrame } from '../../lib/twin';
import { clamp, detectQuality, disposeObject, smoothstep } from '../kit';
import type { LoadedModel } from '../types';
import { Mind, type Aim, type Mood, type Pose } from './behavior';
import { applyLook, createTwinEnvironment, createTwinLights } from './look';
import { Rig } from './rig';

/** Portrétní ohnisko: svislý úhel čtverce se záběrem. */
const FOV = 18;
/** Ramena jsou natočená do strany světla, hlava se od nich otáčí k návštěvníkovi. */
const BODY_YAW = 0.26;
/** Canvas je širší než čtverec renderu (stejně v CSS, Twin.astro), aby se vešla ramena. */
export const VIEW_ASPECT = 1.4;

const IDLE_MS = 1800;
const TOUCH_HOLD_MS = 900;
/** Tak dlouho po posledním pohybu návštěvníka smí začít mrknutí (+ jeho doba < 5 s). */
const ACTIVE_MS = 4400;
/** Telefon: kolem středu obrazovky se dívá přímo na návštěvníka. */
const DEAD_ZONE = 0.2;
/** Od téhle vzdálenosti (px) k výzvě se zvedá obočí; na ní samotné úsměv. */
const NEAR_PX = 170;
const CTA = '.site-header a[href^="mailto:"], [data-twin-smile]';

export interface TwinDebug {
  pose: Pose;
  blinks: number;
  frames: number;
  running: boolean;
  phase: 'poster' | 'live';
  missing: string[];
  triangles: number;
  /** oči a temeno v podílech čtverce s renderem (kontrola návaznosti) */
  eye: { x: number; y: number };
  eyeToTop: number;
}
export interface TwinHandle {
  debug(): TwinDebug;
  /** Zkušební stránka: výraz a mrknutí na povel. */
  preview(mood: Partial<Mood> | null): void;
  blink(): void;
  /** Zkušební stránka: podrží hlavu v poloze daného záběru (null = pustit). */
  hold(frame: TwinFrame | null): void;
  /** Snímek klidové polohy (čtverec, průhledné pozadí) – nový statický render. */
  snapshot(size: number): Promise<Blob | null>;
  dispose(): void;
}

/** Doba z CSS proměnné v ms (Chrome ji může vrátit jako „0.15s“ i „150ms“). */
function duration(name: string, fallback: number) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return fallback;
  return /[^m]s$/.test(v) ? n * 1000 : n;
}

/**
 * @param view čtverec s renderem ([data-twin-view]); canvas se vloží do něj
 * @param load model (web: twin.glb, zkušební stránka: náhradní hlava)
 */
export async function mountTwin(
  view: HTMLElement,
  load: () => Promise<LoadedModel>,
  options: { software: boolean; onLost?: () => void },
): Promise<TwinHandle | null> {
  const quality = detectQuality(options.software);
  const shadows = quality.tier === 'high';
  const model = await load();
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('data-probe-skip', '');
  canvas.className = 'twin-canvas';

  const renderer = new WebGLRenderer({ canvas, antialias: !quality.software, alpha: true, stencil: false });
  const cleanups: (() => void)[] = [];
  const scene = new Scene();
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cleanups.forEach((fn) => fn());
    disposeObject(scene);
    scene.environment = null;
    renderer.dispose();
    renderer.forceContextLoss();
    canvas.remove();
  };

  try {
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setClearColor(0x000000, 0);
    renderer.shadowMap.enabled = shadows;

    // měřítko a poloha modelu nehrají roli, záběr se odvodí od očí a temene
    const rig = new Rig(model.scene);
    applyLook(model.scene, shadows);
    const body = new Group();
    body.rotation.y = BODY_YAW;
    body.add(model.scene);
    scene.add(body);
    const height = rig.box.max.y - rig.box.min.y;
    const pivot = rig.box.getCenter(new Vector3()).applyAxisAngle(new Vector3(0, 1, 0), BODY_YAW);
    const lights = createTwinLights(height, shadows);
    lights.position.copy(pivot);
    // cíl směrových světel je počátek: posunout celou skupinu i s cíli
    for (const l of [...lights.children]) if ('target' in l) lights.add(l.target as Group);
    scene.add(lights);
    const environment = createTwinEnvironment(renderer);
    cleanups.push(() => environment.dispose());
    scene.environment = environment.texture;

    const camera = new PerspectiveCamera(FOV, VIEW_ASPECT, 0.01, 100);
    const from = new Vector3();
    const to = new Vector3();
    const eye = new Vector3();
    /** Kamera, ve které jsou oči a temeno tam, kde říká záběr (oči v dané poloze modelu). */
    const cameraFor = (frame: TwinFrame, out: Vector3) => {
      rig.eyeMid(eye);
      const unit = rig.eyeToTop / frame.eyeToTop; // strana čtverce v jednotkách modelu
      const distance = unit / 2 / Math.tan((FOV * Math.PI) / 360);
      return out.set(eye.x - (frame.eyeX - 0.5) * unit, eye.y - (0.5 - frame.eyeY) * unit, eye.z + distance);
    };

    const mind = new Mind({
      eye: duration('--motion-state', 150),
      head: duration('--motion-enter-lg', 700),
      face: duration('--motion-enter', 500),
      blink: duration('--motion-small', 300),
    });
    const pullMs = duration('--motion-hero', 900);
    const fadeMs = duration('--motion-enter-lg', 700) + duration('--motion-small', 300);

    // klidový záběr spočítat jednou, pak nastavit hlavu jako na renderu
    rig.apply(mind.pose, BODY_YAW);
    cameraFor(TWIN_LIVE, to);
    const poster = TWIN_RENDER.frame;
    Object.assign(mind.pose, { headYaw: poster.yaw, headPitch: poster.pitch, headRoll: -poster.roll });
    rig.apply(mind.pose, BODY_YAW);
    cameraFor(poster, from);
    camera.position.copy(from);
    const extent = height * 8;
    camera.near = extent / 1000;
    camera.far = Math.max(from.z, to.z) + extent;
    camera.updateProjectionMatrix();

    /* ---------- velikost ---------- */
    let size = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
    const applySize = () => {
      const s = view.offsetHeight;
      if (s < 2 || s === size) return false;
      size = s;
      renderer.setPixelRatio(dpr);
      renderer.setSize(Math.round(s * VIEW_ASPECT), s, false);
      return true;
    };

    /* ---------- stav ---------- */
    let phase: TwinDebug['phase'] = 'poster';
    let liveSince = 0;
    let visible = false;
    let raf = 0;
    let timer = 0;
    let prev = 0;
    let frames = 0;
    let touch = !matchMedia('(hover: hover)').matches;
    let pointer: { x: number; y: number } | null = null;
    let released = 0;
    let lastInput = -Infinity;
    let focused = false;
    let forced: Partial<Mood> | null = null;
    let holding = false;
    // střed očí v dokumentu a velikost okna; výzvy ke kontaktu (pevné v okně, nebo na stránce)
    let spot = { x: 0, y: 0 };
    let vw = 1;
    let vh = 1;
    let calls: { fixed: boolean; x: number; y: number; w: number; h: number }[] = [];

    const measure = () => {
      if (disposed) return;
      vw = document.documentElement.clientWidth || 1;
      vh = window.innerHeight || 1;
      const r = view.getBoundingClientRect();
      spot = { x: r.left + r.width * TWIN_LIVE.eyeX, y: r.top + window.scrollY + r.height * TWIN_LIVE.eyeY };
      calls = [...document.querySelectorAll<HTMLElement>(CTA)]
        .filter((e) => e.getClientRects().length)
        .map((e) => {
          const b = e.getBoundingClientRect();
          const fixed = !!e.closest('.site-header');
          return { fixed, x: b.left, y: b.top + (fixed ? 0 : window.scrollY), w: b.width, h: b.height };
        });
      if (applySize()) draw(); // změna velikosti canvas vymaže – hned překreslit
      wake();
    };

    const held = (now: number) => pointer && (touch ? !released || now - released < TOUCH_HOLD_MS : now - lastInput < IDLE_MS);

    const aim = (now: number): Aim => {
      const y = spot.y - window.scrollY;
      if (pointer && held(now)) return { x: clamp((pointer.x - spot.x) / (vw / 2), -1, 1), y: clamp((pointer.y - y) / (vh / 2), -1, 1) };
      if (!touch) return { x: 0, y: 0 };
      // telefon bez dotyku: jak úvod odjíždí nahoru, dívá se dolů na obsah
      const p = clamp((spot.y - y) / (vh * 0.6), 0, 1);
      return { x: 0, y: Math.max(0, p - DEAD_ZONE) / (1 - DEAD_ZONE) };
    };

    const mood = (now: number): Mood => {
      let smile = focused ? 1 : 0;
      let brow = 0;
      // kurzor, který na výzvě zůstal stát, drží úsměv dál (nic se přitom nehýbe)
      if (pointer && (!touch || held(now))) {
        for (const c of calls) {
          const top = c.fixed ? c.y : c.y - window.scrollY;
          const d = Math.hypot(Math.max(c.x - pointer.x, 0, pointer.x - c.x - c.w), Math.max(top - pointer.y, 0, pointer.y - top - c.h));
          if (d === 0) smile = 1;
          brow = Math.max(brow, 1 - smoothstep(0, NEAR_PX, d));
        }
      }
      return { smile: forced?.smile ?? smile, brow: forced?.brow ?? brow * (1 - smile * 0.6) };
    };

    const draw = () => {
      rig.apply(mind.pose, BODY_YAW);
      renderer.render(scene, camera);
      frames++;
    };

    const tick = (now: number) => {
      raf = 0;
      if (!visible || disposed) return;
      if (quality.frameInterval && prev && now - prev < quality.frameInterval - 2) {
        raf = requestAnimationFrame(tick);
        return;
      }
      // po pauze (smyčka stála) nepočítat celou mezeru jako jeden krok
      const dt = prev ? clamp(now - prev, 0, 50) : 16;
      prev = now;
      const recent = now - Math.max(lastInput, liveSince) < ACTIVE_MS;
      let moving = mind.step(now, dt, aim(now), mood(now), recent);
      const t = clamp((now - liveSince) / pullMs, 0, 1);
      camera.position.lerpVectors(from, to, smoothstep(0, 1, t));
      if (t < 1) moving = true;
      draw();
      if (moving) {
        raf = requestAnimationFrame(tick);
        return;
      }
      // klid: smyčka stojí, probudí ji návštěvník nebo nejbližší plánovaná změna
      prev = 0;
      const next: number[] = [];
      if (pointer && !touch && now - lastInput < IDLE_MS) next.push(lastInput + IDLE_MS);
      if (pointer && touch && released && now - released < TOUCH_HOLD_MS) next.push(released + TOUCH_HOLD_MS);
      if (recent && mind.nextBlink < Math.max(lastInput, liveSince) + ACTIVE_MS) next.push(mind.nextBlink);
      clearTimeout(timer);
      if (next.length) timer = window.setTimeout(wake, Math.max(0, Math.min(...next) - now) + 16);
    };

    function wake() {
      if (phase !== 'live' || !visible || disposed || raf || holding) return;
      clearTimeout(timer);
      raf = requestAnimationFrame(tick);
    }
    const sleep = () => {
      clearTimeout(timer);
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      prev = 0;
    };

    /* ---------- vstup návštěvníka: jen uložit souřadnice, nic nečíst z rozvržení ---------- */
    const input = () => {
      lastInput = performance.now();
      wake();
    };
    const on = <T extends Event>(target: EventTarget, type: string, fn: (e: T) => void) => {
      target.addEventListener(type, fn as EventListener, { passive: true });
      cleanups.push(() => target.removeEventListener(type, fn as EventListener));
    };
    on<PointerEvent>(window, 'pointermove', (e) => {
      if (e.pointerType === 'touch') return; // dotyk řeší touch události (fungují i během posunu)
      touch = false;
      pointer = { x: e.clientX, y: e.clientY };
      input();
    });
    on(document.documentElement, 'mouseleave', () => {
      if (!touch) pointer = null;
      wake();
    });
    const finger = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      touch = true;
      released = 0;
      pointer = { x: t.clientX, y: t.clientY };
      input();
    };
    on(window, 'touchstart', finger);
    on(window, 'touchmove', finger);
    const lift = () => {
      released = performance.now();
      input();
    };
    on(window, 'touchend', lift);
    on(window, 'touchcancel', lift);
    on(window, 'scroll', input);
    on(window, 'resize', measure);
    // klávesnice: fokus na výzvě = úsměv
    on<FocusEvent>(document, 'focusin', (e) => {
      const target = e.target as HTMLElement;
      const hit = target.matches(CTA) && target.matches(':focus-visible');
      if (hit !== focused) {
        focused = hit;
        input();
      }
    });
    on(document, 'focusout', () => {
      if (!focused) return;
      focused = false;
      input();
    });

    let inside = false;
    const see = () => {
      visible = inside && document.visibilityState === 'visible';
      if (visible) wake();
      else sleep();
    };
    on(document, 'visibilitychange', see);
    const io = new IntersectionObserver((entries) => {
      inside = entries[entries.length - 1].isIntersecting;
      see();
    });
    const ro = new ResizeObserver(measure);
    cleanups.push(sleep, () => io.disconnect(), () => ro.disconnect());

    canvas.addEventListener('webglcontextlost', () => {
      if (disposed) return;
      options.onLost?.();
      dispose();
    });

    /* ---------- první snímek ---------- */
    applySize();
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
    if (disposed) return null;
    draw();
    view.append(canvas);
    io.observe(view);
    ro.observe(document.body);
    ro.observe(view);
    // až render pod canvasem zmizí, rozhýbat
    const start = window.setTimeout(() => {
      phase = 'live';
      liveSince = performance.now();
      mind.nextBlink = liveSince + pullMs;
      wake();
    }, fadeMs);
    cleanups.push(() => clearTimeout(start));

    const project = (v: Vector3) => {
      camera.updateMatrixWorld();
      v.project(camera);
      return { x: 0.5 + (v.x / 2) * VIEW_ASPECT, y: 0.5 - v.y / 2 };
    };

    return {
      debug: () => {
        const e = rig.eyeMid(new Vector3());
        const top = project(e.clone().setY(e.y + rig.eyeToTop));
        const at = project(e);
        return {
          pose: { ...mind.pose },
          blinks: mind.blinks,
          frames,
          running: raf !== 0,
          phase,
          missing: [...rig.missing],
          triangles: renderer.info.render.triangles,
          eye: at,
          eyeToTop: at.y - top.y,
        };
      },
      preview(next) {
        forced = next;
        input();
      },
      blink() {
        mind.nextBlink = 0;
        input();
      },
      hold(frame) {
        holding = !!frame;
        if (!frame) return wake();
        sleep();
        (Object.keys(mind.pose) as (keyof Pose)[]).forEach((k) => (mind.pose[k] = 0));
        Object.assign(mind.pose, { headYaw: frame.yaw, headPitch: frame.pitch, headRoll: -frame.roll });
        rig.apply(mind.pose, BODY_YAW);
        cameraFor(frame, camera.position);
        draw();
      },
      async snapshot(px) {
        const live = { ...mind.pose };
        const at = camera.position.clone();
        (Object.keys(mind.pose) as (keyof Pose)[]).forEach((k) => (mind.pose[k] = 0));
        camera.position.copy(to);
        camera.aspect = 1;
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(1);
        renderer.setSize(px, px, false);
        draw();
        // toBlob čte canvas hned (před dalším snímkem), kódování běží potom
        const blob = new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
        Object.assign(mind.pose, live);
        camera.position.copy(at);
        camera.aspect = VIEW_ASPECT;
        camera.updateProjectionMatrix();
        size = 0;
        applySize();
        draw();
        return blob;
      },
      dispose,
    };
  } catch (err) {
    dispose();
    throw err;
  }
}
