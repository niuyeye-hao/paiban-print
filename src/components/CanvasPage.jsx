import React, { useEffect, useRef, useState } from 'react'
import ElementView from './ElementView'
import { clamp, round, sigKeyOf } from '../lib/utils'

const HANDLES = [
  ['nw', -1, -1],
  ['n', 0, -1],
  ['ne', 1, -1],
  ['e', 1, 0],
  ['se', 1, 1],
  ['s', 0, 1],
  ['sw', -1, 1],
  ['w', -1, 0],
]

export default function CanvasPage({
  template,
  record,
  ctx,
  selectedId,
  onSelect,
  onChange,
  onHistoryStart,
  zoom = 1,
  placing,
  onPlaceModule,
  onCancelPlacing,
}) {
  const pageRef = useRef(null)
  const [guides, setGuides] = useState({ v: false, h: false })
  const [ghost, setGhost] = useState({ x: 0, y: 0 })
  const page = template.page

  useEffect(() => {
    if (!placing) return
    setGhost({
      x: Math.max(0, (page.width - placing.w) / 2),
      y: Math.max(0, (page.height - placing.h) / 2),
    })
  }, [placing, page.width, page.height])

  useEffect(() => {
    if (!placing) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCancelPlacing?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [placing, onCancelPlacing])

  const pxPerMm = () => {
    const rect = pageRef.current?.getBoundingClientRect()
    if (!rect) return 3.7795
    return rect.width / page.width
  }

  const startDrag = (e, el) => {
    if (e.button !== 0) return
    e.stopPropagation()
    onSelect(el.id)
    if (e.target.dataset && e.target.dataset.handle) return
    const scale = pxPerMm()
    const startX = e.clientX
    const startY = e.clientY
    const groupMembers = el.groupId
      ? template.elements.filter((item) => item.groupId === el.groupId)
      : [el]
    const isGroup = groupMembers.length > 1
    const origX = el.x
    const origY = el.y
    const minX = Math.min(...groupMembers.map((item) => item.x))
    const minY = Math.min(...groupMembers.map((item) => item.y))
    const maxX = Math.max(...groupMembers.map((item) => item.x + item.w))
    const maxY = Math.max(...groupMembers.map((item) => item.y + item.h))
    const snapThreshold = 1.1
    let moved = false
    let pushed = false

    const onMove = (ev) => {
      const dx = (ev.clientX - startX) / scale
      const dy = (ev.clientY - startY) / scale
      if (!moved && Math.abs(dx) < 0.2 && Math.abs(dy) < 0.2) return
      if (!pushed) {
        pushed = true
        onHistoryStart()
      }
      moved = true
      if (isGroup) {
        const cdx = clamp(dx, -minX, Math.max(0, page.width - maxX))
        const cdy = clamp(dy, -minY, Math.max(0, page.height - maxY))
        const updated = groupMembers.map((item) => ({
          ...item,
          x: Math.round((item.x + cdx) * 100) / 100,
          y: Math.round((item.y + cdy) * 100) / 100,
        }))
        onChange(updated, false)
        return
      }
      let nx = round(origX + dx, 0.5)
      let ny = round(origY + dy, 0.5)
      let gv = false
      let gh = false
      const centerX = page.width / 2 - el.w / 2
      const centerY = page.height / 2 - el.h / 2
      if (Math.abs(nx - centerX) < snapThreshold) {
        nx = centerX
        gv = true
      }
      if (Math.abs(ny - centerY) < snapThreshold) {
        ny = centerY
        gh = true
      }
      nx = clamp(nx, 0, Math.max(0, page.width - el.w))
      ny = clamp(ny, 0, Math.max(0, page.height - el.h))
      setGuides({ v: gv, h: gh })
      onChange({ ...el, x: Math.round(nx * 100) / 100, y: Math.round(ny * 100) / 100 }, false)
    }
    const onUp = () => {
      setGuides({ v: false, h: false })
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
  }

  const startResize = (e, el, dirX, dirY) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onSelect(el.id)
    const scale = pxPerMm()
    const startX = e.clientX
    const startY = e.clientY
    const orig = { x: el.x, y: el.y, w: el.w, h: el.h }
    let pushed = false
    const minW = el.type === 'line' ? 1 : 4
    const minH = el.type === 'line' ? 1 : 4

    const onMove = (ev) => {
      if (!pushed) {
        pushed = true
        onHistoryStart()
      }
      const dx = (ev.clientX - startX) / scale
      const dy = (ev.clientY - startY) / scale
      let { x, y, w, h } = orig
      if (dirX === -1) {
        const nx = clamp(round(orig.x + dx, 0.5), 0, orig.x + orig.w - minW)
        w = orig.w + (orig.x - nx)
        x = nx
      } else if (dirX === 1) {
        w = clamp(round(orig.w + dx, 0.5), minW, page.width - orig.x)
      }
      if (dirY === -1) {
        const ny = clamp(round(orig.y + dy, 0.5), 0, orig.y + orig.h - minH)
        h = orig.h + (orig.y - ny)
        y = ny
      } else if (dirY === 1) {
        h = clamp(round(orig.h + dy, 0.5), minH, page.height - orig.y)
      }
      onChange({ ...el, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 }, false)
    }
    const onUp = () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerup', onUp)
    }
    document.addEventListener('pointermove', onMove)
    document.addEventListener('pointerup', onUp)
  }

  const cursorMap = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' }
  const curSigKey = template.singlePage ? '__summary' : sigKeyOf(record)

  const toMm = (e) => {
    const rect = pageRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    const ratio = rect.width / page.width
    return { x: (e.clientX - rect.left) / ratio, y: (e.clientY - rect.top) / ratio }
  }

  const ghostAt = (e) => {
    if (!placing) return { x: 0, y: 0 }
    const p = toMm(e)
    return {
      x: clamp(p.x - placing.w / 2, 0, Math.max(0, page.width - placing.w)),
      y: clamp(p.y - placing.h / 2, 0, Math.max(0, page.height - placing.h)),
    }
  }

  const selectedEl = template.elements?.find((el) => el.id === selectedId)
  const groupMembers = selectedEl?.groupId
    ? (template.elements || []).filter((el) => el.groupId === selectedEl.groupId)
    : []
  const groupBox =
    groupMembers.length > 1
      ? (() => {
          const minX = Math.min(...groupMembers.map((el) => el.x))
          const minY = Math.min(...groupMembers.map((el) => el.y))
          const maxX = Math.max(...groupMembers.map((el) => el.x + el.w))
          const maxY = Math.max(...groupMembers.map((el) => el.y + el.h))
          return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, name: selectedEl.moduleName || '模块' }
        })()
      : null

  return (
    <div
      ref={pageRef}
      className="design-page"
      style={{ width: `${page.width}mm`, height: `${page.height}mm`, background: page.bg || '#fff' }}
      onPointerDown={(e) => {
        if (e.target === pageRef.current || e.target.classList.contains('sheet-bg')) onSelect(null)
      }}
    >
      <div className="sheet-bg" style={{ position: 'absolute', inset: 0 }} />
      {guides.v && <div className="guide-line guide-v" />}
      {guides.h && <div className="guide-line guide-h" />}
      {(template.elements || []).map((el) => {
        const isSel = el.id === selectedId
        const hs = 9 / zoom
        return (
          <div
            key={el.id}
            className={`canvas-el ${isSel ? 'is-selected' : ''}`}
            style={{
              left: `${el.x}mm`,
              top: `${el.y}mm`,
              width: `${el.w}mm`,
              height: `${el.h}mm`,
            }}
            onPointerDown={(e) => startDrag(e, el)}
          >
            <div className="canvas-el-inner">
              <ElementView
                el={el}
                record={record}
                ctx={ctx}
                flat
                designMode
                signature={el.type === 'signature' ? template.signatures?.[el.id]?.[curSigKey] : undefined}
              />
            </div>
            {isSel &&
              HANDLES.map(([name, dx, dy]) => (
                <div
                  key={name}
                  data-handle={name}
                  className="resize-handle"
                  style={{
                    width: hs,
                    height: hs,
                    borderWidth: Math.max(1, 1.5 / zoom),
                    cursor: cursorMap[name],
                    left: dx === -1 ? -hs / 2 : dx === 1 ? `calc(100% - ${hs / 2}px)` : `calc(50% - ${hs / 2}px)`,
                    top: dy === -1 ? -hs / 2 : dy === 1 ? `calc(100% - ${hs / 2}px)` : `calc(50% - ${hs / 2}px)`,
                  }}
                  onPointerDown={(e) => startResize(e, el, dx, dy)}
                />
              ))}
          </div>
        )
      })}
      {groupBox && (
        <div
          className="module-group-box"
          style={{
            left: `${groupBox.x}mm`,
            top: `${groupBox.y}mm`,
            width: `${groupBox.w}mm`,
            height: `${groupBox.h}mm`,
          }}
        >
          <span className="module-group-tag">{groupBox.name}</span>
        </div>
      )}
      {template.elements?.length === 0 && !placing && (
        <div className="empty-page-tip">
          <div className="empty-page-icon">＋</div>
          <div>空白排版</div>
          <div className="empty-page-sub">从左侧「组件」拖入元素，或点击字段快速插入</div>
        </div>
      )}
      {placing && (
        <div
          className="module-placement-layer"
          onPointerMove={(e) => setGhost(ghostAt(e))}
          onClick={(e) => {
            const pos = ghostAt(e)
            onPlaceModule?.(pos.x, pos.y)
          }}
        >
          <div
            className="placing-ghost"
            style={{
              left: `${ghost.x}mm`,
              top: `${ghost.y}mm`,
              width: `${placing.w}mm`,
              height: `${placing.h}mm`,
            }}
          >
            {placing.elements.map((el) => (
              <div
                key={el.id}
                className="placing-ghost-el"
                style={{
                  left: `${el.x}mm`,
                  top: `${el.y}mm`,
                  width: `${el.w}mm`,
                  height: `${el.h}mm`,
                }}
              >
                <ElementView el={el} record={record} ctx={ctx} flat designMode />
              </div>
            ))}
          </div>
          <div
            className="placing-hint"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <span>点击页面放置「{placing.mod.name}」</span>
            <button type="button" onClick={onCancelPlacing}>
              取消 (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
