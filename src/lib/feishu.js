import { fetchFeishuIdentity } from './authApi'

function withTimeout(promise, ms, label = 'timeout') {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms)
    Promise.resolve(promise).then(
      (v) => {
        clearTimeout(timer)
        resolve(v)
      },
      (e) => {
        clearTimeout(timer)
        reject(e)
      },
    )
  })
}

function cellToValue(v) {
  if (v == null) return ''
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) {
    // 附件字段：[{ url, tmp_url, name }]
    const withUrl = v.find((x) => x && typeof x === 'object' && (x.url || x.tmp_url))
    if (withUrl) return withUrl.url || withUrl.tmp_url
    return v
      .map((x) => {
        if (x && typeof x === 'object') return x.name || x.text || x.link || ''
        return String(x)
      })
      .filter(Boolean)
      .join('、')
  }
  if (typeof v === 'object') return v.text || v.name || v.link || JSON.stringify(v)
  return String(v)
}

const TYPE_MAP = {
  1: 'text',
  2: 'number',
  3: 'select',
  4: 'select',
  5: 'text',
  7: 'text',
  11: 'text',
  13: 'text',
  15: 'text',
  17: 'image',
  18: 'link',
  19: 'text',
  20: 'text',
  21: 'link',
  22: 'text',
  23: 'text',
  1001: 'text',
  1002: 'text',
  1003: 'text',
  1004: 'text',
  1005: 'text',
}

function extractLinkItems(raw) {
  if (raw == null) return []
  if (typeof raw === 'string') return raw.trim() ? [{ recordId: '', recordIds: [], text: raw }] : []
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (item && typeof item === 'object') {
          const ids = item.recordIds || item.record_ids || []
          const recordId = item.recordId || item.record_id || item.id || ids[0] || ''
          const text =
            item.text ||
            item.name ||
            item.title ||
            (Array.isArray(item.text_arr) ? item.text_arr.join('') : '') ||
            ''
          return {
            ...item,
            recordId,
            recordIds: Array.isArray(ids) ? ids : recordId ? [recordId] : [],
            text,
          }
        }
        return { recordId: String(item), recordIds: [String(item)], text: '' }
      })
      .filter((x) => x.recordId || x.recordIds.length || x.text)
  }
  if (typeof raw === 'object') {
    const ids = raw.recordIds || raw.record_ids || raw.link_record_ids || []
    const recordId = raw.recordId || raw.record_id || ids[0] || ''
    const text = raw.text || raw.name || ''
    if (recordId || ids.length || text) {
      return [
        {
          ...raw,
          recordId,
          recordIds: Array.isArray(ids) ? ids : recordId ? [recordId] : [],
          text,
        },
      ]
    }
  }
  return []
}

function fieldMetaToField(f) {
  return {
    id: f.id,
    name: f.name,
    type: TYPE_MAP[f.type] || 'text',
    rawType: f.type,
    tableId: f.property?.tableId || f.property?.tableID || '',
    multiple: f.property?.multiple !== false,
    attachment: f.type === 17,
  }
}

const PAGE_SIZE = 200
const MAX_RECORDS = 2000

export function isFeishuEnv() {
  return typeof window !== 'undefined' && window.parent !== window
}

export async function setFeishuContainerSize(size) {
  if (!isFeishuEnv()) return false
  try {
    const bitable = await getBitable()
    const ui = bitable?.ui
    if (!ui || typeof ui.setHostContainerSize !== 'function') return false
    const res = await withTimeout(ui.setHostContainerSize(size), 2500, 'host-size-timeout')
    return res !== false
  } catch (e) {
    return false
  }
}

async function getBitable() {
  const mod = await withTimeout(import('@lark-base-open/js-sdk'), 20000, 'sdk-timeout')
  return mod?.bitable || null
}

async function countTableRecords(table) {
  try {
    const res = await withTimeout(table.getRecordsByPage({ pageSize: 1, stringValue: true }), 3000, 'count-timeout')
    if (typeof res?.total === 'number') return res.total
    return (res?.records || []).length
  } catch (e) {
    return 0
  }
}

/**
 * 选择数据表：优先当前激活且非空的表；
 * 若当前表为空，则遍历所有表选择记录最多的一张；都没有记录时退回当前表/第一张表。
 */
async function resolveTable(bitable) {
  const selection = await withTimeout(bitable.base.getSelection(), 1500, 'selection-timeout').catch(() => null)
  let activeTable = null
  if (selection?.tableId) {
    activeTable = await withTimeout(bitable.base.getTable(selection.tableId), 2000, 'table-timeout').catch(() => null)
  }
  if (!activeTable) {
    activeTable = await withTimeout(bitable.base.getActiveTable(), 2500, 'table-timeout').catch(() => null)
  }
  const activeCount = activeTable ? await countTableRecords(activeTable) : 0
  if (activeTable && activeCount > 0) return { table: activeTable, total: activeCount }

  const candidates = []
  try {
    const list = await withTimeout(bitable.base.getTableList(), 3000, 'table-list-timeout')
    // 并发探测各表记录数，避免表多时串行等待过久
    const probed = await withTimeout(
      Promise.all(
        (list || []).slice(0, 30).map(async (item) => {
          let t = item
          if (typeof item === 'string') {
            t = await withTimeout(bitable.base.getTable(item), 2000, 'table-timeout').catch(() => null)
          }
          if (!t) return null
          const [meta, count] = await Promise.all([
            withTimeout(t.getMeta(), 1500, 'meta-timeout').catch(() => null),
            countTableRecords(t),
          ])
          return { table: t, count, id: meta?.id || (typeof t.id === 'string' ? t.id : '') }
        }),
      ),
      6000,
      'probe-timeout',
    ).catch(() => [])
    probed.forEach((c) => {
      if (c) candidates.push(c)
    })
  } catch (e) {
    // 获取表列表失败时沿用当前表
  }
  candidates.sort((a, b) => b.count - a.count)
  const best = candidates.find((c) => c.count > 0) || candidates[0]
  if (best) return { table: best.table, total: best.count }
  return { table: activeTable, total: activeCount }
}

async function fetchRecords(table, fields, limit = MAX_RECORDS) {
  const records = []
  let pageToken
  let total = 0
  const maxPages = Math.ceil(limit / PAGE_SIZE)
  for (let i = 0; i < maxPages; i += 1) {
    const res = await withTimeout(
      table.getRecordsByPage({ pageSize: PAGE_SIZE, pageToken, stringValue: true }),
      6000,
      'records-timeout',
    )
    const list = res?.records || []
    if (typeof res?.total === 'number') total = res.total
    list.forEach((rec) => {
      const row = {}
      fields.forEach((f) => {
        const raw = rec.fields ? rec.fields[f.id] : undefined
        if (f.type === 'image') {
          const arr = Array.isArray(raw) ? raw : []
          const withUrl = arr.find((x) => x && typeof x === 'object' && (x.url || x.tmp_url))
          row[f.name] = withUrl ? withUrl.url || withUrl.tmp_url : cellToValue(raw)
          if (arr.length) {
            if (!row.__attachments) row.__attachments = {}
            row.__attachments[f.name] = arr
          }
          return
        }
        if (f.type === 'link') {
          const items = extractLinkItems(raw)
          if (!row.__links) row.__links = {}
          row.__links[f.name] = items
          row[f.name] = items
            .map((x) => x.text || x.recordId || '')
            .filter(Boolean)
            .join('、')
          return
        }
        row[f.name] = cellToValue(raw)
      })
      row.recordId = rec.recordId
      row.__recordId = rec.recordId
      records.push(row)
    })
    if (!res?.hasMore || res?.pageToken == null || records.length >= limit) break
    pageToken = res.pageToken
  }
  return { records, total: Math.max(total, records.length) }
}

async function loadLinkedFields(bitable, fields, records) {
  const linkFields = fields.filter((f) => f.type === 'link')
  const linkedFields = {}
  const cache = new Map()
  for (const lf of linkFields) {
    let tableId = lf.tableId
    if (!tableId) {
      for (const r of records) {
        const items = r.__links?.[lf.name] || []
        const withTable = items.find((x) => x.tableId || x.table_id)
        if (withTable) {
          tableId = withTable.tableId || withTable.table_id
          break
        }
      }
    }
    if (!tableId) continue
    let linked = cache.get(tableId)
    if (!linked) {
      try {
        const lt = await withTimeout(bitable.base.getTable(tableId), 2500, 'link-table-timeout')
        const [lmeta, lfieldMeta] = await Promise.all([
          withTimeout(lt.getMeta(), 2500, 'link-meta-timeout').catch(() => null),
          withTimeout(lt.getFieldMetaList(), 4000, 'link-fields-timeout').catch(() => []),
        ])
        const lfields = (lfieldMeta || []).map(fieldMetaToField)
        const ldata = await fetchRecords(lt, lfields, 500)
        linked = {
          tableId,
          tableName: lmeta?.name || '关联表',
          fields: lfields.filter((f) => f.type !== 'link'),
          rows: ldata.records,
          map: new Map(ldata.records.map((r) => [r.__recordId, r])),
        }
      } catch (e) {
        linked = { tableId, tableName: '关联表', fields: [], rows: [], map: new Map() }
      }
      cache.set(tableId, linked)
    }
    linkedFields[lf.name] = {
      tableId: linked.tableId,
      tableName: linked.tableName,
      fields: linked.fields.map((f) => ({
        id: f.id,
        name: f.name,
        type: f.type,
        attachment: !!f.attachment,
      })),
    }
    records.forEach((r) => {
      const items = r.__links?.[lf.name] || []
      const ids = []
      items.forEach((it) => {
        if (Array.isArray(it.recordIds) && it.recordIds.length) ids.push(...it.recordIds)
        else if (it.recordId) ids.push(it.recordId)
      })
      let rows = ids.map((id) => linked.map.get(id)).filter(Boolean)
      if (!rows.length && items.length && linked.rows.length) {
        const texts = items
          .map((it) => it.text || '')
          .join('、')
          .split(/[、,，]/)
          .map((s) => s.trim())
          .filter(Boolean)
        if (texts.length) {
          rows = linked.rows.filter((row) => {
            const label = String(row[linked.fields[0]?.name] || row.recordId || '')
            return texts.some((t) => label && (label.includes(t) || t.includes(label)))
          })
        }
      }
      if (!r.__links) r.__links = {}
      r.__links[lf.name] = rows
      if (rows.length) {
        const nameField = linked.fields.find((f) => f.type === 'text')?.name || linked.fields[0]?.name
        r[lf.name] = rows
          .map((row) => (nameField ? cellToValue(row[nameField]) : row.recordId))
          .filter(Boolean)
          .join('、')
      }
    })
  }
  return linkedFields
}

/**
 * 在飞书多维表格插件环境内读取数据。
 * - 非插件环境（独立网页打开）返回 null，由调用方使用演示数据
 * - 插件环境失败时返回 { ok:false, error }，不再回退演示数据
 */
export async function loadFeishuTable() {
  if (!isFeishuEnv()) return null
  try {
    // 整体兜底超时，保证界面不会一直停留在「加载中」
    return await withTimeout(loadFeishuTableInner(), 18000, 'load-timeout')
  } catch (e) {
    console.warn('[大族智慧排版] 读取飞书多维表格失败：', e?.message || e)
    const timedOut = e?.message === 'load-timeout' || e?.message === 'sdk-timeout'
    return { ok: false, error: timedOut ? '连接飞书数据超时，请重试' : e?.message || '读取飞书多维表格失败' }
  }
}

async function loadFeishuTableInner() {
  const bitable = await getBitable()
  if (!bitable) return { ok: false, error: '未能加载飞书多维表格 SDK' }

  const { table, total } = await resolveTable(bitable)
  if (!table) return { ok: false, error: '未找到可用的数据表' }

  const [meta, fieldMetaList, selection, activeView] = await Promise.all([
    withTimeout(table.getMeta(), 2500, 'meta-timeout').catch(() => ({ name: '当前数据表' })),
    withTimeout(table.getFieldMetaList(), 4000, 'field-meta-timeout').catch(() => []),
    withTimeout(bitable.base.getSelection(), 1500, 'selection-timeout').catch(() => null),
    withTimeout(table.getActiveView(), 1500, 'view-timeout').catch(() => null),
  ])

  const fields = (fieldMetaList || []).map(fieldMetaToField)
  const { records, total: fetchedTotal } = await fetchRecords(table, fields)
  const linkedFields = await loadLinkedFields(bitable, fields, records)

  let selectedRecordId = null
  if (selection?.recordId) {
    const matched = records.find((r) => r.__recordId === selection.recordId)
    if (matched) selectedRecordId = selection.recordId
  }

  // 读取视图里多选（勾选）的记录 id 列表
  let selectedRecordIds = []
  if (activeView && typeof activeView.getSelectedRecordIdList === 'function') {
    try {
      const ids = await withTimeout(activeView.getSelectedRecordIdList(), 2500, 'selected-timeout')
      if (Array.isArray(ids)) {
        const idSet = new Set(records.map((r) => r.__recordId))
        selectedRecordIds = ids.filter((id) => idSet.has(id))
      }
    } catch (e) {
      selectedRecordIds = []
    }
  }
  if (!selectedRecordIds.length && selectedRecordId) selectedRecordIds = [selectedRecordId]

  return {
    ok: true,
    source: 'feishu',
    tableId: meta?.id || selection?.tableId || '',
    tableName: meta?.name || '当前数据表',
    fields,
    linkedFields,
    records,
    totalRecords: Math.max(total || 0, fetchedTotal || 0, records.length),
    selectedRecordId,
    selectedRecordIds,
  }
}

/**
 * 实时读取当前视图里多选（勾选）的记录 id 列表。
 */
export async function getFeishuSelectedRecordIds() {
  if (!isFeishuEnv()) return []
  try {
    const bitable = await getBitable()
    if (!bitable) return []
    const sel = await withTimeout(bitable.base.getSelection(), 1200, 'selection-timeout').catch(() => null)
    const table = await withTimeout(bitable.base.getActiveTable(), 1800, 'table-timeout').catch(() => null)
    if (!table) return []
    let view = null
    if (sel?.viewId && typeof table.getViewById === 'function') {
      view = await withTimeout(table.getViewById(sel.viewId), 1200, 'view-timeout').catch(() => null)
    }
    if (!view) {
      view = await withTimeout(table.getActiveView(), 1800, 'view-timeout').catch(() => null)
    }
    if (!view || typeof view.getSelectedRecordIdList !== 'function') return []
    const ids = await withTimeout(view.getSelectedRecordIdList(), 1800, 'selected-timeout')
    return Array.isArray(ids) ? ids : []
  } catch (e) {
    return []
  }
}

/**
 * 打开飞书原生「选择记录」弹窗，返回用户勾选的记录 id。
 * 用于表格里只是框选单元格、SDK 拿不到整行选中记录时的兜底。
 */
export async function pickFeishuRecordIds() {
  if (!isFeishuEnv()) return []
  try {
    const bitable = await getBitable()
    if (!bitable?.ui || typeof bitable.ui.selectRecordIdList !== 'function') return []
    const sel = await withTimeout(bitable.base.getSelection(), 1200, 'selection-timeout').catch(() => null)
    let tableId = sel?.tableId || ''
    let viewId = sel?.viewId || ''
    if (!tableId) {
      const table = await withTimeout(bitable.base.getActiveTable(), 1800, 'table-timeout').catch(() => null)
      tableId = table?.id || (await withTimeout(table?.getMeta?.(), 1200, 'table-meta-timeout').catch(() => null))?.id || ''
    }
    if (!viewId && tableId) {
      const table = await withTimeout(bitable.base.getTableById(tableId), 1500, 'table-timeout').catch(() => null)
      const view = await withTimeout(table?.getActiveView?.(), 1500, 'view-timeout').catch(() => null)
      viewId = view?.id || (await withTimeout(view?.getMeta?.(), 1200, 'view-meta-timeout').catch(() => null))?.id || ''
    }
    if (!tableId) return []
    const ids = await bitable.ui.selectRecordIdList(tableId, viewId)
    return Array.isArray(ids) ? ids : []
  } catch (e) {
    return []
  }
}

/**
 * 尝试读取当前飞书用户/企业信息（不同版本插件开放的字段可能不同）。
 */
export const DEFAULT_FEISHU_COMPANY = '大族激光科技产业集团股份有限公司'
export const TENANT_COMPANY_MAP = {
  '7615428792421223377': DEFAULT_FEISHU_COMPANY,
  '1acaf8ea56839c8d': DEFAULT_FEISHU_COMPANY,
}

export function getTenantCompanyName(tenantKey) {
  const key = String(tenantKey || '').trim()
  return key ? TENANT_COMPANY_MAP[key] || '' : ''
}

export async function getFeishuUserProfile() {
  if (!isFeishuEnv()) return null
  try {
    const bitable = await getBitable()
    const bridge = bitable?.bridge
    if (!bridge) return null
    const out = { userId: '', baseUserId: '', tenantKey: '', name: '', avatar: '', company: '', diagErrors: [] }
    const callBridge = async (label, fn) => {
      if (typeof fn !== 'function') {
        out.diagErrors.push(`${label}:无方法`)
        return ''
      }
      try {
        return (await withTimeout(fn.call(bridge), 3000, label)) || ''
      } catch (e) {
        out.diagErrors.push(`${label}:${e?.message || '失败'}`)
        return ''
      }
    }
    out.userId = await callBridge('uid', bridge.getUserId)
    out.baseUserId = await callBridge('buid', bridge.getBaseUserId)
    if (!out.userId && out.baseUserId) out.userId = out.baseUserId
    out.tenantKey = await callBridge('tid', bridge.getTenantKey)
    if (typeof window !== 'undefined') {
      try {
        const hash = window.location.hash || ''
        const hashQuery = hash.includes('?') ? hash.slice(hash.indexOf('?')) : ''
        const sp = new URLSearchParams(`${window.location.search || ''}${hashQuery ? `&${hashQuery.slice(1)}` : ''}`)
        out.tenantKey = out.tenantKey || sp.get('tenant_key') || sp.get('tenantKey') || sp.get('tenantId') || ''
        out.userId = out.userId || sp.get('user_id') || sp.get('open_id') || sp.get('userId') || ''
      } catch (e) {
        // ignore
      }
    }
    out.diag = `uid=${out.userId ? out.userId.slice(0, 12) : '空'} tid=${out.tenantKey ? '有' : '空'}${
      out.diagErrors.length ? ` err=${out.diagErrors.join(',')}` : ''
    }`
    for (const fnName of ['getUserInfo', 'getUserProfile', 'getCurrentUser']) {
      if (typeof bridge[fnName] !== 'function') continue
      try {
        const info = await withTimeout(bridge[fnName](), 1500, 'uinfo-timeout')
        const src = info?.userInfo || info?.data || info || {}
        out.name = src.name || src.nickName || src.nick_name || src.en_name || out.name
        out.avatar = src.avatarUrl || src.avatar_url || src.avatar || out.avatar
        out.company = src.tenantName || src.tenant_name || src.companyName || src.company || out.company
        if (out.name || out.avatar || out.company) break
      } catch (e) {
        // ignore
      }
    }
    for (const fnName of ['getTenantInfo', 'getTenantProfile', 'getTenantName', 'getBaseMetaInfo']) {
      if (typeof bridge[fnName] !== 'function') continue
      try {
        const info = await withTimeout(bridge[fnName](), 1500, 'tinfo-timeout')
        const src = info?.tenant || info?.tenantInfo || info?.data || info || {}
        const name = src.tenantName || src.tenant_name || src.companyName || src.company || ''
        if (name) {
          out.company = name
          break
        }
      } catch (e) {
        // ignore
      }
    }
    return out
  } catch (e) {
    return null
  }
}

/**
 * 通过云端函数补齐真实姓名、企业名称与授权状态。
 * 未配置云端接口或调用失败时，保留本地读取到的信息。
 */
export async function enrichFeishuProfile(base) {
  const profile = { ...(base || {}) }
  if (!profile.tenantKey && !profile.userId) return profile
  const remote = await fetchFeishuIdentity({
    userId: profile.userId || '',
    openId: String(profile.userId || '').startsWith('ou_') ? profile.userId : '',
    baseUserId: profile.baseUserId || '',
    tenantKey: profile.tenantKey || '',
  })
  const cloudDiag = !remote
    ? 'api=无返回'
    : remote.userName
      ? ''
      : `api=${remote.debug?.user || remote.error || '无姓名'}`
  const diag = [profile.diag, cloudDiag].filter(Boolean).join(' / ')
  if (!remote) return { ...profile, diag }
  const mapped = getTenantCompanyName(remote.tenantKey || profile.tenantKey)
  return {
    ...profile,
    name: remote.userName || profile.name,
    avatar: remote.avatar || profile.avatar,
    company: remote.company || mapped || profile.company,
    tenantKey: remote.tenantKey || profile.tenantKey,
    authorized: remote.authorized !== false,
    remoteVerified: true,
    diag,
  }
}

/**
 * 将 PDF 等文件上传到当前记录对应的飞书附件字段。
 * - 传入 fieldName / fieldId 指定附件字段
 * - createField 为 true 且字段不存在时自动创建「大族智排附件」
 */
export async function uploadFileToRecord({
  recordId,
  fieldName = '',
  fieldId = '',
  blob,
  fileName = '大族智慧排版.pdf',
  createField = false,
}) {
  if (!isFeishuEnv()) throw new Error('仅在飞书多维表格插件内支持写入附件')
  const bitable = await getBitable()
  if (!bitable) throw new Error('未能加载飞书多维表格 SDK')
  const { table } = await resolveTable(bitable)
  if (!table) throw new Error('未找到可用的数据表')
  const rid = recordId || (await withTimeout(bitable.base.getSelection(), 1500, 'selection-timeout'))?.recordId
  if (!rid) throw new Error('请先选中一条记录')

  const metaList =
    (await withTimeout(table.getFieldMetaList(), 4000, 'field-meta-timeout').catch(() => [])) || []
  let field = metaList.find(
    (f) => f.type === 17 && (fieldId ? f.id === fieldId : fieldName ? f.name === fieldName : false),
  )
  if (!field && createField) {
    const name = fieldName || '大族智排附件'
    field = metaList.find((f) => f.type === 17 && f.name === name)
    if (!field) {
      const newId = await withTimeout(table.addField({ name, type: 17 }), 5000, 'add-field-timeout')
      field = { id: newId, name, type: 17 }
    }
  }
  if (!field) throw new Error(fieldName ? `未找到附件字段「${fieldName}」` : '未找到附件字段')

  const file = new File([blob], fileName, { type: blob?.type || 'application/pdf' })
  const tokens = await withTimeout(bitable.base.batchUploadFile([file]), 15000, 'upload-timeout')
  const token = Array.isArray(tokens) ? tokens[0] : tokens
  if (!token) throw new Error('附件上传失败，请重试')

  const existing = await withTimeout(table.getCellValue(field.id, rid), 3000, 'cell-timeout').catch(() => [])
  const prev = Array.isArray(existing)
    ? existing
        .map((x) => ({
          type: x.type || 'application/pdf',
          name: x.name || fileName,
          size: x.size || 0,
          token: x.token || x.file_token || '',
          timeStamp: x.timeStamp || Date.now(),
        }))
        .filter((x) => x.token)
    : []
  const next = [
    ...prev.filter((x) => x.name !== file.name),
    { type: file.type, name: file.name, size: file.size, token, timeStamp: Date.now() },
  ]
  await withTimeout(table.setCellValue(field.id, rid, next), 8000, 'set-cell-timeout')
  return { fieldId: field.id, fieldName: field.name, token, recordId: rid }
}

/**
 * 监听飞书多维表格事件：选中记录、数据表切换、字段/记录/视图变化。
 * 返回取消监听函数。
 */
export async function watchFeishuEvents({ onSelection, onDataChange } = {}) {
  if (!isFeishuEnv()) return () => {}
  const offs = []
  let timer = null
  let lastTableId = null
  const scheduleDataChange = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      onDataChange?.()
    }, 350)
  }
  const bind = (obj, method, handler) => {
    try {
      if (obj && typeof obj[method] === 'function') {
        const off = obj[method](handler)
        if (typeof off === 'function') offs.push(off)
        else if (off && typeof off.unsubscribe === 'function') offs.push(() => off.unsubscribe())
      }
    } catch (e) {
      // 当前 SDK 版本不支持该事件
    }
  }

  try {
    const bitable = await getBitable()
    if (!bitable) return () => {}
    const initialSel = await withTimeout(bitable.base.getSelection(), 1500, 'selection-timeout').catch(() => null)
    if (initialSel?.tableId) lastTableId = initialSel.tableId
    if (onSelection) {
      bind(bitable.base, 'onSelectionChange', (e) => {
        const data = e?.data || e
        if (!data) return
        // 切换数据表 / 视图时重新加载
        if (data.tableId) {
          if (lastTableId && data.tableId !== lastTableId) scheduleDataChange()
          lastTableId = data.tableId
        }
        if (data.recordId) onSelection(data)
      })
    }
    if (onDataChange) {
      // Base 级事件：表增删、权限变化；Bridge 级事件：数据变更
      ;['onTableAdd', 'onTableDelete', 'onPermissionChange'].forEach((m) => bind(bitable.base, m, scheduleDataChange))
      if (bitable.bridge) {
        bind(bitable.bridge, 'onDataChange', scheduleDataChange)
      }
      // 表级事件：字段增删改、记录增删改
      try {
        const table = await bitable.base.getActiveTable()
        if (table) {
          ;[
            'onFieldAdd',
            'onFieldDelete',
            'onFieldModify',
            'onRecordAdd',
            'onRecordDelete',
            'onRecordModify',
          ].forEach((m) => bind(table, m, scheduleDataChange))
        }
      } catch (e) {
        // ignore
      }
    }
  } catch (e) {
    // ignore
  }

  return () => {
    clearTimeout(timer)
    offs.forEach((off) => {
      try {
        off()
      } catch (e) {
        // ignore
      }
    })
  }
}
