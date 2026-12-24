/**
 * Krokování po pracích kolečkem myši nebo touchpadem: jeden pohyb = dojezd přesně na další práci.
 * Jen pro myš, uvnitř Lenisu (smooth-scroll.ts); prst má nativní scroll-snap (HomePage.astro).
 *
 * Proč ne nativní scroll-snap ani hotový `lenis/snap`: nativní přichytávání vrátí krátký pohyb kolečka
 * zpátky a s Lenisem by se přetahovalo. `lenis/snap` čeká, až se kolečko uklidní, a setrvačnost
 * touchpadu ho pustí o několik prací dál. Tady rozhoduje hned první pohyb a dojezd setrvačnosti se zahodí.
 *
 * Mimo práce se posouvá volně: před první a za poslední prací se krok ujme, až když je práce blízko
 * a posun míří k ní. Klávesnice, posuvník, kotvy a hledání jdou nativně, odkudkoli mezi pracemi
 * další pohyb kolečkem dojede na nejbližší práci v daném směru.
 */
import type Lenis from 'lenis';

/** Jak dlouho jede stránka na další práci (s). */
const MOVE_S = 0.6;
const EASE = (t: number) => 1 - (1 - t) ** 4;
/** Z jaké vzdálenosti (podíl výšky okna) se posun mimo práce přichytí na krajní práci. */
const CATCH = 0.4;
/** Pauza mezi událostmi kolečka, po které jde o nový pohyb (ms). */
const PAUSE_MS = 140;
/** Jak dlouho po dojezdu se zahodí všechno, co slábne nebo jen kolísá (ms); mezi pracemi i potom, dokud síla neroste. */
const INERTIA_MS = 900;
/** Menší pohyb (px) ještě není krok, jen chvění prstu na touchpadu. */
const MIN_PX = 8;

type Wheel = { deltaX: number; deltaY: number; event: Event };

/** Vrátí rozhodnutí pro volbu `virtualScroll` v Lenisu: false = událost patří krokování. */
export function createWorkSnap(getLenis: () => Lenis) {
  let stops: number[] = [];
  const measure = () => {
    const tops = [...document.querySelectorAll('.work')].map((el) => Math.round(el.getBoundingClientRect().top + window.scrollY));
    stops = [...new Set(tops)].sort((a, b) => a - b);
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

  /** Kam posun patří: poloha další práce, nebo null = volný posun. */
  const target = (delta: number) => {
    const lenis = getLenis();
    const y = lenis.scroll;
    const [first, last] = [stops[0], stops[stops.length - 1]];
    const near = window.innerHeight * CATCH;
    const planned = lenis.targetScroll + delta;
    if (delta > 0) {
      if (y < first - 1) return planned > first - near ? first : null;
      return stops.find((s) => s > y + 1) ?? null;
    }
    if (y > last + 1) return planned < last + near ? last : null;
    return stops.filter((s) => s < y - 1).pop() ?? null;
  };

  return ({ deltaX, deltaY, event }: Wheel) => {
    if (!stops.length || event.type !== 'wheel' || (event as WheelEvent).ctrlKey || Math.abs(deltaY) <= Math.abs(deltaX)) return true;
    // čas události, ne zpracování: zdržení stránky se nesmí tvářit jako pauza
    const now = event.timeStamp;
    const size = Math.abs(deltaY);
    const paused = now - lastTime > PAUSE_MS;
    // setrvačnost slábne; stejně silná nebo silnější událost je další zub kolečka nebo nový pohyb
    const y = getLenis().scroll;
    const outside = y < stops[0] - 1 || y > stops[stops.length - 1] + 1;
    const to = target(deltaY);
    const late = now - arrived > INERTIA_MS && (outside || to === null || size > lastSize);
    const fresh = paused || late || (size >= 80 && size >= lastSize) || size > Math.max(40, lastSize * 1.3);
    if (paused || Math.sign(deltaY) !== Math.sign(sum)) sum = 0;
    lastTime = now;
    lastSize = size;

    const swallow = () => {
      if (event.cancelable) event.preventDefault();
      return false;
    };
    if (now < moving) return swallow();
    // volný posun; po dojezdu na krajní práci ho setrvačnost ještě nespustí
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
