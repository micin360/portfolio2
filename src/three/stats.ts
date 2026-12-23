/**
 * Měření výkonu jednotlivých míst pro přehled `?perf=1` na zkušební stránce (src/three/perf.ts).
 * Ve výchozím stavu je vypnuté: engine si sběrač vytvoří, jen když ho přehled předem zapnul
 * (`enableStats`), jinak se nic neměří ani neukládá.
 */

/** Kolik posledních snímků držet pro průměr a 95. percentil. */
const WINDOW = 240;

export interface SlotStats {
  readonly slot: string;
  quality: string;
  dpr: number;
  maxDpr: number;
  /** performance.now() při volání mountSlot. */
  readonly mountedAt: number;
  /** performance.now() prvního viditelného snímku (canvas vložený do stránky). */
  firstFrameAt: number | null;
  /** Kolik shaderů se zkompilovalo synchronně až v prvním snímku (cíl 0). */
  firstFramePrograms: number | null;
  /** Délka jednotlivých kroků spuštění v ms (v pořadí). */
  readonly phases: [string, number][];
  /** Smyčka právě běží (místo je vidět). */
  running: boolean;
  /** Při posunu stránky se kreslí s nižší frekvencí. */
  scrolling: boolean;
  /** Časy vykreslených snímků (performance.now()) a jejich intervaly a cena na CPU v ms. */
  readonly times: Float64Array;
  readonly intervals: Float32Array;
  readonly cpu: Float32Array;
  frames: number;
}

let enabled = false;
const registry = new Map<HTMLElement, SlotStats>();

export function enableStats(): void {
  enabled = true;
}

export function getStats(container: HTMLElement): SlotStats | undefined {
  return registry.get(container);
}

export interface StatsRecorder {
  readonly data: SlotStats;
  phase(name: string): void;
  frame(now: number, interval: number, cpuMs: number): void;
}

/** Vrátí null, když měření není zapnuté (běžný web). */
export function createRecorder(container: HTMLElement, slot: string, mountedAt: number): StatsRecorder | null {
  if (!enabled) return null;
  const data: SlotStats = {
    slot,
    quality: '',
    dpr: 0,
    maxDpr: 0,
    mountedAt,
    firstFrameAt: null,
    firstFramePrograms: null,
    phases: [],
    running: false,
    scrolling: false,
    times: new Float64Array(WINDOW),
    intervals: new Float32Array(WINDOW),
    cpu: new Float32Array(WINDOW),
    frames: 0,
  };
  registry.set(container, data);
  let phaseStart = mountedAt;
  return {
    data,
    phase(name) {
      const now = performance.now();
      data.phases.push([name, now - phaseStart]);
      phaseStart = now;
    },
    frame(now, interval, cpuMs) {
      const i = data.frames % WINDOW;
      data.times[i] = now;
      data.intervals[i] = interval;
      data.cpu[i] = cpuMs;
      data.frames++;
    },
  };
}

export interface FrameSummary {
  fps: number;
  avg: number;
  p95: number;
  cpuAvg: number;
}

/** Souhrn za poslední ~2 s vykreslených snímků. */
export function summarize(data: SlotStats, now = performance.now()): FrameSummary | null {
  const n = Math.min(data.frames, WINDOW);
  const intervals: number[] = [];
  let cpu = 0;
  let lastSecond = 0;
  for (let k = 0; k < n; k++) {
    const t = data.times[k];
    if (now - t > 2000) continue;
    if (now - t <= 1000) lastSecond++;
    intervals.push(data.intervals[k]);
    cpu += data.cpu[k];
  }
  if (intervals.length === 0) return null;
  intervals.sort((a, b) => a - b);
  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const p95 = intervals[Math.min(intervals.length - 1, Math.floor(intervals.length * 0.95))];
  return { fps: lastSecond, avg, p95, cpuAvg: cpu / intervals.length };
}
