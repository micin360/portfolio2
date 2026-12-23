/**
 * Plynulý (setrvačný) posun kolečkem myši – Lenis (MIT).
 *
 * Jen pro jemný ukazatel s hoverem (myš, touchpad) a bez prefers-reduced-motion.
 * Dotyk zůstává nativní (Lenis ho bez `syncTouch` nepřebírá), stejně jako
 * klávesnice, posuvník a čtečky obrazovky: Lenis jen sleduje nativní posun.
 * Kotvy na stejné stránce dojedou plynule a fokus se přesune na cíl
 * (jako u nativní kotvy). Menu (<dialog data-lenis-prevent>) se posouvá samo.
 */
const fine = matchMedia('(hover: hover) and (pointer: fine)');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

async function start() {
  if (!fine.matches || reduce.matches) return;
  const { default: Lenis } = await import('lenis');
  const lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, smoothWheel: true, syncTouch: false });
  (window as unknown as { __lenis?: unknown }).__lenis = lenis;

  const raf = (t: number) => {
    lenis.raf(t);
    requestAnimationFrame(raf);
  };
  requestAnimationFrame(raf);

  // otevřené menu: stránka pod ním stojí
  const menu = document.querySelector('dialog#menu');
  if (menu) {
    new MutationObserver(() => (menu.hasAttribute('open') ? lenis.stop() : lenis.start())).observe(menu, {
      attributes: true,
      attributeFilter: ['open'],
    });
  }

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.('a[href*="#"]') as HTMLAnchorElement | null;
    if (!a || a.target || a.origin !== location.origin || a.pathname !== location.pathname) return;
    const id = decodeURIComponent(a.hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    const offset = -(parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
    history.pushState(history.state, '', a.hash);
    // fokus hned (bez posunu), jako u nativní kotvy; posun dojede plynule
    if (!target.matches('a, button, input, [tabindex]')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    lenis.scrollTo(target, {
      offset: id === 'main' || id === 'uvod' ? 0 : offset,
      duration: 1.2,
      // i když je posun právě zastavený (zavírané menu)
      force: true,
    });
  });
}

if (document.readyState === 'complete') start();
else addEventListener('load', () => start(), { once: true });

export {};
