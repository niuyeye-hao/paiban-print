import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'
import SignaturePad from './SignaturePad'
import PrintRoot, { Sheet, getRenderPages } from './PrintSheet'
import { fetchSignTask, submitSignTaskSignature, uploadSignedPdf, fetchSignedPdfBlob } from '../lib/signApi'
import { downloadBlob, exportPagesToPdfBlob } from '../lib/pdf'
import { formatToday } from '../lib/utils'

function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function waitRender(ms = 320) {
  return new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, ms)))
  })
}

export default function SignPage({ token, signerParam }) {
  const [task, setTask] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedSignerId, setSelectedSignerId] = useState('')
  const [padOpen, setPadOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [zoom, setZoom] = useState(() => {
    try {
      const w = window.innerWidth || 900
      return w < 440 ? 0.42 : w < 520 ? 0.46 : w < 820 ? 0.68 : 0.9
    } catch (e) {
      return 0.8
    }
  })

  const applyTask = useCallback(
    (next) => {
      if (!next) return
      setTask(next)
      setSelectedSignerId((cur) => {
        if (cur && next.signers?.some((s) => s.id === cur)) return cur
        const fromUrl = next.signers?.find((s) => s.id === signerParam)
        if (fromUrl) return fromUrl.id
        const unsigned = next.signers?.filter((s) => !next.signerStatus?.[s.id])
        if (next.signers?.length === 1) return next.signers[0].id
        if (unsigned?.length === 1) return unsigned[0].id
        return ''
      })
    },
    [signerParam],
  )

  const loadTask = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchSignTask(token)
      applyTask(res.task || res)
    } catch (e) {
      setError(e?.message || '加载签名任务失败')
    } finally {
      setLoading(false)
    }
  }, [token, applyTask])

  useEffect(() => {
    loadTask()
  }, [loadTask])

  useEffect(() => {
    if (task?.template?.name) {
      document.title = `请签名 · ${task.template.name}`
    }
  }, [task])

  const pages = useMemo(() => {
    if (!task?.template) return []
    const records = task.records || []
    return getRenderPages(task.template, records, records, '')
  }, [task])

  const selectedSigner = useMemo(
    () => (task?.signers || []).find((s) => s.id === selectedSignerId) || null,
    [task, selectedSignerId],
  )
  const selectedSignedAt = selectedSigner ? task?.signerStatus?.[selectedSigner.id]?.signedAt : null
  const completed = !!task?.completed

  const finalizeSignedPdf = useCallback(
    async (nextTask) => {
      const t = nextTask || task
      if (!t?.completed || t?.signedPdfReady) return
      try {
        await waitRender(420)
        const blob = await exportPagesToPdfBlob({})
        const res = await uploadSignedPdf(t.token, blob)
        setTask((cur) => ({
          ...(cur || t),
          signedPdfReady: true,
          signedPdfAt: Date.now(),
          archived: !!res?.archived,
        }))
        setNotice(
          res?.archived
            ? '全部签名已完成，已签 PDF 已自动存档到多维表格附件字段'
            : '全部签名已完成，已生成已签 PDF，可下载或回到插件写入附件',
        )
      } catch (e) {
        setError(`已签 PDF 自动生成失败：${e?.message || e}，可稍后点击下载重试`)
      }
    },
    [task],
  )

  const handleConfirmSignature = async (dataUrl) => {
    if (!selectedSigner || submitting) return
    setSubmitting(true)
    setError('')
    try {
      const res = await submitSignTaskSignature(token, {
        signerId: selectedSigner.id,
        signatureDataUrl: dataUrl,
      })
      setPadOpen(false)
      const next = res.task || res
      applyTask(next)
      setNotice(`签名已提交（${selectedSigner.name} · ${formatToday()}）`)
      if (next?.completed) await finalizeSignedPdf(next)
    } catch (e) {
      setError(e?.message || '提交签名失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDownload = async () => {
    if (downloading) return
    setDownloading(true)
    setError('')
    try {
      let blob = null
      if (task?.signedPdfReady) {
        try {
          blob = await fetchSignedPdfBlob(token)
        } catch (e) {
          blob = null
        }
      }
      if (!blob) {
        await waitRender(200)
        blob = await exportPagesToPdfBlob({})
      }
      const name = `${(task?.template?.name || '已签文件').replace(/[\\/:*?"<>|]/g, '_')}-已签名.pdf`
      downloadBlob(blob, name)
    } catch (e) {
      setError(e?.message || '生成已签 PDF 失败')
    } finally {
      setDownloading(false)
    }
  }

  if (loading) {
    return (
      <div className="sign-page">
        <div className="sign-loading">正在加载签名文件…</div>
      </div>
    )
  }

  if (error && !task) {
    return (
      <div className="sign-page">
        <div className="sign-error-card">
          <Icon name="signature" size={30} />
          <div className="sign-error-title">无法打开签名文件</div>
          <div className="sign-error-desc">{error}</div>
          <button className="btn btn-primary" onClick={loadTask}>
            <Icon name="refresh" size={14} />
            重新加载
          </button>
        </div>
      </div>
    )
  }

  if (!task) return null

  return (
    <div className="sign-page">
      <header className="sign-head">
        <div className="sign-brand">
          <span className="sign-brand-mark">
            <Icon name="signature" size={16} />
          </span>
          <div>
            <div className="sign-brand-title">大族智排 · 文件电子签名</div>
            <div className="sign-brand-sub">
              {task.template?.name || '单据'}
              {task.records?.length > 1 ? ` · 共 ${task.records.length} 条记录` : ''}
              {completed ? ' · 全部签名已完成' : ''}
            </div>
          </div>
        </div>
        <div className="sign-head-actions">
          {completed && (
            <button className="btn btn-primary btn-sm" onClick={handleDownload} disabled={downloading}>
              <Icon name="download" size={14} />
              {downloading ? '生成中…' : '下载已签文档'}
            </button>
          )}
        </div>
      </header>

      {completed && (
        <div className="sign-banner sign-banner-ok">
          <Icon name="check" size={16} />
          <span>{notice || '全部签名人已完成签名，文档已生成，可下载或由多维表格归档。'}</span>
        </div>
      )}
      {notice && !completed && (
        <div className="sign-banner sign-banner-info">
          <Icon name="check" size={15} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="sign-banner sign-banner-error">
          <Icon name="close" size={15} />
          <span>{error}</span>
        </div>
      )}

      <div className="sign-layout">
        <main className="sign-preview">
          <div className="sign-preview-bar">
            <span>文件预览</span>
            <div className="sign-zoom">
              <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 100) / 100))}>
                −
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button className="icon-btn" onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.1) * 100) / 100))}>
                +
              </button>
            </div>
          </div>
          <div className="sign-paper-scroll">
            {pages.map((p, i) => (
              <div className="sign-paper-block" key={i}>
                <div className="sign-paper-label">
                  第 {i + 1} / {pages.length} 页
                </div>
                <div className="preview-paper sign-paper" style={{ zoom }}>
                  <Sheet
                    template={task.template}
                    record={p.record}
                    ctx={p.ctx}
                    sigKey={p.sigKey}
                    mode="preview"
                  />
                </div>
              </div>
            ))}
          </div>
        </main>

        <aside className="sign-side">
          <div className="sign-card">
            <div className="sign-card-title">签名进度</div>
            <div className="sign-signers">
              {(task.signers || []).map((s) => {
                const st = task.signerStatus?.[s.id]
                const active = s.id === selectedSignerId
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`sign-signer ${active ? 'active' : ''} ${st ? 'signed' : ''}`}
                    onClick={() => {
                      setSelectedSignerId(s.id)
                      setNotice('')
                    }}
                  >
                    <span className="sign-signer-avatar">{(s.name || '签').slice(0, 1)}</span>
                    <span className="sign-signer-main">
                      <span className="sign-signer-name">
                        {s.name}
                        {s.role ? <em> · {s.role}</em> : null}
                      </span>
                      <span className="sign-signer-status">
                        {st ? `已签名 · ${formatTime(st.signedAt)}` : '待签名'}
                      </span>
                    </span>
                    <span className={`sign-signer-badge ${st ? 'done' : ''}`}>
                      {st ? <Icon name="check" size={13} /> : '待签'}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="sign-card sign-action-card">
            {!selectedSigner ? (
              <>
                <div className="sign-card-title">请选择您的姓名</div>
                <div className="sign-card-desc">点击上方签名人卡片，确认身份后手写签名。</div>
              </>
            ) : selectedSignedAt ? (
              <>
                <div className="sign-card-title">
                  <Icon name="check" size={15} />
                  {selectedSigner.name} 已完成签名
                </div>
                <div className="sign-card-desc">签名时间：{formatTime(selectedSignedAt)}</div>
                <button className="btn btn-ghost btn-block" onClick={handleDownload} disabled={downloading}>
                  <Icon name="download" size={14} />
                  {downloading ? '生成中…' : '下载当前文档'}
                </button>
              </>
            ) : (
              <>
                <div className="sign-card-title">请 {selectedSigner.name} 手写签名</div>
                <div className="sign-card-desc">
                  签名将写入文件中的「{selectedSigner.role || '签名区'}」
                  {task.records?.length > 1 ? `，共 ${task.records.length} 条记录` : ''}，并留存签名时间。
                </div>
                <button
                  className="btn btn-primary btn-block sign-main-btn"
                  onClick={() => setPadOpen(true)}
                  disabled={submitting}
                >
                  <Icon name="signature" size={15} />
                  {submitting ? '提交中…' : '手写签名并确认'}
                </button>
              </>
            )}
            {!completed && (
              <div className="sign-card-hint">
                全部签名人签完后会自动合成已签 PDF；如已签完仍看不到下载按钮，请点击右上角刷新。
                <button type="button" className="text-btn" onClick={loadTask}>
                  刷新状态
                </button>
              </div>
            )}
          </div>

          <div className="sign-card sign-info-card">
            <div className="sign-info-row">
              <span>文件</span>
              <strong>{task.template?.name || '单据'}</strong>
            </div>
            <div className="sign-info-row">
              <span>签名人</span>
              <strong>{task.signers?.length || 0} 人</strong>
            </div>
            <div className="sign-info-row">
              <span>签名时间</span>
              <strong>{formatToday()}</strong>
            </div>
            <div className="sign-info-tip">本页面仅用于查看文件与手写签名，签名数据会回写到原多维表格记录。</div>
          </div>
        </aside>
      </div>

      <PrintRoot template={task.template} pages={pages} />

      {padOpen && selectedSigner && (
        <SignaturePad
          title={`${selectedSigner.name} · 手写签名`}
          onCancel={() => setPadOpen(false)}
          onConfirm={handleConfirmSignature}
        />
      )}
    </div>
  )
}
