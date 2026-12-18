let _seq = 0
export function uid(prefix = 'el') {
  _seq += 1
  return `${prefix}_${Date.now().toString(36)}_${_seq.toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v))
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

/** 解析 {{字段名}} 占位符；支持 {{__count}} {{__today}} {{__index}} */
export function resolveText(str, record, ctx = {}) {
  if (str == null) return ''
  return String(str).replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, raw) => {
    const key = raw.trim()
    if (key === '__count') return String(ctx.recordCount ?? 1)
    if (key === '__today') return formatToday()
    if (key === '__index') return String((ctx.index ?? 0) + 1)
    const v = record ? record[key] : undefined
    return toText(v)
  })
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

  let rows = []
  if (tb.mode === 'records') {
    rows = ctx?.allRecords || (record ? [record] : [])
  } else {
    rows = parseArrayValue(record?.[tb.field])
  }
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
      maxLines = Math.max(maxLines, linesOf(toText(row?.[c.field]), colAvails[i], false))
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

export const MM_PER_PT = 0.352778
