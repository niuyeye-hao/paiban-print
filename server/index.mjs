import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data')
const PDF_DIR = path.join(DATA_DIR, 'pdfs')
const STORE_FILE = path.join(DATA_DIR, 'tasks.json')
const AUTOMATION_FILE = path.join(DATA_DIR, 'automation.json')
const PORT = Number(process.env.PORT) || 8787
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '')
const FEISHU_API_BASE = (process.env.FEISHU_API_BASE || 'https://open.feishu.cn').replace(/\/+$/, '')
const FEISHU_APP_ID = process.env.FEISHU_APP_ID || ''
const FEISHU_APP_SECRET = process.env.FEISHU_APP_SECRET || ''

fs.mkdirSync(PDF_DIR, { recursive: true })

/** @type {Record<string, any>} */
let tasks = {}
try {
  if (fs.existsSync(STORE_FILE)) {
    tasks = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) || {}
  }
} catch (e) {
  console.warn('[paiban-server] 读取 tasks.json 失败，已忽略：', e?.message || e)
  tasks = {}
}

/** @type {Record<string, any>} */
let automationTemplates = {}
try {
  if (fs.existsSync(AUTOMATION_FILE)) {
    automationTemplates = JSON.parse(fs.readFileSync(AUTOMATION_FILE, 'utf8')) || {}
  }
} catch (e) {
  automationTemplates = {}
}

const renderJobs = new Map()

let saveTimer = null
let saveAutomationTimer = null
function saveAutomation() {
  clearTimeout(saveAutomationTimer)
  saveAutomationTimer = setTimeout(() => {
    try {
      fs.writeFileSync(AUTOMATION_FILE, JSON.stringify(automationTemplates))
    } catch (e) {
      console.warn('[paiban-server] 保存 automation.json 失败：', e?.message || e)
    }
  }, 120)
}

function saveTasks() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(STORE_FILE, JSON.stringify(tasks))
    } catch (e) {
      console.warn('[paiban-server] 保存 tasks.json 失败：', e?.message || e)
    }
  }, 120)
}

function makeToken() {
  return crypto.randomBytes(18).toString('base64url')
}

function publicBase(req) {
  if (PUBLIC_BASE_URL) return PUBLIC_BASE_URL
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http'
  const host = req.headers['x-forwarded-host'] || req.get('host')
  return `${proto}://${host}`
}

function signerLinks(task, req) {
  const base = publicBase(req)
  return (task.signers || []).map((s) => ({
    signerId: s.id,
    name: s.name,
    role: s.role || '',
    url: `${base}/?sign=${task.token}&signer=${encodeURIComponent(s.id)}`,
  }))
}

function assignElementIds(template, signer) {
  const els = (template?.elements || []).filter((e) => e.type === 'signature')
  const role = String(signer.role || '').trim()
  const name = String(signer.name || '').trim()
  const matched = els.filter((e) => {
    const label = String(e.label || '').trim()
    if (!label) return false
    if (label === role || label === name) return true
    if (role && (label.includes(role) || role.includes(label))) return true
    if (name && (label.includes(name) || name.includes(label))) return true
    return false
  })
  return (matched.length ? matched : els).map((e) => e.id)
}

function buildPages(task) {
  const template = task.template || {}
  const records = task.records || []
  if (template.singlePage) {
    return [{ sigKey: '__summary', record: records[0] || {}, index: 0 }]
  }
  return records.map((record, index) => ({
    sigKey: record?.recordId || record?.__recordId || `__row_${index}`,
    record,
    index,
  }))
}

function taskSummary(task, req) {
  const base = publicBase(req)
  return {
    token: task.token,
    id: task.id,
    createdAt: task.createdAt,
    completed: !!task.completed,
    template: { ...(task.template || {}), signatures: task.signatures || {} },
    records: task.records || [],
    signers: (task.signers || []).map((s) => ({
      ...s,
      signedAt: task.signerStatus?.[s.id]?.signedAt || null,
    })),
    signerStatus: task.signerStatus || {},
    signedPdfReady: !!task.signedPdfPath,
    signedPdfAt: task.signedPdfAt || null,
    archived: !!task.archived,
    url: `${base}/?sign=${task.token}`,
    signerLinks: signerLinks(task, req),
  }
}

let tenantCache = { token: '', expireAt: 0 }
async function getTenantToken() {
  if (!FEISHU_APP_ID || !FEISHU_APP_SECRET) return ''
  if (tenantCache.token && Date.now() < tenantCache.expireAt - 60000) return tenantCache.token
  const res = await fetch(`${FEISHU_API_BASE}/open-apis/auth/v3/tenant_access_token/internal`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_id: FEISHU_APP_ID, app_secret: FEISHU_APP_SECRET }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.code !== 0 || !data.tenant_access_token) {
    throw new Error(data?.msg || `获取 tenant_access_token 失败（HTTP ${res.status}）`)
  }
  tenantCache = {
    token: data.tenant_access_token,
    expireAt: Date.now() + (Number(data.expire) || 7200) * 1000,
  }
  return tenantCache.token
}

async function writeBackToFeishu(task, pdfBuffer) {
  if (!FEISHU_APP_ID || !FEISHU_APP_SECRET) {
    return { archived: false, reason: '未配置 FEISHU_APP_ID / FEISHU_APP_SECRET' }
  }
  const ctx = task.feishu || {}
  if (!ctx.appToken || !ctx.tableId || !ctx.recordId || !ctx.attachmentField) {
    return { archived: false, reason: '签名任务缺少多维表格归档上下文（appToken/tableId/recordId/attachmentField）' }
  }
  try {
    const token = await getTenantToken()
    const fileName = `${task.template?.name || 'document'}-signed.pdf`
    const form = new FormData()
    form.append('file_name', fileName)
    form.append('parent_type', 'bitable_file')
    form.append('parent_node', ctx.appToken)
    form.append('size', String(pdfBuffer.length))
    form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), fileName)
    const upRes = await fetch(`${FEISHU_API_BASE}/open-apis/drive/v1/medias/upload_all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    const upData = await upRes.json().catch(() => null)
    if (!upRes.ok || !upData || upData.code !== 0 || !upData.data?.file_token) {
      throw new Error(upData?.msg || `上传文件失败（HTTP ${upRes.status}）`)
    }
    const fields = { [ctx.attachmentField]: [{ file_token: upData.data.file_token }] }
    if (ctx.statusField) fields[ctx.statusField] = ctx.statusValue || '已签名'
    const updateRes = await fetch(
      `${FEISHU_API_BASE}/open-apis/bitable/v1/apps/${encodeURIComponent(ctx.appToken)}/tables/${encodeURIComponent(ctx.tableId)}/records/${encodeURIComponent(ctx.recordId)}`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fields }),
      },
    )
    const updateData = await updateRes.json().catch(() => null)
    if (!updateRes.ok || !updateData || updateData.code !== 0) {
      throw new Error(updateData?.msg || `回写记录失败（HTTP ${updateRes.status}）`)
    }
    return { archived: true }
  } catch (e) {
    return { archived: false, reason: e?.message || String(e) }
  }
}

function flattenFeishuCell(v) {
  if (Array.isArray(v)) {
    if (!v.length) return ''
    if (v.every((x) => x && typeof x === 'object' && 'text' in x)) return v.map((x) => x.text).join('')
    if (v.every((x) => typeof x === 'string')) return v.join('、')
    if (v.every((x) => x && typeof x === 'object' && ('file_token' in x || 'url' in x || 'tmp_url' in x))) {
      const item = v.find((x) => x.url || x.tmp_url)
      return item ? item.url || item.tmp_url : ''
    }
    return v.map(flattenFeishuCell).filter((x) => x !== '').join('、')
  }
  if (v && typeof v === 'object') {
    if ('text' in v) return v.text
    if ('link' in v) return v.text || v.link
    if ('value' in v) return flattenFeishuCell(v.value)
    if ('name' in v) return v.name
    return ''
  }
  return v == null ? '' : v
}

function normalizeFeishuFields(fields) {
  const out = {}
  Object.entries(fields || {}).forEach(([k, v]) => {
    out[k] = flattenFeishuCell(v)
  })
  return out
}

async function attachPdfToFeishu(ctx, pdfBuffer, fileName) {
  if (!FEISHU_APP_ID || !FEISHU_APP_SECRET) {
    return { archived: false, reason: '未配置 FEISHU_APP_ID / FEISHU_APP_SECRET' }
  }
  if (!ctx?.appToken || !ctx?.tableId || !ctx?.recordId || !ctx?.attachmentField) {
    return { archived: false, reason: '缺少 appToken/tableId/recordId/attachmentField' }
  }
  try {
    const token = await getTenantToken()
    const form = new FormData()
    form.append('file_name', fileName)
    form.append('parent_type', 'bitable_file')
    form.append('parent_node', ctx.appToken)
    form.append('size', String(pdfBuffer.length))
    form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), fileName)
    const upRes = await fetch(`${FEISHU_API_BASE}/open-apis/drive/v1/medias/upload_all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    const upData = await upRes.json().catch(() => null)
    if (!upRes.ok || !upData || upData.code !== 0 || !upData.data?.file_token) {
      throw new Error(upData?.msg || `上传文件失败（HTTP ${upRes.status}）`)
    }
    const fields = { [ctx.attachmentField]: [{ file_token: upData.data.file_token }] }
    if (ctx.statusField) fields[ctx.statusField] = ctx.statusValue || '已生成'
    const updateRes = await fetch(
      `${FEISHU_API_BASE}/open-apis/bitable/v1/apps/${encodeURIComponent(ctx.appToken)}/tables/${encodeURIComponent(ctx.tableId)}/records/${encodeURIComponent(ctx.recordId)}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields }),
      },
    )
    const updateData = await updateRes.json().catch(() => null)
    if (!updateRes.ok || !updateData || updateData.code !== 0) {
      throw new Error(updateData?.msg || `回写记录失败（HTTP ${updateRes.status}）`)
    }
    return { archived: true, file_token: upData.data.file_token }
  } catch (e) {
    return { archived: false, reason: e?.message || String(e) }
  }
}

async function fetchFeishuRecord({ appToken, tableId, recordId }) {
  if (!FEISHU_APP_ID || !FEISHU_APP_SECRET) throw new Error('未配置飞书应用凭证，无法读取记录')
  const token = await getTenantToken()
  const res = await fetch(
    `${FEISHU_API_BASE}/open-apis/bitable/v1/apps/${encodeURIComponent(appToken)}/tables/${encodeURIComponent(tableId)}/records/${encodeURIComponent(recordId)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  )
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || data.code !== 0 || !data.data?.record) {
    throw new Error(data?.msg || `读取飞书记录失败（HTTP ${res.status}）`)
  }
  const rec = data.data.record
  const row = normalizeFeishuFields(rec.fields)
  row.recordId = rec.record_id || rec.id || recordId
  row.__recordId = row.recordId
  return row
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/microsoft-edge',
    '/opt/chrome/chrome',
  ].filter(Boolean)
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c
    } catch (e) {
      // ignore
    }
  }
  return ''
}

let browserPromise = null
async function getSharedBrowser() {
  const exe = findChrome()
  if (!exe) throw new Error('服务器未找到 Chrome/Chromium，请安装浏览器并设置环境变量 CHROME_PATH')
  if (!browserPromise) {
    browserPromise = chromium
      .launch({
        executablePath: exe,
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
      })
      .catch((e) => {
        browserPromise = null
        throw e
      })
  }
  const browser = await browserPromise
  if (!browser.isConnected()) {
    browserPromise = null
    return getSharedBrowser()
  }
  return browser
}

async function renderPdfForRecords(template, records, req) {
  const jobId = makeToken()
  renderJobs.set(jobId, { template, records, createdAt: Date.now() })
  const internalBase = (process.env.INTERNAL_BASE_URL || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '')
  let browser
  try {
    browser = await getSharedBrowser()
    const page = await browser.newPage({ viewport: { width: 1200, height: 1600 } })
    try {
      await page.goto(`${internalBase}/?render=${jobId}`, { waitUntil: 'networkidle', timeout: 30000 })
      await page.waitForFunction('window.__PAIBAN_RENDER_READY__ === true', { timeout: 20000 })
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true })
      return Buffer.from(pdf)
    } finally {
      await page.close().catch(() => {})
    }
  } finally {
    renderJobs.delete(jobId)
  }
}

const app = express()

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-API-Key')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS')
  if (req.method === 'OPTIONS') return res.status(204).end()
  next()
})

app.use(express.json({ limit: '30mb' }))

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'paiban-print-sign-server',
    time: Date.now(),
    feishuArchiveConfigured: !!(FEISHU_APP_ID && FEISHU_APP_SECRET),
    chromeAvailable: !!findChrome(),
  })
})

app.post('/api/feishu-profile', async (req, res) => {
  const { userId = '', tenantKey: inputTenantKey = '' } = req.body || {}
  if (!FEISHU_APP_ID || !FEISHU_APP_SECRET) {
    return res.json({ ok: false, error: '未配置 FEISHU_APP_ID / FEISHU_APP_SECRET' })
  }
  try {
    const token = await getTenantToken()
    let company = ''
    let tenantKey = String(inputTenantKey || '').trim()
    try {
      const r = await fetch(`${FEISHU_API_BASE}/open-apis/tenant/v2/tenant/query`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const data = await r.json().catch(() => null)
      const t = data?.data?.tenant
      if (r.ok && data?.code === 0 && t) {
        company = t.name || t.display_name || ''
        tenantKey = t.tenant_key || tenantKey
      }
    } catch (e) {
      // ignore
    }
    let userName = ''
    let avatar = ''
    if (userId) {
      for (const type of ['user_id', 'open_id', 'union_id']) {
        try {
          const r = await fetch(
            `${FEISHU_API_BASE}/open-apis/contact/v3/users/${encodeURIComponent(userId)}?user_id_type=${type}`,
            { headers: { Authorization: `Bearer ${token}` } },
          )
          const data = await r.json().catch(() => null)
          const u = data?.data?.user
          if (r.ok && data?.code === 0 && u) {
            userName = u.name || ''
            avatar = u.avatar?.avatar_240 || u.avatar?.avatar_72 || u.avatar?.avatar_origin || ''
            break
          }
        } catch (e) {
          // 尝试下一种 ID 类型
        }
      }
    }
    const allowedRaw = process.env.FEISHU_ALLOWED_TENANTS || '7615428792421223377'
    const allowed = String(allowedRaw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
    const authorized = allowed.includes('*') || (tenantKey && allowed.includes(tenantKey))
    res.json({ ok: true, tenantKey, company, userName, avatar, authorized })
  } catch (e) {
    res.json({ ok: false, error: e?.message || '获取飞书身份信息失败' })
  }
})

app.post('/api/automation/templates', (req, res) => {
  try {
    const { template, templateId: givenId } = req.body || {}
    if (!template || !Array.isArray(template.elements)) {
      return res.status(400).json({ error: '缺少模板数据' })
    }
    const baseId = String(givenId || template.id || Date.now()).replace(/[^\w-]/g, '_')
    automationTemplates[baseId] = { template, updatedAt: Date.now() }
    saveAutomation()
    const endpoint = `${publicBase(req)}/api/automation/generate`
    res.json({
      ok: true,
      templateId: baseId,
      endpoint,
      sampleBody: {
        templateId: baseId,
        appToken: 'app_xxx',
        tableId: 'tbl_xxx',
        recordId: 'rec_xxx',
        attachmentField: '大族智排附件',
      },
      inlineBody: { templateId: baseId, record: {}, respond: 'pdf' },
    })
  } catch (e) {
    res.status(500).json({ error: e?.message || '发布模板失败' })
  }
})

app.get('/api/render-jobs/:id', (req, res) => {
  const job = renderJobs.get(req.params.id)
  if (!job) return res.status(404).json({ error: '渲染任务不存在或已过期' })
  res.json({ ok: true, job: { template: job.template, records: job.records } })
})

app.post('/api/automation/generate', async (req, res) => {
  try {
    const body = req.body || {}
    const {
      templateId,
      record,
      records,
      appToken,
      tableId,
      recordId,
      attachmentField,
      statusField,
      statusValue,
      fileName,
    } = body
    const entry = automationTemplates[templateId]
    if (!entry) return res.status(404).json({ error: '模板不存在，请先在插件的「飞书自动化」中发布当前模板' })
    let recs = []
    if (Array.isArray(records) && records.length) recs = records.filter((r) => r && typeof r === 'object')
    else if (record && typeof record === 'object') recs = [record]
    else if (appToken && tableId && recordId) {
      recs = [await fetchFeishuRecord({ appToken, tableId, recordId })]
    } else {
      return res.status(400).json({ error: '请提供 record / records，或提供 appToken、tableId、recordId' })
    }
    if (!recs.length) return res.status(400).json({ error: '没有可用记录' })
    recs = recs.map((r, i) => {
      const rid = r.recordId || r.__recordId || recordId || `__row_${i}`
      return { ...r, recordId: rid, __recordId: rid }
    })
    const pdf = await renderPdfForRecords(entry.template, recs, req)
    const safeName =
      `${entry.template.name || 'document'}`.replace(/[\\/:*?"<>|]/g, '_') +
      (fileName ? `-${String(fileName).replace(/[\\/:*?"<>|]/g, '_')}` : '') +
      '.pdf'
    const wantPdf = body.respond === 'pdf' || req.query.respond === 'pdf' || !attachmentField
    if (!wantPdf) {
      const ctx = {
        appToken,
        tableId,
        recordId: recordId || recs[0].recordId,
        attachmentField,
        statusField,
        statusValue,
      }
      const archive = await attachPdfToFeishu(ctx, pdf, safeName)
      return res.json({
        ok: true,
        templateId,
        pdfSize: pdf.length,
        recordId: ctx.recordId,
        archived: archive.archived,
        archiveError: archive.reason || '',
        file_token: archive.file_token || '',
      })
    }
    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(safeName)}"`)
    res.setHeader('Content-Length', String(pdf.length))
    res.send(pdf)
  } catch (e) {
    res.status(500).json({ error: e?.message || '生成 PDF 失败' })
  }
})

app.post('/api/sign-tasks', (req, res) => {
  try {
    const { template, records, signers, webhook, feishu, source, createdBy } = req.body || {}
    if (!template || !Array.isArray(template.elements)) {
      return res.status(400).json({ error: '缺少模板数据' })
    }
    const cleanSigners = (Array.isArray(signers) ? signers : [])
      .filter((s) => s && s.id && s.name)
      .map((s) => ({
        id: String(s.id),
        name: String(s.name),
        role: String(s.role || ''),
        feishuId: String(s.feishuId || ''),
        assignedElementIds: [],
      }))
    if (!cleanSigners.length) return res.status(400).json({ error: '请先添加签名人' })
    const sigEls = (template.elements || []).filter((e) => e.type === 'signature')
    if (!sigEls.length) return res.status(400).json({ error: '当前模板还没有签名区' })

    const cleanRecords = (Array.isArray(records) ? records : [])
      .filter((r) => r && typeof r === 'object')
      .map((r, i) => ({ ...r, recordId: r.recordId || r.__recordId || `__row_${i}`, __recordId: r.recordId || r.__recordId || `__row_${i}` }))
    if (!cleanRecords.length) return res.status(400).json({ error: '没有可签名的记录' })

    cleanSigners.forEach((s) => {
      s.assignedElementIds = assignElementIds(template, s)
    })

    const token = makeToken()
    const cleanTemplate = JSON.parse(JSON.stringify(template))
    cleanTemplate.signatures = {}
    const task = {
      id: token,
      token,
      createdAt: Date.now(),
      createdBy: createdBy || '',
      source: source || '',
      template: cleanTemplate,
      records: cleanRecords,
      signers: cleanSigners,
      webhook: webhook || '',
      feishu: feishu || null,
      signatures: {},
      signerStatus: {},
      completed: false,
      signedPdfPath: null,
      signedPdfAt: null,
      archived: false,
    }
    task.pages = buildPages(task)
    tasks[token] = task
    saveTasks()
    const summary = taskSummary(task, req)
    res.json({ ok: true, token, url: summary.url, signerLinks: summary.signerLinks, task: summary })
  } catch (e) {
    res.status(500).json({ error: e?.message || '创建签名任务失败' })
  }
})

app.get('/api/sign-tasks/:token', (req, res) => {
  const task = tasks[req.params.token]
  if (!task) return res.status(404).json({ error: '签名任务不存在或已过期' })
  res.json({ ok: true, task: taskSummary(task, req) })
})

app.post('/api/sign-tasks/:token/sign', (req, res) => {
  const task = tasks[req.params.token]
  if (!task) return res.status(404).json({ error: '签名任务不存在或已过期' })
  const { signerId, signatureDataUrl } = req.body || {}
  const signer = (task.signers || []).find((s) => s.id === signerId)
  if (!signer) return res.status(400).json({ error: '签名人不存在' })
  if (!signatureDataUrl || !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(String(signatureDataUrl))) {
    return res.status(400).json({ error: '签名图片格式无效' })
  }
  if (String(signatureDataUrl).length > 4 * 1024 * 1024) {
    return res.status(400).json({ error: '签名图片过大' })
  }
  const signedAt = Date.now()
  const elementIds = signer.assignedElementIds?.length
    ? signer.assignedElementIds
    : (task.template.elements || []).filter((e) => e.type === 'signature').map((e) => e.id)
  const pages = task.pages?.length ? task.pages : buildPages(task)
  if (!task.signatures) task.signatures = {}
  elementIds.forEach((elId) => {
    if (!task.signatures[elId]) task.signatures[elId] = {}
    pages.forEach((p) => {
      task.signatures[elId][p.sigKey] = {
        dataUrl: signatureDataUrl,
        signerId: signer.id,
        signerName: signer.name,
        signedAt,
        date: new Date(signedAt).toISOString().slice(0, 10),
      }
    })
  })
  task.signerStatus = task.signerStatus || {}
  task.signerStatus[signer.id] = {
    signedAt,
    name: signer.name,
    elementIds,
    pageCount: pages.length,
  }
  task.completed = (task.signers || []).every((s) => !!task.signerStatus?.[s.id])
  saveTasks()
  res.json({ ok: true, task: taskSummary(task, req) })
})

app.post(
  '/api/sign-tasks/:token/signed-pdf',
  express.raw({ type: ['application/pdf', 'application/octet-stream'], limit: '60mb' }),
  async (req, res) => {
    const task = tasks[req.params.token]
    if (!task) return res.status(404).json({ error: '签名任务不存在或已过期' })
    if (!task.completed) return res.status(400).json({ error: '还有签名人未完成签名' })
    const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '')
    if (!buf.length || buf.slice(0, 4).toString() !== '%PDF') {
      return res.status(400).json({ error: '文件不是有效的 PDF' })
    }
    const filePath = path.join(PDF_DIR, `${task.token}.pdf`)
    fs.writeFileSync(filePath, buf)
    task.signedPdfPath = filePath
    task.signedPdfAt = Date.now()
    const archive = await writeBackToFeishu(task, buf)
    task.archived = !!archive.archived
    task.archiveError = archive.archived ? '' : archive.reason || ''
    saveTasks()
    res.json({
      ok: true,
      archived: task.archived,
      archiveError: task.archiveError,
      task: taskSummary(task, req),
    })
  },
)

app.get('/api/sign-tasks/:token/signed-pdf', (req, res) => {
  const task = tasks[req.params.token]
  if (!task) return res.status(404).json({ error: '签名任务不存在或已过期' })
  if (!task.signedPdfPath || !fs.existsSync(task.signedPdfPath)) {
    return res.status(404).json({ error: '已签 PDF 尚未生成' })
  }
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', 'inline; filename="signed.pdf"')
  fs.createReadStream(task.signedPdfPath).pipe(res)
})

app.post('/api/notify', async (req, res) => {
  try {
    const { webhook, card, text } = req.body || {}
    if (!webhook) return res.status(400).json({ error: '缺少 webhook' })
    let u
    try {
      u = new URL(webhook)
    } catch (e) {
      return res.status(400).json({ error: 'Webhook 地址无效' })
    }
    if (!/(^|\.)(feishu\.cn|larksuite\.com)$/.test(u.hostname)) {
      return res.status(400).json({ error: '仅支持飞书机器人 Webhook 地址' })
    }
    const payload = card
      ? { msg_type: 'interactive', card }
      : { msg_type: 'text', content: { text: text || '' } }
    const r = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await r.json().catch(() => null)
    if (!r.ok || (data && typeof data.code === 'number' && data.code !== 0)) {
      return res.status(502).json({ error: data?.msg || `飞书 Webhook 返回 HTTP ${r.status}` })
    }
    res.json({ ok: true, data })
  } catch (e) {
    res.status(500).json({ error: e?.message || '发送飞书消息失败' })
  }
})

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false }))
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api/')) {
      const indexFile = path.join(DIST, 'index.html')
      if (fs.existsSync(indexFile)) return res.sendFile(indexFile)
    }
    next()
  })
} else {
  app.get('/', (req, res) => {
    res.type('text/plain').send('签名服务已启动，请先执行 npm run build 生成 dist。')
  })
}

app.listen(PORT, () => {
  console.log(`[paiban-server] listening on http://localhost:${PORT}`)
  console.log(`[paiban-server] data dir: ${DATA_DIR}`)
  console.log(`[paiban-server] public base: ${PUBLIC_BASE_URL || '(使用请求 Host)'}`)
})
