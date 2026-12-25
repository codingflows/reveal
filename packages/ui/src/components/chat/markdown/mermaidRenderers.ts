import type { Mermaid } from 'mermaid';
import { importWithChunkRecovery } from '@/lib/chunkLoadRecovery';

export type MermaidMode = 'svg' | 'ascii';
export type MermaidPalette = 'light' | 'dark';
export type MermaidDrawing = { svg: string; width: number; height: number; prefix: string };
export type MermaidResult = { drawing?: MermaidDrawing; ascii?: string; error?: string };

let loading: Promise<Mermaid> | undefined;
const cache = new Map<string, MermaidResult>();
const pending = new Map<string, Promise<MermaidResult>>();
let nextDrawing = 0;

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
      sequence: { useMaxWidth: false, actorMargin: 28, messageMargin: 40, width: 104, wrap: true },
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

const keyOf = (source: string, mode: MermaidMode, palette: MermaidPalette) =>
  `${mode === 'ascii' ? 'ascii' : palette}:${source}`;

export function cachedMermaid(source: string, mode: MermaidMode, palette: MermaidPalette) {
  return cache.get(keyOf(source, mode, palette));
}

async function draw(source: string, mode: MermaidMode, palette: MermaidPalette): Promise<MermaidResult> {
  const engine = await loadMermaid();
  let prefix = `oc-mermaid-${++nextDrawing}-`;
  while (source.includes(prefix)) prefix = `oc-mermaid-${++nextDrawing}-`;
  if (mode === 'ascii') {
    const { text } = await engine.render(prefix, source, { format: 'ascii' });
    return { ascii: text };
  }
  const { svg, width, height } = await engine.render(prefix, source, {
    config: { theme: palette === 'dark' ? 'redux-dark-color' : 'redux-color' },
  });
  return { drawing: { svg, width, height, prefix } };
}

export function renderMermaid(source: string, mode: MermaidMode, palette: MermaidPalette): Promise<MermaidResult> {
  const key = keyOf(source, mode, palette);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached);
  }
  const request = pending.get(key);
  if (request) return request;
  const task = drawAndCache(key, source, mode, palette);
  pending.set(key, task);
  return task;
}

async function drawAndCache(key: string, source: string, mode: MermaidMode, palette: MermaidPalette): Promise<MermaidResult> {
  try {
    const result = await draw(source, mode, palette);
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
