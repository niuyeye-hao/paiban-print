import React, { useState } from 'react'
import Icon from './Icon'
import { Sheet } from './PrintSheet'
import TemplateModal from './TemplateModal'
import { PAGE_PRESETS } from '../lib/templates'
import { clamp } from '../lib/utils'

const SCOPE_OPTIONS = [
  ['current', '当前行'],
  ['selected', '选中行'],
  ['all', '整个视图'],
]

const MARGIN_OPTIONS = ['自定义', '无', '窄', '标准', '宽']

export default function SidebarView({
  template,
  data,
  records,
  currentRecord,
  currentIndex,
  onSelectRecordIndex,
  pages,
  previewZoom,
  setPreviewZoom,
  onFitZoom,
  onToggleZoom,
  scope,
  setScope,
  selectedCount = 0,
  onPickRecords,
  matchedFields,
  totalFields,
  missingFields,
  onOpenDrawer,
  onOpenTemplates,
  onOpenSignFlow,
  onAdaptTemplate,
  profile,
  onOpenUser,
  onEdit,
  onPrint,
  onDownload,
  onArchivePdf,
  archiveFields = [],
  archiveField = '',
  onChangeArchiveField,
  pdfBusy = false,
  onUpdatePage,
  onChangeMargin,
  onRenameTemplate,
  onSign,
  onRefreshData,
  onExportTemplate,
  loadingData,
  templates,
  activeId,
  onSwitchTemplate,
  onSaveTemplate,
  onNewTemplate,
  onUseScenarioTemplate,
  onGenerateFromFields,
  onGenerateViewTemplate,
  onToast,
  logoKey,
  onChangeLogo,
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const page = template.page
  const marginPreset = page.marginPreset || '自定义'
  const [customMargin, setCustomMargin] = useState(() => {
    const m = Number(page.margin)
    return Number.isFinite(m) && m > 0 ? m : 10
  })
  const [downloadChecked, setDownloadChecked] = useState(true)
  const [attachChecked, setAttachChecked] = useState(false)
  const landscape = page.width > page.height
  const shortSide = Math.min(page.width, page.height)
  const longSide = Math.max(page.width, page.height)
  const preset =
    PAGE_PRESETS.filter((p) => p.key !== 'custom').find(
      (p) => Math.abs(Math.min(p.w, p.h) - shortSide) < 1 && Math.abs(Math.max(p.w, p.h) - longSide) < 1,
    ) || null
  const current = records[currentIndex] || records[0]
  const noRecords = records.length === 0
  const isFeishu = data.source === 'feishu'

  const changePreset = (key) => {
    const p = PAGE_PRESETS.find((x) => x.key === key)
    if (!p) return
    const w = landscape ? Math.max(p.w, p.h) : Math.min(p.w, p.h)
    const h = landscape ? Math.min(p.w, p.h) : Math.max(p.w, p.h)
    onUpdatePage({ width: w, height: h })
  }

  const changeOrientation = (value) => {
    const nextLandscape = value === 'landscape'
    if (nextLandscape === landscape) return
    onUpdatePage({ width: page.height, height: page.width })
  }

  return (
    <main className="sb-view">
      <header className="sb-head">
        <span className="sb-brand-mark">
          <Icon name="page" size={15} />
        </span>
        <span className="sb-brand-name">大族智排</span>
        <span className="sb-head-spacer" />
        {loadingData && <span className="sb-loading">正在连接数据…</span>}
        {onOpenUser && (
          <button
            type="button"
            className="tb-user sb-user"
            onClick={onOpenUser}
            title="个人中心 · 使用统计"
          >
            {profile?.avatar ? (
              <img className="tb-user-avatar" src={profile.avatar} alt={profile?.name || '用户'} />
            ) : (
              <span className="tb-user-avatar tb-user-avatar-fallback">
                {(profile?.name || '企业用户').trim().slice(0, 1)}
              </span>
            )}
            <span className="tb-user-name">{profile?.name || '企业用户'}</span>
          </button>
        )}
        <button
          className="icon-btn sb-menu-btn"
          onClick={onOpenDrawer}
          title="数据 / 组件 / 模块 / 场景"
        >
          <Icon name="menu" size={17} />
        </button>
      </header>

      <div className="sb-scroll">
        <div className="sb-card sb-data-card">
          <span className={`sb-card-icon ${data.error ? 'error' : ''}`}>
            <Icon name="database" size={16} />
          </span>
          <div className="sb-card-main">
            <div className="sb-card-title">
              {data.tableName || (isFeishu ? '数据表' : '演示数据')} · {(data.fields || []).length} 个字段
            </div>
            <div className="sb-card-desc">
              {data.error
                ? '读取数据失败，请检查插件权限后重试'
                : isFeishu
                  ? '选中一条记录即可预览真实数据'
                  : '在表格里点一下任意一行即可切换记录'}
            </div>
          </div>
        </div>

        <div className="sb-card sb-tpl-card">
          <span className="sb-tpl-icon">
            <Icon name="page" size={16} />
          </span>
          <div className="sb-tpl-main">
            <div className="sb-tpl-top">
              <span className="sb-tpl-name" title={template.name}>
                {template.name}
              </span>
              <span className="sb-tag">{template.singlePage ? '汇总' : '记录'}</span>
            </div>
            <div
              className={`sb-match ${missingFields.length ? 'warn' : ''}`}
              title={missingFields.length ? `缺少字段：${missingFields.join('、')}` : ''}
            >
              匹配 {matchedFields}/{totalFields} 个字段
            </div>
          </div>
          <div className="sb-tpl-actions">
            <button className="sb-mini-btn" onClick={() => setPickerOpen(true)}>
              切换模板
              <Icon name="chevronDown" size={11} />
            </button>
            <button className="sb-mini-btn sb-edit-btn" onClick={onEdit}>
              <Icon name="edit" size={12} />
              编辑模板
            </button>
            {onAdaptTemplate && (
              <button
                className="sb-mini-btn sb-adapt-btn"
                onClick={onAdaptTemplate}
                title="按当前多维表格的字段结构自动适配当前模板"
              >
                <Icon name="sparkle" size={12} />
                适配
              </button>
            )}
            {onOpenSignFlow && (
              <button
                className="sb-mini-btn sb-signflow-btn"
                onClick={onOpenSignFlow}
                title="管理签名人、批量签单、发送飞书签单通知"
              >
                <Icon name="signature" size={12} />
                签名协作
              </button>
            )}
          </div>
        </div>

        <div className="sb-card sb-paper-card">
          <div className="sb-field sb-field-paper">
            <span className="sb-field-label">纸张</span>
            <select
              className="select-input sb-select"
              value={preset?.key || ''}
              onChange={(e) => changePreset(e.target.value)}
            >
              {!preset && <option value="">自定义</option>}
              {PAGE_PRESETS.filter((p) => p.key !== 'custom').map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sb-field sb-field-dir">
            <span className="sb-field-label">方向</span>
            <select
              className="select-input sb-select"
              value={landscape ? 'landscape' : 'portrait'}
              onChange={(e) => changeOrientation(e.target.value)}
            >
              <option value="portrait">纵向</option>
              <option value="landscape">横向</option>
            </select>
          </div>
          <div className="sb-field sb-field-margin">
            <span className="sb-field-label">边距</span>
            <div className="sb-margin-ctl">
              <select
                className="select-input sb-select"
                value={marginPreset}
                onChange={(e) => {
                  const v = e.target.value
                  if (v === '自定义') onChangeMargin?.('自定义', customMargin || 10)
                  else onChangeMargin?.(v)
                }}
              >
                {MARGIN_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              {marginPreset === '自定义' && (
                <span className="sb-margin-custom">
                  <input
                    type="number"
                    className="sb-margin-num"
                    min={0}
                    max={40}
                    step={1}
                    value={customMargin}
                    onChange={(e) => setCustomMargin(Number(e.target.value) || 0)}
                    onBlur={() => onChangeMargin?.('自定义', customMargin)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur()
                    }}
                    title="自定义边距（mm）"
                  />
                  <span className="sb-margin-unit">mm</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {missingFields.length > 0 && (
          <div className="sb-hint-bar">
            <span className="sb-hint-tag">字段提示</span>
            <span>{`模板有 ${missingFields.length} 个字段未匹配，可点「编辑模板」重新绑定`}</span>
            {onAdaptTemplate && (
              <button className="sb-hint-btn" type="button" onClick={onAdaptTemplate}>
                按当前表适配
              </button>
            )}
          </div>
        )}

        <div className="sb-preview">
          <div className="sb-preview-scroll">
            {noRecords ? (
              <div className="data-empty-state">
                <Icon name="database" size={26} />
                <div className="data-empty-title">
                  {data.error ? '读取飞书多维表格失败' : '当前数据表暂无记录'}
                </div>
                <div className="data-empty-desc">
                  {data.error
                    ? `${data.error}，请确认插件已获得当前多维表格的访问权限后重试。`
                    : '请先在多维表格中添加记录，再点击下方按钮重新读取数据。'}
                </div>
                <button className="btn btn-primary" onClick={onRefreshData}>
                  <Icon name="refresh" size={14} />
                  重新读取数据
                </button>
              </div>
            ) : (
              pages.map((p, i) => (
                <div
                  className="preview-block sb-preview-block"
                  key={i}
                  onDoubleClick={onToggleZoom}
                  title="双击放大 / 缩小"
                >
                  <div className="preview-paper" style={{ zoom: previewZoom }}>
                    <Sheet
                      template={template}
                      record={p.record}
                      ctx={p.ctx}
                      sigKey={p.sigKey}
                      mode="preview"
                      onSign={onSign}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="sb-zoom-pill">
            <button
              onClick={() => setPreviewZoom((z) => clamp(Math.round((z - 0.1) * 100) / 100, 0.3, 2))}
              title="缩小"
            >
              −
            </button>
            <span>{Math.round(previewZoom * 100)}%</span>
            <button
              onClick={() => setPreviewZoom((z) => clamp(Math.round((z + 0.1) * 100) / 100, 0.3, 2))}
              title="放大"
            >
              +
            </button>
            <span className="sb-pill-sep" />
            <button onClick={onFitZoom} title="适应宽度">
              适应
            </button>
          </div>
          <div className="sb-page-pill">
            第 {pages.length ? 1 : 0} / {pages.length} 页
          </div>
        </div>

        <div className="sb-actions">
          <div className="sb-scope-row">
            <div className="sb-scope">
              {SCOPE_OPTIONS.map(([key, label]) => (
                <button
                  key={key}
                  className={scope === key ? 'active' : ''}
                  onClick={() => setScope(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="sb-plan-tag">标准版</span>
          </div>
          {scope === 'selected' && isFeishu && (
            <div className="sb-pick-row">
              <span>当前已选 {selectedCount} 条记录</span>
              <button
                type="button"
                className="sb-pick-btn"
                onClick={() => onPickRecords?.()}
                title="打开飞书记录选择器，勾选要批量打印的记录"
              >
                选择记录
              </button>
            </div>
          )}

          <div className="sb-output-row">
            <span className="sb-field-label">输出</span>
            <label className="sb-check">
              <input
                type="checkbox"
                checked={downloadChecked}
                onChange={(e) => setDownloadChecked(e.target.checked)}
              />
              下载
            </label>
            <label className="sb-check">
              <input
                type="checkbox"
                checked={attachChecked}
                onChange={(e) => setAttachChecked(e.target.checked)}
              />
              另存附件
            </label>
            <button
              type="button"
              className="sb-attach-btn"
              disabled={pdfBusy || !attachChecked}
              onClick={() => onArchivePdf?.()}
              title="生成真实 PDF 并写入当前记录（或当前范围每条记录）的附件字段"
            >
              {pdfBusy ? '处理中…' : archiveField ? `写入「${archiveField}」` : '创建「大族智排附件」'}
            </button>
          </div>

          {attachChecked && (
            <div className="sb-attach-target">
              <select
                className="select-input sb-attach-select"
                value={archiveField}
                onChange={(e) => onChangeArchiveField?.(e.target.value)}
              >
                <option value="">自动创建「大族智排附件」</option>
                {archiveField && !archiveFields.includes(archiveField) && (
                  <option value={archiveField}>{archiveField}</option>
                )}
                {archiveFields.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <div className="sb-attach-hint">
                {data.source === 'feishu'
                  ? '点上方按钮生成 PDF 并自动写入对应记录的附件字段'
                  : '演示数据仅支持下载 PDF；在飞书插件中可直接写入附件字段'}
              </div>
            </div>
          )}

          <div className="sb-file-row">
            <span className="sb-field-label">文件名</span>
            <input
              className="text-input sb-file-input"
              value={template.name || ''}
              placeholder="文件名"
              onChange={(e) => onRenameTemplate(e.target.value)}
            />
          </div>

          <div className="sb-btn-row">
            <button className="btn btn-primary sb-main-btn" onClick={onPrint}>
              打印
            </button>
            <button className="btn sb-main-btn" onClick={onDownload} disabled={pdfBusy}>
              {pdfBusy ? '生成中…' : '下载 PDF'}
            </button>
            <div className="sb-more-wrap">
              <button className="btn sb-main-btn" onClick={() => setMenuOpen((v) => !v)}>
                更多格式
                <Icon name="chevronDown" size={12} />
              </button>
              {menuOpen && (
                <div className="sb-more-menu" onMouseLeave={() => setMenuOpen(false)}>
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      onExportTemplate?.()
                    }}
                  >
                    导出模板 JSON
                  </button>
                  <button
                    onClick={() => {
                      setMenuOpen(false)
                      onDownload?.()
                    }}
                  >
                    另存为 PDF
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <TemplateModal
          onClose={() => setPickerOpen(false)}
          templates={templates || []}
          activeId={activeId}
          data={data}
          currentRecord={current}
          records={records}
          onSwitchTemplate={onSwitchTemplate}
          onSaveTemplate={onSaveTemplate}
          onNewTemplate={onNewTemplate}
          onUseScenarioTemplate={onUseScenarioTemplate}
          onGenerateFromFields={onGenerateFromFields}
          onGenerateViewTemplate={onGenerateViewTemplate}
          onToast={onToast}
          logoKey={logoKey}
        />
      )}
    </main>
  )
}
