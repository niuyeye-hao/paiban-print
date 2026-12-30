import React, { useEffect, useState } from 'react'
import Icon from './Icon'
import { DEFAULT_FEISHU_COMPANY, enrichFeishuProfile, getFeishuUserProfile, getTenantCompanyName, isFeishuEnv } from '../lib/feishu'
import { APP_NAME } from '../lib/appInfo'

function displayUserName() {
  return '企业用户'
}

function shortTenant(key) {
  const s = String(key || '')
  if (!s) return '未获取'
  return s.length > 10 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s
}

function resolveCompany(tenantKey, fallback) {
  const mapped = getTenantCompanyName(tenantKey)
  if (mapped) return mapped
  if (fallback && fallback !== '当前飞书组织') return fallback
  return isFeishuEnv() ? DEFAULT_FEISHU_COMPANY : fallback || ''
}

export default function AuthGate({ onAuthed, onSkip }) {
  const [step] = useState('authorize')
  const [profile, setProfile] = useState(() => {
    const next = { name: displayUserName(), avatar: '', company: '', tenantKey: '', userId: '', baseUserId: '', uid: '', diag: '' }
    try {
      const saved = JSON.parse(localStorage.getItem('paiban.profile.v1') || 'null')
      if (saved?.avatar) next.avatar = saved.avatar
      if (saved?.company) next.company = saved.company
      if (saved?.tenantKey) next.tenantKey = saved.tenantKey
      if (saved?.userId) next.userId = saved.userId
      if (saved?.baseUserId) next.baseUserId = saved.baseUserId
      if (saved?.uid) next.uid = saved.uid
    } catch (e) {
      // ignore
    }
    return next
  })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [savedTenant, setSavedTenant] = useState('')

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem('paiban.profile.v1') || 'null')
      const a = JSON.parse(localStorage.getItem('paiban.auth.v1') || 'null')
      setSavedTenant(a?.tenantKey || p?.tenantKey || '')
    } catch (e) {
      // ignore
    }
  }, [])

  const tenantKnown = !!profile.tenantKey && profile.tenantKey !== 'unknown-tenant'
  const sameTenant = !!(savedTenant && tenantKnown && savedTenant === profile.tenantKey)
  const diffTenant = !!(savedTenant && tenantKnown && savedTenant !== profile.tenantKey)

  useEffect(() => {
    let cancelled = false
    if (!isFeishuEnv()) {
      setProfile({
        name: '演示用户',
        avatar: '',
        company: '本地演示组织',
        tenantKey: 'demo-tenant',
        userId: 'demo-user',
      })
      setLoading(false)
      return undefined
    }
    getFeishuUserProfile()
      .then((info) => enrichFeishuProfile(info))
      .then((info) => {
        if (cancelled || !info) return
        setProfile((p) => ({
          ...p,
          name: displayUserName(),
          avatar: info.avatar || p.avatar,
          company: resolveCompany(info.tenantKey, info.company || p.company),
          tenantKey: info.tenantKey || p.tenantKey,
          userId: info.userId || p.userId,
          baseUserId: info.baseUserId || p.baseUserId,
          uid: info.baseUserId || info.userId || p.uid || '',
          authorized: info.authorized,
          remoteVerified: info.remoteVerified,
          diag: info.diag || p.diag,
        }))
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const authorize = () => {
    if (busy) return
    setBusy(true)
    setNotice('正在校验飞书组织与安装状态…')
    setTimeout(() => {
      setBusy(false)
      const company = resolveCompany(profile.tenantKey, profile.company) || '当前飞书组织'
      const userName = displayUserName()
      const uid = profile.baseUserId || profile.userId || profile.uid || ''
      const auth = {
        loggedIn: true,
        plan: 'team',
        tenantKey: profile.tenantKey || 'unknown-tenant',
        tenantName: company,
        userName,
        avatar: profile.avatar || '',
        userId: profile.userId || '',
        baseUserId: profile.baseUserId || '',
        uid,
        loggedAt: Date.now(),
        demo: !isFeishuEnv(),
      }
      try {
        localStorage.setItem('paiban.auth.v1', JSON.stringify(auth))
        localStorage.setItem(
          'paiban.profile.v1',
          JSON.stringify({
            name: userName,
            avatar: profile.avatar || '',
            company,
            tenantKey: profile.tenantKey || '',
            userId: profile.userId || '',
            baseUserId: profile.baseUserId || '',
            uid,
          }),
        )
      } catch (e) {
        // ignore
      }
      onAuthed?.(auth)
    }, 480)
  }

  return (
    <div className="ag-mask">
      <div className="ag-card" role="dialog" aria-modal="true" aria-label={`登录${APP_NAME}`}>
        <div className="ag-brand">
          <span className="ag-logo">
            <Icon name="page" size={22} />
          </span>
          <div>
            <div className="ag-title">{APP_NAME}</div>
          </div>
          <span className="ag-plan">尊享版</span>
        </div>

        {step === 'authorize' && (
          <div className="ag-body">
            <div className="ag-step-title">登录授权</div>
            <div className="ag-org-card">
              <div className="ag-org-head">
                <span className="ag-avatar">
                  {profile.avatar ? <img src={profile.avatar} alt="" /> : <Icon name="user" size={18} />}
                </span>
                <div>
                  <div className="ag-org-name">
                    {loading
                      ? '正在读取当前飞书用户…'
                      : profile.company && profile.company !== '当前飞书组织'
                        ? profile.company
                        : tenantKnown
                          ? `飞书组织 · ${shortTenant(profile.tenantKey)}`
                          : '当前飞书组织'}
                  </div>
                </div>
                <span className={`ag-org-ok ${diffTenant ? 'ag-org-diff' : ''}`}>
                  <Icon name={diffTenant ? 'close' : 'check'} size={12} />
                  {diffTenant ? '不同租户' : sameTenant ? '同组织' : tenantKnown ? '首次授权' : '已登录'}
                </span>
              </div>
            </div>

            {profile.authorized === false && (
              <div className="ag-notice ag-denied">
                你没有「{APP_NAME}」的使用权限。当前企业：{profile.company || '未知企业'}，请联系管理员开通后重试。
              </div>
            )}
            {notice && <div className="ag-notice">{notice}</div>}

            <div className="ag-actions">
              <button
                type="button"
                className="btn btn-primary ag-auth-btn"
                onClick={authorize}
                disabled={busy || loading || profile.authorized === false}
              >
                {busy ? '登录中…' : loading ? '正在识别飞书用户…' : '授权并登录'}
              </button>
            </div>
            <div className="ag-foot">
              <span>首次打开需登录；企业/组织自动识别，授权后即可使用</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
