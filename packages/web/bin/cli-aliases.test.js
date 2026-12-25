import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { isModuleCliExecution } from './cli-entry.js';
import { generateCompletionScript } from './lib/cli-args.js';
import { isOpenchamberCmdline } from './lib/cli-process.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const cli = new URL('./cli.js', import.meta.url);
const names = ['reveal', 'openchamber'];

describe('Reveal CLI compatibility', () => {
  it.each(names)('runs %s through the shared CLI entry', (name) => {
    expect(manifest.bin[name]).toBe('./build/bin/cli.js');
    const wrapper = path.resolve('bin', name + '.cmd');
    expect(isModuleCliExecution(wrapper, cli.href, undefined, ...names)).toBe(true);
    expect(isModuleCliExecution(wrapper + '.bak', cli.href, undefined, ...names)).toBe(false);
  });

  it('only trusts a reveal process when its launcher resolves to this CLI', () => {
    const launcher = '/usr/local/bin/reveal';
    const realpath = vi.spyOn(fs, 'realpathSync').mockImplementation((entry) =>
      entry === path.resolve(launcher) ? fileURLToPath(cli) : entry);
    try {
      expect(isOpenchamberCmdline('node /usr/local/bin/reveal serve --foreground')).toBe(true);
      expect(isOpenchamberCmdline('node /other/bin/reveal serve --foreground')).toBe(false);
      expect(isOpenchamberCmdline('node /tmp/reveal/slides.js')).toBe(false);
    } finally {
      realpath.mockRestore();
    }
  });

  it('registers both commands in each supported shell', () => {
    expect(generateCompletionScript('bash')).toMatch(/^complete -F \S+ reveal openchamber$/m);
    expect(generateCompletionScript('zsh')).toMatch(/^compdef \S+ reveal openchamber$/m);
    const fish = generateCompletionScript('fish');
    for (const name of names) expect(fish).toContain(`complete -c ${name} -n '__fish_use_subcommand' -a 'serve'`);
  });
});
