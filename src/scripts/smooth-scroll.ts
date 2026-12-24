/**
 * Svižný plynulý posun kolečkem myši – Lenis (MIT). Na úvodní stránce navíc krokuje po obrazovkách
 * (work-snap.ts).
 *
 * Jen pro jemný ukazatel s hoverem (myš, touchpad) a bez prefers-reduced-motion.
 * Dotyk zůstává nativní (Lenis ho bez `syncTouch` nepřebírá; přichytávání má v CSS), stejně jako
 * klávesnice, posuvník a čtečky obrazovky: Lenis jen sleduje nativní posun.
 * Kotvy na stejné stránce dojedou plynule a fokus se přesune na cíl
 * (jako u nativní kotvy).
 */
import type Lenis from 'lenis';
import { createWorkSnap } from './work-snap';

/** Dojezd kolečka: část zbývající dráhy za snímek (60 fps). Vyšší = kratší dojezd. */
const LERP = 0.2;
/** Dojezd na kotvu (s). */
const ANCHOR_S = 0.6;

const fine = matchMedia('(hover: hover) and (pointer: fine)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

async function start() {
  if (!fine.matches || reduce.matches) return;
  const { default: LenisClass } = await import('lenis');
  const lenis: Lenis = new LenisClass({
    lerp: LERP,
    wheelMultiplier: 1,
    smoothWheel: true,
    syncTouch: false,
    virtualScroll: createWorkSnap(() => lenis),
  });
  (window as unknown as { __lenis?: unknown }).__lenis = lenis;

  const raf = (t: number) => {
    lenis.raf(t);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.('a[href*="#"]') as HTMLAnchorElement | null;
    if (!a || a.target || a.origin !== location.origin || a.pathname !== location.pathname) return;
    const id = decodeURIComponent(a.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    // číslo, ne prvek: k prvku by Lenis scroll-padding přičetl ještě jednou
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const y = id === 'main' || id === 'uvod' ? 0 : target.getBoundingClientRect().top + window.scrollY - pad - margin;
    history.pushState(history.state, '', a.hash);
    // fokus hned (bez posunu), jako u nativní kotvy; posun dojede plynule
    if (!target.matches('a, button, input, [tabindex]')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    lenis.scrollTo(y, { duration: ANCHOR_S });
  });
}

if (document.readyState === 'complete') start();
else addEventListener('load', () => start(), { once: true });

export {};
