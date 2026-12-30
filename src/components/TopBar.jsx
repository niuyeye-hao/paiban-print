import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { recordLabel } from '../lib/utils'
import { APP_NAME, APP_VERSION } from '../lib/appInfo'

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
  onSaveTemplate,
  onOpenSignFlow,
  onAdaptTemplate,
  profile,
  onOpenUser,
  onPerfectLayout,
  onOnePage,
  onSpacingChange,
  onFontScale,
  onLineHeightChange,
}) {
  const current = records[currentIndex] || records[0]
  const [autoOpen, setAutoOpen] = useState(false)
  const autoRef = useRef(null)

  useEffect(() => {
    if (!autoOpen) return undefined
    const onDown = (e) => {
      if (autoRef.current && !autoRef.current.contains(e.target)) setAutoOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setAutoOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [autoOpen])

  const runAuto = (fn) => {
    fn?.()
    setAutoOpen(false)
  }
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
          <span className="brand-name">{APP_NAME}</span>
          <span className="brand-badge">{APP_VERSION}</span>
        </div>
        <span
          className={`source-pill ${source === 'feishu' ? 'live' : ''} ${source === 'error' ? 'error' : ''}`}
        >
          <span className="dot" />
          {source === 'feishu' ? '已连接飞书表格' : source === 'error' ? '数据未连接' : '演示数据'}
        </span>
      </div>

      <div className="tb-center">
        <input
          className="tb-title-input"
          value={template?.name || ''}
          onChange={(e) => onRenameTemplate(e.target.value)}
          title="点击修改模板名称"
        />
        <button
          className={`btn btn-ghost tb-template-btn tb-save-btn ${template?.draft ? 'is-draft' : ''}`}
          onClick={() => onSaveTemplate?.()}
          title={template?.draft ? '保存到「我的模板」' : '模板已保存'}
        >
          <Icon name="check" size={14} />
          {template?.draft ? '保存模板' : '已保存'}
        </button>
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
        <button
          className="btn btn-ghost tb-template-btn tb-signflow-btn"
          onClick={onOpenSignFlow}
          title="管理签名人、批量签单、发送飞书签单通知"
        >
          <Icon name="signature" size={14} />
          签名协作
        </button>
        <div className="tb-auto-wrap" ref={autoRef}>
          <button
            className={`btn btn-ghost tb-template-btn tb-auto-btn ${autoOpen ? 'active' : ''}`}
            onClick={() => setAutoOpen((v) => !v)}
            title="一键调整模块间距、字体大小、一页模式"
          >
            <Icon name="sliders" size={14} />
            一键排版
          </button>
          {autoOpen && (
            <div className="auto-layout-pop">
              <div className="alp-title">一键排版</div>
              <button className="alp-primary" onClick={() => runAuto(onPerfectLayout)}>
                <Icon name="sparkle" size={14} />
                一键完美调整
                <em>统一间距 · 自动适配一页</em>
              </button>
              <button className="alp-item" onClick={() => runAuto(onOnePage)}>
                <Icon name="page" size={14} />
                一页模式
                <em>缩放到一页内</em>
              </button>
              <div className="alp-row">
                <span>模块间距</span>
                <div className="alp-btns">
                  <button onClick={() => runAuto(() => onSpacingChange?.(-2))}>收紧</button>
                  <button onClick={() => runAuto(() => onSpacingChange?.(2))}>放宽</button>
                </div>
              </div>
              <div className="alp-row">
                <span>行间距</span>
                <div className="alp-btns">
                  <button onClick={() => runAuto(() => onLineHeightChange?.(-0.15))}>收紧</button>
                  <button onClick={() => runAuto(() => onLineHeightChange?.(0.15))}>放宽</button>
                </div>
              </div>
              <div className="alp-row">
                <span>字体大小</span>
                <div className="alp-btns">
                  <button onClick={() => runAuto(() => onFontScale?.(0.9))}>A−</button>
                  <button onClick={() => runAuto(() => onFontScale?.(1.1))}>A+</button>
                </div>
              </div>
            </div>
          )}
        </div>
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
        {onOpenUser && (
          <button
            type="button"
            className="tb-user"
            onClick={onOpenUser}
            title="个人中心 · 使用统计"
          >
            {profile?.avatar ? (
              <img
                className="tb-user-avatar"
                src={profile.avatar}
                alt={profile?.isSuperAdmin ? '高级管理员' : profile?.isAdmin ? '管理员' : '企业用户'}
              />
            ) : (
              <span className="tb-user-avatar tb-user-avatar-fallback">
                {profile?.isSuperAdmin ? '高' : profile?.isAdmin ? '管' : '企'}
              </span>
            )}
            <span className="tb-user-name">
              {profile?.isSuperAdmin ? '高级管理员' : profile?.isAdmin ? '管理员' : '企业用户'}
            </span>
          </button>
        )}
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
