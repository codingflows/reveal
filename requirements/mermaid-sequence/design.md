# Layout

Key the outer SVG by geometry so the controller cannot reuse the previous drawing's original viewBox. Keep the same element across palette changes with identical dimensions. For sequence diagrams, center native bounds in larger viewports and use the same baseline for zoom.

Set the sequence SVG font to 13px before Mermaid measures labels. Allocate 128px per participant and a 40px gap before applying responsive expansion.

The shared Markdown viewer owns the available width across hosts. Observe the block after Mermaid identifies a sequence diagram. Estimate columns from the default pitch and two 50px margins. Split extra space between labels and gaps in 24px increments targeting 85% width. Cache layouts separately and ignore stale resize results.

The scroll wrapper limits visible height while the SVG viewport follows the diagram aspect ratio up to natural height. Recheck Mermaid margins, the nested viewport and fullscreen CSS after upstream updates.
