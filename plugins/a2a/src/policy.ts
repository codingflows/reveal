import { open, realpath } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { checkBinding, digest, record, type Call, type Host, type Profile } from './config.ts'

export type Excerpt = { file: string; start: number; end: number }
const maxBytes = 16_384
const sensitive = /-----BEGIN [^-\r\n]*PRIVATE KEY-----|\b(?:bearer\s+\S{6,}|(?:password|api[_-]?key|access[_-]?token|secret)\s*[:=]\s*["']?[^\s"']{5,}|gh[pousr]_[a-z0-9]{20,}|sk-[a-z0-9_-]{16,}|AKIA[A-Z0-9]{16})/i

function inspect(text: string, ctx: Host) {
  if (!text.trim() || Buffer.byteLength(text) > maxBytes) throw new Error('A2A input must be 1–16384 bytes.')
  const includesCredential = Object.entries(ctx.options).some(([key, value]) =>
    /^token[1-4]$/.test(key) && typeof value === 'string' && value.trim() && text.includes(value.trim()))
  if (sensitive.test(text) || includesCredential || /[\0\u202a-\u202e\u2066-\u2069]/.test(text)) {
    throw new Error('A2A blocked sensitive or unsafe content. Remove it before sending.')
  }
}

export function parseExcerpt(value: unknown): Excerpt | undefined {
  if (value === undefined) return
  if (!record(value) || typeof value.file !== 'string' || typeof value.start !== 'number' || typeof value.end !== 'number'
    || !Number.isSafeInteger(value.start) || !Number.isSafeInteger(value.end)
    || value.start < 1 || value.end < value.start || value.end - value.start >= 150) {
    throw new Error('Choose one source file and a range of at most 150 lines.')
  }
  return { file: value.file, start: value.start, end: value.end }
}

async function permission(ctx: Host, call: Call, action: string, resource: string) {
  await ctx.permission.assert({
    sessionID: call.sessionID, agent: call.agent, action, resources: [resource], save: [],
    source: { type: 'tool', messageID: call.messageID, id: call.id },
  })
}

async function source(ctx: Host, call: Call, agent: Profile, excerpt: Excerpt) {
  if (!agent.source) throw new Error('This agent cannot collect source. Provide a snippet explicitly instead.')
  const { file, start, end } = excerpt
  if (!/^[a-z0-9_./ -]+\.(?:[cm]?[jt]sx?|py|go|rs|rb|java|kt|swift|cs|c|cpp|h|css|vue|svelte|php|sql)$/i.test(file)
    || isAbsolute(file) || file.split('/').some(part => !part || part.startsWith('.')
      || /^(node_modules|vendor|credentials?|secrets?|private|passwords?)([._-]|$)/i.test(part))) {
    throw new Error('Choose a permitted relative project source path.')
  }
  const base = await realpath(ctx.location.directory)
  const target = resolve(base, file)
  const canonical = await realpath(target)
  if (canonical !== target || relative(base, canonical).split(sep)[0] === '..' || isAbsolute(relative(base, canonical))) {
    throw new Error('A2A refuses links and paths outside this project.')
  }
  await permission(ctx, call, 'read', canonical)
  const handle = await open(canonical, 'r')
  try {
    const stats = await handle.stat()
    if (!stats.isFile() || stats.size > 512 * 1024 || stats.nlink > 1 || await realpath(target) !== canonical) {
      throw new Error('Choose a regular project file under 512 KiB.')
    }
    const code = await handle.readFile('utf8')
    const lines = code.split(/\r?\n/)
    if (end > lines.length) throw new Error('Source range exceeds file length.')
    return `\n\n${file}:${start}-${end}\n${lines.slice(start - 1, end).join('\n')}`
  } finally {
    await handle.close()
  }
}

async function ask(ctx: Host, call: Call, signal: AbortSignal, title: string, description: string, mode: 'once' | 'bind' | 'compose' = 'once') {
  signal.throwIfAborted()
  const sessionID = call.sessionID
  const form = await ctx.session.form.create({
    sessionID, title, fields: [mode === 'compose'
      ? { type: 'string', key: 'text', required: true, title: 'Task text or snippet to share', description, maxLength: maxBytes }
      : { type: 'string', key: 'decision', required: true, title: mode === 'bind' ? 'Profile authorization' : 'Confirm once', description,
        options: [{ value: 'deny', label: 'Decline' }, { value: 'allow', label: mode === 'bind' ? 'Trust these settings' : 'Allow once' }] }],
  })
  const ref = { sessionID, formID: form.id }
  const until = AbortSignal.any([signal, AbortSignal.timeout(180_000)])
  let pending = true
  try {
    while (!until.aborted) {
      const { state } = await ctx.session.form.get(ref)
      if (state.status === 'pending') {
        await sleep(400, undefined, { signal: until })
        continue
      }
      pending = false
      until.throwIfAborted()
      if (state.status !== 'answered') break
      if (mode === 'compose' && typeof state.answer.text === 'string') return state.answer.text
      if (mode !== 'compose' && state.answer.decision === 'allow') return ''
      break
    }
    throw new Error('A2A declined or expired. Nothing sent.')
  } finally {
    if (pending) await ctx.session.form.cancel({ ...ref, message: 'A2A request expired or stopped.' })
  }
}

export async function authorize(ctx: Host, call: Call, signal: AbortSignal, agent: Profile, operation: string) {
  await permission(ctx, call, 'reveal_a2a', `${operation} ${agent.name} ${agent.card}`)
  if (agent.needsBinding) {
    await ask(ctx, call, signal, `Authorize A2A profile ${agent.name}`,
      `Use ${agent.token ? 'the stored bearer token' : 'no token'} for ${agent.card} and ${agent.url ?? 'its same-origin RPC endpoint'}? Auto-send: ${agent.auto}. Source access: ${agent.source}.`, 'bind')
  }
  signal.throwIfAborted()
  await checkBinding(ctx, agent, agent.needsBinding)
}

// Only the latest, explicitly addressed directive can be sent automatically.
// The model chooses a destination and optional range, never the outbound text.
export async function prepare(ctx: Host, call: Call, agent: Profile, signal: AbortSignal, excerpt?: Excerpt, handle?: string) {
  const messages = await ctx.session.context({ sessionID: call.sessionID })
  const last = messages.findLast(m => m.type === 'user' || m.type === 'synthetic')
  const prompt = last?.type === 'user' && !last.metadata?.['openchamber.promptedBy'] && !last.metadata?.schedule ? last : undefined
  const addressed = prompt?.text.match(/^a2a ([a-z][a-z0-9_-]*)(?: (a2a_[a-f0-9]+))?:[ \t]*([\s\S]+)$/)
  if (addressed && (addressed[1] !== agent.name || addressed[2] !== handle)) {
    throw new Error('A2A target or task does not match the user directive.')
  }
  const key = addressed && prompt ? 'sent/' + digest(agent.bindingKey, call.sessionID, prompt.id) : undefined
  if (key && await ctx.storage.get(key)) throw new Error('This request was already submitted. Use list or get.')
  const destination = `${agent.name} (${agent.url ?? agent.card})${handle ? ' / ' + handle : ''}`
  const body = addressed?.[3] ?? await ask(ctx, call, signal, `Compose for ${agent.name}`, destination, 'compose')
  const text = body + (excerpt ? await source(ctx, call, agent, excerpt) : '')
  inspect(text, ctx)
  if (!agent.auto || !addressed) await ask(ctx, call, signal, `Send to ${agent.name}?`, `${destination}\n\n${text}`)
  signal.throwIfAborted()
  return { text, key }
}

export async function confirmCancel(ctx: Host, call: Call, signal: AbortSignal, agent: Profile, handle: string) {
  await ask(ctx, call, signal, 'Cancel remote A2A task?', `${agent.name} / ${handle}\nThis asks the remote agent to stop working.`)
}
