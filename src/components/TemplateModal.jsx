import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import StatsCharts from './StatsCharts'
import { Sheet } from './PrintSheet'
import { SCENARIO_CATEGORIES } from '../lib/scenarioTemplates'
import { getTemplateDataset } from '../lib/exampleData'
import { applyBrandLogoToTemplate } from '../data/brand'
import { fetchTeamTemplates, publishTeamTemplate, removeTeamTemplate, reviewTeamTemplate, fetchUsageStats } from '../lib/teamTemplatesApi'
import { convertPdfFileToTemplate } from '../lib/pdfToTemplate'
import { APP_NAME, APP_VERSION } from '../lib/appInfo'

const PX_PER_MM = 96 / 25.4
const DEFAULT_TEAM_CATEGORY = '大族机床'

function userRoleLabel(profile) {
  if (profile?.isSuperAdmin) return '高级管理员'
  if (profile?.isAdmin) return '管理员'
  return '企业用户'
}

const TYPE_LABEL = {
  online: '在线排版',
  'auto-table': '自动表格',
  'office-word': 'Word 模板',
  'office-excel': 'Excel 模板',
  'office-ppt': 'PPT 模板',
}

const MODE_LABEL = {
  standard: '标准',
  continuous: '连续',
  label: '标签',
}

const CREATE_TYPES = [
  { key: 'online', title: '在线排版', desc: '可视化拖拽组件，所见即所得', icon: 'text', tone: 'blue' },
  { key: 'auto-table', title: '自动表格排版', desc: '按当前表字段自动生成表格排版', icon: 'table', tone: 'green' },
  { key: 'view', title: '视图模板', desc: '将视图中的多条记录合成一份清单', icon: 'module', tone: 'purple' },
  { key: 'import', title: '导入模板', desc: '导入已有排版模板 JSON 文件复用', icon: 'upload', tone: 'orange' },
  { key: 'pdf', title: 'PDF 转模板', desc: '上传 PDF 自动识别文字生成排版模板', icon: 'page', tone: 'red' },
]

function TemplateThumb({ template, record, records, sealImage }) {
  const pw = template.page.width * PX_PER_MM
  const ph = template.page.height * PX_PER_MM
  const scale = Math.min(190 / pw, 150 / ph)
  const w = pw * scale
  const h = ph * scale
  return (
    <div className="tm-thumb-frame" style={{ width: w, height: h }}>
      <div
        className="tm-thumb-inner"
        style={{ transform: `scale(${scale})`, transformOrigin: 'top left' }}
      >
        <Sheet
          template={template}
          record={record}
          ctx={{ allRecords: records, recordCount: records.length, index: 0, sealImage }}
          mode="print"
        />
      </div>
    </div>
  )
}

function TemplateCard({
  item,
  onUse,
  onSave,
  onToggleLock,
  sealImage,
  trashed,
  menuOpen,
  onToggleMenu,
  onDuplicate,
  onRename,
  onTrash,
  onRestore,
  onPurge,
  onExport,
  onPublishTeam,
  onDeleteTeam,
}) {
  const { template, record, records, isDraft, active } = item
  const typeKey = template.templateType || 'online'
  const modeKey = template.pageMode || 'standard'
  return (
    <div
      className={`tm-card ${active ? 'active' : ''} ${trashed ? 'is-trashed' : ''}`}
      onClick={trashed ? undefined : onUse}
    >
      <div className="tm-thumb">
        {active && <span className="tm-badge tm-badge-active">当前使用</span>}
        {!active && isDraft && <span className="tm-badge">草稿</span>}
        {template.locked && !active && !isDraft && <span className="tm-badge tm-badge-lock">已锁定</span>}
        <TemplateThumb template={template} record={record} records={records} sealImage={sealImage} />
      </div>
      {(trashed || item.source !== 'enterprise' || !!onDeleteTeam) && (
      <div className="tm-card-menu-wrap" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className={`tm-menu-btn ${menuOpen ? 'active' : ''}`}
            title="更多操作"
            onClick={onToggleMenu}
          >
            <Icon name="more" size={15} />
          </button>
          {menuOpen && (
            <div className="tm-menu">
              {trashed ? (
                <>
                  <button type="button" onClick={onRestore}>
                    <Icon name="refresh" size={13} />
                    恢复模板
                  </button>
                  <button type="button" className="danger" onClick={onPurge}>
                    <Icon name="trash" size={13} />
                    彻底删除
                  </button>
                </>
              ) : item.source === 'enterprise' ? (
                <button type="button" className="danger" onClick={onDeleteTeam}>
                  <Icon name="trash" size={13} />
                  删除企业模板
                </button>
              ) : (
                <>
                  <button type="button" onClick={onRename}>
                    <Icon name="edit" size={13} />
                    重命名
                  </button>
                  <button type="button" onClick={onDuplicate}>
                    <Icon name="copy" size={13} />
                    复制模板
                  </button>
                  <button type="button" onClick={onExport}>
                    <Icon name="download" size={13} />
                    导出模板 JSON
                  </button>
                  {onPublishTeam && (
                    <button type="button" onClick={onPublishTeam}>
                      <Icon name="send" size={13} />
                      发布到企业模板
                    </button>
                  )}
                  <div className="tm-menu-sep" />
                  <button type="button" className="danger" onClick={onTrash}>
                    <Icon name="trash" size={13} />
                    移入废纸篓
                  </button>
                </>
              )}
            </div>
          )}
      </div>
      )}
      <div className="tm-card-name" title={template.name}>
        {template.name}
      </div>
      <div className="tm-card-meta">
        <span className="tm-type-tag">{TYPE_LABEL[typeKey] || '在线排版'}</span>
        {modeKey !== 'standard' && (
          <span className="tm-mode-tag">{MODE_LABEL[modeKey] || ''}</span>
        )}
        {item.source === 'enterprise' && item.teamCategory && (
          <span className="tm-cat-tag">{item.teamCategory}</span>
        )}
      </div>
      <div className="tm-card-foot">
        {template.version && <span className="tm-card-cat">v{template.version}</span>}
        <div className="tm-card-actions" onClick={(e) => e.stopPropagation()}>
          {!trashed && onToggleLock && (
            <button
              type="button"
              className={`tm-lock-btn ${template.locked ? 'locked' : ''}`}
              title={template.locked ? '解锁编辑' : '锁定编辑'}
              onClick={onToggleLock}
            >
              <Icon name={template.locked ? 'lock' : 'unlock'} size={12} />
            </button>
          )}
          {!trashed && isDraft && onSave && (
            <button type="button" className="tm-save-btn" onClick={onSave}>
              保存
            </button>
          )}
          {!trashed && (
            <button type="button" className="tm-use-btn" onClick={onUse}>
              使用
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default function TemplateModal({
  onClose,
  templates,
  activeId,
  data,
  currentRecord,
  records,
  onSwitchTemplate,
  onSaveTemplate,
  onNewTemplate,
  onUseScenarioTemplate,
  onUseEnterpriseTemplate,
  onGenerateFromFields,
  onGenerateViewTemplate,
  onImportTemplate,
  onToast,
  logoKey,
  sealImage,
  onToggleLockTemplate,
  onRenameTemplate,
  onDuplicateTemplate,
  onTrashTemplate,
  onRestoreTemplate,
  onPurgeTemplate,
  onExportTemplate,
  onCreateTemplate,
  profile,
  onAdminChanged,
  guideStep = '',
}) {
  const [folder, setFolder] = useState('all')
  const [scenarioCat, setScenarioCat] = useState('all')
  const [query, setQuery] = useState('')
  const [openMenuId, setOpenMenuId] = useState('')
  const [wizardOpen, setWizardOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [teamRows, setTeamRows] = useState([])
  const [teamCategories, setTeamCategories] = useState([])
  const [pendingTeam, setPendingTeam] = useState([])
  const [enterpriseCat, setEnterpriseCat] = useState('all')
  const [teamStatus, setTeamStatus] = useState('idle')
  const [teamError, setTeamError] = useState('')
  const [publishTarget, setPublishTarget] = useState(null)
  const [publishCategory, setPublishCategory] = useState('')
  const [publishNewCategory, setPublishNewCategory] = useState('')
  const [publishBusy, setPublishBusy] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [adminInput, setAdminInput] = useState('')
  const [adminUnlocked, setAdminUnlocked] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [statsLoading, setStatsLoading] = useState(false)
  const [stats, setStats] = useState(null)
  const [statsError, setStatsError] = useState('')
  const [adminKey, setAdminKey] = useState(() => {
    try {
      return localStorage.getItem('paiban.team.adminKey.v1') || ''
    } catch (e) {
      return ''
    }
  })
  const [form, setForm] = useState({
    name: '未命名排版',
    templateType: 'online',
    pageMode: 'standard',
    orientation: 'portrait',
  })
  const importRef = useRef(null)
  const pendingImportRef = useRef(null)
  const pdfImportRef = useRef(null)
  const pendingPdfRef = useRef(null)
  const [pdfBusy, setPdfBusy] = useState(false)

  const tenantKey = useMemo(() => {
    if (profile?.tenantKey) return String(profile.tenantKey)
    try {
      const auth = JSON.parse(localStorage.getItem('paiban.auth.v1') || 'null')
      if (auth?.tenantKey) return String(auth.tenantKey)
      const saved = JSON.parse(localStorage.getItem('paiban.profile.v1') || 'null')
      if (saved?.tenantKey) return String(saved.tenantKey)
    } catch (e) {
      // ignore
    }
    return ''
  }, [profile])

  const myUserId = profile?.uid || profile?.baseUserId || profile?.userId || ''

  const loadTeamTemplates = useCallback(async (key = adminKey) => {
    // 企业模板全局共享：旧用户本地缓存可能残留空/失效的租户标识，不能再因租户缺失而跳过加载
    const safeTenant =
      tenantKey && tenantKey !== 'unknown-tenant' && tenantKey !== 'demo-tenant'
        ? tenantKey
        : '7615428792421223377'
    setTeamStatus('loading')
    setTeamError('')
    try {
      const res = await fetchTeamTemplates(safeTenant, key, myUserId)
      const mapRow = (row, pending = false) => {
        if (!row?.template || !Array.isArray(row.template.elements)) return null
        const template = applyBrandLogoToTemplate(row.template, logoKey)
        template.id = template.id || `team_${row.id}`
        template.name = row.name || template.name || '企业模板'
        template.builtin = false
        const ds = getTemplateDataset(template)
        const teamCategory =
          !row.category || row.category === '未分类' ? DEFAULT_TEAM_CATEGORY : row.category
        return {
          key: `team:${row.id}`,
          remoteId: row.id,
          template,
          source: 'enterprise',
          category: '企业模板',
          teamCategory,
          pending,
          record: ds.records[0] || {},
          records: ds.records,
          updatedAt: row.updatedAt || 0,
          updatedBy: row.updatedBy || '',
          ownerId: row.ownerId || '',
        }
      }
      const rows = (res.templates || []).map((row) => mapRow(row)).filter(Boolean)
      const pendingRows = (res.pending || []).map((row) => mapRow(row, true)).filter(Boolean)
      const cats = [
        ...new Set([
          DEFAULT_TEAM_CATEGORY,
          ...(res.categories || []),
          ...rows.map((r) => r.teamCategory),
          ...pendingRows.map((r) => r.teamCategory),
        ].filter((c) => c && c !== '未分类')),
      ]
      setTeamRows(rows)
      setPendingTeam(pendingRows)
      setTeamCategories(cats)
      setAdminUnlocked(!!res.admin)
      setTeamStatus('ready')
      return res
    } catch (e) {
      setTeamRows([])
      setPendingTeam([])
      setTeamStatus('error')
      setTeamError(e?.message || '企业模板服务暂不可用')
      return null
    }
  }, [tenantKey, logoKey, adminKey, myUserId])

  useEffect(() => {
    loadTeamTemplates(adminKey)
  }, [loadTeamTemplates, adminKey])

  const scenarioGroups = useMemo(
    () =>
      SCENARIO_CATEGORIES.map((c) => ({
        key: c.key,
        label: c.label,
        desc: c.desc || '',
        items: c.templates.map((sc) => {
          const template = applyBrandLogoToTemplate(sc, logoKey)
          const ds = getTemplateDataset(template)
          return {
            key: sc.id,
            template,
            source: 'scenario',
            category: c.label,
            record: ds.records[0] || {},
            records: ds.records,
          }
        }),
      })),
    [logoKey],
  )
  const scenarioItems = useMemo(
    () => scenarioGroups.flatMap((g) => g.items),
    [scenarioGroups],
  )

  const myItems = useMemo(
    () =>
      // 只有内置模板和明确点击过「保存模板」的模板才进入模板库
      (templates || [])
        .filter((t) => t.builtin || t.saved === true)
        .map((t) => {
          const ds = getTemplateDataset(t)
          return {
            key: t.id,
            template: t,
            source: 'mine',
            category: t.builtin ? '内置模板' : t.draft ? '草稿' : '我的模板',
            isDraft: !!t.draft,
            trashed: !!t.trashed,
            active: t.id === activeId,
            record: ds.records[0] || {},
            records: ds.records,
          }
        }),
    [templates, activeId],
  )

  // 新手指引切到对应步骤时，自动打开对应的模板库页面或创建排版弹窗
  useEffect(() => {
    if (!guideStep) return
    if (guideStep === 'create') {
      setFolder('all')
      setOpenMenuId('')
      setQuery('')
      setForm({
        name: '未命名排版',
        templateType: 'online',
        pageMode: 'standard',
        orientation: 'portrait',
      })
      setWizardOpen(true)
    } else if (guideStep === 'upload' || guideStep === 'use') {
      setWizardOpen(false)
      setFolder('all')
      setOpenMenuId('')
      setQuery('')
    }
  }, [guideStep])


  const activeTemplates = myItems.filter((x) => !x.trashed)
  const trashedItems = myItems.filter((x) => x.trashed)
  const enterpriseItems = useMemo(() => {
    if (teamStatus === 'ready') return teamRows
    return []
  }, [teamStatus, teamRows])

  const enterpriseCatOptions = useMemo(() => {
    const counts = new Map()
    teamCategories.forEach((c) => {
      if (!counts.has(c)) counts.set(c, 0)
    })
    enterpriseItems.forEach((item) => {
      const c = item.teamCategory || DEFAULT_TEAM_CATEGORY
      counts.set(c, (counts.get(c) || 0) + 1)
    })
    return [...counts.entries()].map(([label, count]) => ({ label, count }))
  }, [teamCategories, enterpriseItems])

  const publishCategories = useMemo(
    () =>
      [
        ...new Set(
          [
            DEFAULT_TEAM_CATEGORY,
            ...teamCategories,
            ...teamRows.map((r) => r.teamCategory),
            ...pendingTeam.map((r) => r.teamCategory),
          ].filter((c) => c && c !== '未分类'),
        ),
      ],
    [teamCategories, teamRows, pendingTeam],
  )

  const kw = query.trim().toLowerCase()
  const matchQuery = (item) =>
    !kw ||
    String(item.template.name || '').toLowerCase().includes(kw) ||
    String(item.template.desc || '').toLowerCase().includes(kw)

  const currentItems = useMemo(() => {
    let list = []
    if (folder === 'all') list = activeTemplates
    else if (folder === 'uncategorized') list = activeTemplates.filter((x) => !x.template.folder)
    else if (folder === 'scenario') list = scenarioItems
    else if (folder === 'enterprise') {
      list = enterpriseItems
      if (enterpriseCat !== 'all') {
        list = list.filter((x) => (x.teamCategory || DEFAULT_TEAM_CATEGORY) === enterpriseCat)
      }
    } else if (folder === 'trash') list = trashedItems
    return list.filter(matchQuery)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folder, activeTemplates, scenarioItems, enterpriseItems, trashedItems, query, enterpriseCat])

  const folders = [
    { key: 'all', label: '全部模板', icon: 'library', count: activeTemplates.length },
    { key: 'uncategorized', label: '未分类', icon: 'template', count: activeTemplates.filter((x) => !x.template.folder).length },
    { key: 'scenario', label: '场景模板', icon: 'module', count: scenarioItems.length },
    { key: 'enterprise', label: '企业模板', icon: 'template', count: enterpriseItems.length },
    { key: 'trash', label: '废纸篓', icon: 'trash', count: trashedItems.length },
  ]

  const folderLabel = folders.find((f) => f.key === folder)?.label || '全部模板'
  const isTrash = folder === 'trash'

  const handlePublishTeam = (tpl) => {
    if (!tenantKey) {
      notify('未获取到当前租户，无法发布到企业模板')
      return
    }
    if (tpl.locked) {
      notify('模板已锁定，请先解锁后再发布')
      return
    }
    setPublishTarget(tpl)
    setPublishCategory(publishCategories[0] || DEFAULT_TEAM_CATEGORY)
    setPublishNewCategory('')
  }

  const submitPublishTeam = async () => {
    if (!publishTarget || publishBusy) return
    const category = publishCategory === '__new__' ? publishNewCategory.trim() : publishCategory.trim()
    if (!category) {
      notify('请选择已有分类或填写新分类名称')
      return
    }
    setPublishBusy(true)
    try {
      const payload = JSON.parse(JSON.stringify(publishTarget))
      delete payload.trashed
      delete payload.draft
      const res = await publishTeamTemplate({
        tenantKey,
        template: payload,
        operator: profile?.isAdmin ? '管理员' : '企业用户',
        category,
        adminKey: adminUnlocked ? adminKey : '',
        userId: myUserId,
      })
      if (res?.status === 'approved') {
        notify(`已发布「${publishTarget.name}」到企业模板（分类：${category}）`)
      } else {
        notify(`已提交「${publishTarget.name}」审核，管理员通过后全员可见`)
      }
      setPublishTarget(null)
      if (enterpriseCat !== 'all' && enterpriseCat !== category) setEnterpriseCat('all')
      loadTeamTemplates(adminKey)
    } catch (e) {
      notify(e?.message || '提交企业模板失败')
    } finally {
      setPublishBusy(false)
    }
  }

  const submitAdmin = async () => {
    const key = adminInput.trim()
    if (!key) {
      notify('请输入管理员口令')
      return
    }
    try {
      const res = await fetchTeamTemplates(tenantKey, key, myUserId)
      if (!res.admin) {
        notify('管理员口令不正确')
        return
      }
      try {
        localStorage.setItem('paiban.team.adminKey.v1', key)
      } catch (e) {
        // ignore
      }
      setAdminKey(key)
      setAdminUnlocked(true)
      setAdminOpen(false)
      setAdminInput('')
      onAdminChanged?.()
      notify('已进入管理员审核模式')
    } catch (e) {
      notify(e?.message || '管理员口令验证失败')
    }
  }

  const exitAdmin = () => {
    try {
      localStorage.removeItem('paiban.team.adminKey.v1')
    } catch (e) {
      // ignore
    }
    setAdminKey('')
    setAdminUnlocked(false)
    setAdminOpen(false)
    setStatsOpen(false)
    setPendingTeam([])
    loadTeamTemplates('')
  }

  const loadUsageStats = async () => {
    setStatsLoading(true)
    setStatsError('')
    try {
      const res = await fetchUsageStats({ tenantKey, adminKey, userId: myUserId })
      setStats(res.stats || null)
    } catch (e) {
      setStatsError(e?.message || '数据中控台加载失败')
    } finally {
      setStatsLoading(false)
    }
  }

  const openStats = () => {
    setStatsOpen(true)
    setStats(null)
    loadUsageStats()
  }

  const handleReview = async (item, decision) => {
    if (!adminUnlocked) return
    let reason = ''
    if (decision === 'reject') {
      reason = window.prompt(`驳回「${item.template.name}」，可填写驳回原因（可留空）`, '') ?? null
      if (reason === null) return
    }
    try {
      await reviewTeamTemplate({
        tenantKey,
        id: item.remoteId,
        decision,
        reason,
        adminKey,
        userId: myUserId,
      })
      notify(decision === 'approve' ? `已通过「${item.template.name}」，全员可见` : `已驳回「${item.template.name}」`)
      loadTeamTemplates(adminKey)
    } catch (e) {
      notify(e?.message || '审核操作失败')
    }
  }

  const handleDeleteTeam = async (item) => {
    if (!tenantKey) return
    if (!window.confirm(`确认从企业模板删除「${item.template.name}」？删除后同企业成员将无法在企业模板中看到它。`)) return
    try {
      await removeTeamTemplate({
        tenantKey,
        id: item.remoteId || item.template.id,
        userId: myUserId,
        adminKey,
      })
      notify(`已删除企业模板「${item.template.name}」`)
      loadTeamTemplates()
    } catch (e) {
      notify(e?.message || '删除企业模板失败')
    }
  }

  const handleUse = (item) => {
    if (item.trashed) return
    try {
      if (item.source === 'scenario') onUseScenarioTemplate?.(item.template)
      else if (item.source === 'enterprise') onUseEnterpriseTemplate?.(item.template)
      else onSwitchTemplate?.(item.template.id)
      onClose?.()
    } catch (e) {
      notify(`使用模板失败：${e?.message || '请重试'}`)
    }
  }

  const notify = (msg) => {
    setNotice(msg)
    onToast?.(msg)
    setTimeout(() => setNotice(''), 2400)
  }

  const submitCreate = () => {
    const name = String(form.name || '').trim() || '未命名排版'
    if (form.templateType === 'import') {
      pendingImportRef.current = { name }
      importRef.current?.click()
      return
    }
    if (form.templateType === 'pdf') {
      pendingPdfRef.current = { name }
      pdfImportRef.current?.click()
      return
    }
    if (form.templateType === 'auto-table') {
      onGenerateFromFields?.()
      setWizardOpen(false)
      onClose?.()
      return
    }
    if (form.templateType === 'view') {
      onGenerateViewTemplate?.()
      setWizardOpen(false)
      onClose?.()
      return
    }
    if (onCreateTemplate) {
      onCreateTemplate({
        name,
        templateType: 'online',
        pageMode: form.pageMode,
        orientation: form.orientation,
      })
    } else {
      onNewTemplate?.()
    }
    setWizardOpen(false)
    onClose?.()
  }

  const handlePdfFile = async (file) => {
    if (pdfImportRef.current) pdfImportRef.current.value = ''
    if (!file) return
    setPdfBusy(true)
    notify('正在解析 PDF 并生成模板…')
    try {
      const name = pendingPdfRef.current?.name
      const tpl = await convertPdfFileToTemplate(file, { name })
      onImportTemplate?.(tpl)
      setWizardOpen(false)
      onClose?.()
    } catch (e) {
      notify(e?.message || 'PDF 转换失败')
    } finally {
      setPdfBusy(false)
    }
  }

  const handleImportFile = (file) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''))
        const tpl = parsed?.template && Array.isArray(parsed.template.elements) ? parsed.template : parsed
        if (!tpl || !Array.isArray(tpl.elements) || !tpl.page) {
          notify('模板 JSON 格式不正确，需包含 page 和 elements')
          return
        }
        const pendingName = pendingImportRef.current?.name
        pendingImportRef.current = null
        const nextTpl = { ...tpl }
        if (pendingName && pendingName !== '未命名排版') nextTpl.name = pendingName
        if (!nextTpl.name) nextTpl.name = '导入的排版'
        onImportTemplate?.(nextTpl)
        setFolder('all')
        setQuery('')
        setOpenMenuId('')
        setWizardOpen(false)
        notify(`已导入模板「${nextTpl.name}」，可在「全部模板」中使用`)
      } catch (e) {
        notify('模板 JSON 解析失败，请检查文件')
      }
    }
    reader.readAsText(file)
    if (importRef.current) importRef.current.value = ''
  }

  const renderCard = (item) => {
    const tpl = item.template
    const isMine = item.source === 'mine'
    const menuOpen = openMenuId === item.key
    return (
      <TemplateCard
        key={item.key}
        item={item}
        trashed={item.trashed}
        menuOpen={menuOpen}
        onToggleMenu={() => setOpenMenuId(menuOpen ? '' : item.key)}
        onUse={() => {
          setOpenMenuId('')
          handleUse(item)
        }}
        onSave={() => onSaveTemplate?.(tpl.id)}
        onToggleLock={isMine ? () => onToggleLockTemplate?.(tpl.id) : null}
        onDuplicate={() => {
          setOpenMenuId('')
          onDuplicateTemplate?.(tpl.id)
        }}
        onRename={() => {
          setOpenMenuId('')
          const next = window.prompt('重命名模板', tpl.name || '')
          if (next && next.trim() && next.trim() !== tpl.name) {
            onRenameTemplate?.(tpl.id, next.trim())
          }
        }}
        onTrash={() => {
          setOpenMenuId('')
          onTrashTemplate?.(tpl.id)
        }}
        onRestore={() => {
          setOpenMenuId('')
          onRestoreTemplate?.(tpl.id)
        }}
        onPurge={() => {
          setOpenMenuId('')
          onPurgeTemplate?.(tpl.id)
        }}
        onExport={() => {
          setOpenMenuId('')
          onExportTemplate?.(tpl.id)
        }}
        onPublishTeam={
          isMine && !item.trashed
            ? () => {
                setOpenMenuId('')
                handlePublishTeam(tpl)
              }
            : null
        }
        onDeleteTeam={
          item.source === 'enterprise' &&
          (profile?.isSuperAdmin || (myUserId && item.ownerId && item.ownerId === myUserId))
            ? () => {
                setOpenMenuId('')
                handleDeleteTeam(item)
              }
            : null
        }
        sealImage={sealImage}
      />
    )
  }

  const emptyNode = (
    <div className="tm-empty">
      <Icon name="template" size={24} />
      <div className="tm-empty-title">{isTrash ? '废纸篓是空的' : '暂无匹配的模板'}</div>
      <div className="tm-empty-desc">
        {isTrash ? '删除的模板会先进入废纸篓，可随时恢复' : '换个关键词，或点击左上角「创建排版」新建一个模板'}
      </div>
    </div>
  )

  const enterpriseEmptyNode = (
    <div className="tm-empty">
      <Icon name="template" size={24} />
      <div className="tm-empty-title">企业模板还是空的</div>
      <div className="tm-empty-desc">
        在任意模板卡片右上角「更多」→「发布到企业模板」，同企业成员即可共享使用
      </div>
    </div>
  )

  const renderCards = (items) => {
    if (!items.length) {
      if (folder === 'enterprise' && teamStatus === 'ready' && !kw) return enterpriseEmptyNode
      return emptyNode
    }
    return <div className="tm-grid" data-tour="tm-grid">{items.map(renderCard)}</div>
  }

  const renderScenarioGroups = () => {
    const groups = scenarioGroups
      .filter((g) => scenarioCat === 'all' || g.key === scenarioCat)
      .map((g) => ({ ...g, items: g.items.filter(matchQuery) }))
      .filter((g) => g.items.length)
    if (!groups.length) return emptyNode
    return groups.map((g) => (
      <section className="tm-group" key={g.key}>
        <div className="tm-group-head">
          <div className="tm-group-title">
            {g.label}
            <em>{g.items.length}</em>
          </div>
          {g.desc && <div className="tm-group-desc">{g.desc}</div>}
        </div>
        <div className="tm-grid">{g.items.map(renderCard)}</div>
      </section>
    ))
  }

  const renderScenarioTabs = () => (
    <div className="tm-cat-tabs">
      <button
        type="button"
        className={`tm-cat-tab ${scenarioCat === 'all' ? 'active' : ''}`}
        onClick={() => setScenarioCat('all')}
      >
        全部<em>{scenarioItems.length}</em>
      </button>
      {scenarioGroups.map((g) => (
        <button
          key={g.key}
          type="button"
          className={`tm-cat-tab ${scenarioCat === g.key ? 'active' : ''}`}
          onClick={() => setScenarioCat(g.key)}
        >
          {g.label}
          <em>{g.items.length}</em>
        </button>
      ))}
    </div>
  )

  const renderEnterpriseTabs = () => (
    <div className="tm-cat-tabs">
      <button
        type="button"
        className={`tm-cat-tab ${enterpriseCat === 'all' ? 'active' : ''}`}
        onClick={() => setEnterpriseCat('all')}
      >
        全部<em>{enterpriseItems.length}</em>
      </button>
      {enterpriseCatOptions.map((c) => (
        <button
          key={c.label}
          type="button"
          className={`tm-cat-tab ${enterpriseCat === c.label ? 'active' : ''}`}
          onClick={() => setEnterpriseCat(c.label)}
        >
          {c.label}
          <em>{c.count}</em>
        </button>
      ))}
    </div>
  )

  const renderReviewSection = () => {
    const isAdminViewer = !!(profile?.isAdmin || profile?.isSuperAdmin)
    if (!adminUnlocked || !isAdminViewer) return null
    return (
      <section className={`tm-review ${pendingTeam.length ? '' : 'is-empty'}`}>
        <div className="tm-review-line">
          <span className="tm-review-title">
            待审核模板<em>{pendingTeam.length}</em>
          </span>
          <span className="tm-review-sub">审核通过后，企业成员即可在企业模板中查看和使用</span>
          {!pendingTeam.length && <span className="tm-review-none">暂无待审核模板</span>}
        </div>
        {pendingTeam.length ? (
          <div className="tm-review-list">
            {pendingTeam.map((item) => (
              <div className="tm-review-card" key={item.key}>
                <div className="tm-review-thumb">
                  <TemplateThumb
                    template={item.template}
                    record={item.record}
                    records={item.records}
                    sealImage={sealImage}
                  />
                </div>
                <div className="tm-review-main">
                  <div className="tm-review-name" title={item.template.name}>
                    {item.template.name}
                  </div>
                  <div className="tm-review-meta">
                    分类：{item.teamCategory || DEFAULT_TEAM_CATEGORY} · 提交人：{item.updatedBy || '企业用户'}
                  </div>
                  <div className="tm-review-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleReview(item, 'approve')}
                    >
                      通过
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => handleReview(item, 'reject')}
                    >
                      驳回
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    )
  }

  return (
    <div
      className="tm-mask"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="tm-modal tm-modal-ref" role="dialog" aria-modal="true">
        <aside className="tm-side">
          <div className="tm-side-head">
            <span className="tm-side-logo">
              <Icon name="page" size={16} />
            </span>
            <div>
              <div className="tm-side-title">{APP_NAME}</div>
              <div className="tm-side-sub">{APP_VERSION}</div>
            </div>
          </div>
          <button
            type="button"
            className="tm-create-btn"
            onClick={() => {
              setNotice('')
              setForm({
                name: '未命名排版',
                templateType: 'online',
                pageMode: 'standard',
                orientation: 'portrait',
              })
              setWizardOpen(true)
            }}
          >
            <Icon name="plus" size={14} />
            创建排版
          </button>
          <div className="tm-side-section">模板</div>
          <nav className="tm-folders">
            {folders.map((f) => (
              <button
                key={f.key}
                type="button"
                className={`tm-folder ${folder === f.key ? 'active' : ''}`}
                onClick={() => {
                  setFolder(f.key)
                  setOpenMenuId('')
                }}
              >
                <Icon name={f.icon} size={14} />
                <span>{f.label}</span>
                {f.count > 0 && <em>{f.count}</em>}
              </button>
            ))}
          </nav>
          <div className="tm-side-foot">
            <span className="tm-side-avatar">
              <Icon name="user" size={14} />
            </span>
            <div>
              <div className="tm-side-user">{userRoleLabel(profile)}</div>
              <div className="tm-side-plan">尊享版 · 已授权</div>
            </div>
          </div>
        </aside>

        <main className="tm-main">
          <header className="tm-head">
            <div className="tm-title">
              {folderLabel}
              <span className="tm-team-badge">尊享版</span>
            </div>
            <div className="tm-head-actions">
              <div className="tm-search tm-search-inline">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索模板名称"
                />
                {query && (
                  <button type="button" className="tm-search-clear" onClick={() => setQuery('')}>
                    <Icon name="close" size={12} />
                  </button>
                )}
              </div>
              <button className="icon-btn tm-close" onClick={onClose} title="关闭">
                <Icon name="close" size={16} />
              </button>
            </div>
          </header>

          <div className="tm-body tm-body-ref">
            {notice && <div className="tm-notice">{notice}</div>}
            {isTrash && trashedItems.length > 0 && (
              <div className="tm-trash-hint">
                废纸篓中的模板不会出现在业务侧，可点击卡片右上角「恢复模板」还原。
              </div>
            )}
            {folder === 'enterprise' && (
              <div className="tm-team-toolbar">
                <div className="tm-team-toolbar-info">
                  <span className="tm-team-badge tm-team-badge-soft">尊享版共享</span>
                  <span>模板提交后需管理员审核，通过后全员可见</span>
                </div>
                {adminUnlocked ? (
                  <div className="tm-admin-actions">
                    <span className="tm-admin-tag">管理员已解锁</span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={openStats}>
                      数据中控台
                    </button>
                    {!profile?.isAdmin && (
                      <button type="button" className="text-btn" onClick={exitAdmin}>
                        退出管理
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setAdminInput('')
                      setAdminOpen(true)
                    }}
                  >
                    管理员审核
                  </button>
                )}
              </div>
            )}
            {folder === 'enterprise' && teamStatus === 'loading' && (
              <div className="tm-trash-hint">正在加载企业模板…</div>
            )}
            {folder === 'enterprise' && teamStatus === 'error' && (
              <div className="tm-trash-hint">
                云端企业模板暂不可用（{teamError}），请检查网络后重试。
                <button
                  type="button"
                  className="text-btn"
                  style={{ marginLeft: 8 }}
                  onClick={() => loadTeamTemplates(adminKey)}
                >
                  重新加载
                </button>
              </div>
            )}
            {folder === 'enterprise' && teamStatus === 'ready' && enterpriseCatOptions.length > 0 && renderEnterpriseTabs()}
            {folder === 'enterprise' && renderReviewSection()}
            {folder === 'scenario' && renderScenarioTabs()}
            {folder === 'scenario' ? (
              renderScenarioGroups()
            ) : folder === 'enterprise' && teamStatus === 'loading' ? null : (
              renderCards(currentItems)
            )}
          </div>
        </main>
      </div>

      {wizardOpen && (
        <div
          className="tm-wizard-mask"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setWizardOpen(false)
          }}
        >
          <div className="tm-wizard" role="dialog" aria-modal="true">
            <header className="tm-wizard-head">
              <div>
                <div className="tm-wizard-title">创建排版</div>
                <div className="tm-wizard-desc">选择模板类型与输出页面模式</div>
              </div>
              <button className="icon-btn" onClick={() => setWizardOpen(false)} title="关闭">
                <Icon name="close" size={16} />
              </button>
            </header>

            <div className="tm-wizard-guide">
              创建完成后：先在主界面点「保存模板」，再回到模板库点击模板卡片右上角「···」→「发布到企业模板」上传共享；管理员审核通过后，同企业成员即可在「企业模板」中使用，最后点「下载 PDF」导出。
            </div>

            <div className="tm-wizard-field">
              <label>模板名称</label>
              <input
                className="text-input"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="请输入模板名称"
              />
            </div>

            <div className="tm-wizard-field">
              <label>模板类型</label>
              <div className="tm-type-grid" data-tour="wizard-types">
                {CREATE_TYPES.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className={`tm-type-card ${form.templateType === c.key ? 'active' : ''}`}
                    onClick={() => setForm((f) => ({ ...f, templateType: c.key }))}
                  >
                    <span className={`tm-type-icon tone-${c.tone}`}>
                      <Icon name={c.icon} size={17} />
                    </span>
                    <span>
                      <b>{c.title}</b>
                      <em>{c.desc}</em>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {form.templateType === 'pdf' && (
              <div className="tm-wizard-field">
                <label>PDF 转换说明</label>
                <div className="tm-wizard-tip">
                  选择 PDF 文件后会解析第 1 页的文字与位置，自动生成可编辑的排版模板；扫描件（纯图片）暂不支持。
                </div>
              </div>
            )}

            {form.templateType === 'online' && (
              <>
                <div className="tm-wizard-field">
                  <label>页面模式</label>
                  <div className="seg">
                    {[
                      ['standard', '标准', '每条记录独立一页'],
                      ['continuous', '连续', '多条记录连续排列'],
                      ['label', '标签', '每页排列多个标签'],
                    ].map(([val, label, tip]) => (
                      <button
                        key={val}
                        type="button"
                        className={`seg-btn ${form.pageMode === val ? 'active' : ''}`}
                        title={tip}
                        onClick={() => setForm((f) => ({ ...f, pageMode: val }))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="tm-wizard-field">
                  <label>纸张方向</label>
                  <div className="seg">
                    <button
                      type="button"
                      className={`seg-btn ${form.orientation === 'portrait' ? 'active' : ''}`}
                      onClick={() => setForm((f) => ({ ...f, orientation: 'portrait' }))}
                    >
                      纵向
                    </button>
                    <button
                      type="button"
                      className={`seg-btn ${form.orientation === 'landscape' ? 'active' : ''}`}
                      onClick={() => setForm((f) => ({ ...f, orientation: 'landscape' }))}
                    >
                      横向
                    </button>
                  </div>
                </div>
              </>
            )}

            <div className="tm-wizard-foot">
              <button type="button" className="btn btn-ghost" onClick={() => setWizardOpen(false)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={submitCreate}>
                {form.templateType === 'import' ? '选择 JSON 文件' : '创建'}
              </button>
            </div>
          </div>
        </div>
      )}

      {publishTarget && (
        <div
          className="tm-wizard-mask"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !publishBusy) setPublishTarget(null)
          }}
        >
          <div className="tm-wizard tm-publish-modal" role="dialog" aria-modal="true">
            <header className="tm-wizard-head">
              <div>
                <div className="tm-wizard-title">发布到企业模板</div>
                <div className="tm-wizard-desc">选择已有分类或新建分类，提交后等待管理员审核</div>
              </div>
              <button
                className="icon-btn"
                onClick={() => !publishBusy && setPublishTarget(null)}
                title="关闭"
              >
                <Icon name="close" size={16} />
              </button>
            </header>

            <div className="tm-wizard-field">
              <label>模板名称</label>
              <div className="tm-publish-name">{publishTarget.name}</div>
            </div>

            <div className="tm-wizard-field">
              <label>模板分类</label>
              <select
                className="text-input tm-category-select"
                value={publishCategory}
                onChange={(e) => setPublishCategory(e.target.value)}
              >
                {publishCategories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__new__">＋ 新建分类</option>
              </select>
              {publishCategory === '__new__' && (
                <input
                  className="text-input tm-new-category-input"
                  type="text"
                  maxLength={30}
                  placeholder="输入新分类名称，例如：设备管理"
                  value={publishNewCategory}
                  onChange={(e) => setPublishNewCategory(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitPublishTeam()
                  }}
                />
              )}
            </div>

            <div className="tm-wizard-tip">
              提交后进入待审核列表，管理员审核通过后企业全员可见；审核前不会展示在企业模板中。
            </div>

            <div className="tm-wizard-foot">
              <button
                type="button"
                className="btn btn-ghost"
                disabled={publishBusy}
                onClick={() => setPublishTarget(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={publishBusy}
                onClick={submitPublishTeam}
              >
                {publishBusy ? '提交中…' : '提交审核'}
              </button>
            </div>
          </div>
        </div>
      )}

      {adminOpen && (
        <div
          className="tm-wizard-mask"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setAdminOpen(false)
          }}
        >
          <div className="tm-wizard tm-admin-modal" role="dialog" aria-modal="true">
            <header className="tm-wizard-head">
              <div>
                <div className="tm-wizard-title">管理员审核</div>
                <div className="tm-wizard-desc">输入管理员口令后可查看并审核待审核的企业模板</div>
              </div>
              <button className="icon-btn" onClick={() => setAdminOpen(false)} title="关闭">
                <Icon name="close" size={16} />
              </button>
            </header>
            <div className="tm-wizard-field">
              <label>管理员口令</label>
              <input
                className="text-input"
                type="password"
                placeholder="请输入管理员口令"
                value={adminInput}
                onChange={(e) => setAdminInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitAdmin()
                }}
              />
              <div className="tm-wizard-tip">
                默认口令为 dazu-admin；建议在云函数环境变量 TEAM_TEMPLATE_ADMIN_KEY 修改后重新部署。
              </div>
            </div>
            <div className="tm-wizard-foot">
              <button type="button" className="btn btn-ghost" onClick={() => setAdminOpen(false)}>
                取消
              </button>
              <button type="button" className="btn btn-primary" onClick={submitAdmin}>
                进入审核
              </button>
            </div>
          </div>
        </div>
      )}

      {statsOpen && (
        <div
          className="tm-wizard-mask"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setStatsOpen(false)
          }}
        >
          <div className="tm-wizard tm-stats-modal" role="dialog" aria-modal="true">
            <header className="tm-wizard-head">
              <div>
                <div className="tm-wizard-title">数据中控台</div>
                <div className="tm-wizard-desc">插件使用人数、打开与打印/导出频率统计</div>
              </div>
              <button className="icon-btn" onClick={() => setStatsOpen(false)} title="关闭">
                <Icon name="close" size={16} />
              </button>
            </header>

            {statsLoading && <div className="tm-stats-loading">正在加载统计数据…</div>}
            {!statsLoading && statsError && <div className="tm-notice">{statsError}</div>}
            {!statsLoading && stats && (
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
                <div className="tm-stats-table-title">近 7 天使用频率</div>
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
                <div className="tm-stats-note">
                  统计来自飞书多维表格插件内的打开、打印与导出行为，按用户标识去重，不记录姓名。
                </div>
              </>
            )}

            <div className="tm-wizard-foot">
              <button type="button" className="btn btn-ghost" onClick={loadUsageStats} disabled={statsLoading}>
                刷新
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setStatsOpen(false)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => handleImportFile(e.target.files?.[0])}
      />
      <input
        ref={pdfImportRef}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        onChange={(e) => handlePdfFile(e.target.files?.[0])}
      />
      {pdfBusy && <div className="tm-pdf-busy">正在解析 PDF，请稍候…</div>}
    </div>
  )
}
