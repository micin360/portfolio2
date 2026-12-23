/**
 * Veřejné rozhraní 3D vrstvy. Tenký modul bez three.js: zkontroluje WebGL, zapíše stav
 * na kontejner a teprve potom líně načte engine (three + scény). Stránka může tento modul
 * importovat staticky i dynamicky – three.js se do úvodního JS nedostane ani tak.
 */

export type SlotName = 'hero' | 'feature' | 'outro';
export type SlotState = 'loading' | 'placeholder' | 'model' | 'unsupported';
export interface MountOptions {
  slot: SlotName;
  /** Celá adresa včetně base. Nevyplněno = zástupný objekt. */
  modelUrl?: string;
}
export interface SlotHandle {
  dispose(): void;
}

const STATE_ATTR = 'data-slot-state';

/** Poslední (nebo právě vznikající) instance na kontejneru – kvůli opakovanému mountSlot. */
const queues = new WeakMap<HTMLElement, Promise<SlotHandle | null>>();
type WebGLSupport = 'gpu' | 'software' | 'none';
let webglSupport: WebGLSupport | undefined;

/**
 * Zkušební kontext WebGL 2. S `failIfMajorPerformanceCaveat` ho prohlížeč odmítne, když by
 * kreslil softwarově (bez GPU) – pak scény poběží v úsporném režimu.
 */
function detectWebGL2(): WebGLSupport {
  const probe = (strict: boolean): boolean => {
    try {
      const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: strict });
      if (!gl) return false;
      gl.getExtension('WEBGL_lose_context')?.loseContext(); // zkušební kontext hned uvolnit
      return true;
    } catch {
      return false;
    }
  };
  if (probe(true)) return 'gpu';
  return probe(false) ? 'software' : 'none';
}

function unsupported(container: HTMLElement, reason: string, detail?: unknown): null {
  container.setAttribute(STATE_ATTR, 'unsupported');
  if (detail === undefined) console.info(`[3d] ${reason}`);
  else console.info(`[3d] ${reason}`, detail);
  return null;
}

async function mountNow(
  container: HTMLElement,
  options: MountOptions,
  previous: Promise<SlotHandle | null> | undefined,
): Promise<SlotHandle | null> {
  // předchozí instanci na stejném kontejneru nejdřív úplně uvolnit → nikdy dva canvasy
  if (previous) {
    const old = await previous.catch(() => null);
    old?.dispose();
  }
  container.querySelectorAll('canvas[data-slot-canvas]').forEach((c) => c.remove());
  container.setAttribute(STATE_ATTR, 'loading');

  if (webglSupport === undefined) webglSupport = detectWebGL2();
  if (webglSupport === 'none') return unsupported(container, 'WebGL 2 není k dispozici, zůstává statický obsah.');

  let engine: typeof import('./engine');
  try {
    engine = await import('./engine');
  } catch (err) {
    return unsupported(container, '3D modul se nepodařilo načíst, zůstává statický obsah.', err);
  }
  try {
    const handle = await engine.createSlot(container, options, { software: webglSupport === 'software' });
    return handle ?? unsupported(container, 'WebGL nejde spustit, zůstává statický obsah.');
  } catch (err) {
    return unsupported(container, '3D scénu se nepodařilo spustit, zůstává statický obsah.', err);
  }
}

/** Vrátí null, když WebGL nejde vytvořit (nevyhazuje kvůli tomu chybu). */
export function mountSlot(container: HTMLElement, options: MountOptions): Promise<SlotHandle | null> {
  const run = mountNow(container, options, queues.get(container));
  queues.set(container, run);
  return run;
}
