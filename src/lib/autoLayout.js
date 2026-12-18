import { clamp, round } from './utils'

const CLUSTER_GAP = 2.2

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

function refreshBlock(block) {
  const b = unionBounds(block.elements)
  block.minX = b.minX
  block.minY = b.minY
  block.maxX = b.maxX
  block.maxY = b.maxY
  block.w = b.w
  block.h = b.h
  return block
}

function getBlocks(elements) {
  const list = elements || []
  const groups = new Map()
  const singles = []
  list.forEach((el) => {
    if (!el) return
    if (el.groupId) {
      if (!groups.has(el.groupId)) groups.set(el.groupId, [])
      groups.get(el.groupId).push(el)
    } else {
      singles.push(el)
    }
  })

  const blocks = []
  groups.forEach((members) => {
    const block = { elements: members, grouped: true }
    refreshBlock(block)
    blocks.push(block)
  })

  singles.sort((a, b) => {
    const ya = Number(a.y) || 0
    const yb = Number(b.y) || 0
    if (Math.abs(ya - yb) > 0.5) return ya - yb
    return (Number(a.x) || 0) - (Number(b.x) || 0)
  })
  let current = null
  singles.forEach((el) => {
    const b = elementBounds(el)
    if (!current) {
      current = { elements: [el], grouped: false }
      refreshBlock(current)
      return
    }
    if (b.minY <= current.maxY + CLUSTER_GAP) {
      current.elements.push(el)
      refreshBlock(current)
    } else {
      blocks.push(current)
      current = { elements: [el], grouped: false }
      refreshBlock(current)
    }
  })
  if (current) blocks.push(current)

  blocks.sort((a, b) => {
    if (Math.abs(a.minY - b.minY) > 0.5) return a.minY - b.minY
    return a.minX - b.minX
  })
  return blocks
}

function shiftBlock(block, dy) {
  if (!dy) return
  block.elements.forEach((el) => {
    el.y = round((Number(el.y) || 0) + dy, 0.1)
  })
  refreshBlock(block)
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

function reflowWithGaps(template, gaps, top, bottomMargin) {
  const blocks = getBlocks(template.elements)
  if (!blocks.length) return { bottom: top, overflow: false }
  const startTop = Number.isFinite(top) ? top : Math.max(0, blocks[0].minY)
  const limit = template.page.height - bottomMargin
  let currentTop = startTop
  blocks.forEach((block, i) => {
    const dy = currentTop - block.minY
    shiftBlock(block, dy)
    currentTop += block.h + (i < gaps.length ? gaps[i] : 0)
  })
  const bottom = currentTop - (gaps.length ? gaps[gaps.length - 1] : 0)
  return { bottom, overflow: bottom > limit + 0.1, blocks }
}

export function adjustModuleSpacing(template, delta) {
  const tpl = structuredClone(template)
  const blocks = getBlocks(tpl.elements)
  if (blocks.length < 2) return { template: tpl, changed: false }
  const top = Math.max(0, blocks[0].minY)
  const bottomMargin = 8
  const limit = tpl.page.height - bottomMargin
  const available = limit - top
  const heights = blocks.map((b) => b.h)
  const sumH = heights.reduce((a, b) => a + b, 0)
  const originalGaps = blocks.slice(1).map((b, i) => Math.max(0, b.minY - blocks[i].maxY))
  let nextGaps = originalGaps.map((g) => Math.max(1, g + delta))
  const total = sumH + nextGaps.reduce((a, b) => a + b, 0)
  if (total > available && nextGaps.length) {
    const minGapsTotal = nextGaps.length * 0.8
    if (sumH + minGapsTotal > available) {
      const ratio = Math.max(0.1, (available - sumH) / Math.max(0.1, nextGaps.reduce((a, b) => a + b, 0)))
      nextGaps = nextGaps.map((g) => Math.max(0.5, g * ratio))
    } else {
      const excess = total - available
      const shrink = excess / nextGaps.length
      nextGaps = nextGaps.map((g) => Math.max(0.5, g - shrink))
    }
  }
  const res = reflowWithGaps(tpl, nextGaps, top, bottomMargin)
  return { template: tpl, changed: true, overflow: res.overflow }
}

export function scaleTemplateFonts(template, factor) {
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
  return { template: tpl }
}

export function fitOnePage(template, margin = 10) {
  const tpl = structuredClone(template)
  const els = tpl.elements || []
  if (!els.length) return { template: tpl, scale: 1 }
  const page = tpl.page
  const bbox = getBounds(els)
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
  const blocks = getBlocks(tpl.elements)
  if (!blocks.length) return { template: tpl, scale: 1 }
  const top = clamp(blocks[0].minY, 0, 16)
  const bottomMargin = 10
  const availH = Math.max(20, page.height - top - bottomMargin)
  const availW = Math.max(20, page.width - 16)

  let gaps = blocks.slice(1).map((b, i) => Math.max(0, b.minY - blocks[i].maxY))
  const sumH = blocks.reduce((a, b) => a + b.h, 0)
  const baseGap = options.gap ?? 4
  let nextGaps = gaps.map(() => baseGap)

  let total = sumH + nextGaps.reduce((a, b) => a + b, 0)
  if (total > availH && nextGaps.length) {
    const fitGap = (availH - sumH) / nextGaps.length
    nextGaps = nextGaps.map(() => Math.max(1.2, fitGap))
  } else if (total < availH && nextGaps.length) {
    const extra = availH - total
    const maxGap = options.maxGap ?? 7
    const gap = Math.min(maxGap, baseGap + extra / nextGaps.length)
    nextGaps = nextGaps.map(() => gap)
  }
  reflowWithGaps(tpl, nextGaps, top, bottomMargin)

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

export function getAutoLayoutSummary(template) {
  const els = template?.elements || []
  const bbox = getBounds(els)
  const page = template?.page || { width: 210, height: 297 }
  return {
    elements: els.length,
    blocks: getBlocks(els).length,
    width: round(bbox.w, 1),
    height: round(bbox.h, 1),
    fitsPage: bbox.maxY <= page.height + 0.5 && bbox.maxX <= page.width + 0.5,
  }
}
