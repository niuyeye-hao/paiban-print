import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

export default function SignaturePad({ title, existing, onCancel, onConfirm, onRemove }) {
  const canvasRef = useRef(null)
  const stateRef = useRef({ drawing: false, hasInk: false, last: null, bounds: null })
  const [hasInk, setHasInk] = useState(false)
  const [error, setError] = useState('')

  const setup = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = Math.max(1, Math.round(rect.width * dpr))
    canvas.height = Math.max(1, Math.round(rect.height * dpr))
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111827'
    ctx.lineWidth = 2.4
    ctx.clearRect(0, 0, rect.width, rect.height)
    stateRef.current = { drawing: false, hasInk: false, last: null, bounds: null }
    setHasInk(false)
  }

  useEffect(() => {
    setup()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const posOf = (e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const extendBounds = (p) => {
    const b = stateRef.current.bounds
    if (!b) {
      stateRef.current.bounds = { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y }
    } else {
      b.minX = Math.min(b.minX, p.x)
      b.minY = Math.min(b.minY, p.y)
      b.maxX = Math.max(b.maxX, p.x)
      b.maxY = Math.max(b.maxY, p.y)
    }
  }

  const onPointerDown = (e) => {
    e.preventDefault()
    const canvas = canvasRef.current
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch (err) {
      // ignore
    }
    const p = posOf(e)
    const ctx = canvas.getContext('2d')
    stateRef.current.drawing = true
    stateRef.current.last = p
    extendBounds(p)
    ctx.beginPath()
    ctx.moveTo(p.x, p.y)
    ctx.lineTo(p.x + 0.01, p.y + 0.01)
    ctx.stroke()
    stateRef.current.hasInk = true
    setHasInk(true)
    setError('')
  }

  const onPointerMove = (e) => {
    if (!stateRef.current.drawing) return
    e.preventDefault()
    const p = posOf(e)
    const last = stateRef.current.last
    if (!last) return
    const ctx = canvasRef.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(last.x, last.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    stateRef.current.last = p
    extendBounds(p)
  }

  const onPointerUp = (e) => {
    if (!stateRef.current.drawing) return
    stateRef.current.drawing = false
    try {
      canvasRef.current.releasePointerCapture(e.pointerId)
    } catch (err) {
      // ignore
    }
  }

  const handleConfirm = () => {
    const canvas = canvasRef.current
    const b = stateRef.current.bounds
    if (!stateRef.current.hasInk || !b) {
      setError('请先在签名区域内手写签名')
      return
    }
    const rect = canvas.getBoundingClientRect()
    const scale = rect.width ? canvas.width / rect.width : 1
    const pad = 8
    const sx = Math.max(0, Math.floor((b.minX - pad) * scale))
    const sy = Math.max(0, Math.floor((b.minY - pad) * scale))
    const sw = Math.min(canvas.width - sx, Math.ceil((b.maxX - b.minX + pad * 2) * scale))
    const sh = Math.min(canvas.height - sy, Math.ceil((b.maxY - b.minY + pad * 2) * scale))
    if (sw < 2 || sh < 2) {
      setError('签名内容过小，请重新书写')
      return
    }
    const out = document.createElement('canvas')
    out.width = sw
    out.height = sh
    const octx = out.getContext('2d')
    octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh)
    onConfirm?.(out.toDataURL('image/png'))
  }

  return (
    <div
      className="sig-modal-mask"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.()
      }}
    >
      <div className="sig-modal" role="dialog" aria-modal="true">
        <div className="sig-modal-head">
          <div className="sig-modal-title">
            <Icon name="signature" size={16} />
            {title || '手写签名'}
          </div>
          <button className="icon-btn" title="关闭" onClick={onCancel}>
            <Icon name="close" size={15} />
          </button>
        </div>
        <div className="sig-modal-body">
          <div className="sig-pad-wrap">
            <canvas
              ref={canvasRef}
              className="sig-pad"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
            />
            {!hasInk && <div className="sig-pad-hint">在此区域手写签名</div>}
          </div>
          <div className="sig-modal-tip">签名按当前记录保存在本模板中，并随打印 / 导出 PDF 一起输出。</div>
          {existing && <div className="sig-modal-existing">该位置已有签名，确认后将覆盖原签名。</div>}
          {error && <div className="sig-modal-error">{error}</div>}
        </div>
        <div className="sig-modal-foot">
          {existing && onRemove ? (
            <button className="btn btn-ghost sig-remove" onClick={onRemove}>
              清除已有签名
            </button>
          ) : (
            <span />
          )}
          <div className="sig-modal-actions">
            <button
              className="btn btn-ghost"
              onClick={() => {
                setup()
                setError('')
              }}
            >
              重写
            </button>
            <button className="btn btn-ghost" onClick={onCancel}>
              取消
            </button>
            <button className="btn btn-primary" disabled={!hasInk} onClick={handleConfirm}>
              <Icon name="check" size={15} />
              确认签名
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
