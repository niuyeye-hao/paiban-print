const COLLECTION = 'paiban_team_templates'
const DEFAULT_ALLOWED_TENANTS = '7615428792421223377,1acaf8ea56839c8d'
const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024

let cachedCloud = null

function getCloud() {
  if (cachedCloud) return cachedCloud
  let lib
  let isWx = false
  try {
    lib = require('@cloudbase/node-sdk')
  } catch (e) {
    lib = require('wx-server-sdk')
    isWx = true
  }
  const env =
    process.env.TCB_ENV ||
    (lib.SYMBOL_CURRENT_ENV != null && lib.SYMBOL_CURRENT_ENV) ||
    (lib.DYNAMIC_CURRENT_ENV != null && lib.DYNAMIC_CURRENT_ENV)
  const opts = { env }
  // Web（HTTP）云函数不会注入 TENCENTCLOUD_SECRETID 等鉴权环境变量，需显式配置密钥
  const secretId = process.env.TEAM_TEMPLATES_SECRET_ID || process.env.TENCENTCLOUD_SECRETID || ''
  const secretKey = process.env.TEAM_TEMPLATES_SECRET_KEY || process.env.TENCENTCLOUD_SECRETKEY || ''
  if (secretId && secretKey) {
    opts.secretId = secretId
    opts.secretKey = secretKey
    const token = process.env.TEAM_TEMPLATES_SESSION_TOKEN || process.env.TENCENTCLOUD_SESSIONTOKEN || ''
    if (token) opts.sessionToken = token
  }
  cachedCloud = { app: lib.init(opts), isWx }
  return cachedCloud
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

function allowedTenants() {
  const raw = `${process.env.FEISHU_ALLOWED_TENANTS || ''},${DEFAULT_ALLOWED_TENANTS}`
  return [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))]
}

let collectionReady = false
async function ensureCollection(db) {
  if (collectionReady) return ''
  try {
    await db.createCollection(COLLECTION)
    collectionReady = true
    return ''
  } catch (e) {
    const msg = e?.message || String(e || '')
    if (/exist/i.test(msg)) {
      collectionReady = true
      return ''
    }
    return msg
  }
}

exports.main = async (event) => {
  const method = event?.httpMethod || event?.requestContext?.http?.method
  if (method === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'POST,OPTIONS',
      },
      body: '',
    }
  }

  const body = parseBody(event)
  const action = String(body.action || 'list')
  const tenantKey = String(body.tenantKey || '').trim()
  if (!tenantKey) return response(200, { ok: false, error: '缺少租户标识 tenantKey' })
  const allowed = allowedTenants()
  if (!allowed.includes('*') && !allowed.includes(tenantKey)) {
    return response(200, { ok: false, error: `当前租户 ${tenantKey} 未开通企业模板共享` })
  }

  let createErr = ''
  try {
    const hasSecret =
      (process.env.TEAM_TEMPLATES_SECRET_ID || process.env.TENCENTCLOUD_SECRETID) &&
      (process.env.TEAM_TEMPLATES_SECRET_KEY || process.env.TENCENTCLOUD_SECRETKEY)
    if (!hasSecret) {
      return response(200, {
        ok: false,
        error: '云函数未配置访问密钥：请在云函数环境变量中添加 TEAM_TEMPLATES_SECRET_ID 和 TEAM_TEMPLATES_SECRET_KEY 后重新部署',
      })
    }
    const { app, isWx } = getCloud()
    const db = app.database()
    createErr = await ensureCollection(db)
    const col = db.collection(COLLECTION)
    const wrap = (obj) => (isWx ? { data: obj } : obj)

    if (action === 'list') {
      const res = await col.where({ tenantKey }).orderBy('updatedAt', 'desc').limit(100).get()
      const templates = (res.data || [])
        .map((doc) => {
          let template = null
          try {
            template = JSON.parse(doc.payload || '{}')
          } catch (e) {
            template = null
          }
          if (!template || !Array.isArray(template.elements)) return null
          return {
            id: doc.templateId,
            name: doc.name || template.name || '企业模板',
            template,
            updatedAt: doc.updatedAt || 0,
            updatedBy: doc.updatedBy || '',
          }
        })
        .filter(Boolean)
      return response(200, { ok: true, templates })
    }

    if (action === 'save') {
      const template = body.template
      if (!template || !template.page || !Array.isArray(template.elements)) {
        return response(200, { ok: false, error: '模板数据格式不正确' })
      }
      const payload = JSON.stringify(template)
      if (Buffer.byteLength(payload, 'utf8') > MAX_PAYLOAD_BYTES) {
        return response(200, { ok: false, error: '模板内容过大（超过 5MB），请精简图片后重试' })
      }
      const templateId = String(body.id || template.id || '').trim() || `tpl_${Date.now()}`
      const name = String(body.name || template.name || '未命名模板').trim()
      const updatedBy = String(body.operator || '').trim()
      const now = Date.now()
      const existing = await col.where({ tenantKey, templateId }).limit(1).get()
      if (existing.data && existing.data.length) {
        await col.doc(existing.data[0]._id).update(wrap({ name, payload, updatedBy, updatedAt: now }))
      } else {
        await col.add(
          wrap({
            tenantKey,
            templateId,
            name,
            payload,
            updatedBy,
            createdAt: now,
            updatedAt: now,
          }),
        )
      }
      return response(200, { ok: true, id: templateId })
    }

    if (action === 'delete') {
      const templateId = String(body.id || '').trim()
      if (!templateId) return response(200, { ok: false, error: '缺少待删除模板 id' })
      await col.where({ tenantKey, templateId }).remove()
      return response(200, { ok: true })
    }

    return response(200, { ok: false, error: `不支持的操作：${action}` })
  } catch (e) {
    const msg = e?.message || '企业模板服务异常'
    if (/not\s*found|not\s*exist|NotFound|RESOURCE_NOT_FOUND|COLLECTION_NOT_EXIST/i.test(msg)) {
      return response(200, {
        ok: false,
        error: `${msg}（请确认 CloudBase 已开通「文档型数据库」并存在集合 ${COLLECTION}${
          typeof createErr === 'string' && createErr ? `；自动建集合失败：${createErr}` : ''
        }）`,
      })
    }
    return response(200, { ok: false, error: msg })
  }
}
