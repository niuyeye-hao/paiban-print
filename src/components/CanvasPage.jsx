import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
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

const CanvasPage = forwardRef(function CanvasPage(
  {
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
  },
  ref,
) {
  const pageRef = useRef(null)
  const [guides, setGuides] = useState({ v: null, h: null })
  const [ghost, setGhost] = useState({ x: 0, y: 0, snapV: null, snapH: null, preset: false })
  const [editingId, setEditingId] = useState(null)
  const editingIdRef = useRef(null)
  const textareaRef = useRef(null)
  const page = template.page
  const locked = !!template.locked
  editingIdRef.current = editingId

  useEffect(() => {
    if (!editingId) return
    const ta = textareaRef.current
    if (!ta) return
    ta.focus()
    const len = ta.value.length
    try {
      ta.setSelectionRange(len, len)
    } catch (e) {
      // ignore
    }
  }, [editingId])

  useEffect(() => {
    if (!editingId) return
    if (!(template.elements || []).some((el) => el.id === editingId)) setEditingId(null)
  }, [editingId, template.elements])

  useImperativeHandle(ref, () => ({
    insertToken(token) {
      const ta = textareaRef.current
      const id = editingIdRef.current
      if (!ta || !id) return false
      const el = (template.elements || []).find((x) => x.id === id)
      if (!el) return false
      const text = el.text || ''
      const start = typeof ta.selectionStart === 'number' ? ta.selectionStart : text.length
      const end = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : start
      const next = text.slice(0, start) + token + text.slice(end)
      onChange({ ...el, text: next }, true)
      const pos = start + token.length
      requestAnimationFrame(() => {
        const node = textareaRef.current
        if (!node) return
        node.focus()
        try {
          node.setSelectionRange(pos, pos)
        } catch (e) {
          // ignore
        }
      })
      return true
    },
    isEditing() {
      return !!editingIdRef.current
    },
    endEdit() {
      setEditingId(null)
    },
  }))

  function snapBox(rawX, rawY, w, h, excludeIds = null, threshold = 1.8) {
    const maxX = Math.max(0, page.width - w)
    const maxY = Math.max(0, page.height - h)
    let x = clamp(rawX, 0, maxX)
    let y = clamp(rawY, 0, maxY)
    const vCands = [
      { pos: 0, line: 0 },
      { pos: maxX, line: page.width },
      { pos: maxX / 2, line: page.width / 2 },
      { pos: 16, line: 16 },
      { pos: page.width - 16 - w, line: page.width - 16 },
    ]
    const hCands = [
      { pos: 0, line: 0 },
      { pos: maxY, line: page.height },
      { pos: maxY / 2, line: page.height / 2 },
      { pos: 10, line: 10 },
      { pos: page.height - 10 - h, line: page.height - 10 },
    ]
    ;(template.elements || []).forEach((el) => {
      if (excludeIds && excludeIds.has(el.id)) return
      vCands.push(
        { pos: el.x, line: el.x },
        { pos: el.x + el.w - w, line: el.x + el.w },
        { pos: el.x + el.w / 2 - w / 2, line: el.x + el.w / 2 },
        { pos: el.x + el.w, line: el.x + el.w },
        { pos: el.x - w, line: el.x },
        { pos: el.x + el.w + 4, line: el.x + el.w + 4 },
      )
      hCands.push(
        { pos: el.y, line: el.y },
        { pos: el.y + el.h - h, line: el.y + el.h },
        { pos: el.y + el.h / 2 - h / 2, line: el.y + el.h / 2 },
        { pos: el.y + el.h, line: el.y + el.h },
        { pos: el.y - h, line: el.y },
        { pos: el.y + el.h + 4, line: el.y + el.h + 4 },
      )
    })
    let snapV = null
    let bestV = threshold + 0.001
    vCands.forEach((c) => {
      if (c.pos < -0.01 || c.pos > maxX + 0.01) return
      const d = Math.abs(x - c.pos)
      if (d <= threshold && d < bestV) {
        bestV = d
        x = c.pos
        snapV = c.line
      }
    })
    let snapH = null
    let bestH = threshold + 0.001
    hCands.forEach((c) => {
      if (c.pos < -0.01 || c.pos > maxY + 0.01) return
      const d = Math.abs(y - c.pos)
      if (d <= threshold && d < bestH) {
        bestH = d
        y = c.pos
        snapH = c.line
      }
    })
    return { x: round(clamp(x, 0, maxX), 0.5), y: round(clamp(y, 0, maxY), 0.5), snapV, snapH }
  }

  function recommendGhost() {
    if (!placing) return { x: 0, y: 0, snapV: null, snapH: null, preset: false }
    const w = placing.w
    const h = placing.h
    const maxX = Math.max(0, page.width - w)
    const maxY = Math.max(0, page.height - h)
    const els = template.elements || []
    if (!els.length) {
      const x = clamp(round((page.width - w) / 2, 0.5), 0, maxX)
      const y = clamp(round(Math.min(28, (page.height - h) / 2), 0.5), 0, maxY)
      return { x, y, snapV: round(page.width / 2, 0.5), snapH: null, preset: true }
    }
    let minX = Infinity
    let contentMaxY = -Infinity
    els.forEach((el) => {
      minX = Math.min(minX, el.x)
      contentMaxY = Math.max(contentMaxY, el.y + el.h)
    })
    let x = minX
    if (!Number.isFinite(x) || x + w > page.width - 8) x = (page.width - w) / 2
    let y = contentMaxY + 4
    if (y + h > page.height - 8) {
      y = Math.max(8, page.height - h - 10)
      x = (page.width - w) / 2
    }
    const snapped = snapBox(x, y, w, h, null, 1.2)
    return {
      x: snapped.x,
      y: snapped.y,
      snapV: snapped.snapV ?? snapped.x,
      snapH: snapped.snapH ?? snapped.y,
      preset: true,
    }
  }

  function snapGhost(rawX, rawY) {
    if (!placing) return ghost
    const snapped = snapBox(rawX, rawY, placing.w, placing.h, null, 1.8)
    return { ...snapped, preset: false }
  }

  useEffect(() => {
    if (!placing) return
    setGhost(recommendGhost())
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (e.target?.tagName === 'TEXTAREA') return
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
        const gw = maxX - minX
        const gh = maxY - minY
        const exclude = new Set(groupMembers.map((m) => m.id))
        const snapped = snapBox(minX + dx, minY + dy, gw, gh, exclude, snapThreshold)
        const cdx = clamp(snapped.x - minX, -minX, Math.max(0, page.width - maxX))
        const cdy = clamp(snapped.y - minY, -minY, Math.max(0, page.height - maxY))
        setGuides({ v: snapped.snapV, h: snapped.snapH })
        const updated = groupMembers.map((item) => ({
          ...item,
          x: Math.round((item.x + cdx) * 100) / 100,
          y: Math.round((item.y + cdy) * 100) / 100,
        }))
        onChange(updated, false)
        return
      }
      const snapped = snapBox(origX + dx, origY + dy, el.w, el.h, new Set([el.id]), snapThreshold)
      setGuides({ v: snapped.snapV, h: snapped.snapH })
      onChange({ ...el, x: Math.round(snapped.x * 100) / 100, y: Math.round(snapped.y * 100) / 100 }, false)
    }
    const onUp = () => {
      setGuides({ v: null, h: null })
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
    if (!placing) return ghost
    const p = toMm(e)
    return snapGhost(p.x - placing.w / 2, p.y - placing.h / 2)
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
      style={{
        width: `${page.width}mm`,
        height: `${page.height}mm`,
        background: page.bg || '#fff',
        ...(template.showGrid
          ? {
              backgroundImage:
                'linear-gradient(to right, rgba(51,112,255,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(51,112,255,0.12) 1px, transparent 1px)',
              backgroundSize: '5mm 5mm',
            }
          : {}),
      }}
      onPointerDown={(e) => {
        if (e.target === pageRef.current || e.target.classList.contains('sheet-bg')) onSelect(null)
      }}
    >
      <div className="sheet-bg" style={{ position: 'absolute', inset: 0 }} />
      {guides.v !== null && (
        <div className="guide-line guide-v" style={{ left: `${guides.v}mm` }} />
      )}
      {guides.h !== null && (
        <div className="guide-line guide-h" style={{ top: `${guides.h}mm` }} />
      )}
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
            onDoubleClick={(e) => {
              if (locked || el.type !== 'text') return
              e.stopPropagation()
              onSelect(el.id)
              setEditingId(el.id)
            }}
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
            {editingId === el.id && el.type === 'text' && (() => {
              const st = el.style || {}
              return (
                <textarea
                  ref={textareaRef}
                  className="canvas-text-editor"
                  value={el.text || ''}
                  spellCheck={false}
                  onPointerDown={(e) => e.stopPropagation()}
                  onFocus={() => onHistoryStart?.()}
                  onChange={(e) => onChange({ ...el, text: e.target.value }, false)}
                  onBlur={() => {
                    window.setTimeout(() => {
                      if (document.activeElement !== textareaRef.current) {
                        setEditingId((cur) => (cur === el.id ? null : cur))
                      }
                    }, 160)
                  }}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
                      e.preventDefault()
                      e.currentTarget.blur()
                    }
                  }}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    boxSizing: 'border-box',
                    resize: 'none',
                    overflow: 'hidden',
                    border: 'none',
                    outline: 'none',
                    borderRadius: `${st.radius || 0}mm`,
                    background: st.bg || 'rgba(255,255,255,0.98)',
                    color: st.color || '#1F2329',
                    fontSize: `${st.fontSize ?? 10}pt`,
                    fontWeight: st.bold ? 700 : 400,
                    fontStyle: st.italic ? 'italic' : 'normal',
                    textDecoration: st.underline ? 'underline' : 'none',
                    textAlign: st.align || 'left',
                    lineHeight: st.lineHeight ?? 1.5,
                    letterSpacing: st.letterSpacing ? `${st.letterSpacing}pt` : undefined,
                    padding: `${st.padding || 0}mm`,
                    fontFamily: 'inherit',
                    zIndex: 6,
                    boxShadow: '0 0 0 2px #3370ff',
                    whiteSpace: 'pre-wrap',
                  }}
                />
              )
            })()}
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
          onClick={() => onPlaceModule?.(ghost.x, ghost.y)}
        >
          {ghost.snapV !== null && (
            <div className="snap-guide snap-guide-v" style={{ left: `${ghost.snapV}mm` }} />
          )}
          {ghost.snapH !== null && (
            <div className="snap-guide snap-guide-h" style={{ top: `${ghost.snapH}mm` }} />
          )}
          <div
            className={`placing-ghost ${ghost.snapV !== null || ghost.snapH !== null ? 'is-snapped' : ''} ${
              ghost.preset ? 'is-preset' : ''
            }`}
            style={{
              left: `${ghost.x}mm`,
              top: `${ghost.y}mm`,
              width: `${placing.w}mm`,
              height: `${placing.h}mm`,
            }}
          >
            <span className="placing-tag">
              {ghost.preset
                ? '放置预览 · 预置位置'
                : ghost.snapV !== null || ghost.snapH !== null
                  ? '放置预览 · 已吸附'
                  : '放置预览'}
            </span>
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
            <span>
              {ghost.preset
                ? `已预置「${placing.mod.name}」推荐位置 · 移动自动吸附`
                : ghost.snapV !== null || ghost.snapH !== null
                  ? `已吸附对齐「${placing.mod.name}」 · 点击放置`
                  : `点击页面放置「${placing.mod.name}」`}
            </span>
            <button type="button" onClick={onCancelPlacing}>
              取消 (Esc)
            </button>
          </div>
        </div>
      )}
    </div>
  )
})

export default CanvasPage
