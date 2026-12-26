import { createHash, randomUUID } from 'node:crypto'
import { stat } from 'node:fs/promises'
import type { Plugin } from '@opencode/plugin'

export type Host = Plugin.Context
export type Call = Parameters<Awaited<ReturnType<Host['tool']['list']>>[number]['execute']>[1]
export type SessionID = Call['sessionID']

export type Profile = {
  name: string
  card: string
  url?: string
  token?: string
  auto: boolean
  source: boolean
  revision: string
  bindingKey: string
  needsBinding: boolean
}

export function digest(...values: string[]) {
  return createHash('sha256').update(JSON.stringify(values)).digest('hex')
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function address(input: string) {
  if (!URL.canParse(input)) throw new Error('Invalid A2A URL.')
  const url = new URL(input)
  const loopback = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) {
    throw new Error('Use HTTPS or a loopback HTTP address.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('A2A URLs must not contain credentials, queries or fragments.')
  }
  return url.href
}

function field(value: unknown) {
  if (value === undefined) return ''
  if (typeof value !== 'string') throw new Error('Invalid profile setting.')
  return value.trim()
}

export async function profiles(ctx: Host) {
  const folder = new URL('.', import.meta.url)
  const installed = await stat(folder)
  // The host owns the installed directory. A fresh installation must not revive an old grant.
  const install = digest(folder.href, String(installed.birthtimeMs), String(installed.ino))
  const scope = digest(install, ctx.location.project.id, ctx.location.directory, ctx.location.workspaceID ?? '')
  const agents = new Map<string, Profile>()
  const errors: string[] = []
  const duplicate = new Set<string>()
  for (let slot = 1; slot <= 4; slot++) {
    const key = `profile/${scope}/${slot}`
    const prior = await ctx.storage.get(key)
    const options: Readonly<Record<string, unknown>> = ctx.options
    try {
      const name = field(options[`name${slot}`])
      if (!name) {
        if (prior !== undefined) await ctx.storage.remove(key)
        continue
      }
      if (!/^[a-z][a-z0-9_-]{0,31}$/.test(name)) throw new Error('Use a short lowercase agent name.')
      if (duplicate.has(name) || agents.has(name)) {
        agents.delete(name)
        duplicate.add(name)
        throw new Error('Duplicate agent name.')
      }
      const card = address(field(options[`card${slot}`]))
      const rpc = field(options[`url${slot}`])
      const url = rpc ? address(rpc) : undefined
      const token = field(options[`token${slot}`]) || undefined
      if (url && new URL(url).origin !== new URL(card).origin) throw new Error('Card and RPC origins must match.')
      if (token && (!url || !/^[\x21-\x7E]+$/.test(token))) throw new Error('Check the bearer token and pin its RPC URL.')
      const auto = options[`auto${slot}`] === true
      const source = options[`source${slot}`] === true
      const fingerprint = digest(install, name, card, url ?? '', token ?? '', String(auto), String(source))
      const saved = record(prior) && prior.fingerprint === fingerprint ? prior : undefined
      const revision = typeof saved?.revision === 'string' ? saved.revision : randomUUID()
      const needsBinding = saved ? saved.bound !== true : Boolean(token || prior)
      if (!saved) await ctx.storage.set(key, { fingerprint, revision, bound: !needsBinding })
      agents.set(name, { name, card, url, token, auto, source, revision, bindingKey: key, needsBinding })
    } catch (error) {
      errors.push(`Agent ${slot}: ${error instanceof Error ? error.message : 'Invalid profile.'}`)
    }
  }
  return { agents, errors, scope }
}

export async function checkBinding(ctx: Host, agent: Profile, approve = false) {
  const saved = await ctx.storage.get(agent.bindingKey)
  if (!record(saved) || saved.revision !== agent.revision) throw new Error('Profile changed. Reload the A2A extension.')
  if (saved.bound === true) return
  if (!approve || typeof saved.fingerprint !== 'string') throw new Error('A2A profile requires authorization.')
  await ctx.storage.set(agent.bindingKey, { fingerprint: saved.fingerprint, revision: agent.revision, bound: true })
  agent.needsBinding = false
}

// A public card may advertise multiple agents on one origin. Freeze the chosen
// route (including tenant) for this profile revision, also across reloads.
export async function pinRoute(ctx: Host, agent: Profile, endpoint: string, tenant: string) {
  const key = agent.bindingKey + '/route'
  const prior = await ctx.storage.get(key)
  const route = digest(endpoint, tenant)
  if (record(prior) && prior.revision === agent.revision) {
    if (prior.route !== route) throw new Error('A2A route changed. Review the profile and pin the new RPC URL.')
    return
  }
  await ctx.storage.set(key, { revision: agent.revision, route })
}
