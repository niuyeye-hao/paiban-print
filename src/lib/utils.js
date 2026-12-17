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
