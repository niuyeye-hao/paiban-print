const COLLECTION = 'paiban_team_templates'
const CATEGORY_COLLECTION = 'paiban_team_categories'
const USAGE_COLLECTION = 'paiban_usage_daily'
const ADMIN_COLLECTION = 'paiban_team_admins'
const USAGE_FIELDS = { open: 'opens', print: 'prints', pdf: 'pdfs' }
const DEFAULT_ALLOWED_TENANTS = '7615428792421223377,1acaf8ea56839c8d'
const DEFAULT_ADMIN_KEY = 'dazu-admin'
const DEFAULT_CATEGORY = '大族机床'
const DEFAULT_SUPER_ADMIN_ID = 'ou_9dd6e0349799e78449f0ba50bce0c3c1'
const MAX_PAYLOAD_BYTES = 5 * 1024 * 1024

let cachedCloud = null
const readyCollections = new Set()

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

function isAdmin(key) {
  const expected = String(process.env.TEAM_TEMPLATE_ADMIN_KEY || DEFAULT_ADMIN_KEY).trim()
  return !!expected && String(key || '').trim() === expected
}

function normalizeCategory(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 30)
}

function shanghaiDate(ts = Date.now()) {
  return new Date(ts + 8 * 3600 * 1000).toISOString().slice(0, 10)
}

async function ensureCollection(db, name) {
  if (readyCollections.has(name)) return ''
  try {
    await db.createCollection(name)
    readyCollections.add(name)
    return ''
  } catch (e) {
    const msg = e?.message || String(e || '')
    if (/exist/i.test(msg)) {
      readyCollections.add(name)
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
  const allowed = allowedTenants()
  if (action !== 'list') {
    if (!tenantKey) return response(200, { ok: false, error: '缺少租户标识 tenantKey' })
    if (!allowed.includes('*') && !allowed.includes(tenantKey)) {
      return response(200, { ok: false, error: `当前租户 ${tenantKey} 未开通企业模板共享` })
    }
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
    createErr =
      (await ensureCollection(db, COLLECTION)) ||
      (await ensureCollection(db, CATEGORY_COLLECTION)) ||
      (await ensureCollection(db, USAGE_COLLECTION)) ||
      (await ensureCollection(db, ADMIN_COLLECTION))
    const col = db.collection(COLLECTION)
    const catCol = db.collection(CATEGORY_COLLECTION)
    const adminCol = db.collection(ADMIN_COLLECTION)
    const wrap = (obj) => (isWx ? { data: obj } : obj)
    const envAdminIds = () =>
      [
        ...new Set([
          DEFAULT_SUPER_ADMIN_ID,
          ...String(process.env.TEAM_TEMPLATE_SUPER_ADMIN || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        ]),
      ]
    const isSuperAdminById = (id) => {
      const uid = String(id || '').trim()
      return !!uid && envAdminIds().includes(uid)
    }
    const isAdminById = async (id) => {
      const uid = String(id || '').trim()
      if (!uid) return false
      if (isSuperAdminById(uid)) return true
      try {
        const r = await adminCol.where({ tenantKey, userId: uid }).limit(1).get()
        return !!(r.data && r.data.length)
      } catch (e) {
        return false
      }
    }
    const registerAdmin = async (id, addedBy = '') => {
      const uid = String(id || '').trim().slice(0, 80)
      if (!uid) return false
      if (envAdminIds().includes(uid)) return true
      try {
        const r = await adminCol.where({ tenantKey, userId: uid }).limit(1).get()
        if (!r.data || !r.data.length) {
          await adminCol.add(
            wrap({
              tenantKey,
              userId: uid,
              addedBy: String(addedBy || '').slice(0, 80),
              createdAt: Date.now(),
            }),
          )
        }
        return true
      } catch (e) {
        return false
      }
    }
    const isActorAdmin = async () => isAdmin(body.adminKey) || (await isAdminById(body.userId))

    if (action === 'list') {
      // 企业模板全局共享：所有成员（含不同租户/未识别租户）都能看到已发布模板
      const res = await col.limit(200).get()
      const docs = (res.data || []).slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      const categoriesSet = new Set([DEFAULT_CATEGORY])
      try {
        const catRes = await catCol.limit(200).get()
        ;(catRes.data || []).forEach((doc) => {
          const c = normalizeCategory(doc.name)
          if (c && c !== '未分类') categoriesSet.add(c)
        })
      } catch (e) {
        // 分类集合读取失败时，仍按模板中的分类返回
      }
      const mapped = docs
        .map((doc) => {
          let template = null
          try {
            template = JSON.parse(doc.payload || '{}')
          } catch (e) {
            template = null
          }
          if (!template || !Array.isArray(template.elements)) return null
          const rawCategory = normalizeCategory(doc.category)
          const category = !rawCategory || rawCategory === '未分类' ? DEFAULT_CATEGORY : rawCategory
          categoriesSet.add(category)
          return {
            id: doc.templateId,
            name: doc.name || template.name || '企业模板',
            category,
            template,
            updatedAt: doc.updatedAt || 0,
            updatedBy: doc.updatedBy || '',
            ownerId: doc.ownerId || '',
            status: doc.status || 'approved',
            rejectReason: doc.rejectReason || '',
          }
        })
        .filter(Boolean)
      const keyValid = isAdmin(body.adminKey)
      const admin = keyValid || (await isAdminById(body.userId))
      const templates = mapped.filter((item) => item.status === 'approved')
      const pending = admin ? mapped.filter((item) => item.status === 'pending') : []
      return response(200, {
        ok: true,
        templates,
        pending,
        categories: [...categoriesSet].filter(Boolean),
        admin,
        superAdmin: isSuperAdminById(body.userId),
      })
    }

    if (action === 'save') {
      const template = body.template
      if (!template || !template.page || !Array.isArray(template.elements)) {
        return response(200, { ok: false, error: '模板数据格式不正确' })
      }
      const category = normalizeCategory(body.category)
      if (!category) {
        return response(200, { ok: false, error: '请选择已有分类或新建分类' })
      }
      const payload = JSON.stringify(template)
      if (Buffer.byteLength(payload, 'utf8') > MAX_PAYLOAD_BYTES) {
        return response(200, { ok: false, error: '模板内容过大（超过 5MB），请精简图片后重试' })
      }
      const templateId = String(body.id || template.id || '').trim() || `tpl_${Date.now()}`
      const name = String(body.name || template.name || '未命名模板').trim()
      const updatedBy = String(body.operator || '').trim() || '企业用户'
      const requesterId = String(body.userId || '').trim()
      const admin = await isActorAdmin()
      const status = admin ? 'approved' : 'pending'
      const now = Date.now()
      const existing = await col.where({ tenantKey, templateId }).limit(1).get()
      const docPatch = {
        name,
        payload,
        category,
        updatedBy,
        status,
        updatedAt: now,
        rejectReason: '',
      }
      if (status === 'approved') {
        docPatch.approvedAt = now
        docPatch.reviewedAt = now
      }
      if (existing.data && existing.data.length) {
        docPatch.ownerId = existing.data[0].ownerId || requesterId
        await col.doc(existing.data[0]._id).update(wrap(docPatch))
      } else {
        await col.add(
          wrap({
            tenantKey,
            templateId,
            ...docPatch,
            ownerId: requesterId,
            createdAt: now,
          }),
        )
      }
      try {
        const existingCat = await catCol.where({ tenantKey, name: category }).limit(1).get()
        if (!existingCat.data || !existingCat.data.length) {
          await catCol.add(wrap({ tenantKey, name: category, createdAt: now }))
        }
      } catch (e) {
        // 分类集合不影响模板保存，模板文档中已保存 category 字段
      }
      return response(200, { ok: true, id: templateId, category, status })
    }

    if (action === 'review') {
      const actorAdmin = await isActorAdmin()
      if (!actorAdmin) return response(200, { ok: false, error: '无管理员权限或管理员口令不正确' })
      const templateId = String(body.id || '').trim()
      if (!templateId) return response(200, { ok: false, error: '缺少待审核模板 id' })
      const decision = body.decision === 'approve' ? 'approve' : body.decision === 'reject' ? 'reject' : ''
      if (!decision) return response(200, { ok: false, error: '审核结果不正确' })
      const existing = await col.where({ tenantKey, templateId }).limit(1).get()
      if (!existing.data || !existing.data.length) return response(200, { ok: false, error: '待审核模板不存在' })
      const now = Date.now()
      const status = decision === 'approve' ? 'approved' : 'rejected'
      const patch = {
        status,
        reviewedAt: now,
        updatedAt: now,
        rejectReason: decision === 'reject' ? String(body.reason || '').trim().slice(0, 200) : '',
      }
      if (decision === 'approve') patch.approvedAt = now
      await col.doc(existing.data[0]._id).update(wrap(patch))
      return response(200, { ok: true, id: templateId, status })
    }

    if (action === 'track') {
      const field = USAGE_FIELDS[String(body.event || '').trim()]
      if (!field) return response(200, { ok: false, error: '不支持的统计事件' })
      const userKey = String(body.userKey || '').trim().slice(0, 80) || 'anonymous'
      const date = shanghaiDate()
      const now = Date.now()
      const usageCol = db.collection(USAGE_COLLECTION)
      const existing = await usageCol.where({ tenantKey, date, userKey }).limit(1).get()
      if (existing.data && existing.data.length) {
        const doc = existing.data[0]
        await usageCol.doc(doc._id).update(wrap({ [field]: Number(doc[field] || 0) + 1, updatedAt: now }))
      } else {
        const init = { tenantKey, date, userKey, opens: 0, prints: 0, pdfs: 0, createdAt: now, updatedAt: now }
        init[field] = 1
        await usageCol.add(wrap(init))
      }
      return response(200, { ok: true })
    }

    if (action === 'stats') {
      const actorAdmin = await isActorAdmin()
      if (!actorAdmin) return response(200, { ok: false, error: '无管理员权限或管理员口令不正确' })
      const usageCol = db.collection(USAGE_COLLECTION)
      const usageRes = await usageCol.where({ tenantKey }).orderBy('date', 'desc').limit(1000).get()
      const docs = usageRes.data || []
      const today = shanghaiDate()
      const usersAll = new Set()
      const dayMap = new Map()
      let totalOpens = 0
      let totalPrints = 0
      let totalPdfs = 0
      const getDay = (date) => {
        if (!dayMap.has(date)) {
          dayMap.set(date, { date, users: new Set(), opens: 0, prints: 0, pdfs: 0 })
        }
        return dayMap.get(date)
      }
      docs.forEach((doc) => {
        const userKey = String(doc.userKey || 'anonymous')
        const date = String(doc.date || '')
        const opens = Number(doc.opens || 0)
        const prints = Number(doc.prints || 0)
        const pdfs = Number(doc.pdfs || 0)
        usersAll.add(userKey)
        totalOpens += opens
        totalPrints += prints
        totalPdfs += pdfs
        if (!date) return
        const day = getDay(date)
        day.users.add(userKey)
        day.opens += opens
        day.prints += prints
        day.pdfs += pdfs
      })
      const week = []
      for (let i = 6; i >= 0; i -= 1) {
        const date = shanghaiDate(Date.now() - i * 86400000)
        const day = dayMap.get(date)
        week.push({
          date,
          activeUsers: day ? day.users.size : 0,
          opens: day ? day.opens : 0,
          prints: day ? day.prints : 0,
          pdfs: day ? day.pdfs : 0,
        })
      }
      const todayDay = dayMap.get(today)
      const tplRes = await col.where({ tenantKey }).limit(500).get()
      const tplDocs = tplRes.data || []
      const approvedCount = tplDocs.filter((d) => !d.status || d.status === 'approved').length
      const pendingCount = tplDocs.filter((d) => d.status === 'pending').length
      return response(200, {
        ok: true,
        stats: {
          today: {
            activeUsers: todayDay ? todayDay.users.size : 0,
            opens: todayDay ? todayDay.opens : 0,
            prints: todayDay ? todayDay.prints : 0,
            pdfs: todayDay ? todayDay.pdfs : 0,
          },
          week,
          totalUsers: usersAll.size,
          totalOpens,
          totalPrints,
          totalPdfs,
          approvedCount,
          pendingCount,
        },
      })
    }

    if (action === 'adminStatus') {
      const isAdminUser = await isActorAdmin()
      return response(200, {
        ok: true,
        isAdmin: isAdminUser,
        isSuperAdmin: isSuperAdminById(body.userId),
      })
    }

    if (action === 'adminList') {
      if (!isSuperAdminById(body.userId)) {
        return response(200, { ok: true, admins: [], canManage: false })
      }
      const res = await adminCol.where({ tenantKey }).orderBy('createdAt', 'desc').limit(200).get()
      const admins = (res.data || []).map((doc) => ({
        userId: doc.userId,
        addedBy: doc.addedBy || '',
        createdAt: doc.createdAt || 0,
        isSuper: isSuperAdminById(doc.userId),
      }))
      envAdminIds().forEach((id) => {
        if (!admins.some((a) => a.userId === id)) {
          admins.push({ userId: id, addedBy: '系统配置', createdAt: 0, isSuper: true })
        }
      })
      return response(200, { ok: true, admins, canManage: true })
    }

    if (action === 'adminAdd') {
      if (!isSuperAdminById(body.userId)) {
        return response(200, { ok: false, error: '仅高级管理员可以添加管理员' })
      }
      const targetUserId = String(body.targetUserId || '').trim().slice(0, 80)
      if (!targetUserId) return response(200, { ok: false, error: '请输入要添加的用户ID' })
      const okAdd = await registerAdmin(targetUserId, String(body.userId || '').trim() || 'admin')
      if (!okAdd) return response(200, { ok: false, error: '添加管理员失败，请检查数据库集合是否可用' })
      return response(200, { ok: true, targetUserId })
    }

    if (action === 'adminRemove') {
      if (!isSuperAdminById(body.userId)) {
        return response(200, { ok: false, error: '仅高级管理员可以移除管理员' })
      }
      const targetUserId = String(body.targetUserId || '').trim().slice(0, 80)
      if (!targetUserId) return response(200, { ok: false, error: '缺少要移除的用户ID' })
      if (targetUserId === String(body.userId || '').trim()) {
        return response(200, { ok: false, error: '不能移除当前管理员自己' })
      }
      if (isSuperAdminById(targetUserId)) {
        return response(200, { ok: false, error: '高级管理员不可移除' })
      }
      await adminCol.where({ tenantKey, userId: targetUserId }).remove()
      return response(200, { ok: true, targetUserId })
    }

    if (action === 'delete') {
      const templateId = String(body.id || '').trim()
      if (!templateId) return response(200, { ok: false, error: '缺少待删除模板 id' })
      const existing = await col.where({ tenantKey, templateId }).limit(1).get()
      if (!existing.data || !existing.data.length) {
        return response(200, { ok: false, error: '企业模板不存在或已被删除' })
      }
      const doc = existing.data[0]
      const requesterId = String(body.userId || '').trim()
      const ownerId = String(doc.ownerId || '').trim()
      if (!isSuperAdminById(requesterId) && (!ownerId || ownerId !== requesterId)) {
        return response(200, { ok: false, error: '仅高级管理员或上传者本人可以删除企业模板' })
      }
      await col.doc(doc._id).remove()
      return response(200, { ok: true })
    }

    return response(200, { ok: false, error: `不支持的操作：${action}` })
  } catch (e) {
    const msg = e?.message || '企业模板服务异常'
    if (/not\s*found|not\s*exist|NotFound|RESOURCE_NOT_FOUND|COLLECTION_NOT_EXIST/i.test(msg)) {
      return response(200, {
        ok: false,
        error: `${msg}（请确认 CloudBase 已开通「文档型数据库」并存在集合 ${COLLECTION} / ${CATEGORY_COLLECTION}${
          typeof createErr === 'string' && createErr ? `；自动建集合失败：${createErr}` : ''
        }）`,
      })
    }
    return response(200, { ok: false, error: msg })
  }
}
