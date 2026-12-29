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
      if (data && data.ok) return data
    } catch (e) {
      if (timer) clearTimeout(timer)
      // 尝试下一个候选地址
    }
  }
  return null
}
