import React from 'react'
import Icon from './Icon'
import LogoPicker from './LogoPicker'
import { recordLabel } from '../lib/utils'

export default function TopBar({
  template,
  onRenameTemplate,
  mode,
  setMode,
  records,
  currentIndex,
  setCurrentIndex,
  selectedCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onPrint,
  source,
  isNarrow,
  leftOpen,
  rightOpen,
  onToggleLeft,
  onToggleRight,
  logoKey,
  onChangeLogo,
  onOpenTemplates,
  onAdaptTemplate,
}) {
  const current = records[currentIndex] || records[0]
  return (
    <header className="topbar">
      <div className="tb-left">
        {isNarrow && (
          <button
            className={`icon-btn tb-drawer-btn ${leftOpen ? 'active' : ''}`}
            onClick={onToggleLeft}
            title="模板 / 数据 / 组件"
          >
            <Icon name="menu" size={17} />
          </button>
        )}
        <div className="brand-mark">
          <Icon name="page" size={17} />
        </div>
        <div className="brand-text">
          <span className="brand-name">排版打印</span>
          <span className="brand-badge">多维表格插件复刻版</span>
        </div>
        <span
          className={`source-pill ${source === 'feishu' ? 'live' : ''} ${source === 'error' ? 'error' : ''}`}
        >
          <span className="dot" />
          {source === 'feishu' ? '已连接飞书表格' : source === 'error' ? '数据未连接' : '演示数据'}
        </span>
        <LogoPicker value={logoKey} onChange={onChangeLogo} />
      </div>

      <div className="tb-center">
        <input
          className="tb-title-input"
          value={template?.name || ''}
          onChange={(e) => onRenameTemplate(e.target.value)}
          title="点击修改模板名称"
        />
        <button
          className="btn btn-ghost tb-template-btn"
          onClick={onOpenTemplates}
          title="切换模板 / 创建模板 / 分享模板"
        >
          <Icon name="template" size={14} />
          模板
        </button>
        <button
          className="btn btn-ghost tb-template-btn tb-adapt-btn"
          onClick={onAdaptTemplate}
          title="按当前多维表格的字段结构自动适配当前模板"
        >
          <Icon name="sparkle" size={14} />
          适配当前表
        </button>
        <div className="tb-divider" />
        {records.length > 0 && (
          <div className="record-switch">
            <button
              className="icon-btn"
              disabled={records.length <= 1}
              onClick={() => setCurrentIndex((currentIndex - 1 + records.length) % records.length)}
              title="上一条记录"
            >
              <Icon name="left" size={15} />
            </button>
            <select
              className="record-select"
              value={current?.recordId || current?.__recordId || ''}
              onChange={(e) => {
                const idx = records.findIndex((r) => (r.recordId || r.__recordId) === e.target.value)
                if (idx >= 0) setCurrentIndex(idx)
              }}
            >
              {records.map((r, i) => (
                <option key={r.recordId || r.__recordId || i} value={r.recordId || r.__recordId || ''}>
                  {i + 1}. {recordLabel(r, i)}
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              disabled={records.length <= 1}
              onClick={() => setCurrentIndex((currentIndex + 1) % records.length)}
              title="下一条记录"
            >
              <Icon name="right" size={15} />
            </button>
            <span className="switch-count">
              {currentIndex + 1}/{records.length}
            </span>
          </div>
        )}
        {mode === 'preview' && !isNarrow && records.length > 0 && (
          <span className="preview-count">已选 {selectedCount} 条记录</span>
        )}
      </div>

      <div className="tb-right">
        {isNarrow && mode === 'design' && (
          <button
            className={`icon-btn tb-drawer-btn ${rightOpen ? 'active' : ''}`}
            onClick={onToggleRight}
            title="属性面板"
          >
            <Icon name="sliders" size={17} />
          </button>
        )}
        {mode === 'design' && (
          <div className="tb-history">
            <button className="icon-btn" disabled={!canUndo} onClick={onUndo} title="撤销 Ctrl+Z">
              <Icon name="undo" size={16} />
            </button>
            <button className="icon-btn" disabled={!canRedo} onClick={onRedo} title="重做 Ctrl+Shift+Z">
              <Icon name="redo" size={16} />
            </button>
          </div>
        )}
        {mode === 'preview' ? (
          <button className="btn tb-edit" onClick={() => setMode('design')}>
            <Icon name="edit" size={14} />
            编辑
          </button>
        ) : (
          <button className="btn tb-edit" onClick={() => setMode('preview')}>
            <Icon name="left" size={14} />
            退出
          </button>
        )}
        <button className="btn btn-primary tb-print" onClick={onPrint}>
          <Icon name="print" size={15} />
          打印 / 导出 PDF
        </button>
      </div>
    </header>
  )
}
