import { build } from 'esbuild'
import { strToU8, zipSync } from 'fflate'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const { name, version } = JSON.parse(await readFile('package.json', 'utf8'))
const options = [1, 2, 3, 4].flatMap(n => {
  const prefix = `Agent ${n}`
  return [
    { id: `name${n}`, label: `${prefix} name`, type: 'string', placeholder: 'review', description: 'Unique short ID. Leave this slot empty to disable it.' },
    { id: `card${n}`, label: `${prefix} card URL`, type: 'string', placeholder: 'https://example.com/.well-known/agent-card.json' },
    { id: `url${n}`, label: `${prefix} JSON-RPC URL`, type: 'string', placeholder: 'https://example.com/rpc', description: 'Optional for public discovery. Required with a token. Must match an interface on the card.' },
    { id: `token${n}`, label: `${prefix} bearer token`, type: 'string', secret: true, description: 'Optional. Bind this credential to the configured addresses on first use.' },
    { id: `auto${n}`, label: `${prefix} auto-send`, type: 'boolean', default: false, description: 'Allow explicitly addressed requests without a per-message confirmation.' },
    { id: `source${n}`, label: `${prefix} source access`, type: 'boolean', default: false, description: 'Allow attaching a bounded source excerpt from this project.' },
  ]
})
const manifest = {
  name, version, type: 'module',
  openchamber: {
    apiVersion: 1,
    engines: { openchamber: '>=2.12.0' },
    contributes: { panel: { id: name, name: 'A2A', icon: 'globe' }, opencodePlugin: { entry: 'plugin', options } },
  },
}
const bundle = await build({
  entryPoints: ['src/index.ts'], platform: 'node', target: 'node24', format: 'esm',
  bundle: true, write: false, minify: true, legalComments: 'inline',
  banner: { js: "import { createRequire as __importRequire } from 'node:module'; const require = __importRequire(import.meta.url);" },
})
const entries = {
  'package.json': strToU8(JSON.stringify(manifest, null, 2)),
  'plugin/index.js': bundle.outputFiles[0].contents,
  'LICENSE-a2a-sdk.txt': await readFile('node_modules/@a2a-js/sdk/LICENSE'),
}
await mkdir('dist/unpacked/plugin', { recursive: true })
for (const [path, bytes] of Object.entries(entries)) await writeFile(`dist/unpacked/${path}`, bytes)
// Pin the ZIP timestamp so rebuilding for verification keeps the same archive.
await writeFile(`dist/${name}.zip`, zipSync(entries, { mtime: new Date(1980, 0, 1) }))
