import React from 'react';
import { createPortal } from 'react-dom';
import type { CustomRendererProps } from 'streamdown';
import { ToolbarTooltipButton } from '@/components/ui/action-toolbar';
import { useI18n } from '@/lib/i18n';
import { copyTextToClipboard } from '@/lib/clipboard';
import { useUIStore } from '@/stores/useUIStore';
import { useMarkdownPresentation } from './MarkdownPresentationContext';
import { createMermaidViewerController, MERMAID_BLOCK_SELECTOR } from './mermaidViewer';
import type { MermaidDrawing } from './mermaidRenderers';
import { useMermaidDiagram } from '@/hooks/useMermaidDiagram';

const MermaidSvg = React.memo(function MermaidSvg({ drawing, viewer }: { drawing: MermaidDrawing; viewer: boolean }) {
  const instance = React.useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const { width, height, prefix, svg } = drawing;
  const markup = { __html: svg.replaceAll(prefix, `oc-mermaid-${instance}-`) };
  if (!viewer) return <div data-streamdown="mermaid" dangerouslySetInnerHTML={markup} />;
  return (
    <div data-streamdown="mermaid" data-oc-mermaid-viewer="">
      <svg
        key={`${width}:${height}`}
        viewBox={`0 0 ${width} ${height}`}
        ref={(viewport) => {
          const diagram = viewport?.firstElementChild;
          diagram?.setAttribute('width', String(width));
          diagram?.setAttribute('height', String(height));
        }}
        dangerouslySetInnerHTML={markup}
      />
    </div>
  );
});

export function MarkdownMermaid({ code, isIncomplete }: CustomRendererProps) {
  const { purpose, mermaidControls: controls, onShowPopup } = useMarkdownPresentation();
  const mode = useUIStore((state) => state.mermaidRenderingMode);
  const { t } = useI18n();
  const host = React.useRef<HTMLDivElement>(null);
  const controller = React.useRef<ReturnType<typeof createMermaidViewerController>>(null);
  const [copied, setCopied] = React.useState(false);
  const copyTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const source = code.trimEnd();
  const result = useMermaidDiagram(source, mode, Boolean(isIncomplete), host);
  const drawing = result?.drawing;
  const rendering = mode === 'svg' && !isIncomplete && !purpose && !result;
  const text = result?.ascii ?? source;
  const width = drawing?.width;
  const height = drawing?.height;

  React.useEffect(() => {
    if (!host.current || !width || !height || purpose) return;
    const active = createMermaidViewerController(host.current);
    controller.current = active;
    return () => {
      active?.cleanup();
      controller.current = null;
    };
  }, [width, height, purpose, source]);

  React.useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  const preview = (event: React.MouseEvent) => {
    if (purpose || !onShowPopup || !source || !(event.target instanceof Element)) return;
    if (event.target.closest('button, a, [role="button"]')) return;
    const block = host.current;
    if (!block) return;
    if (block.hasAttribute('data-mermaid-suppress-click')) {
      block.removeAttribute('data-mermaid-suppress-click');
      return;
    }
    const blocks = Array.from(block.closest('[data-markdown-content]')?.querySelectorAll(MERMAID_BLOCK_SELECTOR) ?? []);
    const filename = `${t('layout.mainTab.diagram')} ${blocks.indexOf(block) + 1}`;
    onShowPopup({
      open: true,
      title: filename,
      content: '',
      metadata: { tool: 'mermaid-preview', filename },
      mermaid: { source, url: `data:text/plain;charset=utf-8,${encodeURIComponent(source)}`, filename },
    });
  };

  const copy = async () => {
    const copiedResult = await copyTextToClipboard(text);
    if (!copiedResult.ok) return;
    setCopied(true);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  const download = () => {
    if (!drawing) return;
    const url = URL.createObjectURL(new Blob([drawing.svg], { type: 'image/svg+xml;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'diagram.svg';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const panZoom = controls.showPanZoomControls && Boolean(drawing);
  const canDownload = controls.download && Boolean(drawing);
  const showToolbar = !purpose && (panZoom || controls.copy || canDownload);

  const buttons = (
    <>
      {panZoom && (
        <>
          <ToolbarTooltipButton label={t('markdownRenderer.mermaid.actions.zoomInTitle')} icon="zoom-in" onClick={() => controller.current?.zoomIn()} />
          <ToolbarTooltipButton label={t('markdownRenderer.mermaid.actions.zoomOutTitle')} icon="zoom-out" onClick={() => controller.current?.zoomOut()} />
          <ToolbarTooltipButton label={t('markdownRenderer.mermaid.actions.resetViewTitle')} icon="focus-3" onClick={() => controller.current?.fit()} />
        </>
      )}
      {controls.copy && (
        <ToolbarTooltipButton
          label={t(copied ? 'markdownRenderer.code.actions.copiedTitle' : 'markdownRenderer.mermaid.actions.copyTitle')}
          icon="file-copy"
          done={copied}
          onClick={() => { void copy(); }}
        />
      )}
      {canDownload && (
        <ToolbarTooltipButton label={t('markdownRenderer.mermaid.actions.downloadSvgTitle')} icon="download" onClick={download} />
      )}
    </>
  );

  return (
    <div data-streamdown="mermaid-frame" className="group/mermaid">
      {showToolbar && controls.toolbarSlot ? createPortal(buttons, controls.toolbarSlot) : null}
      {showToolbar && !controls.toolbarSlot && (
        <div
          data-streamdown="mermaid-toolbar"
          data-export-ignore
          className="flex h-6 items-center justify-end gap-0.5 opacity-0 transition-opacity duration-150 has-[:focus-visible]:opacity-100 group-hover/mermaid:opacity-100 pointer-coarse:opacity-100"
        >
          {buttons}
        </div>
      )}
      <div
        ref={host}
        dir="ltr"
        data-streamdown="mermaid-block"
        data-oc-mermaid-source={source}
        data-mermaid-render={drawing ? 'svg' : result?.ascii ? 'ascii' : 'source'}
        onClick={preview}
      >
        <div data-streamdown="mermaid-scroll" data-oc-sequence={drawing?.sequence && !purpose ? '' : undefined}>
          {drawing ? (
            <div
              data-streamdown="mermaid-viewport"
              style={drawing.sequence && !purpose ? {
                minHeight: `min(${drawing.height + 32}px, ${(drawing.height + 32) / (drawing.width + 32) * 100}cqw)`,
              } : undefined}
            >
              <MermaidSvg drawing={drawing} viewer={!purpose} />
            </div>
          ) : rendering ? (
            <div data-streamdown="mermaid-viewport">
              <pre data-streamdown="mermaid-ascii">{text}</pre>
            </div>
          ) : (
            <>
              {result?.error && (
                <p className="typography-meta text-muted-foreground" role="status" title={result.error}>
                  {t('chat.toolOutputDialog.mermaid.renderFailed')}
                </p>
              )}
              <pre data-streamdown="mermaid-ascii">{text}</pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
