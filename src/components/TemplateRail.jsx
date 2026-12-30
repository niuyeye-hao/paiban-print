import React from 'react'
import Icon from './Icon'
import { APP_VERSION } from '../lib/appInfo'

export default function TemplateRail({
  templates,
  activeId,
  activeTemplate,
  profile,
  onSelect,
  onNew,
  onOpenTemplates,
  onToggleLock,
  onTrashTemplate,
  onOpenUser,
  onToast,
}) {
  const locked = !!activeTemplate?.locked
  const avatar = profile?.avatar
  return (
    <aside className="tpl-rail">
      <div className="tpl-rail-top">
        <button type="button" className="tpl-new-btn" onClick={onNew}>
          <Icon name="plus" size={14} />
          创建排版
        </button>
      </div>
      <div className="tpl-rail-list">
        {templates.filter((t) => !t.trashed).map((t) => (
          <div
            key={t.id}
            className={`tpl-rail-item ${t.id === activeId ? 'active' : ''}`}
            onClick={() => onSelect?.(t.id)}
            title={t.name}
          >
            <Icon name="page" size={13} />
            <span className="tpl-rail-name">{t.name}</span>
            {t.locked && <Icon name="lock" size={11} className="tpl-rail-lockicon" />}
            <button
              type="button"
              className="tpl-rail-del"
              title="移入废纸篓"
              onClick={(e) => {
                e.stopPropagation()
                if (window.confirm(`确定将「${t.name}」移入废纸篓？`)) {
                  onTrashTemplate?.(t.id)
                }
              }}
            >
              <Icon name="trash" size={12} />
            </button>
          </div>
        ))}
      </div>
      <div className="tpl-rail-lock">
        <span className="tpl-rail-lock-label">编辑锁定</span>
        <button
          type="button"
          role="switch"
          aria-checked={locked}
          className={`ref-switch ${locked ? 'on' : ''}`}
          onClick={onToggleLock}
          title={locked ? '关闭后允许编辑模板' : '开启后模板只读，避免误改'}
        >
          <span />
        </button>
        <button
          type="button"
          className="tpl-rail-info"
          title="编辑锁定说明"
          onClick={() => onToast?.('开启「编辑锁定」后模板只读，画布与属性编辑会被禁用；打印、导出和签名不受影响。')}
        >
          <Icon name="info" size={13} />
        </button>
      </div>
      <div className="tpl-rail-spacer" />
      <div className="tpl-rail-ver" title="插件版本">{APP_VERSION}</div>
      <div className="tpl-rail-team">
        <div className="tpl-team-main">
          <div className="tpl-team-title">尊享版</div>
          <div className="tpl-team-sub">
            {activeTemplate?.draft ? '草稿' : '已保存'}
          </div>
        </div>
        <button
          type="button"
          className="tpl-team-avatar"
          onClick={onOpenUser}
          title="个人中心"
        >
          {avatar ? (
            <img src={avatar} alt={profile?.name || '用户'} />
          ) : (
            <Icon name="user" size={14} />
          )}
        </button>
        <button
          type="button"
          className="tpl-team-gear"
          onClick={onOpenTemplates}
          title="模板与团队设置"
        >
          <Icon name="settings" size={14} />
        </button>
      </div>
      <div className="tpl-rail-foot">
        <button
          type="button"
          className="rail-round-btn"
          title="使用帮助"
          onClick={() => onToast?.('左侧选择模板 → 点击右上角「编辑」调整排版 → 插入字段 → 导出或打印。')}
        >
          <Icon name="help" size={14} />
        </button>
        <button
          type="button"
          className="rail-round-btn"
          title="反馈问题"
          onClick={() => onToast?.('问题反馈：请把当前模板名称、操作步骤和截图发送给管理员，我们会尽快跟进。')}
        >
          <Icon name="feedback" size={14} />
        </button>
        <button
          type="button"
          className="rail-round-btn"
          title="联系客服"
          onClick={() => onToast?.('在线客服工作时间 9:00–18:00；紧急问题可在飞书群内 @ 排版打印支持。')}
        >
          <Icon name="support" size={14} />
        </button>
      </div>
    </aside>
  )
}
