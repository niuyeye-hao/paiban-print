import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { processSignaturePhoto } from '../lib/signature'

export default function SignaturePad({ title, existing, onCancel, onConfirm, onRemove }) {
  const canvasRef = useRef(null)
  const fileRef = useRef(null)
  const stateRef = useRef({ drawing: false, hasInk: false, last: null, bounds: null })
  const [hasInk, setHasInk] = useState(false)
  const [error, setError] = useState('')
  const [mode, setMode] = useState('draw')
  const [photoData, setPhotoData] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)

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
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (mode !== 'draw') return
    const t = setTimeout(setup, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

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

  const handlePhotoFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('请选择图片格式的签名照片')
      return
    }
    setPhotoBusy(true)
    setError('')
    try {
      const dataUrl = await processSignaturePhoto(file)
      setPhotoData(dataUrl)
    } catch (err) {
      setPhotoData('')
      setError(err?.message || '签名照片处理失败，请重试')
    } finally {
      setPhotoBusy(false)
    }
  }

  const handleConfirm = () => {
    if (mode === 'upload') {
      if (!photoData) {
        setError('请先上传或拍摄写在纸上的签名照片')
        return
      }
      onConfirm?.(photoData)
      return
    }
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

  const confirmDisabled = mode === 'upload' ? !photoData || photoBusy : !hasInk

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
          <div className="sig-mode-tabs">
            <button
              type="button"
              className={mode === 'draw' ? 'active' : ''}
              onClick={() => {
                setMode('draw')
                setError('')
              }}
            >
              <Icon name="edit" size={14} />
              手写签名
            </button>
            <button
              type="button"
              className={mode === 'upload' ? 'active' : ''}
              onClick={() => {
                setMode('upload')
                setError('')
              }}
            >
              <Icon name="image" size={14} />
              纸上拍照 / 上传
            </button>
          </div>

          {mode === 'draw' ? (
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
          ) : (
            <div className="sig-upload-wrap">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handlePhotoFile}
              />
              {photoData ? (
                <div className="sig-photo-preview-box">
                  <img src={photoData} alt="处理后的签名" className="sig-photo-preview" />
                </div>
              ) : (
                <button
                  type="button"
                  className="sig-upload-drop"
                  disabled={photoBusy}
                  onClick={() => fileRef.current?.click()}
                >
                  <Icon name="image" size={26} />
                  <span className="sig-upload-title">{photoBusy ? '正在自动裁剪并增强对比度…' : '拍照或选择签名照片'}</span>
                  <span className="sig-upload-sub">
                    把签名写在白纸上，拍摄或上传照片，系统会自动裁剪签名区域、提高对比度并转为纯白背景
                  </span>
                </button>
              )}
              {photoData && (
                <div className="sig-photo-actions">
                  <span className="sig-photo-ok">
                    <Icon name="check" size={13} />
                    已自动裁剪、增强对比度并转为纯白背景
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={photoBusy}
                    onClick={() => fileRef.current?.click()}
                  >
                    重新上传
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={photoBusy}
                    onClick={() => {
                      setPhotoData('')
                      setError('')
                    }}
                  >
                    清除
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="sig-modal-tip">
            {mode === 'upload'
              ? '照片会先在本地处理为白底黑字签名，再保存使用，不会上传到服务器。'
              : '签名按当前记录保存在本模板中，并随打印 / 导出 PDF 一起输出。'}
          </div>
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
            {mode === 'draw' && (
              <button
                className="btn btn-ghost"
                onClick={() => {
                  setup()
                  setError('')
                }}
              >
                重写
              </button>
            )}
            <button className="btn btn-ghost" onClick={onCancel}>
              取消
            </button>
            <button className="btn btn-primary" disabled={confirmDisabled} onClick={handleConfirm}>
              <Icon name="check" size={15} />
              确认签名
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
