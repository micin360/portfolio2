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

/** Názvy softwarových rendererů (SwiftShader, Mesa llvmpipe/softpipe, Windows WARP…). */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b/i;

/**
 * Zkušební kontext WebGL 2. Softwarové kreslení (bez GPU) pozná podle odmítnutí kontextu
 * s `failIfMajorPerformanceCaveat` nebo podle názvu rendereru (WEBGL_debug_renderer_info).
 */
function detectWebGL2(): WebGLSupport {
  const probe = (strict: boolean): WebGL2RenderingContext | null => {
    try {
      return document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: strict });
    } catch {
      return null;
    }
  };
  const release = (gl: WebGL2RenderingContext): void => {
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // zkušební kontext hned uvolnit
  };
  const strict = probe(true);
  if (strict) {
    let renderer = '';
    try {
      // Firefox vrací skutečný renderer rovnou (a na rozšíření by varoval), Chrome jen „WebKit WebGL“
      renderer = String(strict.getParameter(strict.RENDERER) ?? '');
      if (!renderer || /webkit webgl/i.test(renderer)) {
        const info = strict.getExtension('WEBGL_debug_renderer_info');
        renderer = info ? String(strict.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '') : renderer;
      }
    } catch {
      /* informace o rendereru nejsou k dispozici */
    }
    release(strict);
    return SOFTWARE_RENDERER.test(renderer) ? 'software' : 'gpu';
  }
  const loose = probe(false);
  if (!loose) return 'none';
  release(loose);
  return 'software';
}

function unsupported(container: HTMLElement, reason: string, detail?: unknown): null {
  container.setAttribute(STATE_ATTR, 'unsupported');
  if (detail === undefined) console.info(`[3d] ${reason}`);
  else console.info(`[3d] ${reason}`, detail);
  return null;
}

/**
 * Softwarové WebGL (bez GPU) kreslí procesorem: scény by zatěžovaly počítač a stránku zpomalily,
 * proto zůstává statický obsah. Chrome navíc softwarové WebGL bez přepínače už nepovoluje.
 * Pro zkoušení a testy jde povolit adresou s `?3d=software`.
 */
function softwareAllowed(): boolean {
  try {
    return new URLSearchParams(location.search).get('3d') === 'software';
  } catch {
    return false;
  }
}

/** Vrací se volání, které mezitím přepsalo novější mountSlot na stejném kontejneru. */
const SUPERSEDED: SlotHandle = { dispose() {} };

async function mountNow(
  container: HTMLElement,
  options: MountOptions,
  previous: Promise<SlotHandle | null> | undefined,
  superseded: () => boolean,
  mountedAt: number,
): Promise<SlotHandle | null> {
  // předchozí instanci na stejném kontejneru nejdřív úplně uvolnit → nikdy dva canvasy
  if (previous) {
    const old = await previous.catch(() => null);
    old?.dispose();
  }
  // novější volání už čeká ve frontě – práci (a kompilaci shaderů) nechat jemu
  if (superseded()) return SUPERSEDED;
  container.querySelectorAll('canvas[data-slot-canvas]').forEach((c) => c.remove());
  container.setAttribute(STATE_ATTR, 'loading');

  if (webglSupport === undefined) webglSupport = detectWebGL2();
  if (webglSupport === 'none') return unsupported(container, 'WebGL 2 není k dispozici, zůstává statický obsah.');
  if (webglSupport === 'software' && !softwareAllowed()) {
    return unsupported(container, 'WebGL běží bez grafické karty, zůstává statický obsah.');
  }

  let engine: typeof import('./engine');
  try {
    engine = await import('./engine');
  } catch (err) {
    return unsupported(container, '3D modul se nepodařilo načíst, zůstává statický obsah.', err);
  }
  if (superseded()) return SUPERSEDED;
  try {
    const handle = await engine.createSlot(container, options, {
      software: webglSupport === 'software',
      cancelled: superseded,
      mountedAt,
    });
    if (!handle && superseded()) return SUPERSEDED;
    return handle ?? unsupported(container, 'WebGL nejde spustit, zůstává statický obsah.');
  } catch (err) {
    return unsupported(container, '3D scénu se nepodařilo spustit, zůstává statický obsah.', err);
  }
}

const latest = new WeakMap<HTMLElement, number>();
let sequence = 0;

/** Vrátí null, když WebGL nejde vytvořit (nevyhazuje kvůli tomu chybu). */
export function mountSlot(container: HTMLElement, options: MountOptions): Promise<SlotHandle | null> {
  const mountedAt = performance.now();
  const token = ++sequence;
  latest.set(container, token);
  const run = mountNow(container, options, queues.get(container), () => latest.get(container) !== token, mountedAt);
  queues.set(container, run);
  return run;
}
