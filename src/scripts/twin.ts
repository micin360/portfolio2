/**
 * Spuštění živého dvojníka ([data-twin-model], src/components/Twin.astro). Skript se do stránky
 * dostane, jen když při buildu existoval public/models/twin.glb.
 *
 * Statický render zůstává, dokud model není hotový, a navždy při: omezeném pohybu, úspoře dat,
 * bez WebGL 2 s grafickou kartou (třída html.will-3d z inline testu v <head>; pro testy
 * ?3d=software) nebo při chybě. three.js i model se stahují až po načtení stránky v klidu.
 */
import type { TwinHandle } from '../three/twin/stage';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

function setup(el: HTMLElement) {
  const view = el.querySelector<HTMLElement>('[data-twin-view]')!;
  const software = new URLSearchParams(location.search).get('3d') === 'software';
  let handle: TwinHandle | null = null;
  let run = 0;

  const still = () => {
    run++;
    handle?.dispose();
    handle = null;
    el.dataset.twinState = 'static';
  };

  async function start() {
    const id = ++run;
    el.dataset.twinState = 'loading';
    try {
      const [{ mountTwin }, { loadModel }] = await Promise.all([import('../three/twin/stage'), import('../three/loader')]);
      const next = await mountTwin(view, () => loadModel(el.dataset.twinModel!), {
        software,
        // ztráta kontextu WebGL: hned zpět na render
        onLost: () => {
          handle = null;
          el.dataset.twinState = 'static';
        },
      });
      if (id !== run) return next?.dispose(); // mezitím se zapnul omezený pohyb
      handle = next;
      (el as HTMLElement & { twin?: TwinHandle | null }).twin = next;
      el.dataset.twinState = next ? 'ready' : 'static';
    } catch (err) {
      console.warn('[dvojník] 3D verzi se nepodařilo spustit, zůstává render.', err);
      if (id === run) still();
    }
  }

  const sync = () => (reduce.matches ? still() : start());
  reduce.addEventListener('change', sync);
  sync();
}

const el = document.querySelector<HTMLElement>('[data-twin-model]');
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
// pro pojistku v <head>: skript běží
root.setAttribute('data-3d-script', '');

if (el && root.classList.contains('will-3d') && !saveData) {
  const idle = () => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => setup(el), { timeout: 2000 });
    else setTimeout(() => setup(el), 200);
  };
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
}
