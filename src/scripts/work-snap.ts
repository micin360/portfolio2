/**
 * Krokování po obrazovkách úvodní stránky kolečkem myši nebo touchpadem: jeden pohyb = dojezd přesně
 * na další obrazovku ([data-stop]), úplně dole na patičku. Jen pro myš, uvnitř Lenisu (smooth-scroll.ts);
 * prst má nativní scroll-snap (HomePage.astro).
 *
 * Proč ne nativní scroll-snap ani hotový `lenis/snap`: nativní přichytávání vrátí krátký pohyb kolečka
 * zpátky a s Lenisem by se přetahovalo. `lenis/snap` čeká, až se kolečko uklidní, a setrvačnost
 * touchpadu ho pustí o několik obrazovek dál. Tady rozhoduje hned první pohyb a dojezd setrvačnosti se zahodí.
 *
 * Co se na nízkou obrazovku nevejde, je vyšší než okno: uvnitř se čte volně, zastaví se na jeho konci
 * a až další pohyb jede dál. Klávesnice, posuvník, kotvy a hledání jdou nativně, odkudkoli mezi
 * obrazovkami další pohyb kolečkem dojede na nejbližší v daném směru.
 */
import type Lenis from 'lenis';

/** Jak dlouho jede stránka na další obrazovku (s). */
const MOVE_S = 0.6;
const EASE = (t: number) => 1 - (1 - t) ** 4;
/** Pauza mezi událostmi kolečka, po které jde o nový pohyb (ms). */
const PAUSE_MS = 140;
/** Jak dlouho po dojezdu se zahodí všechno, co slábne nebo jen kolísá (ms); mezi obrazovkami i potom, dokud síla neroste. */
const INERTIA_MS = 900;
/** Menší pohyb (px) ještě není krok, jen chvění prstu na touchpadu. */
const MIN_PX = 8;

/** Obrazovka: začátek a poloha, ve které je vidět její konec (u nízkých oken níž než začátek). */
type Stop = { top: number; end: number };
type Wheel = { deltaX: number; deltaY: number; event: Event };

/** Vrátí rozhodnutí pro volbu `virtualScroll` v Lenisu: false = událost patří krokování. */
export function createWorkSnap(getLenis: () => Lenis) {
  let stops: Stop[] = [];
  const measure = () => {
    const vh = window.innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const found = new Map<number, Stop>();
    for (const el of document.querySelectorAll('[data-stop]')) {
      const box = el.getBoundingClientRect();
      const y = box.top + window.scrollY;
      // úvod začíná až pod lištou, stránka ale nahoře
      const top = Math.min(max, y < vh / 2 ? 0 : Math.round(y));
      const end = Math.min(max, Math.round(box.bottom + window.scrollY - vh));
      const same = found.get(top)?.end ?? top;
      found.set(top, { top, end: end - top < 8 ? same : Math.max(same, end) });
    }
    if (found.size && !found.has(max)) found.set(max, { top: max, end: max });
    stops = [...found.values()].sort((a, b) => a.top - b.top);
  };
  measure();
  if (stops.length) {
    new ResizeObserver(measure).observe(document.body);
    addEventListener('resize', measure, { passive: true });
  }

  let moving = 0; // do kdy nejpozději trvá krok
  let arrived = -Infinity;
  let lastTime = -Infinity;
  let lastSize = 0;
  let sum = 0;

  /** Kam posun patří: poloha zastávky, nebo null = volně (uvnitř vyšší obrazovky, na kraji stránky). */
  const target = (delta: number) => {
    const lenis = getLenis();
    const y = lenis.scroll;
    const planned = lenis.targetScroll + delta;
    const i = stops.findLastIndex((s) => s.top <= y + 1);
    const at = stops[i];
    if (delta > 0) {
      if (at && y < at.end - 1) return planned < at.end ? null : at.end;
      return stops[i + 1]?.top ?? null;
    }
    if (!at) return null;
    if (y > at.end + 1) return at.end;
    if (y > at.top + 1) return planned > at.top ? null : at.top;
    return stops[i - 1]?.end ?? null;
  };

  return ({ deltaX, deltaY, event }: Wheel) => {
    if (!stops.length || event.type !== 'wheel' || (event as WheelEvent).ctrlKey || Math.abs(deltaY) <= Math.abs(deltaX)) return true;
    // čas události, ne zpracování: zdržení stránky se nesmí tvářit jako pauza
    const now = event.timeStamp;
    const size = Math.abs(deltaY);
    const paused = now - lastTime > PAUSE_MS;
    // setrvačnost slábne; stejně silná nebo silnější událost je další zub kolečka nebo nový pohyb
    const to = target(deltaY);
    const late = now - arrived > INERTIA_MS && (to === null || size > lastSize);
    const fresh = paused || late || (size >= 80 && size >= lastSize) || size > Math.max(40, lastSize * 1.3);
    if (paused || Math.sign(deltaY) !== Math.sign(sum)) sum = 0;
    lastTime = now;
    lastSize = size;

    const swallow = () => {
      if (event.cancelable) event.preventDefault();
      return false;
    };
    if (now < moving) return swallow();
    // volný posun; po dojezdu na zastávku ho setrvačnost ještě nespustí
    if (to === null) return fresh ? true : swallow();
    if (fresh) sum += deltaY;
    if (!fresh || Math.abs(sum) < MIN_PX) return swallow();
    sum = 0;
    moving = now + MOVE_S * 1000 + 200;
    const done = () => {
      moving = 0;
      arrived = performance.now();
    };
    // kdyby krok přerušil nativní posun (klávesa, posuvník), čekání skončí samo
    arrived = moving;
    getLenis().scrollTo(to, { duration: MOVE_S, easing: EASE, onComplete: done });
    return swallow();
  };
}
