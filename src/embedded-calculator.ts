import { frameExpressions } from './lib/graph-export.ts';

export type EmbeddedFrame = {
  points: Float32Array;
  width: number;
  height: number;
  index: number;
  total: number;
  revision: number;
};

type ExpressionState = { id: string; latex: string };
type DesmosCalculator = {
  setExpressions(expressions: ExpressionState[]): void;
  removeExpressions(expressions: Array<{ id: string }>): void;
  setMathBounds(bounds: { left: number; right: number; bottom: number; top: number }): void;
  withHistoryReplacement(callback: () => void): void;
};
type DesmosNamespace = {
  GraphingCalculator(element: HTMLElement, options?: Record<string, unknown>): DesmosCalculator;
};

declare global {
  interface Window {
    Desmos?: DesmosNamespace;
  }
}

const API_KEY = import.meta.env.VITE_DESMOS_API_KEY?.trim() ?? '';
let scriptPromise: Promise<void> | null = null;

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

  if (!API_KEY) {
    status.textContent = 'The live Desmos graph is not available in this build. You can still copy the formulas below.';
  }

  function loadApi(): Promise<void> {
    if (window.Desmos) return Promise.resolve();
    if (scriptPromise) return scriptPromise;
    const loading = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.src = `https://www.desmos.com/api/v1.12.1/calculator.js?apiKey=${encodeURIComponent(API_KEY)}`;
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
          expressionsCollapsed: false,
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

  async function renderCurrentFrame() {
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

      // The selection can change while the external script is loading; render the latest frame.
      const frame = getFrame();
      if (!frame) return;
      const boundsChanged = frame.revision !== renderedRevision || frame.width !== renderedWidth || frame.height !== renderedHeight;
      const lines = frameExpressions(frame.points);
      const expressions = lines.map((latex, i) => ({ id: `vid2plot_${i}`, latex }));
      instance.withHistoryReplacement(() => {
        instance.setExpressions(expressions);
        if (expressionCount > expressions.length) {
          instance.removeExpressions(Array.from({ length: expressionCount - expressions.length }, (_, i) => ({ id: `vid2plot_${expressions.length + i}` })));
        }
      });
      if (boundsChanged) instance.setMathBounds({ left: 0, right: frame.width, bottom: 0, top: frame.height });
      expressionCount = expressions.length;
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
    requestAnimationFrame(() => {
      scheduled = false;
      void renderCurrentFrame();
    });
  }

  return {
    open() {
      void renderCurrentFrame();
    },
    frameChanged() {
      const frame = getFrame();
      if (!frame || !calculator) return;
      if (frame.index !== renderedIndex || frame.revision !== renderedRevision) scheduleUpdate();
    },
  };
}
