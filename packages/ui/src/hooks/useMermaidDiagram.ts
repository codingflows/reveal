import React from 'react';
import { MermaidExportContext, useMarkdownPresentation } from '@/components/chat/markdown/MarkdownPresentationContext';
import { cachedMermaid, renderMermaid, sequenceExpansion, type MermaidMode, type MermaidResult } from '@/components/chat/markdown/mermaidRenderers';

export function useMermaidDiagram(source: string, mode: MermaidMode, isIncomplete: boolean, host: React.RefObject<HTMLDivElement | null>) {
  const { purpose, theme } = useMarkdownPresentation();
  const palette = theme.metadata.variant;
  const exporting = React.useContext(MermaidExportContext);
  const [last, setLast] = React.useState<{ source: string; mode: MermaidMode; result: MermaidResult } | null>(null);
  React.useLayoutEffect(() => {
    if (purpose === 'image' && !isIncomplete) exporting?.collect?.(source, mode, palette);
  }, [exporting, isIncomplete, mode, palette, purpose, source]);

  React.useEffect(() => {
    if (isIncomplete || purpose) return;
    let active = true;
    void renderMermaid(source, mode, palette).then((result) => {
      if (active) setLast({ source, mode, result });
    });
    return () => { active = false; };
  }, [isIncomplete, mode, palette, purpose, source]);

  const base = cachedMermaid(source, mode, palette)
    ?? (last?.source === source && last.mode === mode ? last.result : undefined);
  const drawing = !purpose && !isIncomplete && base?.drawing?.sequence ? base.drawing : undefined;
  const [expanded, setExpanded] = React.useState<{ base: typeof drawing; result: MermaidResult }>();
  React.useLayoutEffect(() => {
    const element = host.current;
    if (!element || !drawing || !globalThis.ResizeObserver) return;
    let previous = -1;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry || entry.contentRect.width <= 0) return;
      const extra = sequenceExpansion(drawing, entry.contentRect.width);
      if (extra === previous) return;
      previous = extra;
      if (!extra) {
        setExpanded(undefined);
        return;
      }
      void renderMermaid(source, mode, palette, extra).then((result) => {
        if (previous === extra) setExpanded({ base: drawing, result });
      });
    });
    observer.observe(element);
    return () => {
      previous = -1;
      observer.disconnect();
    };
  }, [drawing, host, mode, palette, source]);

  if (isIncomplete || purpose === 'copy') return undefined;
  if (purpose === 'image') return exporting?.results?.get(source);
  return drawing && expanded?.base === drawing ? expanded.result : base;
}
