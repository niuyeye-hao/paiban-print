import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

export default function UserModal({ profile, onChangeProfile, usage, counts, onClose, onLogout, onToast }) {
  const fileRef = useRef(null)
  const [nameDraft, setNameDraft] = useState(profile?.name || '')
  const [companyDraft, setCompanyDraft] = useState(profile?.company || '')

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    setNameDraft(profile?.name || '')
  }, [profile?.name])

  useEffect(() => {
    setCompanyDraft(profile?.company || '')
  }, [profile?.company])

  const handleAvatar = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      onToast?.('请选择图片格式的头像')
      return
    }
    if (file.size > 1.5 * 1024 * 1024) {
      onToast?.('头像图片请控制在 1.5MB 以内')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      onChangeProfile?.({ avatar: String(reader.result || '') })
      onToast?.('头像已更新')
    }
    reader.onerror = () => onToast?.('头像读取失败')
    reader.readAsDataURL(file)
  }

  const commitName = () => {
    const name = nameDraft.trim() || '企业用户'
    setNameDraft(name)
    if (name !== profile?.name) onChangeProfile?.({ name })
  }

  const commitCompany = () => {
    const company = companyDraft.trim()
    setCompanyDraft(company)
    if (company !== (profile?.company || '')) onChangeProfile?.({ company })
  }

  const displayName = profile?.name || '企业用户'
  const initial = displayName.trim().slice(0, 1) || '企'

  return (
    <div
      className="user-mask"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="user-modal" role="dialog" aria-modal="true">
        <div className="user-head">
          <div className="user-head-title">
            <Icon name="user" size={16} />
            个人中心
          </div>
          <button className="icon-btn" title="关闭" onClick={onClose}>
            <Icon name="close" size={15} />
          </button>
        </div>
        <div className="user-body">
          <div className="user-profile">
            <button
              type="button"
              className="user-avatar-btn"
              onClick={() => fileRef.current?.click()}
              title="点击更换头像"
            >
              {profile?.avatar ? (
                <img src={profile.avatar} alt={displayName} />
              ) : (
                <span className="user-avatar-fallback">{initial}</span>
              )}
              <span className="user-avatar-edit">
                <Icon name="image" size={12} />
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleAvatar}
            />
            <div className="user-profile-main">
              <div className="user-name-row">
                <input
                  className="user-name-input"
                  value={nameDraft}
                  placeholder="使用人姓名"
                  onChange={(e) => setNameDraft(e.target.value)}
                  onBlur={commitName}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      e.currentTarget.blur()
                    }
                  }}
                />
              </div>
              <div className="user-company-row">
                <span className="user-company-label">所属企业</span>
                <input
                  className="user-company-input"
                  value={companyDraft}
                  placeholder="点击填写企业名称"
                  onChange={(e) => setCompanyDraft(e.target.value)}
                  onBlur={commitCompany}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      e.currentTarget.blur()
                    }
                  }}
                />
              </div>
              <div className="user-profile-hint">
                飞书插件暂未开放姓名/企业接口，可在此填写并自动保存；点击头像可更换
              </div>
            </div>
          </div>

          <div className="user-plan">
            <div className="user-plan-badge">
              <Icon name="sparkle" size={14} />
              尊享版
            </div>
            <div className="user-plan-main">
              <div className="user-plan-title">
                {profile?.company || '本企业'} · 尊享版 · 不限制使用次数
              </div>
              <div className="user-plan-desc">
                本企业成员均可使用全部模板、模块、批量签单与飞书通知功能，不限制打印、导出和签单次数。
              </div>
            </div>
          </div>

          <div className="user-stats-title">使用统计</div>
          <div className="user-stats">
            <div className="user-stat">
              <div className="user-stat-v">{usage?.prints || 0}</div>
              <div className="user-stat-k">累计打印 / 导出</div>
            </div>
            <div className="user-stat">
              <div className="user-stat-v">{usage?.signatures || 0}</div>
              <div className="user-stat-k">累计签名（处）</div>
            </div>
            <div className="user-stat">
              <div className="user-stat-v">{usage?.batchSigns || 0}</div>
              <div className="user-stat-k">批量签单（次）</div>
            </div>
            <div className="user-stat">
              <div className="user-stat-v">{counts?.templates || 0}</div>
              <div className="user-stat-k">我的模板</div>
            </div>
            <div className="user-stat">
              <div className="user-stat-v">{counts?.signers || 0}</div>
              <div className="user-stat-k">签名人</div>
            </div>
            <div className="user-stat">
              <div className="user-stat-v">{counts?.records || 0}</div>
              <div className="user-stat-k">当前表记录</div>
            </div>
          </div>
          <div className="user-foot-note">统计保存在当前浏览器，仅用于查看使用情况。</div>
          {onLogout && (
            <button
              type="button"
              className="btn btn-ghost btn-block user-logout-btn"
              onClick={() => {
                if (window.confirm('确定退出当前登录并重新授权吗？')) onLogout()
              }}
            >
              退出登录 / 重新授权
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
