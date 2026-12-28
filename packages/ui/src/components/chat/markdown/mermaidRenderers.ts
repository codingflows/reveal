import type { Mermaid } from 'mermaid';
import { importWithChunkRecovery } from '@/lib/chunkLoadRecovery';

export type MermaidMode = 'svg' | 'ascii';
export type MermaidPalette = 'light' | 'dark';
export type MermaidDrawing = { svg: string; width: number; height: number; prefix: string; sequence?: boolean };
export type MermaidResult = { drawing?: MermaidDrawing; ascii?: string; error?: string };

let loading: Promise<Mermaid> | undefined;
const cache = new Map<string, MermaidResult>();
const pending = new Map<string, Promise<MermaidResult>>();
let nextDrawing = 0;
const sequence = { useMaxWidth: false, actorMargin: 40, messageMargin: 40, width: 128, wrap: true };

function loadMermaid(): Promise<Mermaid> {
  if (loading) return loading;
  const load = importWithChunkRecovery(() => Promise.all([
    import('mermaid'),
    import('@mermaid-js/plugin-icons/loader'),
  ])).then(async ([{ createMermaid }, { iconsLoader }]) => {
    const engine = createMermaid();
    engine.initialize({
      startOnLoad: false,
      securityLevel: 'stricter',
      fontFamily: 'system-ui, sans-serif',
      themeVariables: { fontSize: '15px' },
      flowchart: { useMaxWidth: false, nodeSpacing: 38, rankSpacing: 72, padding: 22, curve: 'stepAfter' },
      block: { useMaxWidth: false, padding: 18 },
      sequence,
    });
    await engine.registerPlugins([iconsLoader]);
    engine.registerIconPacks([
      { name: 'logos', loader: () => importWithChunkRecovery(() => import('@iconify-json/logos')).then(({ icons }) => icons) },
      { name: 'simple-icons', loader: () => importWithChunkRecovery(() => import('@iconify-json/simple-icons')).then(({ icons }) => icons) },
    ]);
    return engine;
  });
  load.catch(() => {
    if (loading === load) loading = undefined;
  });
  loading = load;
  return load;
}

const keyOf = (source: string, mode: MermaidMode, palette: MermaidPalette, extra = 0) =>
  `${mode === 'ascii' ? 'ascii' : palette}:${extra}:${source}`;

export function cachedMermaid(source: string, mode: MermaidMode, palette: MermaidPalette) {
  return cache.get(keyOf(source, mode, palette));
}

export function sequenceExpansion(drawing: MermaidDrawing, available: number) {
  if (!drawing.sequence) return 0;
  const outerMargins = 100;
  const pitch = sequence.width + sequence.actorMargin;
  const columns = Math.round((drawing.width - outerMargins + sequence.actorMargin) / pitch);
  if (columns < 2) return 0;
  const spare = available * 0.85 - drawing.width;
  return Math.max(0, Math.min(240, Math.round(spare / (columns - 0.5) / 24) * 24));
}

async function draw(source: string, mode: MermaidMode, palette: MermaidPalette, extra: number): Promise<MermaidResult> {
  const engine = await loadMermaid();
  let prefix = `oc-mermaid-${++nextDrawing}-`;
  while (source.includes(prefix)) prefix = `oc-mermaid-${++nextDrawing}-`;
  if (mode === 'ascii') {
    const { text } = await engine.render(prefix, source, { format: 'ascii' });
    return { ascii: text };
  }
  const { svg, width, height, diagramType } = await engine.render(prefix, source, {
    config: {
      theme: palette === 'dark' ? 'redux-dark-color' : 'redux-color',
      themeVariables: { fontSize: engine.detectType(source) === 'sequence' ? '13px' : '15px' },
      sequence: { ...sequence, width: sequence.width + extra / 2, actorMargin: sequence.actorMargin + extra / 2 },
    },
  });
  return { drawing: { svg, width, height, prefix, sequence: diagramType === 'sequence' } };
}

export function renderMermaid(source: string, mode: MermaidMode, palette: MermaidPalette, extra = 0): Promise<MermaidResult> {
  const key = keyOf(source, mode, palette, extra);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached);
  }
  const request = pending.get(key);
  if (request) return request;
  const task = drawAndCache(key, source, mode, palette, extra);
  pending.set(key, task);
  return task;
}

async function drawAndCache(key: string, source: string, mode: MermaidMode, palette: MermaidPalette, extra: number): Promise<MermaidResult> {
  try {
    const result = await draw(source, mode, palette, extra);
    cache.set(key, result);
    const oldest = cache.keys().next().value;
    if (cache.size > 100 && oldest !== undefined) cache.delete(oldest);
    return result;
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  } finally {
    pending.delete(key);
  }
}
