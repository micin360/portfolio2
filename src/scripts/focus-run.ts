/**
 * Smyčka vyměňujících se slov („Dělám …“ v úvodu). Tady je jen logika: kdy se které slovo
 * střídá a kdy smyčka stojí. Vzhled a pohyb určuje CSS podle atributů (FocusLoop.astro),
 * takže se dá použít i s jiným vzhledem.
 *
 * Značky v HTML:
 *   [data-focus-run]     obal (může jich být víc)
 *   [data-focus-word]    slova v pořadí; první má v HTML data-state="in", ostatní nic
 * Co skript nastavuje:
 *   data-state="in|out"           na slově: stojí nebo přijíždí / odjíždí; bez atributu čeká skryté
 *   data-loop="running|held"      na obalu: smyčka běží / dočasně stojí (bez atributu skript neběží)
 *   --focus-move                  na obalu: doba výměny pro CSS
 *
 * Běží sama a pořád dokola; stojí jen mimo obrazovku a na skryté kartě. S prefers-reduced-motion
 * neběží vůbec a stojí první slovo. Rozvržení se nečte.
 */

/** Jak dlouho slovo stojí v klidu (ms). */
const HOLD_MS = 2400;
/** Jak dlouho trvá výměna za další slovo (ms). */
const MOVE_MS = 900;

/** Proč smyčka zrovna stojí. Běží, jen když není žádný důvod. */
type Reason = 'offscreen' | 'hidden' | 'reduced';

export function startWordLoop(box: HTMLElement) {
  const words = [...box.querySelectorAll<HTMLElement>('[data-focus-word]')];
  if (words.length < 2) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // než se ozve IntersectionObserver, smyčka čeká
  const reasons = new Set<Reason>(['offscreen']);
  let current = 0;
  let moving = false;
  let timer = 0;

  /** Naplánuje další výměnu; rozjetá výměna vždy doběhne, ať slovo nezůstane napůl. */
  const plan = () => {
    box.dataset.loop = reasons.size ? 'held' : 'running';
    if (moving) return;
    clearTimeout(timer);
    if (!reasons.size) timer = window.setTimeout(next, HOLD_MS);
  };

  const next = () => {
    const leaving = words[current];
    current = (current + 1) % words.length;
    leaving.dataset.state = 'out';
    words[current].dataset.state = 'in';
    moving = true;
    timer = window.setTimeout(() => {
      // zpátky pod masku (bez přechodu, slovo už není vidět) – po posledním tak plynule přijede první
      delete leaving.dataset.state;
      moving = false;
      plan();
    }, MOVE_MS);
  };

  const hold = (reason: Reason, on: boolean) => {
    if (reasons.has(reason) === on) return;
    if (on) reasons.add(reason);
    else reasons.delete(reason);
    plan();
  };

  /** Omezený pohyb (i zapnutý za běhu): hned první slovo, žádná výměna. */
  const onReduce = () => {
    if (reduce.matches) {
      clearTimeout(timer);
      moving = false;
      current = 0;
      words.forEach((w, i) => (i ? delete w.dataset.state : (w.dataset.state = 'in')));
    }
    hold('reduced', reduce.matches);
  };

  box.style.setProperty('--focus-move', `${MOVE_MS}ms`);
  onReduce();
  reduce.addEventListener('change', onReduce);

  new IntersectionObserver((entries) => hold('offscreen', !entries[entries.length - 1].isIntersecting)).observe(box);
  const onVisibility = () => hold('hidden', document.hidden);
  document.addEventListener('visibilitychange', onVisibility);
  onVisibility();

  plan();
}

document.querySelectorAll<HTMLElement>('[data-focus-run]').forEach(startWordLoop);
