import React, { useEffect, useState } from 'react'
import Icon from './Icon'
import { DEFAULT_FEISHU_COMPANY, enrichFeishuProfile, getFeishuUserProfile, getTenantCompanyName, isFeishuEnv } from '../lib/feishu'
import { getOAuthRedirectUri, startFeishuOAuth } from '../lib/authApi'
import { APP_NAME } from '../lib/appInfo'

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
    const next = { name: '飞书用户', avatar: '', company: '', tenantKey: '', userId: '', diag: '' }
    try {
      const saved = JSON.parse(localStorage.getItem('paiban.profile.v1') || 'null')
      if (saved?.name) next.name = saved.name
      if (saved?.avatar) next.avatar = saved.avatar
      if (saved?.company) next.company = saved.company
      if (saved?.tenantKey) next.tenantKey = saved.tenantKey
    } catch (e) {
      // ignore
    }
    return next
  })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [oauthBusy, setOauthBusy] = useState(false)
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
          name: info.name || p.name,
          avatar: info.avatar || p.avatar,
          company: resolveCompany(info.tenantKey, info.company || p.company),
          tenantKey: info.tenantKey || p.tenantKey,
          userId: info.userId || p.userId,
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

  const authorize = (override) => {
    if (busy) return
    const src = override || profile
    setBusy(true)
    setNotice('正在校验飞书组织与安装状态…')
    setTimeout(() => {
      setBusy(false)
      const company = resolveCompany(src.tenantKey, src.company) || '当前飞书组织'
      const userName = src.name || '飞书用户'
      const auth = {
        loggedIn: true,
        plan: 'team',
        tenantKey: src.tenantKey || 'unknown-tenant',
        tenantName: company,
        userName,
        avatar: src.avatar || '',
        userId: src.userId || '',
        loggedAt: Date.now(),
        demo: !isFeishuEnv(),
      }
      try {
        localStorage.setItem('paiban.auth.v1', JSON.stringify(auth))
        localStorage.setItem(
          'paiban.profile.v1',
          JSON.stringify({
            name: userName,
            avatar: src.avatar || '',
            company,
            tenantKey: src.tenantKey || '',
          }),
        )
      } catch (e) {
        // ignore
      }
      onAuthed?.(auth)
    }, 480)
  }

  const loginWithFeishu = () => {
    if (busy || oauthBusy || loading) return
    setOauthBusy(true)
    setNotice(`正在打开飞书授权窗口…如未弹出请允许弹窗（回调地址：${getOAuthRedirectUri() || '未获取'}）`)
    startFeishuOAuth()
      .then((res) => {
        const next = {
          ...profile,
          name: res.name || profile.name,
          avatar: res.avatar || profile.avatar,
          company: res.company || profile.company,
          tenantKey: res.tenantKey || profile.tenantKey,
          userId: res.openId || profile.userId,
          authorized: res.authorized !== false,
          diag: '',
        }
        setProfile(next)
        setOauthBusy(false)
        setNotice('')
        authorize(next)
      })
      .catch((err) => {
        setOauthBusy(false)
        setNotice(`飞书授权失败：${err?.message || err}`)
      })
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
          <span className="ag-plan">团队版</span>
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
                  {!loading && profile.name && profile.name !== '飞书用户' && (
                    <div className="ag-org-meta">{profile.name}</div>
                  )}
                  {!loading && (!profile.name || profile.name === '飞书用户') && profile.diag && (
                    <div className="ag-org-meta" style={{ wordBreak: 'break-all' }}>{profile.diag}</div>
                  )}
                </div>
                <span className={`ag-org-ok ${diffTenant ? 'ag-org-diff' : ''}`}>
                  <Icon name={diffTenant ? 'close' : 'check'} size={12} />
                  {diffTenant ? '不同租户' : sameTenant ? '同组织' : tenantKnown ? '首次授权' : '已登录'}
                </span>
              </div>
            </div>

            {profile.authorized === false && (
              <div className="ag-notice ag-denied">
                你没有「{APP_NAME}」的使用权限。当前账号：{profile.name}（{profile.company || '未知企业'}），请联系管理员开通后重试。
              </div>
            )}
            {notice && <div className="ag-notice">{notice}</div>}

            <div className="ag-actions">
              {isFeishuEnv() ? (
                <>
                  <button
                    type="button"
                    className="btn btn-primary ag-auth-btn"
                    onClick={loginWithFeishu}
                    disabled={busy || oauthBusy || loading || profile.authorized === false}
                  >
                    {busy ? '登录中…' : oauthBusy ? '等待飞书授权…' : loading ? '正在识别飞书用户…' : '飞书授权登录'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-block"
                    style={{ marginTop: 8 }}
                    onClick={() => authorize()}
                    disabled={busy || oauthBusy || loading || profile.authorized === false}
                  >
                    暂不授权，直接登录
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary ag-auth-btn"
                  onClick={() => authorize()}
                  disabled={busy || loading || profile.authorized === false}
                >
                  {busy ? '登录中…' : loading ? '正在识别飞书用户…' : '授权并登录'}
                </button>
              )}
            </div>
            <div className="ag-foot">
              <span>首次打开需登录；飞书授权登录后会自动显示您的姓名与头像</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
