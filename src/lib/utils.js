let _seq = 0

export function deepClone(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value)
    } catch (e) {
      // 旧内核不支持或对象无法结构化克隆时回退到 JSON 克隆
    }
  }
  return JSON.parse(JSON.stringify(value))
}

export function uid(prefix = 'el') {
  _seq += 1
  return `${prefix}_${Date.now().toString(36)}_${_seq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
}

/** 兼容飞书插件 iframe / 非 HTTPS 环境的复制文本 */
export async function copyText(value) {
  const text = String(value ?? '')
  if (!text) return false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch (e) {
    // 继续尝试降级方案
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-9999px'
    ta.style.left = '-9999px'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, ta.value.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch (e) {
    return false
  }
}

export function round(v, step = 0.5) {
  return Math.round(v / step) * step
}

export function formatToday() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function toText(v) {
  if (v == null) return ''
  if (Array.isArray(v)) {
    return v
      .map((x) => {
        if (x == null) return ''
        if (typeof x === 'object') return x.name || x.text || x.link || ''
        return String(x)
      })
      .filter(Boolean)
      .join('、')
  }
  if (typeof v === 'object') return v.text || v.name || v.link || ''
  return String(v)
}

/** 解析 {{字段名}} 占位符；支持 {{__count}} {{__today}} {{__index}} {{#}} 与 [#] 自动序号 */
export function resolveText(str, record, ctx = {}) {
  if (str == null) return ''
  return String(str)
    .replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, raw) => {
      const key = raw.trim()
      if (key === '__count' || key === '记录数' || key === '记录总数') return String(ctx.recordCount ?? 1)
      if (key === '__today' || key === '当前日期') return formatToday()
      if (key === '当前时间') {
        const d = new Date()
        const hh = String(d.getHours()).padStart(2, '0')
        const mm = String(d.getMinutes()).padStart(2, '0')
        return `${hh}:${mm}`
      }
      if (key === '__page' || key === '页码') return String(ctx.pageNo ?? 1)
      if (key === '__pages' || key === '总页数') return String(ctx.totalPages ?? 1)
      if (key === '__template' || key === '模板名') return String(ctx.templateName || '')
      if (key === '__index') return String((ctx.index ?? 0) + 1)
      if (key === '#' || key === '__seq' || key === '__row') return String((ctx.rowIndex ?? ctx.index ?? 0) + 1)
      const v = record ? record[key] : undefined
      return toText(v)
    })
    .replace(/\[#\]/g, () => String((ctx.rowIndex ?? ctx.index ?? 0) + 1))
}

/** 表格数据源：整表记录 / 关联子表循环 / 明细数组 */
export function getTableRows(el, record, ctx = {}) {
  const tb = el?.table || {}
  if (tb.mode === 'records') return ctx?.allRecords || (record ? [record] : [])
  if (tb.mode === 'loop') {
    const key = tb.loopField || tb.field
    if (!key) return []
    const linked = record?.__links?.[key]
    if (Array.isArray(linked)) return linked
    return parseArrayValue(record?.[key])
  }
  const linked = record?.__links?.[tb.field]
  if (Array.isArray(linked) && linked.length) return linked
  return parseArrayValue(record?.[tb.field])
}

/** 表格单元格文本；列字段为 [#] / # / __seq 时显示自动序号 */
export function tableCellText(row, col, rowIndex) {
  const f = col?.field
  if (f === '#' || f === '[#]' || f === '__seq' || f === '__row') return String(rowIndex + 1)
  return toText(row?.[f])
}

/** 签名数据按记录分别保存；汇总页使用 __summary */
export function sigKeyOf(record, fallback = '__default') {
  return record?.recordId || record?.__recordId || fallback
}

export function getFieldNames(record) {
  if (!record) return []
  return Object.keys(record).filter((k) => !k.startsWith('__') && typeof record[k] !== 'object')
}

export function parseArrayValue(v) {
  if (Array.isArray(v)) return v
  if (typeof v === 'string' && v.trim()) {
    try {
      const parsed = JSON.parse(v)
      if (Array.isArray(parsed)) return parsed
    } catch (e) {
      // 非 JSON，尝试按行拆成单列文本
      return v
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => ({ 内容: s }))
    }
  }
  return []
}

function tableCharWidth(ch) {
  if (/\s/.test(ch)) return 0.35
  if (ch.charCodeAt(0) > 255) return 1
  return 0.56
}

/**
 * 按表格真实数据与当前字号估算每一行所需高度（mm），顺序为：表头（若显示）→ 数据行 → 补足空行。
 * 供渲染与一键排版共用，保证表格行高跟随内容/字号收缩且不裁切。
 */
export function measureTableRowHeights(el, record, ctx = {}) {
  const tb = el?.table || {}
  const st = tb.style || {}
  const columns = tb.columns || []
  const fontSize = Number(st.fontSize) || 9
  const lineHeight = Number(st.lineHeight) || 1.4
  const padding = Number(st.padding ?? 1.2)
  const border = 0.2
  const fontMm = fontSize * MM_PER_PT
  const showSeq = !!tb.showSeq
  const showHeader = !!tb.showHeader
  const tableW = Number(el?.w) || 0
  const baseWeight = columns.reduce((s, c) => s + (Number(c.width) || 20), 0) + (showSeq ? 10 : 0)
  const colAvail = (weight) => {
    const colW = baseWeight > 0 ? (weight / baseWeight) * tableW : tableW
    return Math.max(3, colW - padding * 2 - border * 2 - 0.8)
  }
  const seqAvail = colAvail(10)
  const colAvails = columns.map((c) => colAvail(Number(c.width) || 20))

  const linesOf = (text, availW, bold) => {
    const s = text == null ? '' : String(text)
    let lines = 0
    s.split('\n').forEach((p) => {
      if (!p) {
        lines += 1
        return
      }
      let width = 0
      for (const ch of p) width += tableCharWidth(ch) * fontMm * (bold ? 1.05 : 1)
      lines += Math.max(1, Math.ceil(width / availW - 0.02))
    })
    return Math.max(1, lines)
  }
  const rowHeight = (lines) => lines * fontMm * lineHeight + padding * 2 + border * 2 + 0.5

  const rows = getTableRows(el, record, ctx)
  const dataRows = rows.map((r) => (r && typeof r === 'object' ? r : { 内容: r }))
  const minRows = Math.max(Number(tb.minRows) || 0, dataRows.length)
  const emptyCount = Math.max(0, minRows - dataRows.length)

  const heights = []
  if (showHeader) {
    let maxLines = 1
    if (showSeq) maxLines = Math.max(maxLines, linesOf(tb.seqLabel || '序号', seqAvail, true))
    columns.forEach((c, i) => {
      maxLines = Math.max(maxLines, linesOf(c.label || c.field || '', colAvails[i], true))
    })
    heights.push(rowHeight(maxLines))
  }
  dataRows.forEach((row, ri) => {
    let maxLines = 1
    if (showSeq) maxLines = Math.max(maxLines, linesOf(String(ri + 1), seqAvail, false))
    columns.forEach((c, i) => {
      maxLines = Math.max(maxLines, linesOf(tableCellText(row, c, ri), colAvails[i], false))
    })
    heights.push(rowHeight(maxLines))
  })
  for (let i = 0; i < emptyCount; i += 1) heights.push(rowHeight(1))
  if (!heights.length) heights.push(rowHeight(1))
  return heights
}

export function recordLabel(record, index = 0) {
  if (!record) return `记录 ${index + 1}`
  const entries = Object.entries(record).filter(
    ([k, v]) =>
      k !== 'recordId' &&
      k !== 'id' &&
      !k.startsWith('__') &&
      typeof v !== 'object' &&
      String(v).trim(),
  )
  const preferred = entries.find(([, v]) => Number.isNaN(Number(String(v).trim())))
  const first = preferred || entries[0]
  return first ? String(first[1]) : `记录 ${index + 1}`
}

export function downloadJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function boundFieldKeys(el) {
  const keys = new Set()
  const addText = (s) => {
    if (typeof s !== 'string') return
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g
    let m
    while ((m = re.exec(s))) {
      const k = m[1].trim()
      if (k && !k.startsWith('__') && k !== '#' && !/^(当前日期|当前时间|页码|总页数|记录数|记录总数|模板名)$/.test(k)) {
        keys.add(k)
      }
    }
  }
  if (el?.field && typeof el.field === 'string') keys.add(el.field.trim())
  addText(el?.text)
  addText(el?.data)
  return [...keys]
}

export function getFieldValueText(field, record, ctx = {}) {
  if (!field || !record) return ''
  if (field === 'recordId') return String(record.recordId || record.__recordId || '')
  return toText(record[field])
}

const COND_OPS = ['empty', 'notEmpty', 'eq', 'neq', 'contains', 'gt', 'lt']

/**
 * 元素显示条件：支持「空值隐藏」与「条件显隐」。
 * el.hideEmpty: 绑定的字段全部为空时隐藏
 * el.visibleWhen: { field, op, value } 满足时显示
 */
export function isElementVisible(el, record, ctx = {}, designMode = false) {
  if (!el || designMode) return true
  if (el.visibleWhen && el.visibleWhen.field) {
    const { field, op = 'notEmpty', value = '' } = el.visibleWhen
    const text = getFieldValueText(field, record, ctx).trim()
    const cmp = String(value ?? '').trim()
    let ok = true
    if (op === 'empty') ok = !text
    else if (op === 'notEmpty') ok = !!text
    else if (op === 'eq') ok = text === cmp
    else if (op === 'neq') ok = text !== cmp
    else if (op === 'contains') ok = text.includes(cmp)
    else if (op === 'gt' || op === 'lt') {
      const a = Number(text)
      const b = Number(cmp)
      const valid = Number.isFinite(a) && Number.isFinite(b)
      ok = valid ? (op === 'gt' ? a > b : a < b) : false
    } else if (!COND_OPS.includes(op)) ok = true
    if (!ok) return false
  }
  if (el.hideEmpty) {
    const keys = boundFieldKeys(el)
    if (keys.length && keys.every((k) => !getFieldValueText(k, record, ctx).trim())) return false
  }
  return true
}

export const MM_PER_PT = 0.352778
