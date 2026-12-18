import { clamp, measureTableRowHeights, resolveText, round } from './utils'

const PT_TO_MM = 25.4 / 72
const ATTACHED_GAP = 1.0
const COMPACT_CELL_MAX_H = 18

function elementBounds(el) {
  const x = Number(el.x) || 0
  const y = Number(el.y) || 0
  const w = Number(el.w) || 0
  const h = Number(el.h) || 0
  return { minX: x, minY: y, maxX: x + w, maxY: y + h, w, h }
}

function unionBounds(list) {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  list.forEach((el) => {
    const b = elementBounds(el)
    minX = Math.min(minX, b.minX)
    minY = Math.min(minY, b.minY)
    maxX = Math.max(maxX, b.maxX)
    maxY = Math.max(maxY, b.maxY)
  })
  if (!list.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

function getBounds(elements) {
  return unionBounds(elements || [])
}

function refreshUnit(unit) {
  const b = unionBounds(unit.elements)
  unit.minX = b.minX
  unit.minY = b.minY
  unit.maxX = b.maxX
  unit.maxY = b.maxY
  unit.w = b.w
  unit.h = b.h
  return unit
}

function isBackgroundElement(el, page) {
  if (!el || !page) return false
  if (el.type !== 'rect' && el.type !== 'image') return false
  return (Number(el.w) || 0) >= page.width * 0.6 && (Number(el.h) || 0) >= page.height * 0.5
}

/** 将元素拆成布局单元：模块分组保持整体，其余按同一行聚合 */
function buildUnits(elements, page) {
  const list = elements || []
  const groups = new Map()
  const rows = []
  const decorative = []

  list.forEach((el) => {
    if (!el) return
    if (el.groupId) {
      if (!groups.has(el.groupId)) groups.set(el.groupId, [])
      groups.get(el.groupId).push(el)
      return
    }
    if (isBackgroundElement(el, page)) {
      decorative.push(el)
      return
    }
    rows.push(el)
  })

  const units = []
  groups.forEach((members) => {
    const unit = { type: 'group', elements: members }
    refreshUnit(unit)
    units.push(unit)
  })

  rows.sort((a, b) => {
    const ya = Number(a.y) || 0
    const yb = Number(b.y) || 0
    if (Math.abs(ya - yb) > 0.5) return ya - yb
    return (Number(a.x) || 0) - (Number(b.x) || 0)
  })

  let current = null
  rows.forEach((el) => {
    const b = elementBounds(el)
    if (!current) {
      current = { type: 'row', elements: [el] }
      refreshUnit(current)
      return
    }
    const sameTop = Math.abs(b.minY - current.minY) <= 1.5
    const overlaps = b.minY < current.maxY - 0.5 && b.maxY > current.minY + 0.5
    if (sameTop || overlaps) {
      current.elements.push(el)
      refreshUnit(current)
    } else {
      units.push(current)
      current = { type: 'row', elements: [el] }
      refreshUnit(current)
    }
  })
  if (current) units.push(current)

  units.sort((a, b) => {
    if (Math.abs(a.minY - b.minY) > 0.5) return a.minY - b.minY
    return a.minX - b.minX
  })
  return { units, decorative }
}

function unitGaps(units) {
  const gaps = []
  for (let i = 1; i < units.length; i += 1) {
    const raw = units[i].minY - units[i - 1].maxY
    gaps.push(raw < 0 ? 0 : raw)
  }
  return gaps
}

function shiftUnit(unit, dy) {
  if (!dy) return
  unit.elements.forEach((el) => {
    el.y = round((Number(el.y) || 0) + dy, 0.1)
  })
  refreshUnit(unit)
}

function shiftAll(elements, dx, dy) {
  ;(elements || []).forEach((el) => {
    el.x = round((Number(el.x) || 0) + dx, 0.1)
    el.y = round((Number(el.y) || 0) + dy, 0.1)
  })
}

function scaleElement(el, scale) {
  el.x = round((Number(el.x) || 0) * scale, 0.1)
  el.y = round((Number(el.y) || 0) * scale, 0.1)
  el.w = round(Math.max(1, (Number(el.w) || 0) * scale), 0.1)
  el.h = round(Math.max(1, (Number(el.h) || 0) * scale), 0.1)
  if (el.style) {
    if (el.style.fontSize) el.style.fontSize = round(Math.max(5, el.style.fontSize * scale), 0.5)
    if (el.style.borderWidth) el.style.borderWidth = round(Math.max(0.1, el.style.borderWidth * scale), 0.1)
    if (el.style.padding) el.style.padding = round(el.style.padding * scale, 0.1)
    if (el.style.radius) el.style.radius = round(el.style.radius * scale, 0.1)
  }
  if (el.table?.style?.fontSize) {
    el.table.style.fontSize = round(Math.max(5, el.table.style.fontSize * scale), 0.5)
  }
}

function scaleAllElements(template, scale) {
  ;(template.elements || []).forEach((el) => scaleElement(el, scale))
}

function charWidthFactor(ch) {
  if (/\s/.test(ch)) return 0.35
  if (ch.charCodeAt(0) > 255) return 1
  return 0.56
}

function estimateTextHeight(el, record, ctx) {
  const st = el.style || {}
  const fontSize = Number(st.fontSize) || 10
  const lineHeight = Number(st.lineHeight) || 1.5
  const padding = Number(st.padding) || 0
  const border = Number(st.borderWidth) || 0
  const letterSpacing = Number(st.letterSpacing) || 0
  const fontMm = fontSize * PT_TO_MM
  const availW = Math.max(4, (Number(el.w) || 0) - padding * 2 - border * 2 - 0.6)
  const text = resolveText(el.text || '', record || {}, ctx || {})
  const paragraphs = text.split('\n')
  let lines = 0
  paragraphs.forEach((p) => {
    if (!p) {
      lines += 1
      return
    }
    let width = 0
    for (const ch of p) {
      width += charWidthFactor(ch) * fontMm + letterSpacing * PT_TO_MM
    }
    lines += Math.max(1, Math.ceil(width / availW - 0.02))
  })
  return lines * fontMm * lineHeight + padding * 2 + border * 2 + 0.6
}

/**
 * 根据真实文字内容调整文本框高度，避免加大字号/收紧行距后文字被裁切。
 * compact=true 时，带边框的矮单元格/备注框会按内容自动收紧或增高；高签批框保持原高度。
 */
function fitTableHeight(el, record, ctx, compact) {
  const rows = measureTableRowHeights(el, record, ctx)
  const total = round(Math.max(6, rows.reduce((a, b) => a + b, 0) + 0.4), 0.1)
  if (compact) {
    if (Math.abs(total - el.h) > 0.08) {
      el.h = total
      return true
    }
  } else if (total > el.h + 0.08) {
    el.h = total
    return true
  }
  return false
}

function fitTextHeights(template, record, ctx, options = {}) {
  const { compact = true, compactMaxH = COMPACT_CELL_MAX_H } = options
  const els = template.elements || []
  let changed = false
  els.forEach((el) => {
    if (!el) return
    if (el.type === 'table') {
      if (fitTableHeight(el, record, ctx, compact)) changed = true
      return
    }
    if (el.type !== 'text') return
    const st = el.style || {}
    const hasBorder = (Number(st.borderWidth) || 0) > 0
    const isCompact = compact && hasBorder && el.h <= compactMaxH
    if (isCompact) {
      // 字号变小时，带边框单元格的内边距也按字号收紧，避免格子显得空而高
      const fontMm = (Number(st.fontSize) || 10) * PT_TO_MM
      const maxPad = Math.max(0.6, fontMm * 0.5)
      if ((Number(st.padding) || 0) > maxPad + 0.05) {
        st.padding = round(maxPad, 0.1)
        changed = true
      }
    }
    const required = estimateTextHeight(el, record, ctx)
    if (isCompact) {
      const nextH = round(Math.max(5, required), 0.1)
      if (Math.abs(nextH - el.h) > 0.08) {
        el.h = nextH
        changed = true
      }
    } else if (required > el.h + 0.08) {
      el.h = round(required, 0.1)
      changed = true
    }
  })

  // 同一行的带边框单元格高度对齐
  const bordered = els.filter((el) => el?.type === 'text' && (Number(el.style?.borderWidth) || 0) > 0)
  const rowMap = []
  bordered.forEach((el) => {
    const y = Number(el.y) || 0
    let row = rowMap.find((r) => Math.abs(r.y - y) <= 1)
    if (!row) {
      row = { y, items: [] }
      rowMap.push(row)
    }
    row.items.push(el)
  })
  rowMap.forEach((row) => {
    if (row.items.length < 2) return
    const maxH = Math.max(...row.items.map((el) => Number(el.h) || 0))
    row.items.forEach((el) => {
      if (Math.abs(el.h - maxH) > 0.08) {
        el.h = maxH
        changed = true
      }
    })
  })
  return changed
}

function reflowUnits(units, gaps, top) {
  if (!units.length) return top
  let cursor = top
  units.forEach((unit, i) => {
    const dy = cursor - unit.minY
    shiftUnit(unit, dy)
    cursor += unit.h + (i < gaps.length ? gaps[i] : 0)
  })
  return cursor - (gaps.length ? gaps[gaps.length - 1] : 0)
}

function fitAndReflow(template, record, ctx, options = {}) {
  const { compact = true } = options
  const { units } = buildUnits(template.elements, template.page)
  const gaps = unitGaps(units)
  const top = units.length ? Math.max(0, units[0].minY) : 0
  fitTextHeights(template, record, ctx, { compact })
  units.forEach(refreshUnit)
  const bottom = reflowUnits(units, gaps, top)
  return { bottom, units, gaps, top }
}

function shrinkGapsToFit(gaps, heights, available, minAdjustable = 0.8) {
  const sumH = heights.reduce((a, b) => a + b, 0)
  const adjustableIdx = gaps.map((g, i) => (g >= ATTACHED_GAP ? i : -1)).filter((i) => i >= 0)
  const next = [...gaps]
  let total = sumH + next.reduce((a, b) => a + b, 0)
  if (total <= available || !adjustableIdx.length) return { gaps: next, fits: total <= available }
  const adjustableSum = adjustableIdx.reduce((s, i) => s + next[i], 0)
  const fixedSum = next.reduce((a, b) => a + b, 0) - adjustableSum
  const maxAdjustable = Math.max(0, available - sumH - fixedSum)
  if (adjustableSum > 0) {
    const ratio = clamp(maxAdjustable / adjustableSum, 0, 1)
    adjustableIdx.forEach((i) => {
      next[i] = Math.max(minAdjustable, next[i] * ratio)
    })
  }
  total = sumH + next.reduce((a, b) => a + b, 0)
  if (total > available) {
    // 还放不下就把可调间距压到最小
    adjustableIdx.forEach((i) => {
      next[i] = Math.min(next[i], minAdjustable)
    })
    total = sumH + next.reduce((a, b) => a + b, 0)
  }
  return { gaps: next, fits: total <= available + 0.1 }
}

export function adjustModuleSpacing(template, delta) {
  const tpl = structuredClone(template)
  const { units } = buildUnits(tpl.elements, tpl.page)
  if (units.length < 2) return { template: tpl, changed: false, overflow: false }
  const originalGaps = unitGaps(units)
  const adjustableIdx = originalGaps.map((g, i) => (g >= ATTACHED_GAP ? i : -1)).filter((i) => i >= 0)
  if (!adjustableIdx.length) return { template: tpl, changed: false, overflow: false }

  const top = Math.max(0, units[0].minY)
  const bottomLimit = tpl.page.height - 8
  const available = bottomLimit - top
  const heights = units.map((u) => u.h)
  const nextGaps = originalGaps.map((g, i) => {
    if (!adjustableIdx.includes(i)) return g
    return Math.max(0.8, g + delta)
  })
  const shrunk = shrinkGapsToFit(nextGaps, heights, available)
  const bottom = reflowUnits(units, shrunk.gaps, top)
  const changed = shrunk.gaps.some((g, i) => Math.abs(g - originalGaps[i]) > 0.05)
  return { template: tpl, changed, overflow: bottom > bottomLimit + 0.2 }
}

export function scaleTemplateFonts(template, factor, options = {}) {
  const tpl = structuredClone(template)
  ;(tpl.elements || []).forEach((el) => {
    if (!el) return
    if (el.style?.fontSize) {
      el.style.fontSize = round(clamp(el.style.fontSize * factor, 5, 48), 0.5)
    }
    if (el.table?.style?.fontSize) {
      el.table.style.fontSize = round(clamp(el.table.style.fontSize * factor, 5, 24), 0.5)
    }
  })
  const res = fitAndReflow(tpl, options.record, options.ctx, { compact: true })
  return { template: tpl, overflow: res.bottom > tpl.page.height - 6 }
}

export function adjustLineHeight(template, delta, options = {}) {
  const tpl = structuredClone(template)
  ;(tpl.elements || []).forEach((el) => {
    if (!el) return
    if (el.type === 'text' && el.style) {
      const cur = Number(el.style.lineHeight) || 1.5
      el.style.lineHeight = round(clamp(cur + delta, 1, 2.4), 0.05)
    }
    if (el.table?.style) {
      const cur = Number(el.table.style.lineHeight) || 1.4
      el.table.style.lineHeight = round(clamp(cur + delta, 1, 2.4), 0.05)
    }
  })
  const res = fitAndReflow(tpl, options.record, options.ctx, { compact: true })
  return { template: tpl, overflow: res.bottom > tpl.page.height - 6 }
}

export function fitOnePage(template, options = {}) {
  const tpl = structuredClone(template)
  const els = tpl.elements || []
  if (!els.length) return { template: tpl, scale: 1 }
  const page = tpl.page
  const margin = options.margin ?? 10
  // 先保证文字不被裁切，并重新排列，再整体缩放到一页
  fitAndReflow(tpl, options.record, options.ctx, { compact: true })
  const bbox = getBounds(tpl.elements)
  const availW = Math.max(10, page.width - margin * 2)
  const availH = Math.max(10, page.height - margin * 2)
  const scale = Math.min(1, availW / Math.max(0.1, bbox.w), availH / Math.max(0.1, bbox.h))
  const overflow =
    bbox.maxX > page.width - margin + 0.1 || bbox.maxY > page.height - margin + 0.1
  if (scale < 0.999) {
    scaleAllElements(tpl, scale)
  }
  if (scale < 0.999 || overflow) {
    const nb = getBounds(tpl.elements)
    shiftAll(tpl.elements, (page.width - nb.w) / 2 - nb.minX, margin - nb.minY)
    return { template: tpl, scale }
  }
  return { template: tpl, scale: 1 }
}

export function perfectLayout(template, options = {}) {
  const tpl = structuredClone(template)
  const page = tpl.page
  if (!tpl.elements?.length) return { template: tpl, scale: 1 }

  // 1. 行距收敛到紧凑且清晰的范围
  ;(tpl.elements || []).forEach((el) => {
    if (!el) return
    if (el.type === 'text' && el.style) {
      const cur = Number(el.style.lineHeight) || 1.5
      const cap = (Number(el.style.borderWidth) || 0) > 0 ? 1.35 : 1.45
      el.style.lineHeight = round(Math.min(cur, cap), 0.05)
    }
    if (el.table?.style) {
      const cur = Number(el.table.style.lineHeight) || 1.4
      el.table.style.lineHeight = round(Math.min(cur, 1.35), 0.05)
    }
  })

  const { units } = buildUnits(tpl.elements, page)
  if (!units.length) return { template: tpl, scale: 1 }
  const originalGaps = unitGaps(units)
  const top = clamp(units[0].minY, 0, 16)
  const bottomMargin = options.bottomMargin ?? 10
  const availH = Math.max(20, page.height - top - bottomMargin)
  const availW = Math.max(20, page.width - 16)

  // 2. 按真实内容修正文字高度，避免裁切；同时收紧单元格高度
  fitTextHeights(tpl, options.record, options.ctx, { compact: true })
  units.forEach(refreshUnit)

  // 3. 统一可调模块间距；贴合的单元格保持贴合
  const baseGap = options.gap ?? 4
  const heights = units.map((u) => u.h)
  let gaps = originalGaps.map((g) => (g >= ATTACHED_GAP ? baseGap : g))
  let total = heights.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0)

  if (total > availH) {
    const shrunk = shrinkGapsToFit(gaps, heights, availH)
    gaps = shrunk.gaps
    total = heights.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0)
  } else if (total < availH) {
    const adjustableIdx = gaps.map((g, i) => (originalGaps[i] >= ATTACHED_GAP ? i : -1)).filter((i) => i >= 0)
    if (adjustableIdx.length) {
      const extra = availH - total
      const maxGap = options.maxGap ?? 7
      const add = extra / adjustableIdx.length
      adjustableIdx.forEach((i) => {
        gaps[i] = Math.min(maxGap, gaps[i] + add)
      })
    }
  }

  reflowUnits(units, gaps, top)

  // 4. 仍然超出一页则整体等比缩放
  const bbox = getBounds(tpl.elements)
  let scale = 1
  if (bbox.w > availW) scale = Math.min(scale, availW / bbox.w)
  if (bbox.h > availH) scale = Math.min(scale, availH / bbox.h)
  if (scale < 0.999) {
    scaleAllElements(tpl, scale)
    const nb = getBounds(tpl.elements)
    shiftAll(tpl.elements, (page.width - nb.w) / 2 - nb.minX, top - nb.minY)
  }
  return { template: tpl, scale }
}

/**
 * 按页边距（mm）将全部内容等比缩放并放入页边距框内，背景元素保持不动。
 */
export function applyPageMargin(template, marginMm) {
  const page = template?.page
  if (!page) return template
  const m = Math.max(0, Math.min(Number(marginMm) || 0, Math.min(page.width, page.height) / 3))
  const els = template.elements || []
  const content = els.filter((el) => el && !isBackgroundElement(el, page))
  if (!content.length) return template
  const bbox = getBounds(content)
  if (bbox.w <= 0.1 || bbox.h <= 0.1) return template
  const availW = Math.max(10, page.width - m * 2)
  const availH = Math.max(10, page.height - m * 2)
  const scale = Math.max(0.4, Math.min(1.5, Math.min(availW / bbox.w, availH / bbox.h)))
  const contentW = bbox.w * scale
  const offsetX = m + (availW - contentW) / 2 - bbox.minX * scale
  const offsetY = m - bbox.minY * scale
  const nextEls = els.map((el) => {
    if (!el) return el
    if (isBackgroundElement(el, page)) return el
    const next = {
      ...el,
      x: round((Number(el.x) || 0) * scale + offsetX, 0.1),
      y: round((Number(el.y) || 0) * scale + offsetY, 0.1),
      w: round(Math.max(1, (Number(el.w) || 0) * scale), 0.1),
      h: round(Math.max(1, (Number(el.h) || 0) * scale), 0.1),
    }
    if (el.style) {
      const st = { ...el.style }
      if (st.fontSize) st.fontSize = round(Math.max(5, st.fontSize * scale), 0.5)
      if (st.borderWidth) st.borderWidth = round(Math.max(0.1, st.borderWidth * scale), 0.1)
      if (st.padding) st.padding = round(st.padding * scale, 0.1)
      if (st.radius) st.radius = round(st.radius * scale, 0.1)
      if (st.letterSpacing) st.letterSpacing = round(st.letterSpacing * scale, 0.1)
      next.style = st
    }
    if (el.table?.style) {
      const ts = { ...el.table.style }
      if (ts.fontSize) ts.fontSize = round(Math.max(5, ts.fontSize * scale), 0.5)
      if (ts.padding) ts.padding = round(ts.padding * scale, 0.1)
      next.table = { ...el.table, style: ts }
    }
    return next
  })
  return { ...template, elements: nextEls }
}

export function getAutoLayoutSummary(template) {
  const els = template?.elements || []
  const bbox = getBounds(els)
  const page = template?.page || { width: 210, height: 297 }
  const { units } = buildUnits(els, page)
  return {
    elements: els.length,
    blocks: units.length,
    width: round(bbox.w, 1),
    height: round(bbox.h, 1),
    fitsPage: bbox.maxY <= page.height + 0.5 && bbox.maxX <= page.width + 0.5,
  }
}
