import React from 'react';
import { MermaidExportContext, useMarkdownPresentation } from '@/components/chat/markdown/MarkdownPresentationContext';
import { cachedMermaid, renderMermaid, type MermaidMode, type MermaidResult } from '@/components/chat/markdown/mermaidRenderers';

export function useMermaidDiagram(source: string, mode: MermaidMode, isIncomplete: boolean) {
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

  if (isIncomplete || purpose === 'copy') return undefined;
  if (purpose === 'image') return exporting?.results?.get(source);
  return cachedMermaid(source, mode, palette)
    ?? (last?.source === source && last.mode === mode ? last.result : undefined);
}
