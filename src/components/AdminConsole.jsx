import React, { useCallback, useEffect, useState } from 'react'
import Icon from './Icon'
import StatsCharts from './StatsCharts'
import { addTeamAdmin, fetchAdminList, fetchUsageStats, removeTeamAdmin } from '../lib/teamTemplatesApi'

export default function AdminConsole({ profile, tenantKey, onClose, onToast }) {
  const userId = profile?.uid || profile?.baseUserId || profile?.userId || ''
  const isSuperAdmin = !!profile?.isSuperAdmin
  const adminKey = (() => {
    try {
      return localStorage.getItem('paiban.team.adminKey.v1') || ''
    } catch (e) {
      return ''
    }
  })()
  const [stats, setStats] = useState(null)
  const [admins, setAdmins] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!tenantKey) {
      setError('未获取到当前租户信息')
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [statRes, adminRes] = await Promise.all([
        fetchUsageStats({ tenantKey, userId, adminKey }),
        isSuperAdmin ? fetchAdminList({ tenantKey, userId, adminKey }) : Promise.resolve({ admins: [] }),
      ])
      setStats(statRes.stats || null)
      setAdmins(adminRes.admins || [])
    } catch (e) {
      setError(e?.message || '管理员后台加载失败')
    } finally {
      setLoading(false)
    }
  }, [tenantKey, userId, adminKey, isSuperAdmin])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const handleAdd = async () => {
    const targetUserId = input.trim()
    if (!targetUserId) {
      onToast?.('请输入对方的用户ID')
      return
    }
    if (busy) return
    setBusy(true)
    try {
      await addTeamAdmin({ tenantKey, userId, adminKey, targetUserId })
      setInput('')
      onToast?.('已添加管理员，对方重新打开插件后生效')
      await load()
    } catch (e) {
      onToast?.(e?.message || '添加管理员失败')
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = async (targetUserId) => {
    if (!targetUserId || busy) return
    if (!window.confirm(`确认移除管理员 ${targetUserId}？`)) return
    setBusy(true)
    try {
      await removeTeamAdmin({ tenantKey, userId, adminKey, targetUserId })
      onToast?.('已移除管理员')
      await load()
    } catch (e) {
      onToast?.(e?.message || '移除管理员失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="user-mask admin-console-mask"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="admin-console-card" role="dialog" aria-modal="true">
        <div className="user-head">
          <div className="user-head-title">
            <Icon name="settings" size={16} />
            管理员后台
          </div>
          <button className="icon-btn" title="关闭" onClick={onClose}>
            <Icon name="close" size={15} />
          </button>
        </div>

        <div className="admin-console-body">
          {loading && <div className="tm-stats-loading">正在加载管理员后台…</div>}
          {!loading && error && <div className="tm-notice">{error}</div>}
          {!loading && !error && (
            <>
              <section className="admin-console-section">
                <div className="tm-stats-table-title">数据中控台</div>
                {stats ? (
                  <>
                    <div className="tm-stats-grid">
                      <div className="tm-stat-card">
                        <b>{stats.today?.activeUsers || 0}</b>
                        <span>今日使用人数</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.totalUsers || 0}</b>
                        <span>累计使用人数</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.today?.opens || 0}</b>
                        <span>今日打开次数</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.today?.prints || 0}</b>
                        <span>今日打印次数</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.today?.pdfs || 0}</b>
                        <span>今日导出次数</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.totalOpens || 0}</b>
                        <span>累计打开次数</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.approvedCount || 0}</b>
                        <span>已发布企业模板</span>
                      </div>
                      <div className="tm-stat-card">
                        <b>{stats.pendingCount || 0}</b>
                        <span>待审核模板</span>
                      </div>
                    </div>
                    <StatsCharts stats={stats} />
                    <div className="tm-stats-table-title">近 7 天使用明细</div>
                    <table className="tm-stats-table">
                      <thead>
                        <tr>
                          <th>日期</th>
                          <th>使用人数</th>
                          <th>打开</th>
                          <th>打印</th>
                          <th>导出</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(stats.week || []).map((d) => (
                          <tr key={d.date}>
                            <td>{d.date}</td>
                            <td>{d.activeUsers}</td>
                            <td>{d.opens}</td>
                            <td>{d.prints}</td>
                            <td>{d.pdfs}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                ) : (
                  <div className="tm-review-empty">暂无统计数据，更新后打开/打印/导出会自动累计。</div>
                )}
              </section>

              {isSuperAdmin ? (
                <section className="admin-console-section">
                  <div className="tm-stats-table-title">管理员管理</div>
                  <div className="admin-add-row">
                    <input
                      className="text-input"
                      type="text"
                      placeholder="输入对方的用户ID（个人中心可查看）"
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAdd()
                      }}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleAdd} disabled={busy}>
                      {busy ? '处理中…' : '添加管理员'}
                    </button>
                  </div>
                  <div className="admin-list">
                    {admins.length ? (
                      admins.map((a) => (
                        <div className="admin-item" key={a.userId}>
                          <div className="admin-item-main">
                            <span className="admin-item-id" title={a.userId}>
                              {a.userId}
                            </span>
                            <span className="admin-item-meta">
                              {a.isSuper
                                ? '高级管理员'
                                : a.userId === userId
                                  ? '我'
                                  : a.addedBy === '系统配置'
                                    ? '系统配置'
                                    : '由高级管理员添加'}
                            </span>
                          </div>
                          {!a.isSuper && a.userId !== userId && (
                            <button
                              type="button"
                              className="text-btn admin-remove-btn"
                              onClick={() => handleRemove(a.userId)}
                            >
                              移除
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="tm-review-empty">暂无其他管理员</div>
                    )}
                  </div>
                  <div className="tm-stats-note">
                    仅高级管理员可添加或移除管理员；对方在个人中心复制「我的ID」发给你，添加后重新打开插件生效。
                  </div>
                </section>
              ) : (
                <div className="tm-stats-note">仅高级管理员可以添加或移除管理员。</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
