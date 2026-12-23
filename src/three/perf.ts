/**
 * Přehled výkonu na zkušební stránce: `/portfolio2/lab/3d/?perf=1`.
 * Načítá se jen s tímto přepínačem (dynamický import ze src/pages/lab/3d.astro) a musí se
 * spustit před připojením míst – zapne sběr čísel v enginu (src/three/stats.ts).
 *
 * U každého místa ukazuje velkým písmem (majitel čísla přepisuje z telefonu):
 * snímky za sekundu, průměr a 95. percentil intervalu snímku, cenu snímku na CPU, DPR,
 * úroveň kvality, dlouhé úlohy (> 50 ms) během spouštění místa a celkem na stránce
 * a dobu od mountSlot do prvního snímku.
 */
import { enableStats, getStats, summarize } from './stats';

interface LongTask {
  start: number;
  duration: number;
}

const longTasks: LongTask[] = [];

function observeLongTasks(): boolean {
  try {
    const observer = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) longTasks.push({ start: e.startTime, duration: e.duration });
    });
    observer.observe({ type: 'longtask', buffered: true });
    return true;
  } catch {
    return false; // prohlížeč dlouhé úlohy nehlásí (Safari, Firefox)
  }
}

const fmt = (v: number, digits = 1): string => v.toFixed(digits).replace('.', ',');

function createPanel(slot: string): HTMLElement {
  const panel = document.createElement('div');
  panel.setAttribute('data-perf-panel', slot);
  panel.setAttribute('aria-hidden', 'true');
  Object.assign(panel.style, {
    position: 'absolute',
    left: '0.75rem',
    top: '0.75rem',
    zIndex: '4',
    maxWidth: 'calc(100% - 1.5rem)',
    padding: '0.625rem 0.875rem',
    borderRadius: '0.75rem',
    background: 'rgb(8 10 16 / 0.82)',
    color: '#fff',
    font: '600 1.125rem/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    whiteSpace: 'pre',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  panel.textContent = `${slot.toUpperCase()}\nspouští se…`;
  return panel;
}

export function startPerf(containers: Iterable<HTMLElement>): void {
  enableStats();
  const hasLongTasks = observeLongTasks();
  const panels: { container: HTMLElement; panel: HTMLElement; slot: string }[] = [];
  for (const container of containers) {
    const slot = container.dataset.labSlot ?? container.dataset.modelSlot ?? '?';
    const host = container.parentElement ?? container;
    const panel = createPanel(slot);
    host.appendChild(panel);
    panels.push({ container, panel, slot });
  }

  const update = (): void => {
    const now = performance.now();
    const total = longTasks.length;
    for (const { container, panel, slot } of panels) {
      const s = getStats(container);
      if (!s) continue;
      const lines: string[] = [`${slot.toUpperCase()} · ${s.quality}`];
      const sum = summarize(s, now);
      if (s.firstFrameAt === null) lines.push('spouští se…');
      else if (sum && s.running) {
        lines.push(`FPS ${sum.fps}${s.scrolling ? ' (posun)' : ''}`);
        lines.push(`snímek ø ${fmt(sum.avg)} ms`);
        lines.push(`p95 ${fmt(sum.p95)} ms · CPU ${fmt(sum.cpuAvg)} ms`);
      } else lines.push(s.running ? 'v klidu' : 'stojí (mimo obraz)');
      lines.push(`DPR ${fmt(s.dpr, 2)} / max ${fmt(s.maxDpr, 2)}`);
      if (s.firstFrameAt !== null) {
        const startTasks = longTasks.filter((t) => t.start >= s.mountedAt && t.start <= (s.firstFrameAt ?? now));
        const worst = startTasks.reduce((m, t) => Math.max(m, t.duration), 0);
        lines.push(
          hasLongTasks
            ? `dlouhé úlohy: start ${startTasks.length}${worst ? ` (max ${Math.round(worst)} ms)` : ''} · celkem ${total}`
            : 'dlouhé úlohy: prohlížeč nehlásí',
        );
        lines.push(`start → 1. snímek ${Math.round(s.firstFrameAt - s.mountedAt)} ms`);
        panel.dataset.firstFrameMs = String(Math.round(s.firstFrameAt - s.mountedAt));
        panel.dataset.firstFramePrograms = String(s.firstFramePrograms ?? '');
        panel.dataset.quality = s.quality;
      }
      panel.textContent = lines.join('\n');
      // kroky spouštění menším písmem (kde se čas ztrácí)
      if (s.phases.length) {
        const small = document.createElement('div');
        small.style.font = '500 0.8125rem/1.4 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
        small.style.whiteSpace = 'normal';
        small.style.opacity = '0.8';
        small.textContent = s.phases.map(([name, ms]) => `${name} ${Math.round(ms)}`).join(' · ');
        if (s.firstFramePrograms) small.textContent += ` · shadery v 1. snímku: ${s.firstFramePrograms}`;
        panel.appendChild(small);
      }
    }
  };
  setInterval(update, 500);
  update();
}
