const API_KEY = 'paiban.apiBase.v1'

function normalizeBase(url) {
  const s = String(url || '').trim()
  if (!s) return ''
  return s.replace(/\/+$/, '')
}

export function getApiBase() {
  const envBase = typeof import.meta !== 'undefined' ? import.meta.env?.VITE_API_BASE : ''
  if (envBase) return normalizeBase(envBase)
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(API_KEY)
      if (saved) return normalizeBase(saved)
    }
  } catch (e) {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && /^https?:$/.test(window.location.protocol)) {
      // 独立浏览器 / 本地服务环境：默认同源 /api；飞书 iframe 内需显式配置服务地址
      const inIframe = window.parent && window.parent !== window
      if (!inIframe) return window.location.origin
    }
  } catch (e) {
    // ignore
  }
  return ''
}

export function setApiBase(url) {
  const v = normalizeBase(url)
  try {
    if (typeof localStorage !== 'undefined') {
      if (v) localStorage.setItem(API_KEY, v)
      else localStorage.removeItem(API_KEY)
    }
  } catch (e) {
    // ignore
  }
  return v
}

async function request(path, options = {}) {
  const base = getApiBase()
  const url = base ? `${base}${path}` : path
  const headers = { ...(options.headers || {}) }
  let body = options.body
  if (body && !(body instanceof FormData) && !(body instanceof Blob) && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }
  let res
  try {
    res = await fetch(url, { ...options, headers, body })
  } catch (e) {
    throw new Error('无法连接签名服务，请检查服务地址是否已启动、是否配置在「签名服务地址」中')
  }
  const ct = res.headers.get('content-type') || ''
  const data = ct.includes('application/json') ? await res.json().catch(() => null) : null
  if (!res.ok) {
    const msg = data?.error || data?.message || `请求失败（HTTP ${res.status}）`
    throw new Error(msg)
  }
  if (!data) return res
  return data
}

export async function createSignTask(payload) {
  return request('/api/sign-tasks', { method: 'POST', body: payload })
}

export async function fetchSignTask(token) {
  return request(`/api/sign-tasks/${encodeURIComponent(token)}`)
}

export async function submitSignTaskSignature(token, payload) {
  return request(`/api/sign-tasks/${encodeURIComponent(token)}/sign`, { method: 'POST', body: payload })
}

export async function uploadSignedPdf(token, blob) {
  const base = getApiBase()
  const url = base ? `${base}/api/sign-tasks/${encodeURIComponent(token)}/signed-pdf` : `/api/sign-tasks/${encodeURIComponent(token)}/signed-pdf`
  let res
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf' },
      body: blob,
    })
  } catch (e) {
    throw new Error('上传已签 PDF 失败，请检查签名服务连接')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || `上传失败（HTTP ${res.status}）`)
  return data
}

export async function fetchSignedPdfBlob(token) {
  const base = getApiBase()
  const url = base ? `${base}/api/sign-tasks/${encodeURIComponent(token)}/signed-pdf` : `/api/sign-tasks/${encodeURIComponent(token)}/signed-pdf`
  let res
  try {
    res = await fetch(url)
  } catch (e) {
    throw new Error('下载已签 PDF 失败，请检查签名服务连接')
  }
  if (!res.ok) throw new Error(`已签 PDF 暂未生成（HTTP ${res.status}）`)
  return res.blob()
}

export async function sendWebhook(hook, payload) {
  const res = await fetch(hook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || (data && typeof data.code === 'number' && data.code !== 0)) {
    throw new Error(data?.msg || `HTTP ${res.status}`)
  }
  return data
}

export async function publishAutomationTemplate(template) {
  return request('/api/automation/templates', { method: 'POST', body: { template } })
}

export async function sendWebhookViaServer({ webhook, card, text }) {
  return request('/api/notify', { method: 'POST', body: { webhook, card, text } })
}

export function signPageUrl(token, signerId) {
  const base = getApiBase() || (typeof window !== 'undefined' ? window.location.origin : '')
  const normalized = normalizeBase(base)
  const params = new URLSearchParams({ sign: token })
  if (signerId) params.set('signer', signerId)
  return `${normalized}/?${params.toString()}`
}
