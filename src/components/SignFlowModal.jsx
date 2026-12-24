import React, { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import { recordLabel } from '../lib/utils'
import {
  createSignTask,
  fetchSignTask,
  getApiBase,
  sendWebhook,
  sendWebhookViaServer,
  setApiBase,
} from '../lib/signApi'

function signatureCount(task) {
  const sigs = task?.template?.signatures || {}
  let n = 0
  Object.values(sigs).forEach((m) => {
    n += Object.keys(m || {}).length
  })
  return n
}

function rid(rec) {
  return rec?.recordId || rec?.__recordId
}

const SCOPE_LABELS = {
  current: '当前行',
  selected: '已选记录',
  all: '全部记录',
}

export default function SignFlowModal({
  template,
  records,
  currentRecord,
  selectedIds,
  signers,
  onAddSigner,
  onUpdateSigner,
  onRemoveSigner,
  onEditSignerSignature,
  onBatchSign,
  onAddSignatureSlots,
  webhook,
  onChangeWebhook,
  onSyncSignTask,
  onArchiveSignedPdf,
  onClose,
  onToast,
}) {
  const [tab, setTab] = useState('people')
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState('')
  const [newFeishu, setNewFeishu] = useState('')
  const [slotIds, setSlotIds] = useState([])
  const [batchSignerId, setBatchSignerId] = useState('')
  const [batchScope, setBatchScope] = useState(selectedIds?.length > 1 ? 'selected' : 'current')
  const [notifySignerIds, setNotifySignerIds] = useState([])
  const [notifyScope, setNotifyScope] = useState(selectedIds?.length > 1 ? 'selected' : 'current')
  const [webhookDraft, setWebhookDraft] = useState(webhook || '')
  const [sending, setSending] = useState(false)
  const [apiDraft, setApiDraft] = useState(() => getApiBase())
  const [task, setTask] = useState(null)
  const [creatingTask, setCreatingTask] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [archiving, setArchiving] = useState(false)
  const [taskError, setTaskError] = useState('')
  const lastSigCountRef = useRef(0)

  const signatureElements = useMemo(
    () => (template?.elements || []).filter((el) => el.type === 'signature'),
    [template],
  )
  const slotLabels = useMemo(
    () => signatureElements.map((el) => el.label || '签名区'),
    [signatureElements],
  )

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    setWebhookDraft(webhook || '')
  }, [webhook])

  const scopeCount = (scope) => {
    if (template?.singlePage) return 1
    if (scope === 'all') return records.length
    if (scope === 'selected') {
      const chosen = records.filter((r) => selectedIds.includes(rid(r)))
      return chosen.length || 1
    }
    return 1
  }

  const scopeRecords = (scope) => {
    if (template?.singlePage) return [currentRecord || records[0] || {}]
    if (scope === 'all') return records
    if (scope === 'selected') {
      const chosen = records.filter((r) => selectedIds.includes(rid(r)))
      return chosen.length ? chosen : [currentRecord]
    }
    return [currentRecord]
  }

  const handleAddSigner = () => {
    const name = newName.trim()
    if (!name) {
      onToast?.('请填写签名人姓名')
      return
    }
    if (signers.some((s) => s.name === name)) {
      onToast?.(`签名人「${name}」已存在`)
      return
    }
    onAddSigner?.({
      name,
      role: newRole.trim() || slotLabels[0] || '',
      feishuId: newFeishu.trim(),
    })
    setNewName('')
    setNewFeishu('')
    setNewRole('')
  }

  const toggleSlot = (id) => {
    setSlotIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
  }

  const handleBatchSign = () => {
    if (!slotIds.length) {
      onToast?.('请先勾选要签名的签名区')
      return
    }
    const signer = signers.find((s) => s.id === batchSignerId)
    if (!signer) {
      onToast?.('请选择签名人')
      return
    }
    if (!signer.signature) {
      onToast?.(`签名人「${signer.name}」还没有保存签名，请先设置签名`)
      return
    }
    const pairs = slotIds.map((elId) => ({ elId, signerId: signer.id }))
    const res = onBatchSign?.(pairs, batchScope)
    if (res) {
      onToast?.(
        `已用「${signer.name}」的签名完成 ${res.records} 条记录、${res.signatures} 处签名`,
      )
    }
  }

  const handleAutoMatch = () => {
    const pairs = []
    signatureElements.forEach((el) => {
      const label = (el.label || '').trim()
      if (!label) return
      const match = signers.find(
        (s) =>
          s.signature &&
          (s.role === label || s.name === label || (s.role && (label.includes(s.role) || s.role.includes(label)))),
      )
      if (match) pairs.push({ elId: el.id, signerId: match.id })
    })
    if (!pairs.length) {
      onToast?.('没有匹配到签名人：请把签名人的「签名区 / 角色」设为与签名区名称一致')
      return
    }
    const res = onBatchSign?.(pairs, batchScope)
    if (res) {
      onToast?.(`已按签名区名称自动匹配并完成 ${res.records} 条记录、${res.signatures} 处签名`)
    }
  }

  const notifySigners = signers.filter((s) => notifySignerIds.includes(s.id))
  const effectiveNotifySigners = notifySigners.length ? notifySigners : signers

  const messageText = useMemo(() => {
    const recs = scopeRecords(notifyScope)
    const count = template?.singlePage ? 1 : recs.length
    const preview = template?.singlePage
      ? '整表汇总'
      : recs
          .slice(0, 4)
          .map((r, i) => recordLabel(r, i))
          .join('、')
    const names = effectiveNotifySigners.map((s) => s.name).filter(Boolean)
    const lines = [
      `【大族智排】请协助完成「${template?.name || '单据'}」签单`,
      `签名人：${names.length ? names.join('、') : '待指定'}`,
      `签单数量：${count} 条${template?.singlePage ? '（整表汇总）' : ''}${preview ? `（${preview}${recs.length > 4 ? ' 等' : ''}）` : ''}`,
    ]
    return lines.join('\n')
  }, [notifyScope, notifySignerIds, signers, template, records, currentRecord, selectedIds])

  const textForTask = (t) => {
    if (!t?.token) return messageText
    const code = t.token.slice(0, 6).toUpperCase()
    const links = t.signerLinks || []
    const linkLines =
      links.length > 1
        ? links.map((l) => `${l.name}：${l.url}`)
        : [`签名链接：${t.url}`]
    return [...messageText.split('\n'), `签名确认码：${code}`, ...linkLines, '请点击链接查看文件并手写签名，签完后文件会自动归档。'].join('\n')
  }

  const fullMessage = useMemo(
    () => (task ? textForTask(task) : `${messageText}\n请打开飞书多维表格中的「大族智排」→ 预览页右上角「签名协作」→ 批量签单，使用您已保存的签名完成签单。`),
    [task, messageText],
  )

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch (e) {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(ta)
        return ok
      } catch (err) {
        return false
      }
    }
  }

  const handleCopy = async () => {
    const ok = await copyText(fullMessage)
    onToast?.(ok ? '已复制签单通知消息，可粘贴到飞书发送' : '复制失败，请手动选择文本复制')
  }

  const buildPayload = () => ({
    template,
    records: scopeRecords(notifyScope),
    signers: effectiveNotifySigners,
    webhook: webhookDraft.trim(),
    source: 'paiban-print',
  })

  const createFreshTask = async () => {
    setCreatingTask(true)
    setTaskError('')
    try {
      const res = await createSignTask(buildPayload())
      const next = res.task || res
      setTask(next)
      lastSigCountRef.current = signatureCount(next)
      return next
    } catch (e) {
      setTaskError(e?.message || '创建签名链接失败')
      throw e
    } finally {
      setCreatingTask(false)
    }
  }

  const ensureTask = async () => {
    if (task?.token && !task.completed) return task
    return createFreshTask()
  }

  const handleCreateLink = async () => {
    if (!effectiveNotifySigners.length) {
      onToast?.('请先添加并选择签名人')
      return
    }
    try {
      const next = await createFreshTask()
      const ok = await copyText(next.url)
      onToast?.(ok ? '已生成 H5 签名链接并复制' : '已生成 H5 签名链接')
    } catch (e) {
      onToast?.(e?.message || '创建签名链接失败')
    }
  }

  const handleRefreshTask = async () => {
    if (!task?.token) return
    setRefreshing(true)
    setTaskError('')
    try {
      const res = await fetchSignTask(task.token)
      const next = res.task || res
      setTask(next)
      const count = signatureCount(next)
      if (count !== lastSigCountRef.current) {
        lastSigCountRef.current = count
        onSyncSignTask?.(next)
      }
      if (next.signedPdfReady && onSyncSignTask) onSyncSignTask(next)
      onToast?.(next.completed ? '全部签名已完成' : '已刷新签名状态')
    } catch (e) {
      setTaskError(e?.message || '刷新签名状态失败')
      onToast?.(e?.message || '刷新签名状态失败')
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    if (!task?.token || task.completed) return undefined
    const token = task.token
    const timer = setInterval(async () => {
      try {
        const res = await fetchSignTask(token)
        const next = res.task || res
        setTask((cur) => {
          if (!cur || cur.token !== token) return cur
          if (JSON.stringify(cur.signerStatus || {}) === JSON.stringify(next.signerStatus || {}) && cur.signedPdfReady === next.signedPdfReady) {
            return cur
          }
          const count = signatureCount(next)
          if (count !== lastSigCountRef.current) {
            lastSigCountRef.current = count
            onSyncSignTask?.(next)
          }
          if (next.completed) onToast?.('全部签名人已完成签名')
          return next
        })
      } catch (e) {
        // 轮询失败静默处理
      }
    }, 8000)
    return () => clearInterval(timer)
  }, [task?.token, task?.completed, onSyncSignTask, onToast])

  const handleSendFeishu = async () => {
    if (!effectiveNotifySigners.length) {
      onToast?.('请先添加并选择签名人')
      return
    }
    const atText = effectiveNotifySigners
      .filter((s) => s.feishuId)
      .map((s) => `<at user_id="${s.feishuId}">${s.name}</at>`)
      .join(' ')
    const hook = webhookDraft.trim()
    setSending(true)
    let currentTask = null
    let taskWarning = ''
    try {
      currentTask = await ensureTask()
    } catch (e) {
      taskWarning = e?.message || '未连接签名服务'
    }
    const text = currentTask ? textForTask(currentTask) : fullMessage
    const fullText = atText ? `${atText}\n${text}` : text
    if (!hook) {
      const ok = await copyText(fullText)
      try {
        window.open('https://www.feishu.cn/messenger/', '_blank', 'noopener')
      } catch (e) {
        // ignore
      }
      onToast?.(
        ok
          ? currentTask
            ? '已生成签名链接并复制消息，已打开飞书，请粘贴发送'
            : '未配置 Webhook，已复制消息并打开飞书，请粘贴发送给对应人员'
          : '未配置 Webhook，请配置飞书机器人 Webhook 或复制消息发送',
      )
      setSending(false)
      return
    }
    try {
      let payload
      if (currentTask?.token) {
        const signUrl = currentTask.signerLinks?.length === 1 ? currentTask.signerLinks[0].url : currentTask.url
        const code = currentTask.token.slice(0, 6).toUpperCase()
        const names = effectiveNotifySigners.map((s) => s.name).filter(Boolean).join('、')
        payload = {
          msg_type: 'interactive',
          card: {
            config: { wide_screen_mode: true },
            header: {
              template: 'blue',
              title: { tag: 'plain_text', content: `请确认并签名：${template?.name || '单据'}` },
            },
            elements: [
              {
                tag: 'div',
                text: {
                  tag: 'lark_md',
                  content: `**签名人：**${names || '待指定'}\n**签名确认码：**${code}\n请点击下方按钮查看文件并完成手写签名，签完后系统会自动生成已签 PDF 并归档。`,
                },
              },
              {
                tag: 'action',
                actions: [
                  {
                    tag: 'button',
                    text: { tag: 'plain_text', content: '查看并签名' },
                    type: 'primary',
                    url: signUrl,
                  },
                ],
              },
            ],
          },
        }
      } else {
        payload = { msg_type: 'text', content: { text: fullText } }
      }
      try {
        await sendWebhook(hook, payload)
      } catch (directErr) {
        try {
          await sendWebhookViaServer({
            webhook: hook,
            card: payload.card,
            text: payload.content?.text,
          })
        } catch (serverErr) {
          throw directErr
        }
      }
      onToast?.(
        taskWarning
          ? `已发送飞书通知（未生成签名链接：${taskWarning}）`
          : '已发送飞书签名通知卡片',
      )
    } catch (err) {
      const ok = await copyText(fullText)
      const reason = err?.message || '请检查 Webhook'
      onToast?.(
        ok
          ? `飞书消息发送失败（${reason}），已复制消息，请检查 Webhook 或粘贴到飞书发送`
          : `飞书消息发送失败（${reason}），请检查 Webhook 配置`,
      )
    } finally {
      setSending(false)
    }
  }

  const handleArchiveTask = async () => {
    if (!task?.token || !onArchiveSignedPdf) return
    setArchiving(true)
    try {
      await onArchiveSignedPdf(task)
      await handleRefreshTask()
    } catch (e) {
      onToast?.(e?.message || '写入已签 PDF 失败')
    } finally {
      setArchiving(false)
    }
  }

  const roleListId = 'sf-role-list'

  return (
    <div
      className="sf-mask"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="sf-modal" role="dialog" aria-modal="true">
        <div className="sf-head">
          <div className="sf-title">
            <Icon name="signature" size={17} />
            签名协作
            <span className="sf-title-sub">{template?.name || '当前模板'}</span>
          </div>
          <button className="icon-btn" title="关闭" onClick={onClose}>
            <Icon name="close" size={15} />
          </button>
        </div>

        <div className="sf-tabs">
          <button className={tab === 'people' ? 'active' : ''} onClick={() => setTab('people')}>
            <Icon name="signature" size={14} />
            签单人
            <span className="sf-tab-count">{signers.length}</span>
          </button>
          <button className={tab === 'batch' ? 'active' : ''} onClick={() => setTab('batch')}>
            <Icon name="copy" size={14} />
            批量签单
          </button>
          <button className={tab === 'notify' ? 'active' : ''} onClick={() => setTab('notify')}>
            <Icon name="send" size={14} />
            飞书通知
          </button>
        </div>

        <div className="sf-body">
          {tab === 'people' && (
            <div className="sf-pane">
              <div className="sf-tip">
                在这里维护所有签名人。每个人只需设置一次自己的签名（支持手写，也支持纸上拍照自动裁剪、增强对比度并转为纯白背景），保存后可一次为多条记录统一签单。
              </div>
              <div className="sf-add-form">
                <input
                  className="text-input"
                  value={newName}
                  placeholder="姓名，例如：张三"
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddSigner()
                  }}
                />
                <input
                  className="text-input"
                  list={roleListId}
                  value={newRole}
                  placeholder="对应签名区，例如：审核人"
                  onChange={(e) => setNewRole(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddSigner()
                  }}
                />
                <datalist id={roleListId}>
                  {slotLabels.map((label) => (
                    <option key={label} value={label} />
                  ))}
                </datalist>
                <input
                  className="text-input"
                  value={newFeishu}
                  placeholder="飞书 open_id（可选）"
                  onChange={(e) => setNewFeishu(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddSigner()
                  }}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={handleAddSigner}>
                  <Icon name="plus" size={14} />
                  添加签名人
                </button>
              </div>
              {!signers.length ? (
                <div className="sf-empty">
                  <Icon name="signature" size={28} />
                  <div>还没有签名人</div>
                  <div className="sf-empty-sub">添加签名人并设置其保存好的签名，之后可统一批量签单。</div>
                </div>
              ) : (
                <div className="sf-signers">
                  {signers.map((s) => (
                    <div className="sf-signer-card" key={s.id}>
                      <div className="sf-signer-sig">
                        {s.signature ? (
                          <img src={s.signature} alt={`${s.name} 的签名`} />
                        ) : (
                          <span>未保存签名</span>
                        )}
                      </div>
                      <div className="sf-signer-main">
                        <div className="sf-signer-top">
                          <span className="sf-signer-name">{s.name}</span>
                          <input
                            className="sf-role-input"
                            list={roleListId}
                            value={s.role || ''}
                            placeholder="对应签名区"
                            onChange={(e) => onUpdateSigner?.(s.id, { role: e.target.value })}
                          />
                        </div>
                        {s.feishuId && <div className="sf-signer-feishu">飞书 ID：{s.feishuId}</div>}
                        <div className="sf-signer-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => onEditSignerSignature?.(s)}
                          >
                            <Icon name="signature" size={13} />
                            {s.signature ? '更换签名' : '设置签名'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm sf-danger"
                            onClick={() => onRemoveSigner?.(s.id)}
                          >
                            <Icon name="trash" size={13} />
                            删除
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'batch' && (
            <div className="sf-pane">
              <div className="sf-tip">
                选择签名区、签名人和记录范围，一键把签名人的保存签名写入多条记录；同一签名人可一次签很多条。
              </div>
              {!signatureElements.length ? (
                <div className="sf-empty">
                  <Icon name="signature" size={28} />
                  <div>当前模板还没有签名区</div>
                  <div className="sf-empty-sub">
                    可以一键添加常用签名区，或回到编辑模式在「组件 / 模块」中添加。
                  </div>
                  <div className="sf-actions-row" style={{ justifyContent: 'center', marginTop: 6 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onAddSignatureSlots?.(['制单人', '审核人', '批准人'])}
                    >
                      <Icon name="plus" size={14} />
                      添加常用签名区
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => onAddSignatureSlots?.(['客户确认'])}
                    >
                      <Icon name="plus" size={14} />
                      添加客户确认签名区
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="sf-field">
                    <div className="sf-field-label">1. 选择签名区</div>
                    <div className="sf-slots">
                      {signatureElements.map((el) => {
                        const checked = slotIds.includes(el.id)
                        const count = Object.keys(template?.signatures?.[el.id] || {}).length
                        return (
                          <label key={el.id} className={`sf-slot ${checked ? 'checked' : ''}`}>
                            <input type="checkbox" checked={checked} onChange={() => toggleSlot(el.id)} />
                            <span className="sf-slot-name">{el.label || '签名区'}</span>
                            <span className="sf-slot-count">已签 {count}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>

                  <div className="sf-field">
                    <div className="sf-field-label">2. 选择签名人</div>
                    <div className="sf-signer-pick">
                      <select
                        className="select-input"
                        value={batchSignerId}
                        onChange={(e) => setBatchSignerId(e.target.value)}
                      >
                        <option value="">请选择签名人</option>
                        {signers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                            {s.role ? `（${s.role}）` : ''}
                            {s.signature ? '' : ' - 未保存签名'}
                          </option>
                        ))}
                      </select>
                      {(() => {
                        const s = signers.find((x) => x.id === batchSignerId)
                        return s ? (
                          <div className="sf-pick-preview">
                            {s.signature ? (
                              <img src={s.signature} alt={s.name} />
                            ) : (
                              <span>该签名人还未保存签名，请先在「签单人」中设置</span>
                            )}
                          </div>
                        ) : null
                      })()}
                    </div>
                  </div>

                  <div className="sf-field">
                    <div className="sf-field-label">3. 选择记录范围</div>
                    <div className="sf-scopes">
                      {['current', 'selected', 'all'].map((scope) => (
                        <label key={scope} className={`sf-scope ${batchScope === scope ? 'active' : ''}`}>
                          <input
                            type="radio"
                            name="sf-batch-scope"
                            checked={batchScope === scope}
                            onChange={() => setBatchScope(scope)}
                          />
                          {SCOPE_LABELS[scope]}
                          <span className="sf-scope-count">{scopeCount(scope)} 条</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="sf-actions-row">
                    <button type="button" className="btn btn-primary" onClick={handleBatchSign}>
                      <Icon name="check" size={15} />
                      批量签名（{slotIds.length} 处 × {scopeCount(batchScope)} 条）
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={handleAutoMatch}>
                      <Icon name="sparkle" size={14} />
                      按签名区名称自动匹配并批量签单
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'notify' && (
            <div className="sf-pane">
              <div className="sf-tip">
                指定签名人和记录范围，生成 H5 签名链接并发送到飞书；对方点击链接即可在手机或电脑上手写签名，签完后系统自动合成已签 PDF 并回收签名状态。
              </div>
              <div className="sf-field">
                <div className="sf-field-label">通知签名人</div>
                <div className="sf-notify-signers">
                  {signers.length ? (
                    signers.map((s) => {
                      const checked = notifySignerIds.length ? notifySignerIds.includes(s.id) : true
                      return (
                        <label key={s.id} className={`sf-notify-signer ${checked ? 'checked' : ''}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setNotifySignerIds((list) => {
                                const base = list.length ? list : signers.map((x) => x.id)
                                return base.includes(s.id)
                                  ? base.filter((x) => x !== s.id)
                                  : [...base, s.id]
                              })
                            }}
                          />
                          {s.name}
                          {s.feishuId ? <span className="sf-at">@{s.feishuId}</span> : null}
                        </label>
                      )
                    })
                  ) : (
                    <span className="sf-muted">还没有签名人，请先到「签单人」中添加。</span>
                  )}
                </div>
              </div>
              <div className="sf-field">
                <div className="sf-field-label">记录范围</div>
                <div className="sf-scopes">
                  {['current', 'selected', 'all'].map((scope) => (
                    <label key={scope} className={`sf-scope ${notifyScope === scope ? 'active' : ''}`}>
                      <input
                        type="radio"
                        name="sf-notify-scope"
                        checked={notifyScope === scope}
                        onChange={() => setNotifyScope(scope)}
                      />
                      {SCOPE_LABELS[scope]}
                      <span className="sf-scope-count">{scopeCount(scope)} 条</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="sf-field">
                <div className="sf-field-label">飞书签名服务地址</div>
                <input
                  className="text-input"
                  value={apiDraft}
                  placeholder="例如 http://localhost:8787 或 https://paiban-api.your-company.com"
                  onChange={(e) => setApiDraft(e.target.value)}
                  onBlur={() => setApiBase(apiDraft.trim())}
                />
                <div className="sf-field-hint">
                  用于生成 H5 签名链接、同步签名状态与已签 PDF。部署签名服务后填写此地址；本机验证时填 http://localhost:8787。
                </div>
              </div>
              <div className="sf-field">
                <div className="sf-field-label">H5 签名链接与状态</div>
                {task ? (
                  <div className="sf-task-box">
                    <div className="sf-task-url-row">
                      <input className="text-input" readOnly value={task.url} />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={async () => {
                          const ok = await copyText(task.url)
                          onToast?.(ok ? '已复制通用签名链接' : '复制失败')
                        }}
                      >
                        复制链接
                      </button>
                    </div>
                    <div className="sf-task-meta">
                      确认码：<strong>{task.token.slice(0, 6).toUpperCase()}</strong>
                      {' · '}
                      {task.completed ? '全部已签' : '等待签名'}
                      {task.signedPdfReady ? ' · 已签 PDF 已生成' : ''}
                    </div>
                    {task.signerLinks?.length > 1 && (
                      <div className="sf-task-links">
                        {task.signerLinks.map((l) => (
                          <div className="sf-task-link-row" key={l.signerId}>
                            <span>
                              {l.name}
                              {l.role ? `（${l.role}）` : ''}
                            </span>
                            <button
                              type="button"
                              className="text-btn"
                              onClick={async () => {
                                const ok = await copyText(l.url)
                                onToast?.(ok ? `已复制 ${l.name} 的专属签名链接` : '复制失败')
                              }}
                            >
                              复制专属链接
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="sf-task-signers">
                      {(task.signers || []).map((s) => (
                        <span
                          key={s.id}
                          className={`sf-task-status ${task.signerStatus?.[s.id] ? 'done' : ''}`}
                        >
                          {s.name} · {task.signerStatus?.[s.id] ? '已签' : '待签'}
                        </span>
                      ))}
                    </div>
                    <div className="sf-actions-row">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={handleRefreshTask}
                        disabled={refreshing}
                      >
                        <Icon name="refresh" size={13} />
                        {refreshing ? '刷新中…' : '刷新签名状态'}
                      </button>
                      {task.signedPdfReady && onArchiveSignedPdf && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={handleArchiveTask}
                          disabled={archiving}
                        >
                          <Icon name="page" size={13} />
                          {archiving ? '写入中…' : '写入已签 PDF 到附件'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="sf-link-empty">
                    <span>
                      点击「生成签名链接」创建 H5 签名页面，对方可手写签名并自动回写状态；也可直接发送飞书通知。
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleCreateLink}
                      disabled={creatingTask || !signers.length}
                    >
                      <Icon name="signature" size={13} />
                      {creatingTask ? '生成中…' : '生成签名链接'}
                    </button>
                  </div>
                )}
                {taskError && <div className="sf-field-hint sf-error-text">{taskError}</div>}
              </div>
              <div className="sf-field">
                <div className="sf-field-label">消息内容</div>
                <textarea className="sf-message" readOnly value={fullMessage} rows={6} />
              </div>
              <div className="sf-field">
                <div className="sf-field-label">飞书机器人 Webhook（可选）</div>
                <input
                  className="text-input"
                  value={webhookDraft}
                  placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/..."
                  onChange={(e) => setWebhookDraft(e.target.value)}
                  onBlur={() => onChangeWebhook?.(webhookDraft.trim())}
                />
                <div className="sf-field-hint">
                  填写后可直接发送带「查看并签名」按钮的飞书卡片消息；不填写时会复制带有签名链接的消息并打开飞书，由你粘贴发送。
                </div>
              </div>
              <div className="sf-actions-row">
                <button type="button" className="btn btn-ghost" onClick={handleCopy}>
                  <Icon name="copy" size={14} />
                  复制消息
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={creatingTask || !signers.length}
                  onClick={handleCreateLink}
                >
                  <Icon name="signature" size={14} />
                  {creatingTask ? '生成中…' : task ? '重新生成签名链接' : '生成签名链接'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={sending || !signers.length}
                  onClick={handleSendFeishu}
                >
                  <Icon name="send" size={14} />
                  {sending ? '发送中…' : webhookDraft.trim() ? '发送飞书消息' : '复制并打开飞书'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
