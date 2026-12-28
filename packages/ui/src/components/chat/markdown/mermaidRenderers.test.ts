import { expect, test } from 'bun:test';
import { renderMermaid, sequenceExpansion } from './mermaidRenderers';

const source = `sequenceDiagram
participant A as Reveal
participant B as A2A 插件
participant C as Codex A2A Server
participant D as Codex CLI
A->>B: 调用 a2a 工具
B->>C: 获取 Agent Card
C->>D: 启动 codex exec
${'C-->>B: 返回任务 ID 和 working 状态\n'.repeat(9)}`;

test('wide sequence diagrams wrap fewer messages and keep compact geometry available', async () => {
  for (const palette of ['light', 'dark'] as const) {
    const base = await renderMermaid(source, 'svg', palette);
    if (!base.drawing) throw new Error(base.error);
    expect(base.drawing.svg).toContain('--mermaid-fontSize,13px');
    for (const label of ['Codex A2A Server', '获取 Agent Card', '启动 codex exec']) {
      expect(base.drawing.svg.includes(label)).toBe(true);
    }
    expect(sequenceExpansion(base.drawing, 360)).toBe(0);
    const extra = sequenceExpansion(base.drawing, 1440);
    const wide = await renderMermaid(source, 'svg', palette, extra);
    if (!wide.drawing) throw new Error(wide.error);
    expect(wide.drawing.width / 1440).toBeGreaterThan(0.7);
    expect(wide.drawing.width).toBeLessThan(1440);
    expect(wide.drawing.height).toBeLessThan(base.drawing.height);
    expect(await renderMermaid(source, 'svg', palette)).toBe(base);
  }
});

test('flowcharts retain their original layout on wide screens', async () => {
  const result = await renderMermaid('flowchart LR\nA --> B', 'svg', 'light');
  if (!result.drawing) throw new Error(result.error);
  expect(result.drawing.svg).toContain('--mermaid-fontSize,15px');
  expect(sequenceExpansion(result.drawing, 1440)).toBe(0);
});
