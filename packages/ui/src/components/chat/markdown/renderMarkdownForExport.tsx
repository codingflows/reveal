import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import type { HighlightResult } from 'streamdown';
import type { Theme } from '@/types/theme';
import { prepareExportHighlight } from './streamdownCode';
import { MermaidExportContext } from './MarkdownPresentationContext';
import { renderMermaid, type MermaidMode, type MermaidPalette, type MermaidResult } from './mermaidRenderers';
import { I18nProvider } from '@/lib/i18n';
import { normalizeMarkdownCopyContent } from './selectionMarkdown';
import { markCopiedContent } from './copyMarker';
import { loadMarkdownRendererModule } from '../markdownRendererLoader';
import { useUiBlockComponent } from '../uiBlocks/useUiBlockComponent';
import { fenceUiBlocks, loadProgramCheck, needsProgramCheck } from '../uiBlocks/taggedBlocks';
import type { GuestInlineWidgetRule } from '@/lib/guests/inline-widgets';

export async function renderMarkdownForExport(text: string, options: { purpose: 'copy' | 'image'; syntaxStyle?: string | null; width?: number; theme?: Theme; prompt?: boolean; inlineWidgets?: readonly GuestInlineWidgetRule[] }): Promise<HTMLElement> {
  const { MarkdownContent } = await loadMarkdownRendererModule();
  const blocks = options.purpose === 'image' && !options.prompt;
  if (blocks && needsProgramCheck(text)) await loadProgramCheck().catch(() => null);
  const contentText = blocks ? fenceUiBlocks(text) : text;
  const uiBlocks = blocks && contentText.includes('openui-lang')
    ? await useUiBlockComponent.load().then(() => true, () => false)
    : false;
  const inlineWidgets = blocks ? options.inlineWidgets : null;
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;inset-inline-start:-100000px;top:0;width:${options.width || 720}px;visibility:hidden;pointer-events:none`;
  if (options.syntaxStyle) host.style.cssText += `;${options.syntaxStyle}`;
  document.body.append(host);
  const root = createRoot(host);
  const sources = new Map<string, Set<string>>();
  const diagrams = new Map<string, Promise<MermaidResult>>();
  const collectDiagram = (source: string, mode: MermaidMode, palette: MermaidPalette) => {
    if (!diagrams.has(source)) diagrams.set(source, renderMermaid(source, mode, palette));
  };
  const collect = (source: string, language: string) => {
    let texts = sources.get(language);
    if (!texts) { texts = new Set(); sources.set(language, texts); }
    texts.add(source.replace(/\n$/, ''));
  };
  const draw = (preparedHighlights?: ReadonlyMap<string, ReadonlyMap<string, HighlightResult>>, results?: ReadonlyMap<string, MermaidResult>) => flushSync(() => root.render(
    <MermaidExportContext.Provider value={results ? { results } : { collect: collectDiagram }}>
      <I18nProvider><MarkdownContent content={contentText} singleTilde={false} purpose={options.purpose} uiBlocks={uiBlocks} theme={options.theme} inlineWidgets={inlineWidgets} enableFileReferences={false} onExportCode={collect} preparedHighlights={preparedHighlights} /></I18nProvider>
    </MermaidExportContext.Provider>,
  ));
  try {
    draw();
    if (options.purpose === 'image' && (sources.size || diagrams.size)) {
      const prepared = new Map(await Promise.all([...sources].map(async ([language, texts]) => [language, new Map(await Promise.all([...texts].map(async (source) => [source, await prepareExportHighlight(source, language)] as const)))] as const)));
      const results = new Map(await Promise.all([...diagrams].map(async ([source, task]) => [source, await task] as const)));
      draw(prepared, results);
    }
    const content = host.querySelector<HTMLElement>('[data-markdown-content]');
    if (!content) throw new Error('Markdown export did not produce content');
    const clone = content.cloneNode(true);
    if (!(clone instanceof HTMLElement)) throw new Error('Markdown export root is invalid');
    if (options.purpose === 'copy') {
      normalizeMarkdownCopyContent(clone);
      markCopiedContent(clone);
    }
    if (options.syntaxStyle) clone.style.cssText += `;${options.syntaxStyle}`;
    return clone;
  } finally {
    flushSync(() => root.unmount());
    host.remove();
  }
}
