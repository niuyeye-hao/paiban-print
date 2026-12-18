import React, { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import JsBarcode from 'jsbarcode'
import { measureTableRowHeights, parseArrayValue, resolveText, toText } from '../lib/utils'

function QrContent({ el, record }) {
  const [url, setUrl] = useState('')
  const value = resolveText(el.data || '', record)
  const color = el.style?.color || '#000000'
  const margin = Number(el.style?.margin ?? 1)
  useEffect(() => {
    let cancelled = false
    if (!value) {
      setUrl('')
      return () => {}
    }
    QRCode.toDataURL(value, {
      margin,
      width: 512,
      errorCorrectionLevel: 'M',
      color: { dark: color, light: '#00000000' },
    })
      .then((u) => {
        if (!cancelled) setUrl(u)
      })
      .catch(() => {
        if (!cancelled) setUrl('')
      })
    return () => {
      cancelled = true
    }
  }, [value, color, margin])
  if (!value) return <div className="el-placeholder">二维码</div>
  if (!url) return <div className="el-placeholder">生成中…</div>
  return <img src={url} alt="二维码" style={{ width: '100%', height: '100%', display: 'block' }} />
}

function BarcodeContent({ el, record }) {
  const canvasRef = useRef(null)
  const [error, setError] = useState('')
  const value = resolveText(el.data || '', record)
  const format = el.style?.format || 'CODE128'
  const showText = el.style?.showText !== false
  const color = el.style?.color || '#000000'
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    setError('')
    if (!value) return
    try {
      JsBarcode(canvas, value, {
        format,
        width: 2,
        height: 90,
        displayValue: showText,
        fontSize: 18,
        textMargin: 2,
        margin: 0,
        background: 'transparent',
        lineColor: color,
      })
    } catch (e) {
      setError('内容不符合 ' + format + ' 规则')
    }
  }, [value, format, showText, color])
  if (!value) return <div className="el-placeholder">条形码</div>
  if (error) return <div className="el-placeholder el-placeholder-warn">{error}</div>
  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
}

function TableContent({ el, record, ctx }) {
  const tb = el.table || {}
  const st = tb.style || {}
  const columns = tb.columns || []
  let rows = []
  if (tb.mode === 'records') {
    rows = ctx?.allRecords || (record ? [record] : [])
  } else {
    rows = parseArrayValue(record?.[tb.field])
  }
  const dataRows = rows.map((r) => (r && typeof r === 'object' ? r : { 内容: r }))
  const totalCols = columns.length + (tb.showSeq ? 1 : 0)
  const minRows = Math.max(Number(tb.minRows) || 0, dataRows.length)
  const emptyCount = Math.max(0, minRows - dataRows.length)
  const rowHeights = measureTableRowHeights(el, record, ctx)
  let hi = 0
  const headerH = tb.showHeader ? rowHeights[hi++] || 6 : 6
  const dataRowHeights = dataRows.map(() => rowHeights[hi++] || 6)
  const emptyRowHeights = Array.from({ length: emptyCount }).map(() => rowHeights[hi++] || 6)
  const baseWeight = columns.reduce((s, c) => s + (Number(c.width) || 20), 0) + (tb.showSeq ? 10 : 0)
  const border = `0.2mm solid ${st.borderColor || '#D0D3D6'}`

  return (
    <table
      className="el-table"
      style={{
        width: '100%',
        height: `${el.h}mm`,
        borderCollapse: 'collapse',
        tableLayout: 'fixed',
        fontSize: `${st.fontSize || 9}pt`,
        color: '#1F2329',
        background: '#FFFFFF',
      }}
    >
      <colgroup>
        {tb.showSeq && <col style={{ width: `${((10 / baseWeight) * 100).toFixed(2)}%` }} />}
        {columns.map((c, i) => (
          <col key={i} style={{ width: `${(((Number(c.width) || 20) / baseWeight) * 100).toFixed(2)}%` }} />
        ))}
      </colgroup>
      {tb.showHeader && (
        <thead>
          <tr style={{ height: `${headerH}mm` }}>
            {tb.showSeq && (
              <th style={{ background: st.headerBg || '#F2F3F5', color: st.headerColor || '#1F2329', border, padding: `${st.padding ?? 1.2}mm`, textAlign: 'center', fontWeight: 600, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                {tb.seqLabel || '序号'}
              </th>
            )}
            {columns.map((c, i) => (
              <th
                key={i}
                style={{
                  background: st.headerBg || '#F2F3F5',
                  color: st.headerColor || '#1F2329',
                  border,
                  padding: `${st.padding ?? 1.2}mm`,
                  textAlign: c.align || 'center',
                  fontWeight: 600,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                }}
              >
                {c.label || c.field}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {dataRows.map((row, ri) => (
          <tr key={ri} style={{ height: `${dataRowHeights[ri] || 6}mm` }}>
            {tb.showSeq && (
              <td style={{ border, padding: `${st.padding ?? 1.2}mm`, textAlign: 'center', verticalAlign: 'middle', background: st.zebra && ri % 2 === 1 ? '#F9FAFB' : '#FFF' }}>
                {ri + 1}
              </td>
            )}
            {columns.map((c, ci) => (
              <td
                key={ci}
                style={{
                  border,
                  padding: `${st.padding ?? 1.2}mm`,
                  textAlign: c.align || st.align || 'left',
                  verticalAlign: 'middle',
                  background: st.zebra && ri % 2 === 1 ? '#F9FAFB' : '#FFF',
                  overflow: 'hidden',
                  wordBreak: 'break-all',
                  lineHeight: st.lineHeight || 1.4,
                }}
              >
                {toText(row?.[c.field])}
              </td>
            ))}
          </tr>
        ))}
        {Array.from({ length: emptyCount }).map((_, i) => (
          <tr key={`e${i}`} style={{ height: `${emptyRowHeights[i] || 6}mm` }}>
            {Array.from({ length: totalCols }).map((__, ci) => (
              <td
                key={ci}
                style={{
                  border,
                  padding: `${st.padding ?? 1.2}mm`,
                  background: st.zebra && (dataRows.length + i) % 2 === 1 ? '#F9FAFB' : '#FFF',
                }}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function ElementView({
  el,
  record,
  ctx = {},
  flat = false,
  signature,
  interactive = false,
  designMode = false,
  onSign,
}) {
  const base = flat
    ? {
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        overflow: 'hidden',
      }
    : {
        position: 'absolute',
        left: `${el.x}mm`,
        top: `${el.y}mm`,
        width: `${el.w}mm`,
        height: `${el.h}mm`,
        boxSizing: 'border-box',
        overflow: 'hidden',
      }

  if (el.type === 'text') {
    const st = { ...el.style }
    const justify =
      st.valign === 'middle' ? 'center' : st.valign === 'bottom' ? 'flex-end' : 'flex-start'
    return (
      <div
        style={{
          ...base,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: justify,
          fontSize: `${st.fontSize ?? 10}pt`,
          fontWeight: st.bold ? 700 : 400,
          fontStyle: st.italic ? 'italic' : 'normal',
          textDecoration: st.underline ? 'underline' : 'none',
          color: st.color || '#1F2329',
          textAlign: st.align || 'left',
          lineHeight: st.lineHeight ?? 1.5,
          letterSpacing: st.letterSpacing ? `${st.letterSpacing}pt` : undefined,
          background: st.bg || 'transparent',
          border: st.borderWidth ? `${st.borderWidth}mm solid ${st.borderColor || '#D0D3D6'}` : 'none',
          borderRadius: `${st.radius || 0}mm`,
          padding: `${st.padding || 0}mm`,
        }}
      >
        <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', width: '100%' }}>
          {resolveText(el.text, record, ctx)}
        </div>
      </div>
    )
  }

  if (el.type === 'line') {
    const st = el.style || {}
    const thickness = Number(st.thickness) || 0.3
    const color = st.color || '#1F2329'
    const dashed = st.dashed ? 'dashed' : 'solid'
    if (el.w >= el.h) {
      return (
        <div style={base}>
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: '50%',
              width: '100%',
              height: 0,
              borderTop: `${thickness}mm ${dashed} ${color}`,
              transform: 'translateY(-50%)',
            }}
          />
        </div>
      )
    }
    return (
      <div style={base}>
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: '50%',
            height: '100%',
            width: 0,
            borderLeft: `${thickness}mm ${dashed} ${color}`,
            transform: 'translateX(-50%)',
          }}
        />
      </div>
    )
  }

  if (el.type === 'table') {
    return (
      <div style={base}>
        <TableContent el={el} record={record} ctx={ctx} />
      </div>
    )
  }

  if (el.type === 'qrcode') {
    return (
      <div style={base}>
        <QrContent el={el} record={record} />
      </div>
    )
  }

  if (el.type === 'barcode') {
    return (
      <div style={base}>
        <BarcodeContent el={el} record={record} />
      </div>
    )
  }

  if (el.type === 'rect') {
    const st = el.style || {}
    return (
      <div
        style={{
          ...base,
          background: st.fill || '#F5F8FF',
          border: st.borderWidth ? `${st.borderWidth}mm solid ${st.borderColor || '#C7D6F5'}` : 'none',
          borderRadius: `${st.radius || 0}mm`,
          opacity: st.opacity ?? 1,
        }}
      />
    )
  }

  if (el.type === 'checkbox') {
    const st = el.style || {}
    let checked = false
    if (el.field) {
      const v = String(resolveText(record?.[el.field] ?? '', record, ctx) ?? '').trim().toLowerCase()
      checked = !!(v && !['否', 'false', '0', 'no', 'n', '未', '无'].includes(v))
    } else {
      checked = !!el.checked
    }
    const boxSize = Math.max(2.6, Math.min(el.h * 0.78, 5))
    return (
      <div
        style={{
          ...base,
          display: 'flex',
          alignItems: 'center',
          gap: '1.5mm',
          fontSize: `${st.fontSize || 9.5}pt`,
          color: st.color || '#1F2329',
          lineHeight: 1.25,
        }}
      >
        <span
          style={{
            width: `${boxSize}mm`,
            height: `${boxSize}mm`,
            border: `0.3mm solid ${st.boxColor || '#1F2329'}`,
            borderRadius: '0.6mm',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxSizing: 'border-box',
          }}
        >
          {checked && (
            <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke={st.boxColor || '#1F2329'} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          )}
        </span>
        <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          {resolveText(el.text || '', record, ctx)}
        </span>
      </div>
    )
  }

  if (el.type === 'seal') {
    const st = el.style || {}
    const color = st.color || '#D93025'
    const label = resolveText(el.text || '', record, ctx)
    const sub = resolveText(el.sub || '', record, ctx)
    return (
      <div
        style={{
          ...base,
          overflow: 'visible',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `rotate(${st.rotate ?? -12}deg)`,
        }}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            border: `0.8mm solid ${color}`,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color,
            boxSizing: 'border-box',
            position: 'relative',
            padding: '2mm',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: '1.2mm',
              borderRadius: '50%',
              border: `0.25mm solid ${color}`,
              opacity: 0.85,
            }}
          />
          <div style={{ fontSize: `${st.fontSize || 7.5}pt`, fontWeight: 700, lineHeight: 1.25 }}>{label}</div>
          {sub && (
            <div style={{ fontSize: `${Math.max(5, (st.fontSize || 7.5) - 1.5)}pt`, marginTop: '0.6mm', letterSpacing: '0.3mm' }}>
              {sub}
            </div>
          )}
        </div>
      </div>
    )
  }

  if (el.type === 'signature') {
    const data = signature?.dataUrl
    if (data) {
      return (
        <div
          style={{ ...base, cursor: interactive ? 'pointer' : 'default' }}
          className={`sig-box sig-signed ${interactive ? 'interactive' : ''}`}
          onClick={
            interactive
              ? (e) => {
                  e.stopPropagation()
                  onSign?.()
                }
              : undefined
          }
          title={interactive ? '点击重新签名' : undefined}
        >
          <img
            src={data}
            alt="签名"
            style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
          />
          {interactive && <span className="sig-resign">重签</span>}
        </div>
      )
    }
    if (designMode) {
      return (
        <div
          style={{
            ...base,
            border: '0.3mm dashed #7C9CFF',
            borderRadius: '1mm',
            background: 'rgba(234, 241, 255, 0.55)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5mm',
            color: '#3370ff',
            pointerEvents: 'none',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 17c2.6 0 3.4-6 5.4-6s.9 6 3.4 6 2.1-4.2 3.6-4.2 1 2.2 3.6 2.2" />
            <path d="M4 21h16" />
          </svg>
          <span style={{ fontSize: '8pt', fontWeight: 600, lineHeight: 1.2 }}>{el.label || '签名区'}</span>
        </div>
      )
    }
    if (interactive) {
      return (
        <div
          style={{
            ...base,
            border: '0.3mm dashed #7C9CFF',
            borderRadius: '1mm',
            background: 'rgba(234, 241, 255, 0.45)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4mm',
            color: '#3370ff',
            cursor: 'pointer',
          }}
          className="sig-box sig-empty"
          onClick={(e) => {
            e.stopPropagation()
            onSign?.()
          }}
          title={`点击签名：${el.label || '签名区'}`}
        >
          <span style={{ fontSize: '9pt', fontWeight: 600, lineHeight: 1.2 }}>{el.label || '签名区'}</span>
          <span style={{ fontSize: '7pt', opacity: 0.75 }}>点击手写签名</span>
        </div>
      )
    }
    return <div style={base} className="sig-blank" />
  }

  if (el.type === 'image') {
    const st = el.style || {}
    const raw = el.field ? record?.[el.field] : el.src
    const src = resolveText(raw || '', record, ctx)
    const border = st.borderWidth ? `${st.borderWidth}mm solid ${st.borderColor || '#D0D3D6'}` : 'none'
    return (
      <div style={{ ...base, border, borderRadius: `${st.radius || 0}mm`, background: '#FAFBFC' }}>
        {src ? (
          <img
            src={src}
            alt=""
            style={{ width: '100%', height: '100%', objectFit: el.fit || 'contain', display: 'block' }}
          />
        ) : (
          <div className="el-placeholder">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <circle cx="8.5" cy="9.5" r="1.5" />
              <path d="M21 16l-5-5-5 5M11 16l-3-3-5 5" />
            </svg>
            <span>图片</span>
          </div>
        )}
      </div>
    )
  }

  return null
}
