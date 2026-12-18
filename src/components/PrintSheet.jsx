import React from 'react'
import ElementView from './ElementView'
import { recordLabel, sigKeyOf } from '../lib/utils'

export function getRenderPages(template, selectedRecords, allRecords, sealImage = '') {
  if (template.singlePage) {
    const record = selectedRecords[0] || allRecords[0] || {}
    return [
      {
        record,
        sigKey: '__summary',
        ctx: { allRecords, recordCount: allRecords.length, index: 0, sealImage },
        label: '整表汇总 · 全部记录',
      },
    ]
  }
  return selectedRecords.map((record, index) => ({
    record,
    sigKey: sigKeyOf(record, `__row_${index}`),
    ctx: { allRecords, recordCount: selectedRecords.length, index, sealImage },
    label: `第 ${index + 1} 张 · ${recordLabel(record, index)}`,
  }))
}

export function Sheet({ template, record, ctx, sigKey, mode = 'print', onSign }) {
  const page = template.page
  const key = sigKey || sigKeyOf(record)
  return (
    <div
      className="sheet"
      style={{ width: `${page.width}mm`, height: `${page.height}mm`, background: page.bg || '#fff' }}
    >
      {(template.elements || []).map((el) => (
        <ElementView
          key={el.id}
          el={el}
          record={record}
          ctx={ctx}
          signature={el.type === 'signature' ? template.signatures?.[el.id]?.[key] : undefined}
          interactive={mode === 'preview' && !!onSign}
          designMode={mode === 'design'}
          onSign={onSign ? () => onSign(el, key) : undefined}
        />
      ))}
    </div>
  )
}

export default function PrintRoot({ template, pages }) {
  if (!template) return null
  const page = template.page
  return (
    <div id="print-root" aria-hidden="true">
      <style>{`@page { size: ${page.width}mm ${page.height}mm; margin: 0; }`}</style>
      {pages.map((p, i) => (
        <div className="print-page" key={i}>
          <Sheet template={template} record={p.record} ctx={p.ctx} sigKey={p.sigKey} mode="print" />
        </div>
      ))}
    </div>
  )
}
