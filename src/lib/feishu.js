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
  18: 'text',
  19: 'text',
  20: 'text',
  21: 'text',
  22: 'text',
  23: 'text',
}

const PAGE_SIZE = 200
const MAX_RECORDS = 2000

export function isFeishuEnv() {
  return typeof window !== 'undefined' && window.parent !== window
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

async function fetchRecords(table, fields) {
  const records = []
  let pageToken
  let total = 0
  const maxPages = Math.ceil(MAX_RECORDS / PAGE_SIZE)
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
        row[f.name] = cellToValue(rec.fields ? rec.fields[f.id] : undefined)
      })
      row.recordId = rec.recordId
      row.__recordId = rec.recordId
      records.push(row)
    })
    if (!res?.hasMore || res?.pageToken == null || records.length >= MAX_RECORDS) break
    pageToken = res.pageToken
  }
  return { records, total: Math.max(total, records.length) }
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
    console.warn('[排版打印] 读取飞书多维表格失败：', e?.message || e)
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

  const fields = (fieldMetaList || []).map((f) => ({
    id: f.id,
    name: f.name,
    type: TYPE_MAP[f.type] || 'text',
  }))
  const { records, total: fetchedTotal } = await fetchRecords(table, fields)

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
    const table = await withTimeout(bitable.base.getActiveTable(), 1800, 'table-timeout').catch(() => null)
    if (!table) return []
    const view = await withTimeout(table.getActiveView(), 1800, 'view-timeout').catch(() => null)
    if (!view || typeof view.getSelectedRecordIdList !== 'function') return []
    const ids = await withTimeout(view.getSelectedRecordIdList(), 1800, 'selected-timeout')
    return Array.isArray(ids) ? ids : []
  } catch (e) {
    return []
  }
}

/**
 * 尝试读取当前飞书用户/企业信息（不同版本插件开放的字段可能不同）。
 */
export async function getFeishuUserProfile() {
  if (!isFeishuEnv()) return null
  try {
    const bitable = await getBitable()
    const bridge = bitable?.bridge
    if (!bridge) return null
    const out = { userId: '', tenantKey: '', name: '', avatar: '', company: '' }
    try {
      const uidFn = bridge.getBaseUserId || bridge.getUserId
      if (typeof uidFn === 'function') {
        out.userId = (await withTimeout(uidFn.call(bridge), 1500, 'uid-timeout')) || ''
      }
    } catch (e) {
      // ignore
    }
    try {
      if (typeof bridge.getTenantKey === 'function') {
        out.tenantKey = (await withTimeout(bridge.getTenantKey(), 1500, 'tid-timeout')) || ''
      }
    } catch (e) {
      // ignore
    }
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
    return out
  } catch (e) {
    return null
  }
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
