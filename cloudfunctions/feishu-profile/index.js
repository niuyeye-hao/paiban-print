const https = require('https')

const DEFAULT_API_BASE = 'https://open.feishu.cn'
const DEFAULT_ALLOWED_TENANTS = '7615428792421223377,1acaf8ea56839c8d'

function requestJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url)
    const lib = u.protocol === 'http:' ? require('http') : https
    const body = options.body ? Buffer.from(options.body) : null
    const req = lib.request(
      {
        protocol: u.protocol,
        hostname: u.hostname,
        port: u.port || undefined,
        path: `${u.pathname}${u.search}`,
        method: options.method || 'GET',
        headers: {
          ...(options.headers || {}),
          ...(body ? { 'Content-Length': body.length } : {}),
        },
        timeout: 8000,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let data = null
          try {
            data = JSON.parse(text)
          } catch (e) {
            data = null
          }
          resolve({ status: res.statusCode || 0, data, text })
        })
      },
    )
    req.on('timeout', () => req.destroy(new Error('request timeout')))
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

let tokenCache = { token: '', expireAt: 0 }

async function getTenantToken(apiBase, appId, appSecret) {
  if (tokenCache.token && Date.now() < tokenCache.expireAt - 60000) return tokenCache.token
  const res = await requestJson(`${apiBase}/open-apis/auth/v3/tenant_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
  })
  const data = res.data
  if (res.status >= 400 || !data || data.code !== 0 || !data.tenant_access_token) {
    throw new Error(data?.msg || `获取 tenant_access_token 失败（HTTP ${res.status}）`)
  }
  tokenCache = {
    token: data.tenant_access_token,
    expireAt: Date.now() + (Number(data.expire) || 7200) * 1000,
  }
  return tokenCache.token
}

function parseBody(event) {
  if (!event) return {}
  if (typeof event === 'object' && !event.body && !event.httpMethod && !event.requestContext) return event
  let raw = event.body
  if (event.isBase64Encoded && typeof raw === 'string') {
    try {
      raw = Buffer.from(raw, 'base64').toString('utf8')
    } catch (e) {
      // ignore
    }
  }
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch (e) {
      return {}
    }
  }
  return raw && typeof raw === 'object' ? raw : event
}

function response(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
    },
    body: JSON.stringify(payload),
  }
}

async function fetchUserName(apiBase, token, ids) {
  const values = []
  ;(ids || []).forEach((v) => {
    const s = String(v || '').trim()
    if (s && !values.includes(s)) values.push(s)
  })
  if (!values.length) return { user: null, error: 'missing userId' }
  const errors = []
  for (const value of values) {
    const types = value.startsWith('ou_')
      ? ['open_id', 'union_id', 'user_id']
      : value.startsWith('on_')
        ? ['union_id', 'open_id', 'user_id']
        : ['user_id', 'open_id', 'union_id']
    for (const type of types) {
      try {
        const res = await requestJson(
          `${apiBase}/open-apis/contact/v3/users/${encodeURIComponent(value)}?user_id_type=${type}`,
          { headers: { Authorization: `Bearer ${token}` } },
        )
        const data = res.data
        if (res.status < 400 && data && data.code === 0 && data.data?.user) {
          const u = data.data.user
          const avatar =
            u.avatar?.avatar_240 || u.avatar?.avatar_72 || u.avatar?.avatar_origin || u.avatar?.avatar_thumb || ''
          return { user: { name: u.name || '', avatar }, error: '' }
        }
        errors.push(`${type}:${data?.code ?? res.status}:${data?.msg || ''}`)
      } catch (e) {
        errors.push(`${type}:${e?.message || 'request failed'}`)
      }
    }
  }
  return { user: null, error: errors.slice(0, 6).join(' | ') }
}

exports.main = async (event) => {
  const method = event?.httpMethod || event?.requestContext?.http?.method
  if (method === 'OPTIONS') {
    return { statusCode: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST,OPTIONS' }, body: '' }
  }
  const body = parseBody(event)
  const appId = process.env.FEISHU_APP_ID || ''
  const appSecret = process.env.FEISHU_APP_SECRET || ''
  const apiBase = (process.env.FEISHU_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '')
  if (!appId || !appSecret) {
    return response(200, { ok: false, error: '云函数未配置 FEISHU_APP_ID / FEISHU_APP_SECRET' })
  }
  const inputTenantKey = String(body.tenantKey || '').trim()
  const userId = String(body.userId || '').trim()
  try {
    const token = await getTenantToken(apiBase, appId, appSecret)
    let company = ''
    let tenantKey = inputTenantKey
    let tenantError = ''
    try {
      const res = await requestJson(`${apiBase}/open-apis/tenant/v2/tenant/query`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const t = res.data?.data?.tenant
      if (res.status < 400 && res.data?.code === 0 && t) {
        company = t.name || t.display_name || ''
        tenantKey = t.tenant_key || tenantKey
      } else {
        tenantError = `HTTP ${res.status} code=${res.data?.code} msg=${res.data?.msg || ''}`
      }
    } catch (e) {
      tenantError = e?.message || 'request failed'
    }
    const userRes = await fetchUserName(apiBase, token, [body.openId, userId, body.baseUserId])
    const user = userRes.user
    const allowedRaw = `${process.env.FEISHU_ALLOWED_TENANTS || ''},${DEFAULT_ALLOWED_TENANTS}`
    const allowed = [...new Set(allowedRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean))]
    const authorized = allowed.includes('*') || (tenantKey && allowed.includes(tenantKey))
    return response(200, {
      ok: true,
      tenantKey,
      company,
      userName: user?.name || '',
      avatar: user?.avatar || '',
      authorized,
      debug: {
        tenant: tenantError,
        user: userRes.error,
      },
    })
  } catch (e) {
    return response(200, { ok: false, error: e?.message || '获取飞书身份信息失败' })
  }
}
