import { createServer } from 'node:http'
import { once } from 'node:events'

// Wire-format fixture independent of the SDK under test.
export async function startAgent() {
  const calls = []
  const tasks = new Map()
  const card = {
    name: 'Independent agent', description: 'Text fixture', version: '1',
    defaultInputModes: ['text/plain'], defaultOutputModes: ['text/plain'], capabilities: {},
    skills: [{ id: 'review', name: 'Review', description: 'Text review', tags: ['review'] }],
  }
  let crash = false
  let cancelRace = false
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json')
    if (req.url === '/card') return res.end(JSON.stringify(card))
    if (req.url === '/redirect') {
      res.writeHead(307, { location: '/rpc' })
      return res.end()
    }
    if (req.url !== '/rpc') return res.writeHead(404).end()
    const parts = []
    for await (const chunk of req) parts.push(chunk)
    const { method, params, id } = JSON.parse(Buffer.concat(parts))
    calls.push({ method, params, authorized: !!req.headers.authorization })
    const reply = result => res.end(JSON.stringify({ jsonrpc: '2.0', id, result }))
    const failure = () => res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32002, message: 'Refused' } }))
    if (crash) return res.destroy()
    const status = state => ({ state: `TASK_STATE_${state}` })
    if (method === 'SendMessage') {
      const msg = params.message
      const text = msg.parts[0].text
      if (text.startsWith('echo')) {
        return reply({ message: { role: 'ROLE_AGENT', messageId: 'answer', parts: [{ text }] } })
      }
      const taskID = msg.taskId ?? `task-${tasks.size + 1}`
      const task = {
        id: taskID, contextId: `context-${taskID}`,
        status: status(text.startsWith('ask') ? 'INPUT_REQUIRED' : text.startsWith('done') ? 'COMPLETED' : 'WORKING'),
      }
      tasks.set(taskID, task)
      return reply({ task })
    }
    const task = tasks.get(params.id)
    if (!task) return failure()
    if (method === 'GetTask') return reply(task)
    if (method !== 'CancelTask' || cancelRace) return failure()
    task.status = status('CANCELED')
    return reply(task)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  card.supportedInterfaces = [{ protocolBinding: 'JSONRPC', protocolVersion: '1.0', url: base + '/rpc' }]
  return {
    card, base, calls, tasks, close() { server.close(); server.closeAllConnections() },
    crash() { crash = true },
    finish(id, text = 'Finished') {
      const task = tasks.get(id)
      task.status = { state: 'TASK_STATE_COMPLETED' }
      task.artifacts = [{ artifactId: 'report', parts: [{ text }] }]
    },
    race() { cancelRace = true },
  }
}
