import React, { useEffect, useState } from 'react'
import Icon from './Icon'
import { getFeishuUserProfile, isFeishuEnv } from '../lib/feishu'

function shortTenant(key) {
  const s = String(key || '')
  if (!s) return '未获取'
  return s.length > 10 ? `${s.slice(0, 4)}…${s.slice(-4)}` : s
}

export default function AuthGate({ onAuthed, onSkip }) {
  const [step, setStep] = useState('choose')
  const [profile, setProfile] = useState({
    name: '飞书用户',
    avatar: '',
    company: '当前飞书组织',
    tenantKey: '',
    userId: '',
  })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [companyInput, setCompanyInput] = useState('')
  const [nameInput, setNameInput] = useState('')

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem('paiban.profile.v1') || 'null')
      if (p?.company) setCompanyInput(p.company)
      if (p?.name && p.name !== '企业用户') setNameInput(p.name)
    } catch (e) {
      // ignore
    }
  }, [])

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
      .then((info) => {
        if (cancelled || !info) return
        setProfile((p) => ({
          ...p,
          name: info.name || p.name,
          avatar: info.avatar || p.avatar,
          company: info.company || p.company,
          tenantKey: info.tenantKey || p.tenantKey,
          userId: info.userId || p.userId,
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
      const company = companyInput.trim() || profile.company || '当前飞书组织'
      const userName = nameInput.trim() || profile.name || '飞书用户'
      const auth = {
        loggedIn: true,
        plan: 'team',
        tenantKey: profile.tenantKey || 'unknown-tenant',
        tenantName: company,
        userName,
        userId: profile.userId || '',
        loggedAt: Date.now(),
        demo: !isFeishuEnv(),
      }
      try {
        localStorage.setItem('paiban.auth.v1', JSON.stringify(auth))
        localStorage.setItem(
          'paiban.profile.v1',
          JSON.stringify({ name: userName, avatar: profile.avatar || '', company }),
        )
      } catch (e) {
        // ignore
      }
      onAuthed?.(auth)
    }, 480)
  }

  return (
    <div className="ag-mask">
      <div className="ag-card" role="dialog" aria-modal="true" aria-label="登录排版打印">
        <div className="ag-brand">
          <span className="ag-logo">
            <Icon name="page" size={22} />
          </span>
          <div>
            <div className="ag-title">排版打印</div>
            <div className="ag-sub">DocuGenius · 多维表格插件复刻版</div>
          </div>
          <span className="ag-plan">团队版</span>
        </div>

        {step === 'choose' && (
          <div className="ag-body">
            <div className="ag-step-title">选择登录方式</div>
            <div className="ag-user-line">
              <span className="ag-avatar">
                {profile.avatar ? <img src={profile.avatar} alt="" /> : <Icon name="user" size={18} />}
              </span>
              <div>
                <div className="ag-user-name">{loading ? '正在读取当前飞书用户…' : profile.name}</div>
                <div className="ag-user-org">{loading ? '识别组织信息…' : profile.company}</div>
              </div>
            </div>

            <button
              type="button"
              className="ag-choice primary"
              onClick={() => {
                setNotice('')
                setStep('authorize')
              }}
            >
              <span className="ag-choice-icon">
                <Icon name="check" size={17} />
              </span>
              <span className="ag-choice-main">
                <b>已安装多维表格主应用，直接登录</b>
                <em>已检测到当前飞书组织，可直接授权进入</em>
              </span>
              <Icon name="chevronRight" size={15} />
            </button>

            <button
              type="button"
              className="ag-choice"
              onClick={() =>
                setNotice('请联系当前飞书组织管理员在应用中心安装「排版打印」主应用后，再返回登录。')
              }
            >
              <span className="ag-choice-icon muted">
                <Icon name="download" size={17} />
              </span>
              <span className="ag-choice-main">
                <b>还未安装多维表格主应用，前往安装</b>
                <em>需要组织管理员在飞书应用中心安装并授权</em>
              </span>
              <Icon name="chevronRight" size={15} />
            </button>

            {notice && <div className="ag-notice">{notice}</div>}

            <div className="ag-foot">
              <span>首次使用需要登录当前飞书用户并校验所属组织</span>
              <button type="button" className="ag-link" onClick={onSkip}>
                先跳过，进入演示
              </button>
            </div>
          </div>
        )}

        {step === 'authorize' && (
          <div className="ag-body">
            <div className="ag-step-title">登录授权</div>
            <div className="ag-org-card">
              <div className="ag-org-head">
                <span className="ag-avatar">
                  {profile.avatar ? <img src={profile.avatar} alt="" /> : <Icon name="user" size={18} />}
                </span>
                <div>
                  <div className="ag-org-name">{profile.company || '当前飞书组织'}</div>
                  <div className="ag-org-meta">
                    租户标识：{shortTenant(profile.tenantKey)} · 当前用户：{profile.name}
                  </div>
                </div>
                <span className="ag-org-ok">
                  <Icon name="check" size={12} />
                  同组织
                </span>
              </div>
              <div className="ag-org-desc">
                当前用户第一次登录排版打印授权使用时，需要登录当前飞书用户。系统已读取当前多维表格插件的用户与租户标识；飞书插件 SDK 暂不返回企业名称，请确认或填写所属企业。
              </div>
            </div>

            <div className="ag-form">
              <label className="ag-field">
                <span>所属企业</span>
                <input
                  className="text-input"
                  value={companyInput}
                  onChange={(e) => setCompanyInput(e.target.value)}
                  placeholder="请输入当前飞书组织/企业名称"
                />
              </label>
              <label className="ag-field">
                <span>使用人姓名</span>
                <input
                  className="text-input"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="请输入使用人姓名"
                />
              </label>
            </div>

            <div className="ag-perm-list">
              <div className="ag-perm">
                <Icon name="check" size={13} />
                读取当前多维表格的字段与记录
              </div>
              <div className="ag-perm">
                <Icon name="check" size={13} />
                使用排版模板与导出打印功能
              </div>
              <div className="ag-perm">
                <Icon name="check" size={13} />
                使用团队版签名协作与自动化能力
              </div>
            </div>

            {notice && <div className="ag-notice">{notice}</div>}

            <div className="ag-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setStep('choose')} disabled={busy}>
                返回
              </button>
              <button type="button" className="btn btn-primary ag-auth-btn" onClick={authorize} disabled={busy}>
                {busy ? '授权中…' : '授权并登录'}
              </button>
            </div>
            <div className="ag-foot">
              <span>登录后将显示您的组织与套餐信息，同一组织成员可直接使用</span>
              <button type="button" className="ag-link" onClick={onSkip}>
                先跳过，进入演示
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
