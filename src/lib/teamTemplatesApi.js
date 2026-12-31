import { getApiBase } from './signApi'

function candidates() {
  const list = []
  const push = (u) => {
    const s = String(u || '').trim().replace(/\/+$/, '')
    if (s && !list.includes(s)) list.push(s)
  }
  const envUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_TEAM_TEMPLATES_API : ''
  push(envUrl)
  const base = getApiBase()
  if (base) push(`${base}/team-templates`)
  push('https://zhihuipaiban.top/team-templates')
  push('https://then-goose-d6gzghpg62c110513-14375014.ap-shanghai.app.tcloudbase.com/team-templates')
  push('https://then-goose.service.tcloudbase.com/team-templates')
  push('https://then-goose.api.tcloudbasegateway.com/v1/functions/team-templates')
  return list
}

async function requestTeam(payload) {
  const urls = candidates()
  let lastError = ''
  for (const url of urls) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null
    let res
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined,
      })
    } catch (e) {
      if (timer) clearTimeout(timer)
      lastError = e?.message || '网络异常'
      continue
    }
    if (timer) clearTimeout(timer)
    const data = await res.json().catch(() => null)
    if (res.ok && data && data.ok) return data
    if (data && data.ok === false && data.error) throw new Error(data.error)
    lastError = data?.error || `HTTP ${res.status}`
  }
  throw new Error(lastError || '企业模板服务不可用')
}

export async function fetchTeamTemplates(tenantKey, adminKey, userId) {
  return requestTeam({ action: 'list', tenantKey, adminKey: adminKey || '', userId: userId || '' })
}

export async function publishTeamTemplate({ tenantKey, template, operator, category, adminKey, userId }) {
  return requestTeam({
    action: 'save',
    tenantKey,
    id: template?.id,
    name: template?.name,
    template,
    operator,
    category,
    adminKey: adminKey || '',
    userId: userId || '',
  })
}

export async function reviewTeamTemplate({ tenantKey, id, decision, reason, adminKey, userId }) {
  return requestTeam({
    action: 'review',
    tenantKey,
    id,
    decision,
    reason: reason || '',
    adminKey: adminKey || '',
    userId: userId || '',
  })
}

export async function removeTeamTemplate({ tenantKey, id, userId, adminKey }) {
  return requestTeam({
    action: 'delete',
    tenantKey,
    id,
    userId: userId || '',
    adminKey: adminKey || '',
  })
}

export async function trackUsageEvent({ tenantKey, userKey, event }) {
  return requestTeam({ action: 'track', tenantKey, userKey, event })
}

export async function fetchUsageStats({ tenantKey, adminKey, userId }) {
  return requestTeam({ action: 'stats', tenantKey, adminKey: adminKey || '', userId: userId || '' })
}

export async function fetchAdminStatus({ tenantKey, userId }) {
  return requestTeam({ action: 'adminStatus', tenantKey, userId: userId || '' })
}

export async function fetchAdminList({ tenantKey, userId, adminKey }) {
  return requestTeam({ action: 'adminList', tenantKey, userId: userId || '', adminKey: adminKey || '' })
}

export async function addTeamAdmin({ tenantKey, userId, adminKey, targetUserId }) {
  return requestTeam({
    action: 'adminAdd',
    tenantKey,
    userId: userId || '',
    adminKey: adminKey || '',
    targetUserId,
  })
}

export async function removeTeamAdmin({ tenantKey, userId, adminKey, targetUserId }) {
  return requestTeam({
    action: 'adminRemove',
    tenantKey,
    userId: userId || '',
    adminKey: adminKey || '',
    targetUserId,
  })
}
