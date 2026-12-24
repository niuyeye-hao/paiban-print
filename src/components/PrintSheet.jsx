import React from 'react'
import ElementView from './ElementView'
import { isElementVisible, recordLabel, sigKeyOf } from '../lib/utils'

export function getRenderPages(template, selectedRecords, allRecords, sealImage = '') {
  const templateName = template?.name || ''
  if (template.singlePage) {
    const record = selectedRecords[0] || allRecords[0] || {}
    return [
      {
        record,
        sigKey: '__summary',
        ctx: {
          allRecords,
          recordCount: allRecords.length,
          index: 0,
          sealImage,
          pageNo: 1,
          totalPages: 1,
          templateName,
        },
        label: '整表汇总 · 全部记录',
      },
    ]
  }
  const totalPages = selectedRecords.length
  return selectedRecords.map((record, index) => ({
    record,
    sigKey: sigKeyOf(record, `__row_${index}`),
    ctx: {
      allRecords,
      recordCount: selectedRecords.length,
      index,
      sealImage,
      pageNo: index + 1,
      totalPages,
      templateName,
    },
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
      {ctx?.tagLabel ? <div className="sheet-tag">{ctx.tagLabel}</div> : null}
      {(template.elements || []).filter((el) => mode === 'design' || isElementVisible(el, record, ctx)).map((el) => (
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
      <style>{`@page { size: ${page.width}mm ${page.height}mm; margin: 0; }
@media print {
  .print-page { line-height: 0; }
  .print-page .sheet { height: calc(${page.height}mm - 1px) !important; }
}`}</style>
      {pages.map((p, i) => (
        <div className="print-page" key={i}>
          <Sheet template={template} record={p.record} ctx={p.ctx} sigKey={p.sigKey} mode="print" />
        </div>
      ))}
    </div>
  )
}
