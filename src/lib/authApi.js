import { getApiBase } from './signApi'

const AUTH_API_KEY = 'paiban.authApi.v1'

function normalize(url) {
  return String(url || '').trim().replace(/\/+$/, '')
}

export function getAuthApiCandidates() {
  const out = []
  const push = (url) => {
    const v = normalize(url)
    if (v && !out.includes(v)) out.push(v)
  }
  const envUrl = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_AUTH_API : ''
  push(envUrl)
  try {
    const saved = localStorage.getItem(AUTH_API_KEY)
    if (saved) push(saved)
  } catch (e) {
    // ignore
  }
  try {
    if (typeof window !== 'undefined') {
      const raw = `${window.location.search || ''}`
      const sp = new URLSearchParams(raw)
      const q = sp.get('authApi')
      if (q) push(decodeURIComponent(q))
    }
  } catch (e) {
    // ignore
  }
  const base = getApiBase()
  if (base) push(`${base}/api/feishu-profile`)
  // 自有备案域名（绑定 CloudBase HTTP 访问服务后生效）
  push('https://zhihuipaiban.top/feishu-profile')
  // 当前环境已部署的 CloudBase 云函数 HTTP 访问地址
  push('https://then-goose-d6gzghpg62c110513-14375014.ap-shanghai.app.tcloudbase.com/feishu-profile')
  push('https://then-goose.service.tcloudbase.com/feishu-profile')
  push('https://then-goose.api.tcloudbasegateway.com/v1/functions/feishu-profile')
  return out
}

export function getAuthApiUrl() {
  return getAuthApiCandidates()[0] || ''
}

export function setAuthApiUrl(url) {
  const v = normalize(url)
  try {
    if (v) localStorage.setItem(AUTH_API_KEY, v)
    else localStorage.removeItem(AUTH_API_KEY)
  } catch (e) {
    // ignore
  }
  return v
}

let resolvedAuthApiUrl = ''

export function getResolvedAuthApiUrl() {
  return resolvedAuthApiUrl || getAuthApiCandidates()[0] || ''
}

export async function fetchFeishuIdentity(payload = {}) {
  const urls = getAuthApiCandidates()
  for (const url of urls) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 8000) : null
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined,
      })
      if (timer) clearTimeout(timer)
      if (!res.ok) continue
      const data = await res.json().catch(() => null)
      if (data && data.ok) {
        resolvedAuthApiUrl = url
        return data
      }
    } catch (e) {
      if (timer) clearTimeout(timer)
      // 尝试下一个候选地址
    }
  }
  return null
}

function base64UrlEncode(text) {
  const b64 = btoa(unescape(encodeURIComponent(text)))
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export const FEISHU_APP_ID =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_FEISHU_APP_ID) || 'cli_aac1ea6033a4dcc3'

export function getOAuthRedirectUri() {
  return getResolvedAuthApiUrl()
}

export function startFeishuOAuth() {
  const redirectUri = getOAuthRedirectUri()
  if (!redirectUri) return Promise.reject(new Error('缺少飞书授权回调地址'))
  const nonce = `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
  const state = base64UrlEncode(JSON.stringify({ n: nonce, r: redirectUri }))
  const url =
    'https://open.feishu.cn/open-apis/authen/v1/authorize' +
    `?app_id=${encodeURIComponent(FEISHU_APP_ID)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=${encodeURIComponent(state)}`
  return new Promise((resolve, reject) => {
    let finished = false
    let popup = null
    let timer = null
    let timeout = null
    const cleanup = () => {
      try {
        window.removeEventListener('message', onMessage)
      } catch (e) {
        // ignore
      }
      if (timer) clearInterval(timer)
      if (timeout) clearTimeout(timeout)
    }
    const finish = (fn, value) => {
      if (finished) return
      finished = true
      cleanup()
      fn(value)
    }
    const onMessage = (ev) => {
      const data = ev?.data
      if (!data || data.type !== 'paiban.oauth' || data.state !== state) return
      if (data.ok) {
        finish(resolve, { ...data, redirectUri })
      } else {
        finish(reject, new Error(data.error || '飞书授权失败'))
      }
    }
    window.addEventListener('message', onMessage)
    popup = window.open(url, 'paiban_feishu_oauth', 'width=600,height=720,scrollbars=yes,resizable=yes')
    if (!popup) {
      finish(reject, new Error('授权窗口被拦截，请允许弹出窗口后重试'))
      return
    }
    timer = setInterval(() => {
      if (popup && popup.closed) {
        finish(reject, new Error('授权窗口已关闭，未完成授权'))
      }
    }, 800)
    timeout = setTimeout(() => {
      finish(reject, new Error('授权超时，请重试'))
    }, 120000)
  })
}
