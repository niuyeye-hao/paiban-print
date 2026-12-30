import React, { useEffect, useRef } from 'react'
import Icon from './Icon'
import { copyText } from '../lib/utils'

export default function UserModal({
  profile,
  onChangeProfile,
  usage,
  counts,
  onClose,
  onOpenAdminConsole,
  onLogout,
  onToast,
}) {
  const fileRef = useRef(null)

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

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

  const isAdmin = !!profile?.isAdmin
  const isSuperAdmin = !!profile?.isSuperAdmin
  const displayName = isSuperAdmin ? '高级管理员' : isAdmin ? '管理员' : '企业用户'
  const initial = isSuperAdmin ? '高' : isAdmin ? '管' : '企'
  const myId = profile?.uid || profile?.baseUserId || profile?.userId || ''
  const copyId = async () => {
    if (!myId) return
    const ok = await copyText(myId)
    onToast?.(ok ? '我的ID已复制' : '复制失败，请手动选择复制')
  }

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
                <span className="user-name-text">{displayName}</span>
              </div>
              <div className="user-tenant-text">我的租户：{profile?.company || '本企业'}</div>
              <div className="user-id-row">
                <span className="user-id-text" title={myId || '未获取到用户ID'}>
                  我的ID：{myId || '未获取'}
                </span>
                {myId && (
                  <button type="button" className="text-btn user-id-copy" onClick={copyId}>
                    复制
                  </button>
                )}
              </div>
            </div>
          </div>

          {isAdmin && onOpenAdminConsole && (
            <button
              type="button"
              className="btn btn-primary btn-block user-admin-entry"
              onClick={() => {
                onClose?.()
                onOpenAdminConsole()
              }}
            >
              <Icon name="settings" size={14} />
              管理员后台
            </button>
          )}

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
