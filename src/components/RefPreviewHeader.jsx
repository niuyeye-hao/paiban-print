import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { recordLabel } from '../lib/utils'
import { BRAND_LOGOS, getBrandLogo } from '../data/brand'

export default function RefPreviewHeader({
  template,
  pageLabel,
  isLandscape,
  records,
  currentIndex,
  onSelectRecordIndex,
  onRenameTemplate,
  onEdit,
  onModifyPage,
  onDownload,
  onDownloadPng,
  onPrint,
  pdfBusy,
  batchMode,
  onToggleBatch,
  batchLayout,
  setBatchLayout,
  batchCopies,
  setBatchCopies,
  batchCopyCount,
  previewCount,
  outputCount,
  onSelectAll,
  onSelectNone,
  onOpenTemplates,
  onSaveTemplate,
  onExportTemplate,
  onAdaptTemplate,
  onOpenSignFlow,
  onPerfectLayout,
  onOnePage,
  onOpenUser,
  logoKey,
  onChangeLogo,
  source,
  onToast,
}) {
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef(null)

  useEffect(() => {
    if (!moreOpen) return undefined
    const onDown = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setMoreOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [moreOpen])

  const runMore = (fn) => {
    setMoreOpen(false)
    fn?.()
  }

  const current = records[currentIndex] || records[0]
  const currentLogo = getBrandLogo(logoKey)

  return (
    <div className="ref-preview-head">
      <div className="rph-row rph-row1">
        <div className="rph-title-wrap">
          <input
            className="rph-title"
            value={template?.name || ''}
            onChange={(e) => onRenameTemplate?.(e.target.value)}
            title="点击修改模板名称"
          />
          <button type="button" className="rph-title-edit" onClick={onModifyPage} title="修改模板设置">
            <Icon name="edit" size={13} />
          </button>
          <span className="rph-meta">
            {pageLabel}/{isLandscape ? '横向' : '纵向'}
          </span>
          <button type="button" className="rph-modify" onClick={onModifyPage}>
            修改
          </button>
        </div>
        <div className="rph-row1-right">
          {batchMode ? (
            <div className="rph-batch-count">
              <span>
                批量模式：已选 <b>{previewCount}</b> 条
              </span>
              <button type="button" className="rph-link" onClick={onToggleBatch}>
                退出
              </button>
            </div>
          ) : (
            <button type="button" className="rph-batch-link" onClick={onToggleBatch}>
              进入批量模式
              <Icon name="chevronRight" size={13} />
            </button>
          )}
        </div>
      </div>

      <div className={`rph-row rph-row2 ${batchMode ? 'is-batch' : ''}`}>
        {batchMode ? (
          <>
            <div className="rph-batch-left">
              <span className="rph-batch-source">
                {source === 'feishu' ? '打印范围：飞书表格中勾选的记录' : '打印范围：当前已选记录'}
              </span>
            </div>
            <div className="rph-batch-mid">
              <div className="seg-group">
                {[
                  ['default', '默认', '每条记录独立一页'],
                  ['continuous', '连续', '多条连续连打，不插入额外间隔'],
                  ['label', '标签', '每页右上角带记录标签'],
                ].map(([val, label, tip]) => (
                  <button
                    key={val}
                    type="button"
                    className={`seg-btn ${batchLayout === val ? 'active' : ''}`}
                    onClick={() => setBatchLayout(val)}
                    title={tip}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="rph-actions">
              <div className="ref-more" ref={moreRef}>
                <button
                  type="button"
                  className={`rph-act ${moreOpen ? 'active' : ''}`}
                  onClick={() => setMoreOpen((v) => !v)}
                >
                  <Icon name="more" size={15} />
                  更多
                  <Icon name="chevronDown" size={12} />
                </button>
                {moreOpen && (
                  <div className="ref-more-menu">
                    <div className="ref-more-row">
                      <span>已选记录</span>
                      <div className="ref-more-inline">
                        <button type="button" onClick={() => onSelectAll?.()}>
                          全选
                        </button>
                        <button type="button" onClick={() => onSelectNone?.()}>
                          清空
                        </button>
                      </div>
                    </div>
                    <div className="ref-more-row">
                      <span>打印份数</span>
                      <input
                        className="ref-more-num"
                        type="number"
                        min={1}
                        max={20}
                        value={batchCopies}
                        onChange={(e) =>
                          setBatchCopies(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                        }
                      />
                    </div>
                    {batchCopyCount > 1 && (
                      <div className="ref-more-note">导出 / 打印共 {outputCount} 页</div>
                    )}
                    <div className="ref-more-sep" />
                    <button onClick={() => runMore(onAdaptTemplate)}>
                      <Icon name="sparkle" size={14} />
                      按当前表适配模板
                    </button>
                    <button onClick={() => runMore(onOpenSignFlow)}>
                      <Icon name="signature" size={14} />
                      签名协作
                    </button>
                    <button onClick={() => runMore(onOnePage)}>
                      <Icon name="page" size={14} />
                      一页模式
                    </button>
                    <button onClick={() => runMore(onDownload)} disabled={pdfBusy}>
                      <Icon name="download" size={14} />
                      下载 PDF
                    </button>
                    <button onClick={() => runMore(onDownloadPng)} disabled={pdfBusy}>
                      <Icon name="image" size={14} />
                      下载图片 PNG
                    </button>
                  </div>
                )}
              </div>
              <button type="button" className="rph-act" onClick={onDownload} disabled={pdfBusy}>
                <Icon name="download" size={14} />
                {pdfBusy ? '生成中…' : '导出'}
              </button>
              <button type="button" className="rph-act primary" onClick={onPrint}>
                <Icon name="print" size={14} />
                打印
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="rph-desc">
              共 {outputCount} 页 · 纸张 {template?.page?.width}×{template?.page?.height}mm
              {template?.draft && <span className="rph-draft">草稿</span>}
              {template?.locked && (
                <span className="rph-locked">
                  <Icon name="lock" size={11} />
                  已锁定
                </span>
              )}
            </div>
            <div className="rph-actions">
              <div className="ref-more" ref={moreRef}>
                <button
                  type="button"
                  className={`rph-act ${moreOpen ? 'active' : ''}`}
                  onClick={() => setMoreOpen((v) => !v)}
                >
                  <Icon name="more" size={15} />
                  更多
                  <Icon name="chevronDown" size={12} />
                </button>
                {moreOpen && (
                  <div className="ref-more-menu">
                    {template?.draft && (
                      <button onClick={() => runMore(onSaveTemplate)}>
                        <Icon name="check" size={14} />
                        保存模板到「我的模板」
                      </button>
                    )}
                    <button onClick={() => runMore(onOpenTemplates)}>
                      <Icon name="template" size={14} />
                      模板库 / 全部模板
                    </button>
                    <button onClick={() => runMore(onExportTemplate)}>
                      <Icon name="download" size={14} />
                      导出模板 JSON
                    </button>
                    <button onClick={() => runMore(onAdaptTemplate)}>
                      <Icon name="sparkle" size={14} />
                      按当前表适配模板
                    </button>
                    <button onClick={() => runMore(onOpenSignFlow)}>
                      <Icon name="signature" size={14} />
                      签名协作
                    </button>
                    <div className="ref-more-sep" />
                    <button onClick={() => runMore(onPerfectLayout)}>
                      <Icon name="sparkle" size={14} />
                      一键完美调整
                    </button>
                    <button onClick={() => runMore(onOnePage)}>
                      <Icon name="page" size={14} />
                      一页模式
                    </button>
                    <button onClick={() => runMore(onDownload)} disabled={pdfBusy}>
                      <Icon name="download" size={14} />
                      下载 PDF
                    </button>
                    <button onClick={() => runMore(onDownloadPng)} disabled={pdfBusy}>
                      <Icon name="image" size={14} />
                      下载图片 PNG
                    </button>
                    <div className="ref-more-sep" />
                    {records.length > 1 && (
                      <div className="ref-more-row">
                        <span>当前记录</span>
                        <select
                          className="ref-more-select"
                          value={current?.recordId || current?.__recordId || ''}
                          onChange={(e) => {
                            const idx = records.findIndex(
                              (r) => (r.recordId || r.__recordId) === e.target.value,
                            )
                            if (idx >= 0) onSelectRecordIndex?.(idx)
                          }}
                        >
                          {records.map((r, i) => (
                            <option key={r.recordId || r.__recordId || i} value={r.recordId || r.__recordId || ''}>
                              {i + 1}. {recordLabel(r, i)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {onChangeLogo && (
                      <div className="ref-more-row">
                        <span>品牌 Logo</span>
                        <select
                          className="ref-more-select"
                          value={currentLogo.key}
                          onChange={(e) => onChangeLogo(e.target.value)}
                        >
                          {BRAND_LOGOS.map((logo) => (
                            <option key={logo.key} value={logo.key}>
                              {logo.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <button onClick={() => runMore(onOpenUser)}>
                      <Icon name="user" size={14} />
                      个人中心与用量
                    </button>
                  </div>
                )}
              </div>
              <button type="button" className="rph-act" onClick={onEdit}>
                <Icon name="edit" size={14} />
                编辑
              </button>
              <button type="button" className="rph-act" onClick={onDownload} disabled={pdfBusy}>
                <Icon name="download" size={14} />
                {pdfBusy ? '生成中…' : '导出'}
              </button>
              <button type="button" className="rph-act primary" onClick={onPrint}>
                <Icon name="print" size={14} />
                打印
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
