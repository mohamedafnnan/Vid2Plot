import { liveClipExpressions } from './lib/graph-export.ts';

export type EmbeddedFrame = {
  points: Float32Array;
  frames: Float32Array[];
  width: number;
  height: number;
  index: number;
  total: number;
  revision: number;
  budget: number;
  maxSlots: number;
  pointsPerFrame: number;
};

type ExpressionState = { id: string; latex: string; sliderBounds?: { min: number; max: number; step: number } };
type DesmosCalculator = {
  setExpressions(expressions: ExpressionState[]): void;
  setExpression(expression: ExpressionState): void;
  removeExpressions(expressions: Array<{ id: string }>): void;
  setMathBounds(bounds: { left: number; right: number; bottom: number; top: number }): void;
  withHistoryReplacement(callback: () => void): void;
};
type DesmosNamespace = {
  GraphingCalculator(element: HTMLElement, options?: Record<string, unknown>): DesmosCalculator;
};

type DesmosMetrics = {
  updateMode: 'single' | 'batch';
  formulaCount: number;
  formulaCharacters: number;
  coordinateListCount: number;
  coordinateListCharacters: number;
  slotExpressionCount: number;
  slotExpressionCharacters: number;
  controlExpressionCount: number;
  controlExpressionCharacters: number;
  initialSetExpressionsMs: number;
  requestedUpdates: number;
  completedUpdates: number;
  settledUpdates: number;
  updateApiMs: number[];
  schedulingDelayMs: number[];
  lastRequestedFrame: number;
  lastCompletedFrame: number;
};

declare global {
  interface Window {
    Desmos?: DesmosNamespace;
    __vid2plotDesmosMetrics?: DesmosMetrics;
  }
}

const API_KEY = import.meta.env.VITE_DESMOS_API_KEY?.trim() ?? '';
let scriptPromise: Promise<void> | null = null;

function updateMode(): 'single' | 'batch' {
  return new URLSearchParams(window.location.search).get('desmosUpdate') === 'batch' ? 'batch' : 'single';
}

function panelIsCollapsed(): boolean {
  const query = new URLSearchParams(window.location.search);
  if (query.get('desmosExpressions') === 'collapsed') return true;
  return (document.getElementById('collapseExpressions') as HTMLInputElement | null)?.checked === true;
}

export function initializeEmbeddedCalculatorUI(getFrame: () => EmbeddedFrame | null) {
  const status = document.getElementById('embeddedCalculatorStatus') as HTMLParagraphElement;
  const container = document.getElementById('desmosCalculator') as HTMLDivElement;

  let calculator: DesmosCalculator | null = null;
  let calculatorPromise: Promise<DesmosCalculator> | null = null;
  let expressionCount = 0;
  let renderedIndex = -1;
  let renderedRevision = -1;
  let renderedWidth = -1;
  let renderedHeight = -1;
  let scheduled = false;
  let scheduledAt = 0;
  let packedLines: string[] | null = null;
  let packedRevision = -1;
  let frameExpressionId = '';

  const metrics: DesmosMetrics = {
    updateMode: updateMode(),
    formulaCount: 0,
    formulaCharacters: 0,
    coordinateListCount: 0,
    coordinateListCharacters: 0,
    slotExpressionCount: 0,
    slotExpressionCharacters: 0,
    controlExpressionCount: 0,
    controlExpressionCharacters: 0,
    initialSetExpressionsMs: 0,
    requestedUpdates: 0,
    completedUpdates: 0,
    settledUpdates: 0,
    updateApiMs: [],
    schedulingDelayMs: [],
    lastRequestedFrame: -1,
    lastCompletedFrame: -1,
  };
  window.__vid2plotDesmosMetrics = metrics;

  if (!API_KEY) status.textContent = 'The live Desmos graph is not available in this build. You can still copy the formulas below.';

  function loadApi(): Promise<void> {
    if (window.Desmos) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    const loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.desmos.com/api/v1.12/calculator.js?apiKey=${encodeURIComponent(API_KEY)}`;
      script.onload = () => (window.Desmos ? resolve() : reject(new Error('The calculator API did not start.')));
      script.onerror = () => reject(new Error('The calculator could not be loaded. Check your connection and try again.'));
      document.head.append(script);
    });
    scriptPromise = loading.catch((error: unknown) => {
      scriptPromise = null;
      throw error;
    });
    return scriptPromise;
  }

  async function ensureCalculator(): Promise<DesmosCalculator> {
    if (calculator) return calculator;
    if (!calculatorPromise) {
      calculatorPromise = (async () => {
        await loadApi();
        const namespace = window.Desmos;
        if (!namespace) throw new Error('The calculator API did not start.');
        container.hidden = false;
        return namespace.GraphingCalculator(container, {
          expressions: true,
          expressionsCollapsed: panelIsCollapsed(),
          keypad: false,
          settingsMenu: true,
          zoomButtons: true,
          pointsOfInterest: false,
          trace: false,
          border: false,
        });
      })();
    }
    try {
      calculator = await calculatorPromise;
      return calculator;
    } catch (error) {
      calculatorPromise = null;
      throw error;
    }
  }

  function buildPackedLines(frame: EmbeddedFrame): string[] {
    if (packedLines && packedRevision === frame.revision) return packedLines;
    const packed = liveClipExpressions(frame.frames, {
      budget: frame.budget,
      maxSlots: frame.maxSlots,
      pointsPerFrame: frame.pointsPerFrame,
    });
    packedLines = packed.lines;
    packedRevision = frame.revision;
    metrics.formulaCount = packed.lines.length;
    metrics.formulaCharacters = packed.lines.reduce((sum, line) => sum + line.length, 0);
    const coordinateLists = packed.lines.filter((line) => line.startsWith('X_') || line.startsWith('Y_'));
    const controlExpressions = packed.lines.filter((line) => line.startsWith('f=') || line.startsWith('K='));
    const slotExpressions = packed.lines.filter((line) => !coordinateLists.includes(line) && !controlExpressions.includes(line));
    metrics.coordinateListCount = coordinateLists.length;
    metrics.coordinateListCharacters = coordinateLists.reduce((sum, line) => sum + line.length, 0);
    metrics.slotExpressionCount = slotExpressions.length;
    metrics.slotExpressionCharacters = slotExpressions.reduce((sum, line) => sum + line.length, 0);
    metrics.controlExpressionCount = controlExpressions.length;
    metrics.controlExpressionCharacters = controlExpressions.reduce((sum, line) => sum + line.length, 0);
    return packed.lines;
  }

  async function renderCurrentFrame(initial = false) {
    const requested = getFrame();
    if (!requested) return;
    if (!API_KEY) {
      status.textContent = 'The live Desmos graph is not available in this build. You can still copy the formulas below.';
      return;
    }
    const shouldAnnounce = !calculator || requested.revision !== renderedRevision;
    if (shouldAnnounce) status.textContent = calculator ? 'Updating the Desmos graph…' : 'Loading the Desmos Graphing Calculator…';
    try {
      const instance = await ensureCalculator();
      const frame = getFrame();
      if (!frame) return;
      const boundsChanged = frame.revision !== renderedRevision || frame.width !== renderedWidth || frame.height !== renderedHeight;

      if (initial || frame.revision !== renderedRevision || !frameExpressionId) {
        const lines = buildPackedLines(frame);
        const expressions: ExpressionState[] = [];
        let frameId = 'vid2plot_frame';
        lines.forEach((latex, index) => {
          const isFrame = latex.startsWith('f=');
          const id = isFrame ? frameId : `vid2plot_${index}`;
          if (isFrame) frameId = id;
          expressions.push({
            id,
            latex,
            ...(isFrame ? { sliderBounds: { min: 1, max: frame.total, step: 1 } } : {}),
          });
        });
        const started = performance.now();
        instance.withHistoryReplacement(() => {
          instance.setExpressions(expressions);
          if (expressionCount > expressions.length) {
            instance.removeExpressions(Array.from({ length: expressionCount - expressions.length }, (_, i) => ({ id: `vid2plot_${expressions.length + i}` })));
          }
        });
        metrics.initialSetExpressionsMs = performance.now() - started;
        expressionCount = expressions.length;
        frameExpressionId = frameId;
      } else if (frame.index !== renderedIndex) {
        const started = performance.now();
        const apiStart = performance.now();
        instance.withHistoryReplacement(() => {
          const update = { id: frameExpressionId, latex: `f=${frame.index + 1}` };
          if (metrics.updateMode === 'batch') instance.setExpressions([update]);
          else instance.setExpression(update);
        });
        const apiMs = performance.now() - apiStart;
        metrics.updateApiMs.push(apiMs);
        metrics.completedUpdates++;
        metrics.lastCompletedFrame = frame.index;
        requestAnimationFrame(() => { metrics.settledUpdates++; });
        metrics.schedulingDelayMs.push(started - scheduledAt);
      }

      if (boundsChanged) instance.setMathBounds({ left: 0, right: frame.width, bottom: 0, top: frame.height });
      renderedIndex = frame.index;
      renderedRevision = frame.revision;
      renderedWidth = frame.width;
      renderedHeight = frame.height;
      if (boundsChanged) status.textContent = `Live Desmos graph ready. Picture ${frame.index + 1} of ${frame.total} is shown.`;
    } catch {
      status.textContent = 'The Desmos graph could not be loaded. You can still copy the formulas below.';
    }
  }

  function scheduleUpdate() {
    if (!calculator || scheduled) return;
    scheduled = true;
    scheduledAt = performance.now();
    requestAnimationFrame(() => {
      scheduled = false;
      void renderCurrentFrame();
    });
  }

  return {
    open() { void renderCurrentFrame(true); },
    frameChanged() {
      const frame = getFrame();
      if (!frame || !calculator) return;
      metrics.requestedUpdates++;
      metrics.lastRequestedFrame = frame.index;
      if (frame.index !== renderedIndex || frame.revision !== renderedRevision) scheduleUpdate();
    },
  };
}
