import { randomUUID } from 'node:crypto'
import { SendMessageRequest, TaskState, type Part, type Task } from '@a2a-js/sdk'
import { ClientFactory, DefaultAgentCardResolver, JsonRpcTransportFactory } from '@a2a-js/sdk/client'
import { address, checkBinding, pinRoute, type Host, type Profile } from './config.ts'

export type RemoteTask = { id: string; contextId: string; endpoint: string }
export type Outcome = { task?: RemoteTask; state: string; text: string }
export const pending = (state: string) => state === 'submitted' || state === 'working'
export const interrupted = (state: string) => state === 'input_required' || state === 'auth_required'

export class RemoteError extends Error {
  constructor(message: string, readonly transient = false) {
    super(message)
  }
}

const maxResponse = 2 * 1024 * 1024

// The SDK calls the discovery and transport fetchers separately. Neither may
// follow a redirect or use credentials at a URL chosen by a remote response.
function restrictedFetch(agent: Profile, expected: string, stop: AbortSignal): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init)
    if (request.url !== expected) throw new RemoteError('Unexpected A2A destination.')
    const headers = new Headers(request.headers)
    if (agent.token) headers.set('authorization', `Bearer ${agent.token}`)
    const signal = AbortSignal.any([stop, request.signal, AbortSignal.timeout(20_000)])
    const response = await fetch(request, { headers, signal, redirect: 'error', credentials: 'omit' })
    if (!response.ok) {
      await response.body?.cancel()
      throw new RemoteError(`A2A HTTP ${response.status}.`, response.status === 429 || response.status >= 500)
    }
    const chunks: Uint8Array[] = []
    let total = 0
    if (response.body) {
      for await (const chunk of response.body) {
        total += chunk.byteLength
        if (total > maxResponse) throw new RemoteError('A2A response exceeded 2 MiB.')
        chunks.push(chunk)
      }
    }
    return new Response(Buffer.concat(chunks), { headers: response.headers })
  }
}

function output(parts: Part[], agent: Profile) {
  const result = parts.map(part => part.content?.$case === 'text' ? part.content.value : '[non-text part omitted]').join('\n')
  const safe = agent.token ? result.replaceAll(agent.token, '[redacted]') : result
  return safe.length > 16_384 ? safe.slice(0, 16_384) + '\n[truncated]' : safe
}

function taskResult(task: Task, endpoint: string, agent: Profile, prior?: RemoteTask): Outcome {
  const state = task.status?.state
  if (!task.id || !task.contextId || !state || state === TaskState.UNRECOGNIZED || !TaskState[state]) {
    throw new RemoteError('A2A returned an invalid task.')
  }
  if (prior && (prior.id !== task.id || prior.contextId !== task.contextId)) {
    throw new RemoteError('A2A returned a different task or context.')
  }
  const parts = task.artifacts.flatMap(artifact => artifact.parts)
  parts.push(...(task.status?.message?.parts ?? []))
  return {
    task: { id: task.id, contextId: task.contextId, endpoint },
    state: TaskState[state].slice('TASK_STATE_'.length).toLowerCase(),
    text: output(parts, agent),
  }
}

export async function connect(ctx: Host, agent: Profile, signal: AbortSignal) {
  await checkBinding(ctx, agent)
  const resolver = new DefaultAgentCardResolver({ fetchImpl: restrictedFetch(agent, agent.card, signal) })
  const card = await resolver.resolve(agent.card, agent.card).catch(safeError)
  const rpc = card.supportedInterfaces?.find(item => item.protocolBinding === 'JSONRPC'
    && item.protocolVersion === '1.0' && (!agent.url || address(item.url) === agent.url))
  if (!rpc) throw new RemoteError('Agent Card lacks a matching A2A 1.0 JSON-RPC interface.')
  const endpoint = address(rpc.url)
  if (new URL(endpoint).origin !== new URL(agent.card).origin) throw new RemoteError('Cross-origin A2A endpoint refused.')
  if (card.securityRequirements?.length && !card.securityRequirements.some(requirement => {
    const names = Object.keys(requirement.schemes)
    if (!names.length) return true
    const scheme = names.length === 1 && names[0] ? card.securitySchemes?.[names[0]]?.scheme : undefined
    return agent.token && scheme?.$case === 'httpAuthSecurityScheme' && scheme.value.scheme.toLowerCase() === 'bearer'
  })) throw new RemoteError('Agent requires missing or unsupported credentials.')
  if (card.capabilities?.extensions?.some(item => item.required)) {
    throw new RemoteError('Agent requires an unsupported A2A extension.')
  }
  const acceptsText = (mode: string) => /^(text|text\/plain|text\/\*|\*\/\*)(;|$)/i.test(mode)
  if (card.defaultInputModes?.length && !card.defaultInputModes.some(acceptsText)
    && !card.skills?.some(skill => skill.inputModes?.some(acceptsText))) {
    throw new RemoteError('This A2A agent does not accept plain text.')
  }
  const transport = new JsonRpcTransportFactory({ fetchImpl: restrictedFetch(agent, endpoint, signal) })
  const client = await new ClientFactory({ transports: [transport] })
    .createFromAgentCard({ ...card, supportedInterfaces: [rpc] }).catch(safeError)
  signal.throwIfAborted()
  await checkBinding(ctx, agent)
  await pinRoute(ctx, agent, endpoint, rpc.tenant ?? '')

  function assertEndpoint(task?: RemoteTask) {
    if (task && task.endpoint !== endpoint) throw new RemoteError('Task endpoint changed. Tracking paused.')
    signal.throwIfAborted()
  }
  return {
    endpoint,
    async send(text: string, task?: RemoteTask): Promise<Outcome> {
      assertEndpoint(task)
      const data = SendMessageRequest.fromJSON({
        message: {
          messageId: randomUUID(), role: 'ROLE_USER', parts: [{ text }],
          taskId: task?.id, contextId: task?.contextId,
        },
        configuration: { returnImmediately: true, acceptedOutputModes: ['text/plain'] },
      })
      const result = await client.sendMessage(data, { signal }).catch(safeError)
      if ('status' in result) return taskResult(result, endpoint, agent, task)
      if (!result.messageId || !result.parts.length) throw new RemoteError('A2A returned an empty message.')
      return { state: 'message', text: output(result.parts, agent) }
    },
    async read(task: RemoteTask, cancel = false) {
      assertEndpoint(task)
      const params = { id: task.id, tenant: rpc.tenant ?? '' }
      const result = cancel ? await client.cancelTask({ ...params, metadata: undefined }, { signal }).catch(safeError)
        : await client.getTask({ ...params, historyLength: 0 }, { signal }).catch(safeError)
      return taskResult(result, endpoint, agent, task)
    },
  }
}

// Server errors can echo request bodies or credentials. Only expose local error categories.
function safeError(error: unknown): never {
  if (error instanceof RemoteError) throw error
  throw new RemoteError('A2A request failed. Check connectivity, credentials and the remote task.', true)
}
