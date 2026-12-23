/**
 * Odhalení obsahu při vstupu do viewportu ([data-reveal], odstavce .words).
 *
 * Skrývá se až po přidání třídy html.motion tady – bez JS nebo než skript
 * doběhne, je všechno vidět. Co je při spuštění už ve viewportu (nebo nad ním),
 * dostane .is-in hned, ve stejném snímku, takže nic neproblikne. Animuje se jen
 * opacity a transform (global.css); rozvržení se nemění.
 *
 * Plynulost:
 * - Spouští IntersectionObserver s malým předstihem (kousek pod spodním okrajem),
 *   žádný posluchač posunu, žádné čtení rozvržení při posunu.
 * - Prvky, které vjedou v jednom snímku, dostanou krátké odstupňování
 *   (--reveal-d, nejvýš 4 kroky po --stagger z tokens.css) – ne desítky animací naráz.
 * Pravidla a tokeny: docs/animace.md.
 * - will-change (.is-near) jen krátce: nastaví se, když se prvek blíží
 *   (o něco dřív než odhalení), a zruší po doběhnutí přechodu.
 * prefers-reduced-motion: nic se neskrývá ani neanimuje.
 */
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

/** Nejvýš tolik kroků odstupňování v jedné dávce (pak už se nečeká déle). */
const MAX_STEPS = 4;
/** Klid po posunu, po kterém se dorovnají přeskočené prvky. */
const SETTLE_MS = 150;

/** Doba z CSS proměnné v ms (Chrome ji může vrátit jako „0.06s“ i „60ms“). */
const toMs = (v: string) => {
  const n = parseFloat(v);
  return /[^m]s\s*$/.test(v) ? n * 1000 : n;
};

function init() {
  const els = [...document.querySelectorAll<HTMLElement>('[data-reveal], .words')];
  if (!els.length || reduce.matches || !('IntersectionObserver' in window)) return;

  // nejdřív všechno přečíst, pak zapisovat (žádné střídání čtení/zápisu rozvržení)
  const STEP_MS = toMs(getComputedStyle(root).getPropertyValue('--stagger')) || 60;
  const vh = window.innerHeight;
  const visible = els.map((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().top < vh);
  const later: HTMLElement[] = [];
  els.forEach((el, i) => (visible[i] ? el.classList.add('is-in') : later.push(el)));
  // skrýt okamžitě, bez přechodu (jinak by se spustil „skrývací“ přechod a při brzkém
  // odhalení by ho prohlížeč obrátil se zkrácenou dobou); motion-init po 2 snímcích pryč
  root.classList.add('motion', 'motion-init');
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('motion-init')));

  /** Po doběhnutí přechodu pryč s will-change a zpožděním. */
  const finish = (el: HTMLElement) => {
    el.classList.remove('is-near');
    el.style.removeProperty('--reveal-d');
  };
  const onEnd = (e: TransitionEvent) => {
    const el = e.currentTarget as HTMLElement;
    if (e.target !== el || e.propertyName !== 'transform') return;
    el.removeEventListener('transitionend', onEnd);
    finish(el);
  };

  // 1) blíží se (zhruba půl obrazovky předem): vrstva pro animaci
  const nearIo = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        (e.target as HTMLElement).classList.add('is-near');
        nearIo.unobserve(e.target);
      }
    },
    { rootMargin: '0px 0px 50% 0px' },
  );

  // 2) odhalení s malým předstihem
  let batchNo = 0;
  const io = new IntersectionObserver(
    (entries) => {
      const batch = entries
        // odhalit i to, co uživatel přeskočil (kotva, klávesa End)
        .filter((e) => e.isIntersecting || e.boundingClientRect.top < 0)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left);
      let step = 0;
      batchNo++;
      for (const e of batch) {
        const el = e.target as HTMLElement;
        io.unobserve(el);
        nearIo.unobserve(el);
        if (!e.isIntersecting) {
          // mimo obrazovku (nad ní): bez animace a bez vrstvy
          finish(el);
          el.classList.add('is-in');
          continue;
        }
        el.classList.add('is-near');
        // číslo dávky pro diagnostiku a test odstupňování (tests/motion.spec.ts)
        el.dataset.revealBatch = String(batchNo);
        if (step) el.style.setProperty('--reveal-d', `${Math.min(step, MAX_STEPS) * STEP_MS}ms`);
        step++;
        el.addEventListener('transitionend', onEnd);
        el.classList.add('is-in');
        // pojistka, kdyby transitionend nepřišel (skrytý jazyk, přerušení)
        setTimeout(() => finish(el), 2000);
      }
    },
    { rootMargin: '0px 0px 6% 0px' },
  );

  later.forEach((el) => {
    nearIo.observe(el);
    io.observe(el);
  });

  // Rychlé projetí (švih, skok na kotvu, End): prvek, který přeskočí viewport mezi dvěma
  // snímky, IntersectionObserver vůbec nenahlásí. Až posun ustane (posluchač jen
  // nastavuje časovač, nic nečte), jednou se změří zbylé skryté prvky a ty nad
  // viewportem se ukážou bez animace.
  let pending = later.length;
  let timer = 0;
  const settle = () => {
    timer = 0;
    const rest = later.filter((el) => !el.classList.contains('is-in'));
    pending = rest.length;
    if (!pending) return removeEventListener('scroll', onScroll);
    const above = rest.filter((el) => el.getClientRects().length && el.getBoundingClientRect().bottom < 0);
    for (const el of above) {
      io.unobserve(el);
      nearIo.unobserve(el);
      finish(el);
      el.classList.add('is-in');
    }
  };
  const onScroll = () => {
    clearTimeout(timer);
    timer = window.setTimeout(settle, SETTLE_MS);
  };
  if (pending) addEventListener('scroll', onScroll, { passive: true });

  // přepnutí na omezený pohyb za běhu: ukázat všechno
  reduce.addEventListener('change', () => {
    if (reduce.matches) {
      io.disconnect();
      nearIo.disconnect();
      removeEventListener('scroll', onScroll);
      els.forEach((el) => {
        finish(el);
        el.classList.add('is-in');
      });
      root.classList.remove('motion');
    }
  });
}

init();

export {};
