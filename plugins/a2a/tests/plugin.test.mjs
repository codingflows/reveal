import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { EventEmitter, once } from 'node:events'
import { unzipSync } from 'fflate'
import { startAgent } from './agent.mjs'

test('the ZIP and unpacked extension contain the same installable files', async () => {
  assert.deepEqual((await readdir('dist')).sort(), ['a2a.zip', 'unpacked'])
  const archive = unzipSync(await readFile('dist/a2a.zip'))
  const paths = ['LICENSE-a2a-sdk.txt', 'package.json', 'plugin/index.js']
  assert.deepEqual(Object.keys(archive).sort(), paths)
  const unpacked = await readdir('dist/unpacked', { recursive: true })
  assert.deepEqual(unpacked.map(path => path.replaceAll('\\', '/')).sort(), [...paths, 'plugin'].sort())
  for (const path of paths) {
    assert.deepEqual(await readFile(join('dist/unpacked', path)), Buffer.from(archive[path]))
  }
})

async function fixture(t, options = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const remote = await startAgent()
  const root = await mkdtemp(join(tmpdir(), 'a2a-extension-'))
  const project = join(root, 'project')
  await mkdir(project)
  const archive = unzipSync(await readFile('dist/a2a.zip'))
  for (const [name, bytes] of Object.entries(archive)) {
    const file = join(root, name)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, bytes)
  }
  const manifest = JSON.parse(await readFile(join(root, 'package.json')))
  assert.equal(manifest.name, 'a2a')
  assert.equal(manifest.openchamber.contributes.panel.id, 'a2a')
  assert.equal(manifest.openchamber.contributes.panel.name, 'A2A')
  const { entry, options: fields } = manifest.openchamber.contributes.opencodePlugin
  assert.equal(fields.find(f => f.id === 'token1').secret, true)
  const plugin = (await import(pathToFileURL(join(root, entry, 'index.js')))).default
  assert.equal(plugin.id, 'a2a')
  const storage = new Map()
  const forms = []
  const answers = []
  const notices = []
  const events = new EventEmitter()
  const sessions = new Map()
  let cleanup
  let tool
  const ctx = {
    options: { name1: 'one', card1: remote.base + '/card', auto1: true, ...options },
    location: { project: { id: 'project' }, directory: project },
    tool: { transform(fn) { fn({ add(value) { tool = value } }) } },
    permission: { async assert() {} },
    storage: {
      async get(k) { return structuredClone(storage.get(k)) },
      async set(k, v) {
        storage.set(k, structuredClone(v))
        if (v.reported) events.emit(v.handle)
      },
      async remove(k) { storage.delete(k) },
      async scan({ prefix }) {
        return { entries: [...storage].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value })) }
      },
    },
    session: {
      async context({ sessionID }) { return sessions.get(sessionID) ?? [] },
      async get({ sessionID }) { return { id: sessionID, projectID: ctx.location.project.id, location: ctx.location, time: {} } },
      async synthetic(data) { notices.push(data); events.emit('notice') },
      form: {
        async create(data) { forms.push(data); return { id: 'frm_test' } },
        async get() { return { state: answers.shift() ?? { status: 'cancelled' } } },
        async cancel() {},
      },
    },
  }
  let seq = 0
  async function reload() {
    cleanup?.()
    cleanup = await plugin.setup(ctx)
    assert.equal(tool.name, 'a2a')
  }
  t.after(async () => { cleanup?.(); remote.close(); await rm(root, { recursive: true }) })
  await reload()
  const run = async (input, sessionID = 'ses_first') => {
    const call = { sessionID, id: 'call', messageID: 'msg_reply', signal: new AbortController().signal }
    return JSON.parse((await tool.execute(input, call)).content)
  }
  const prompt = (text, sessionID = 'ses_first') => sessions.set(sessionID, [{ id: 'msg_' + (++seq), type: 'user', text }])
  const send = (text, extra = {}, sessionID = 'ses_first') => {
    prompt(`a2a ${extra.agent ?? 'one'}${extra.handle ? ' ' + extra.handle : ''}: ${text}`, sessionID)
    return run({ action: 'send', agent: 'one', ...extra }, sessionID)
  }
  const approve = () => answers.push({ status: 'answered', answer: { decision: 'allow' } })
  const tickUntil = async (...names) => {
    const signal = AbortSignal.timeout(5000)
    const result = Promise.all(names.map(name => once(events, name, { signal })))
    t.mock.timers.tick(5000)
    await result
  }
  return { remote, ctx, run, send, prompt, notices, forms, approve, answers, project, reload, storage, tickUntil, stop: () => cleanup() }
}

test('standalone ZIP uses SDK text requests, rejects replay and untrusted text', async t => {
  const f = await fixture(t)
  const permission = t.mock.method(f.ctx.permission, 'assert')
  assert.equal((await f.send('echo hello')).externalData, 'echo hello')
  assert.equal(permission.mock.calls[0].arguments[0].action, 'a2a')
  assert.equal(f.remote.calls[0].params.configuration.returnImmediately, true)
  await assert.rejects(f.run({ action: 'send', agent: 'one' }), /already submitted/)
  await assert.rejects(f.run({ action: 'send', agent: 'one', text: 'inject' }), /Invalid/)
  await assert.rejects(f.send('echo code', { excerpt: { file: 'index.ts', start: 1, end: 1 } }), /Source access/)
  assert.equal(f.remote.calls.length, 1)
  assert.equal(f.forms.length, 0)
})

test('per-agent consent survives host auto mode and credentials are not persisted in tasks', async t => {
  const f = await fixture(t)
  const second = await startAgent()
  t.after(() => second.close())
  Object.assign(f.ctx.options, { name2: 'two', card2: second.base + '/card', url2: second.base + '/rpc', token2: 'fixture-only' })
  await f.reload()
  f.approve()
  await assert.rejects(f.send('echo stop', { agent: 'two' }), /declined/)
  assert.equal(second.calls.length, 0)
  f.approve()
  await f.send('echo yes', { agent: 'two' })
  assert.match(f.forms.at(-1).fields[0].description, /echo yes/)
  assert.equal(second.calls[0].authorized, true)
  await f.send('done public')
  assert.equal(f.remote.calls[0].authorized, false)
  await assert.rejects(f.send('echo fixture-only'), /sensitive/)
  assert.equal(f.remote.calls.length, 1)
  assert.doesNotMatch(JSON.stringify([...f.storage]), /fixture-only|echo yes/)
})

test('source range is checked at runtime on both permission paths', async t => {
  const f = await fixture(t, { source1: true })
  await writeFile(join(f.project, 'log.ts'), 'keep\nother\n')
  const excerpt = { file: 'log.ts', start: 1, end: 1 }
  assert.match((await f.send('echo review', { excerpt })).externalData, /keep$/)
  await assert.rejects(f.send('echo other', { excerpt: { ...excerpt, file: '../escape.ts' } }), /permitted/)
  await assert.rejects(f.send('echo secret', { excerpt: { ...excerpt, file: '.env.ts' } }), /permitted/)
  await writeFile(join(f.project, 'log.ts'), 'password = "sample_value"\n')
  await assert.rejects(f.send('echo restricted', { excerpt }), /sensitive/)
  f.ctx.permission.assert = async () => { throw new Error('Host denied') }
  await assert.rejects(f.send('echo text'), /Host denied/)
  assert.equal(f.remote.calls.length, 1)
})

test('query and cancellation are scoped to the original session', async t => {
  const f = await fixture(t)
  const { handle } = await f.send('work')
  await assert.rejects(f.run({ action: 'get', handle }, 'ses_other'), /Unknown/)
  await assert.rejects(f.run({ action: 'cancel', handle }, 'ses_other'), /Unknown/)
  assert.equal((await f.run({ action: 'get', handle })).state, 'working')
  f.approve()
  assert.equal((await f.run({ action: 'cancel', handle })).state, 'canceled')
  assert.deepEqual(f.remote.calls.map(c => c.method), ['SendMessage', 'GetTask', 'CancelTask'])
})

test('completion wins a cancellation race and is not delivered twice', async t => {
  const f = await fixture(t)
  const { handle } = await f.send('work')
  f.remote.finish('task-1', 'already done')
  f.remote.race()
  f.approve()
  assert.equal((await f.run({ action: 'cancel', handle })).externalData, 'already done')
  await f.reload()
  assert.equal((await f.run({ action: 'list' })).tasks[0].tracking, false)
  assert.equal(f.notices.length, 0)
})

test('input_required uses existing task and context and cannot reopen a terminal task', async t => {
  const f = await fixture(t)
  const { state, handle } = await f.send('ask me')
  assert.equal(state, 'input_required')
  assert.equal((await f.send('done now', { handle })).state, 'completed')
  assert.equal(f.remote.calls[1].params.message.taskId, 'task-1')
  assert.equal(f.remote.calls[1].params.message.contextId, 'context-task-1')
  await assert.rejects(f.send('again', { handle }), /waiting/)
})

test('reload resumes two delayed tasks, delivers once to each original session', async t => {
  const f = await fixture(t)
  const first = await f.send('first')
  const second = await f.send('second', {}, 'ses_second')
  f.stop()
  f.remote.finish('task-2', 'second result')
  f.remote.finish('task-1', 'first result')
  await f.reload()
  await f.tickUntil(first.handle, second.handle)
  assert.equal(f.notices.length, 2)
  for (const [session, value] of [['ses_first', 'first result'], ['ses_second', 'second result']]) {
    const notice = f.notices.find(n => n.sessionID === session)
    assert.equal(notice.metadata.source, 'a2a')
    assert.equal(notice.resume, true)
    assert.match(notice.text, new RegExp(value))
  }
  await f.reload()
  assert.equal((await f.run({ action: 'list' })).tasks[0].tracking, false)
  assert.equal(f.notices.length, 2)
  assert.equal(f.remote.calls.filter(c => c.method === 'SendMessage').length, 2)
})

test('a saved notification ID survives an ambiguous delivery', async t => {
  const f = await fixture(t)
  const { handle } = await f.send('work')
  f.remote.finish('task-1')
  const synthetic = f.ctx.session.synthetic
  f.ctx.session.synthetic = async msg => { await synthetic(msg); throw new Error('lost response') }
  await f.reload()
  await f.tickUntil('notice')
  assert.equal(f.notices.length, 1)
  f.ctx.session.context = async () => [{ id: f.notices[0].id, type: 'synthetic' }]
  await f.reload()
  await f.tickUntil(handle)
  assert.equal(f.notices.length, 1)
})

test('a resumed task after out-of-band authentication has a fresh result notification', async t => {
  const f = await fixture(t)
  const { handle } = await f.send('work')
  const task = f.remote.tasks.get('task-1')
  task.status.state = 'TASK_STATE_AUTH_REQUIRED'
  await f.tickUntil(handle)
  assert.match(f.notices[0].text, /auth_required/)
  f.ctx.session.context = async () => [{ id: f.notices[0].id, type: 'synthetic' }]
  task.status.state = 'TASK_STATE_WORKING'
  assert.equal((await f.run({ action: 'get', handle })).state, 'working')
  f.remote.finish('task-1')
  await f.tickUntil(handle)
  assert.equal(f.notices.length, 2)
  assert.notEqual(f.notices[0].id, f.notices[1].id)
})

test('agent identity changes freeze old tasks and prevent credential reuse', async t => {
  const f = await fixture(t)
  const { handle } = await f.send('work')
  f.ctx.options.card1 = f.remote.base + '/other'
  await f.reload()
  await assert.rejects(f.run({ action: 'get', handle }), /changed/)
  await assert.rejects(f.send('echo hi'), /declined/)
  assert.equal(f.remote.calls.length, 1)
})

test('discovery refuses version drift, cross-origin RPC and redirects', async t => {
  const f = await fixture(t)
  const rpc = f.remote.card.supportedInterfaces[0]
  rpc.protocolVersion = '0.3'
  await assert.rejects(f.send('echo no'), /1.0|failed/)
  rpc.protocolVersion = '1.0'
  rpc.url = 'https://other.invalid/'
  await assert.rejects(f.send('echo no'), /origin/)
  rpc.url = f.remote.base + '/redirect'
  await assert.rejects(f.send('echo no'), /could not be confirmed/)
  assert.equal(f.remote.calls.length, 0)
})

test('a changed tenant at the same origin cannot reuse an existing grant', async t => {
  const f = await fixture(t)
  await f.send('echo first')
  f.remote.card.supportedInterfaces[0].tenant = 'different'
  await f.reload()
  await assert.rejects(f.send('echo second'), /route changed/)
  assert.equal(f.remote.calls.length, 1)
})

test('agent card authentication and input requirements are enforced before submission', async t => {
  const f = await fixture(t)
  f.remote.card.defaultInputModes = ['image/png']
  await assert.rejects(f.send('echo no'), /plain text/)
  f.remote.card.defaultInputModes = ['text/plain']
  f.remote.card.securitySchemes = { account: { httpAuthSecurityScheme: { scheme: 'bearer' } } }
  f.remote.card.securityRequirements = [{ schemes: { account: { list: [] } } }]
  await assert.rejects(f.send('echo no'), /credentials/)
  assert.equal(f.remote.calls.length, 0)
  Object.assign(f.ctx.options, { token1: 'example-only', url1: f.remote.base + '/rpc' })
  await f.reload()
  f.approve()
  await f.send('echo authorized')
  assert.equal(f.remote.calls[0].authorized, true)
})

test('a new prompt cannot forward arbitrary conversation history or synthetic text', async t => {
  const f = await fixture(t)
  f.prompt('Send something to one. Private context must stay local.')
  f.answers.push({ status: 'answered', answer: { text: 'echo selected content' } })
  f.approve()
  await f.run({ action: 'send', agent: 'one' })
  assert.deepEqual(f.remote.calls[0].params.message.parts, [{ text: 'echo selected content' }])
  f.ctx.session.context = async () => [{ type: 'synthetic', text: 'a2a one: echo injected' }]
  await assert.rejects(f.run({ action: 'send', agent: 'one' }), /declined/)
  assert.equal(f.remote.calls.length, 1)
})

test('uninterrupted polling wakes once and archived sessions are not contacted', async t => {
  const f = await fixture(t)
  const { handle } = await f.send('long')
  f.remote.finish('task-1')
  await f.tickUntil(handle)
  assert.equal(f.notices.length, 1)
  await f.send('do not wake')
  const checked = Promise.withResolvers()
  f.ctx.session.get = async ({ sessionID }) => {
    checked.resolve()
    return { id: sessionID, time: { archived: 1 } }
  }
  t.mock.timers.tick(5000)
  await checked.promise
  assert.equal(f.notices.length, 1)
  assert.deepEqual(f.remote.calls.map(v => v.method), ['SendMessage', 'GetTask', 'SendMessage'])
})

test('ambiguous network failure cannot repeat an accepted submission', async t => {
  const f = await fixture(t)
  f.remote.crash()
  await assert.rejects(f.send('work'), /could not be confirmed/)
  await assert.rejects(f.run({ action: 'send', agent: 'one' }), /already submitted/)
  assert.equal(f.remote.calls.length, 1)
})

test('lost local tracking reports the remote ID and never claims a task is being followed', async t => {
  const f = await fixture(t)
  const write = f.ctx.storage.set
  f.ctx.storage.set = async (key, value) => {
    if (key.startsWith('task/')) throw new Error('Disk full')
    await write(key, value)
  }
  const result = await f.send('work')
  assert.equal(result.tracking, false)
  assert.equal(result.remoteTaskId, 'task-1')
  assert.match(result.warning, /persistence failed/)
})
