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

function htmlResponse(statusCode, html) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: html,
  }
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getQueryParams(event) {
  const out = {}
  const assign = (params) => {
    if (!params) return
    if (typeof params === 'string') {
      const sp = new URLSearchParams(params.startsWith('?') ? params : `?${params}`)
      sp.forEach((v, k) => {
        out[k] = v
      })
      return
    }
    if (typeof params === 'object') {
      Object.keys(params).forEach((k) => {
        if (params[k] != null) out[k] = String(params[k])
      })
    }
  }
  assign(event?.queryStringParameters)
  if (!Object.keys(out).length) assign(event?.rawQuery || event?.rawQueryString)
  if (!Object.keys(out).length && event?.rawUrl) {
    try {
      assign(new URL(event.rawUrl).search)
    } catch (e) {
      // ignore
    }
  }
  return out
}

function decodeState(state) {
  try {
    const s = String(state || '')
    if (!s) return null
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
    const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : ''
    const data = JSON.parse(Buffer.from(b64 + pad, 'base64').toString('utf8'))
    return data && typeof data === 'object' ? data : null
  } catch (e) {
    return null
  }
}

function resolveOAuthRedirectUri(event, state) {
  const configured = String(process.env.FEISHU_OAUTH_REDIRECT_URI || '').trim()
  if (configured) return configured
  const fromState = decodeState(state)?.r
  if (fromState) return String(fromState)
  const headers = event?.headers || {}
  const host = headers.host || headers.Host || headers['x-forwarded-host'] || headers['X-Forwarded-Host'] || ''
  if (host) {
    const proto = headers['x-forwarded-proto'] || headers['X-Forwarded-Proto'] || 'https'
    let p = event?.path || event?.requestPath || '/feishu-profile'
    if (!String(p).startsWith('/')) p = `/${p}`
    if (p === '/') p = '/feishu-profile'
    return `${proto}://${host}${p}`
  }
  return 'https://then-goose-d6gzghpg62c110513-14375014.ap-shanghai.app.tcloudbase.com/feishu-profile'
}

async function exchangeOAuthCode(apiBase, appId, appSecret, code, redirectUri) {
  const errors = []
  try {
    const res = await requestJson(`${apiBase}/open-apis/authen/v2/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: appId,
        client_secret: appSecret,
        code,
        redirect_uri: redirectUri,
      }),
    })
    const d = res.data
    if (res.status < 400 && d && d.access_token) return d.access_token
    errors.push(`v2:${d?.code ?? res.status}:${d?.error_description || d?.msg || ''}`)
  } catch (e) {
    errors.push(`v2:${e?.message || 'failed'}`)
  }
  try {
    const appRes = await requestJson(`${apiBase}/open-apis/auth/v3/app_access_token/internal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
    })
    const appToken = appRes.data?.app_access_token
    if (appToken) {
      const res = await requestJson(`${apiBase}/open-apis/authen/v1/oidc/access_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: `Bearer ${appToken}` },
        body: JSON.stringify({ grant_type: 'authorization_code', code }),
      })
      const tk = res.data?.data?.access_token
      if (res.status < 400 && tk) return tk
      errors.push(`v1:${res.data?.code ?? res.status}:${res.data?.msg || ''}`)
    } else {
      errors.push(`app_token:${appRes.data?.msg || appRes.status}`)
    }
  } catch (e) {
    errors.push(`v1:${e?.message || 'failed'}`)
  }
  throw new Error(errors.join(' | ') || '授权码兑换失败')
}

async function fetchOAuthUser(apiBase, accessToken) {
  const res = await requestJson(`${apiBase}/open-apis/authen/v1/user_info`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const data = res.data
  if (res.status >= 400 || !data || data.code !== 0 || !data.data) {
    throw new Error(`user_info:${data?.code ?? res.status}:${data?.msg || ''}`)
  }
  const u = data.data
  return {
    name: u.name || u.en_name || '',
    avatar: u.avatar_url || u.avatar_thumb || u.avatar_middle || u.avatar_big || '',
    openId: u.open_id || '',
    tenantKey: u.tenant_key || '',
  }
}

function renderOAuthPage(payload) {
  const title = payload.ok ? '飞书授权成功' : '飞书授权失败'
  const detail = payload.ok
    ? `${payload.name || '飞书用户'}${payload.company ? ` · ${payload.company}` : ''}`
    : payload.error || '授权失败，请返回插件重试'
  const json = JSON.stringify(payload).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #f4f6fa; font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif; color: #1f2329; }
  .card { width: 360px; max-width: calc(100vw - 32px); background: #fff; border-radius: 14px; padding: 28px 24px; box-shadow: 0 10px 30px rgba(31,35,41,.12); text-align: center; }
  .title { font-size: 17px; font-weight: 600; margin-bottom: 10px; }
  .detail { font-size: 13px; color: ${payload.ok ? '#1f2329' : '#e5484d'}; word-break: break-all; line-height: 1.6; }
  .hint { margin-top: 16px; font-size: 12px; color: #8a919f; }
  button { margin-top: 18px; height: 34px; padding: 0 18px; border-radius: 8px; border: 1px solid #d0d5dd; background: #fff; cursor: pointer; font-size: 13px; }
</style>
</head>
<body>
  <div class="card">
    <div class="title">${escapeHtml(title)}</div>
    <div class="detail">${escapeHtml(detail)}</div>
    <div class="hint" id="hint">正在返回插件…</div>
    <button type="button" onclick="window.close()">关闭窗口</button>
  </div>
  <script>
  (function () {
    var payload = ${json};
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(payload, '*');
      }
    } catch (e) {}
    var hint = document.getElementById('hint');
    if (window.opener && !window.opener.closed) {
      setTimeout(function () {
        try { window.close(); } catch (e) {}
      }, 900);
    } else if (hint) {
      hint.textContent = '请关闭本窗口，返回插件页面继续操作';
    }
    if (!payload.ok) {
      var h = document.getElementById('hint');
      if (h) h.textContent = '请关闭本窗口，返回插件页面重新授权';
    }
  })();
  </script>
</body>
</html>`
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
  const appId = process.env.FEISHU_APP_ID || ''
  const appSecret = process.env.FEISHU_APP_SECRET || ''
  const apiBase = (process.env.FEISHU_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '')
  if (String(method || '').toUpperCase() === 'GET') {
    const q = getQueryParams(event)
    const state = q.state || ''
    if (!q.code && !q.error) {
      return htmlResponse(200, '<!doctype html><meta charset="utf-8"><body style="font-family:sans-serif;padding:24px">大族智慧排版飞书授权回调服务运行中</body>')
    }
    const basePayload = { type: 'paiban.oauth', state }
    if (q.error || !q.code) {
      return htmlResponse(
        200,
        renderOAuthPage({ ...basePayload, ok: false, error: q.error_description || q.error || '未获取到授权码' }),
      )
    }
    if (!appId || !appSecret) {
      return htmlResponse(200, renderOAuthPage({ ...basePayload, ok: false, error: '云函数未配置 FEISHU_APP_ID / FEISHU_APP_SECRET' }))
    }
    try {
      const redirectUri = resolveOAuthRedirectUri(event, state)
      const accessToken = await exchangeOAuthCode(apiBase, appId, appSecret, q.code, redirectUri)
      const user = await fetchOAuthUser(apiBase, accessToken)
      let company = ''
      let tenantKey = user.tenantKey
      try {
        const token = await getTenantToken(apiBase, appId, appSecret)
        const res = await requestJson(`${apiBase}/open-apis/tenant/v2/tenant/query`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        const t = res.data?.data?.tenant
        if (res.status < 400 && res.data?.code === 0 && t) {
          company = t.name || t.display_name || ''
          tenantKey = t.tenant_key || tenantKey
        }
      } catch (e) {
        // ignore
      }
      const allowedRaw = `${process.env.FEISHU_ALLOWED_TENANTS || ''},${DEFAULT_ALLOWED_TENANTS}`
      const allowed = [...new Set(allowedRaw.split(',').map((s) => s.trim()).filter(Boolean))]
      const authorized = allowed.includes('*') || (tenantKey && allowed.includes(tenantKey))
      return htmlResponse(
        200,
        renderOAuthPage({
          ...basePayload,
          ok: true,
          name: user.name,
          avatar: user.avatar,
          openId: user.openId,
          tenantKey,
          company,
          authorized,
        }),
      )
    } catch (e) {
      return htmlResponse(200, renderOAuthPage({ ...basePayload, ok: false, error: e?.message || '飞书授权失败' }))
    }
  }
  const body = parseBody(event)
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
