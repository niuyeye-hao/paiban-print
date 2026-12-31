import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import TopBar from './components/TopBar.jsx'
import SidebarView from './components/SidebarView.jsx'
import TemplateModal from './components/TemplateModal.jsx'
import LeftPanel from './components/LeftPanel.jsx'
import TemplateRail from './components/TemplateRail.jsx'
import RefTabsBar from './components/RefTabsBar.jsx'
import RefPreviewHeader from './components/RefPreviewHeader.jsx'
import EditorBar from './components/EditorBar.jsx'
import DesignToolbar from './components/DesignToolbar.jsx'
import RightPanel from './components/RightPanel.jsx'
import CanvasPage from './components/CanvasPage.jsx'
import SignaturePad from './components/SignaturePad.jsx'
import SignFlowModal from './components/SignFlowModal.jsx'
import UserModal from './components/UserModal.jsx'
import AdminConsole from './components/AdminConsole.jsx'
import AuthGate from './components/AuthGate.jsx'
import OnboardingTour, { hasSeenOnboarding } from './components/OnboardingTour.jsx'
import PrintRoot, { Sheet, getRenderPages } from './components/PrintSheet.jsx'
import Icon from './components/Icon.jsx'
import {
  DEFAULT_LOGO_KEY,
  HANS_LASER_LOGO,
  applyBrandLogoToElements,
  applyBrandLogoToTemplate,
  applyBrandLogoToTemplates,
  getBrandLogo,
} from './data/brand.js'
import { trackUsageEvent, fetchAdminStatus } from './lib/teamTemplatesApi.js'
import { SCENARIO_CATEGORIES } from './lib/scenarioTemplates.js'
import { buildModuleElements, getModuleBounds } from './lib/modules.js'
import { adaptTemplateToData } from './lib/adaptTemplate.js'
import { adjustModuleSpacing, adjustLineHeight, scaleTemplateFonts, fitOnePage, perfectLayout, applyPageMargin } from './lib/autoLayout.js'
import { getTemplateDataset } from './lib/exampleData.js'
import { TEXT_STYLE, PAGE_PRESETS, buildBlankTemplate, builtinTemplates, makeElement } from './lib/templates.js'
import { clamp, deepClone, downloadJson, recordLabel, round, sigKeyOf, uid } from './lib/utils.js'
import {
  isFeishuEnv,
  loadFeishuTable,
  watchFeishuEvents,
  getFeishuSelectedRecordIds,
  pickFeishuRecordIds,
  getFeishuUserProfile,
  enrichFeishuProfile,
  getTenantCompanyName,
  DEFAULT_FEISHU_COMPANY,
  uploadFileToRecord,
} from './lib/feishu.js'
import { downloadBlob, exportPagesToPdfBlob, renderPagesToPng } from './lib/pdf.js'
import { createZipBlob } from './lib/zip.js'
import { fetchSignedPdfBlob, publishAutomationTemplate } from './lib/signApi.js'

const STORAGE_KEY = 'paiban.print.templates.v1'
const STORAGE_VERSION = 7
const PROFILE_KEY = 'paiban.profile.v1'
const USAGE_KEY = 'paiban.usage.v1'
const AUTH_KEY = 'paiban.auth.v1'
const PX_PER_MM = 96 / 25.4

function loadAuth() {
  try {
    const parsed = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null')
    if (parsed && typeof parsed === 'object' && parsed.loggedIn) return parsed
  } catch (e) {
    // ignore
  }
  return null
}

function loadProfile() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null')
    if (parsed && typeof parsed === 'object') {
      return {
        name: '企业用户',
        avatar: parsed.avatar || '',
        company: parsed.company || '',
        tenantKey: parsed.tenantKey || '',
        userId: parsed.userId || '',
        baseUserId: parsed.baseUserId || '',
        uid: parsed.uid || parsed.baseUserId || parsed.userId || '',
        isAdmin: !!parsed.isAdmin,
        isSuperAdmin: !!parsed.isSuperAdmin,
      }
    }
  } catch (e) {
    // ignore
  }
  return {
    name: '企业用户',
    avatar: '',
    company: '',
    tenantKey: '',
    userId: '',
    baseUserId: '',
    uid: '',
    isAdmin: false,
    isSuperAdmin: false,
  }
}

function loadUsage() {
  try {
    const parsed = JSON.parse(localStorage.getItem(USAGE_KEY) || 'null')
    if (parsed && typeof parsed === 'object') {
      return {
        prints: Number(parsed.prints) || 0,
        signatures: Number(parsed.signatures) || 0,
        batchSigns: Number(parsed.batchSigns) || 0,
      }
    }
  } catch (e) {
    // ignore
  }
  return { prints: 0, signatures: 0, batchSigns: 0 }
}

function rid(rec) {
  return rec?.recordId || rec?.__recordId
}

function analyticsUserKey() {
  try {
    const auth = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null')
    if (auth?.userId) return `u_${String(auth.userId).slice(0, 64)}`
    let dev = localStorage.getItem('paiban.deviceId.v1')
    if (!dev) {
      dev = `d_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`
      localStorage.setItem('paiban.deviceId.v1', dev)
    }
    return dev
  } catch (e) {
    return 'anonymous'
  }
}

function collectTemplateFields(template) {
  const names = new Set()
  const addText = (s) => {
    if (typeof s !== 'string') return
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g
    let m
    while ((m = re.exec(s))) names.add(m[1].trim())
  }
  ;(template?.elements || []).forEach((el) => {
    addText(el.text)
    addText(el.data)
    addText(el.field)
    if (el.table) {
      addText(el.table.field)
      ;(el.table.columns || []).forEach((c) => addText(c.field))
    }
  })
  return [...names].filter((n) => n && !n.startsWith('__'))
}

function buildAutoFieldElements(title, rawFields, tableName, records) {
  const A = '#123B7A'
  const skip = new Set(['教育经历', '产品图片', '员工照片'])
  const fields = (rawFields || []).filter((f) => f && f.name && !skip.has(f.name) && !String(f.name).startsWith('__'))
  const hasArray = (f) => {
    if (!f) return false
    if (f.type === 'array') return true
    return (records || []).some((r) => Array.isArray(r?.[f.name]))
  }
  const arrayField = fields.find(hasArray)
  const scalarNames = fields.filter((f) => f !== arrayField && f.type !== 'image').map((f) => f.name)
  const txt = (x, y, w, h, str, style = {}) =>
    makeElement('text', { x, y, w, h, text: str, style: { ...TEXT_STYLE, ...style } })
  const cell = (x, y, w, h, str, style = {}) =>
    txt(x, y, w, h, str, {
      fontSize: 9,
      borderWidth: 0.2,
      borderColor: '#9CA3AF',
      padding: 2,
      valign: 'middle',
      ...style,
    })
  const rawTitle = String(tableName || '').trim()
  const tplTitle = String(title || '')
    .replace(/（适配当前表）/g, '')
    .replace(/未命名模板\d*/g, '')
    .replace(/·\s*字段排版/g, '')
    .trim()
  const cleanTitle =
    tplTitle && !/未命名|当前表|排版模板/.test(tplTitle)
      ? tplTitle
      : rawTitle && !/未连接|当前表|演示/.test(rawTitle)
        ? rawTitle
        : '单据'

  const noField = scalarNames[0] || ''
  const dateField = scalarNames[1] || ''
  const infoNames = scalarNames.slice(2, 8)
  const els = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    txt(50, 18, 120, 5, '大族激光科技产业集团股份有限公司', { fontSize: 7, color: '#6B7280', letterSpacing: 0.3 }),
  ]
  if (noField) {
    els.push(makeElement('qrcode', { x: 170, y: 11, w: 24, h: 24, data: `{{${noField}}}` }))
  }
  els.push(txt(16, 35, 178, 12, cleanTitle, { fontSize: 21, bold: true, align: 'center', letterSpacing: 3, color: A }))
  let y = 50
  els.push(txt(16, y, 96, 6, `${noField || '编号'}：${noField ? `{{${noField}}}` : '—'}`, { fontSize: 9.5 }))
  if (dateField) {
    els.push(txt(98, y, 96, 6, `${dateField}：{{${dateField}}}`, { fontSize: 9.5, align: 'right' }))
  }
  y += 8
  els.push(makeElement('line', { x: 16, y, w: 178, h: 1, style: { color: A, thickness: 0.4, dashed: false } }))
  y += 4.5
  const cw = 87
  for (let i = 0; i < infoNames.length; i += 2) {
    const a = infoNames[i]
    const b = infoNames[i + 1]
    els.push(cell(16, y, b ? cw : 178, 11, `${a}：{{${a}}}`, { fontSize: 8.8 }))
    if (b) els.push(cell(16 + cw + 4, y, cw, 11, `${b}：{{${b}}}`, { fontSize: 8.8 }))
    y += 11
  }
  y += 3

  const tableH = Math.max(56, 206 - y)
  if (arrayField) {
    let keys = []
    for (const r of records || []) {
      const rows = r?.[arrayField.name]
      if (Array.isArray(rows)) {
        rows.forEach((row) => {
          Object.keys(row || {}).forEach((k) => {
            if (k && !String(k).startsWith('__') && !keys.includes(k)) keys.push(k)
          })
        })
      }
      if (keys.length) break
    }
    if (!keys.length) keys = ['名称', '规格', '数量', '单价', '金额']
    const picked = keys.slice(0, 6)
    const width = Math.round((100 / Math.max(1, picked.length)) * 10) / 10
    els.push(
      makeElement('table', {
        x: 16,
        y,
        w: 178,
        h: tableH,
        table: {
          mode: 'array',
          field: arrayField.name,
          columns: picked.map((key) => ({ field: key, label: key, width })),
          showHeader: true,
          showSeq: true,
          seqLabel: '序号',
          minRows: 5,
          style: {
            fontSize: 8.8,
            headerBg: '#EAF1FF',
            headerColor: A,
            borderColor: '#9CA3AF',
            zebra: false,
            align: 'left',
            padding: 1.3,
          },
        },
      }),
    )
  } else {
    const rest = scalarNames.slice(8)
    const picked = (rest.length >= 2 ? rest : scalarNames).slice(0, 4)
    const width = Math.round((100 / Math.max(1, picked.length)) * 10) / 10
    els.push(
      makeElement('table', {
        x: 16,
        y,
        w: 178,
        h: tableH,
        table: {
          mode: 'records',
          columns: picked.map((name) => ({ field: name, label: name, width })),
          showHeader: true,
          showSeq: true,
          seqLabel: '序号',
          minRows: 4,
          style: {
            fontSize: 8.8,
            headerBg: '#EAF1FF',
            headerColor: A,
            borderColor: '#9CA3AF',
            zebra: false,
            align: 'left',
            padding: 1.3,
          },
        },
      }),
    )
  }
  y += tableH + 4
  const noteField = scalarNames.find((n) => /备注|说明/.test(n))
  if (noteField && y < 236) {
    els.push(cell(16, y, 178, 16, `备注：{{${noteField}}}`, { fontSize: 8.5, valign: 'top', lineHeight: 1.6 }))
    y += 20
  }
  const signField = scalarNames.find((n) => /制单|经办|负责人|联系人/.test(n)) || noField
  const signY = Math.min(262, Math.max(y, 238))
  if (signField) els.push(txt(16, signY, 86, 6, `制单人：{{${signField}}}`, { fontSize: 9 }))
  els.push(txt(120, signY, 74, 6, '签收人：____________', { fontSize: 9, align: 'right' }))
  return els
}

function useViewportWidth() {
  const [w, setW] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1440))
  useEffect(() => {
    const onResize = () => setW(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return w
}

function migrateStoredTemplates(parsed) {
  const logoKey = getBrandLogo(parsed.logoKey) ? parsed.logoKey : DEFAULT_LOGO_KEY
  const freshBuiltins = builtinTemplates()
  const builtinById = new Map(freshBuiltins.map((t) => [t.id, t]))
  const freshScenarios = new Map(
    SCENARIO_CATEGORIES.flatMap((c) => c.templates).map((t) => [t.id, t]),
  )
  // 只保留内置模板与明确点击过「保存模板」的模板，清理历史上自动加入的模板
  const savedTemplates = parsed.templates.filter(
    (t) => (t?.builtin && builtinById.has(t.id)) || t?.saved === true,
  )
  const sourceTemplates = savedTemplates.length ? savedTemplates : freshBuiltins
  const templates = sourceTemplates.map((t) => {
    if (t.builtin && builtinById.has(t.id)) {
      const fresh = builtinById.get(t.id)
      return { ...fresh, name: t.name || fresh.name }
    }
    if (t.scenarioId && freshScenarios.has(t.scenarioId)) {
      const fresh = deepClone(freshScenarios.get(t.scenarioId))
      return {
        ...fresh,
        id: t.id,
        name: t.name || fresh.name,
        builtin: false,
        scenarioId: t.scenarioId,
        draft: t.draft !== undefined ? t.draft : true,
        saved: t.saved === true,
      }
    }
    return {
      ...t,
      draft: t.draft !== undefined ? t.draft : true,
      elements: (t.elements || [])
        .filter((el) => !(typeof el?.text === 'string' && el.text.includes('「排版打印」生成')))
        .map((el) => {
        let next = el
        if (el.type === 'image' && typeof el.src === 'string' && el.src.startsWith('data:image/svg+xml')) {
          next = { ...next, src: HANS_LASER_LOGO, w: el.w <= 20 ? 30 : el.w, h: el.h <= 20 ? 11.2 : el.h }
        }
        if (typeof next.text === 'string' && next.text.includes('大族智造有限公司')) {
          next = {
            ...next,
            text: next.text.split('大族智造有限公司').join('大族激光科技产业集团股份有限公司'),
          }
        }
        return next
      }),
    }
  })
  return {
    templates: applyBrandLogoToTemplates(templates, logoKey),
    activeId: parsed.activeId,
    logoKey,
  }
}

function loadInitialDoc() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.templates) && parsed.templates.length) {
        const migrated = parsed.version === STORAGE_VERSION ? parsed : migrateStoredTemplates(parsed)
        const activeId = migrated.templates.some((t) => t.id === migrated.activeId)
          ? migrated.activeId
          : migrated.templates[0].id
        const logoKey = getBrandLogo(migrated.logoKey) ? migrated.logoKey : DEFAULT_LOGO_KEY
        return {
          templates: migrated.templates,
          activeId,
          logoKey,
          sealImage: parsed.sealImage || '',
          signers: Array.isArray(parsed.signers) ? parsed.signers : [],
          signFlowWebhook: parsed.signFlowWebhook || '',
        }
      }
    }
  } catch (e) {
    // ignore broken cache
  }
  const templates = builtinTemplates()
  return {
    templates,
    activeId: templates[0].id,
    logoKey: DEFAULT_LOGO_KEY,
    sealImage: '',
    signers: [],
    signFlowWebhook: '',
  }
}

function useDocHistory(initial) {
  const [state, setState] = useState(() => ({
    past: [],
    present: typeof initial === 'function' ? initial() : initial,
    future: [],
  }))
  const lastPushAt = useRef(0)

  const update = useCallback((updater, options = {}) => {
    const { history = true } = options
    setState((s) => {
      const next = typeof updater === 'function' ? updater(s.present) : updater
      if (next === s.present) return s
      if (!history) return { ...s, present: next }
      const now = Date.now()
      const shouldPush = now - lastPushAt.current > 650
      lastPushAt.current = now
      if (!shouldPush) return { ...s, present: next, future: [] }
      return { past: [...s.past.slice(-59), s.present], present: next, future: [] }
    })
  }, [])

  const begin = useCallback(() => {
    setState((s) => ({
      past: [...s.past.slice(-59), s.present],
      present: s.present,
      future: [],
    }))
    lastPushAt.current = 0
  }, [])

  const undo = useCallback(() => {
    setState((s) => {
      if (!s.past.length) return s
      lastPushAt.current = 0
      return {
        past: s.past.slice(0, -1),
        present: s.past[s.past.length - 1],
        future: [s.present, ...s.future].slice(0, 60),
      }
    })
  }, [])

  const redo = useCallback(() => {
    setState((s) => {
      if (!s.future.length) return s
      lastPushAt.current = 0
      return {
        past: [...s.past, s.present],
        present: s.future[0],
        future: s.future.slice(1),
      }
    })
  }, [])

  return { present: state.present, past: state.past, future: state.future, update, begin, undo, redo }
}

function bumpTemplateVersion(version) {
  const [major, minor] = String(version || '1.0').split('.').map((x) => Number(x) || 0)
  return `${major}.${minor + 1}`
}

function makeVersionSnapshot(tpl) {
  const clone = (v) => JSON.parse(JSON.stringify(v ?? null))
  return {
    id: `ver-${Date.now()}`,
    savedAt: Date.now(),
    name: tpl.name || '',
    page: clone(tpl.page),
    elements: clone(tpl.elements || []),
  }
}

export default function App() {
  const history = useDocHistory(loadInitialDoc)
  const doc = history.present
  const templates = doc.templates
  const activeTemplate = templates.find((t) => t.id === doc.activeId) || templates[0]

  const [data, setData] = useState(() => getTemplateDataset(activeTemplate))
  const [loadingData, setLoadingData] = useState(true)
  const [selectedIds, setSelectedIds] = useState(() =>
    getTemplateDataset(activeTemplate).records.map((r) => r.recordId),
  )
  const [currentIndex, setCurrentIndex] = useState(0)
  const [mode, setMode] = useState('preview')
  const [leftTab, setLeftTab] = useState('data')
  const [templateModalOpen, setTemplateModalOpen] = useState(false)
  const [selectedElementId, setSelectedElementId] = useState(null)
  const [placingModule, setPlacingModule] = useState(null)
  const [printScope, setPrintScope] = useState('current')
  const [signTarget, setSignTarget] = useState(null)
  const [signFlowOpen, setSignFlowOpen] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [zipReady, setZipReady] = useState(null)
  const [automationInfo, setAutomationInfo] = useState(null)
  const [automationBusy, setAutomationBusy] = useState(false)
  const [batchMode, setBatchMode] = useState(false)
  const [batchLayout, setBatchLayout] = useState('default')
  const [batchCopies, setBatchCopies] = useState(1)
  const [archiveField, setArchiveField] = useState(() => {
    try {
      return localStorage.getItem('paiban.archiveField.v1') || ''
    } catch (e) {
      return ''
    }
  })
  const [signerSignTarget, setSignerSignTarget] = useState(null)
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [profile, setProfile] = useState(loadProfile)
  const [usage, setUsage] = useState(loadUsage)
  const [auth, setAuth] = useState(loadAuth)
  const [showAuthGate, setShowAuthGate] = useState(() => isFeishuEnv() && !loadAuth())
  const [tourOpen, setTourOpen] = useState(false)
  const [tourStepKey, setTourStepKey] = useState('')

  useEffect(() => {
    if (showAuthGate || hasSeenOnboarding()) return undefined
    const timer = setTimeout(() => setTourOpen(true), 900)
    return () => clearTimeout(timer)
  }, [showAuthGate])

  const handleTourStep = useCallback((key) => {
    setTourStepKey(key)
    if (key === 'create' || key === 'upload' || key === 'use') setTemplateModalOpen(true)
    else setTemplateModalOpen(false)
  }, [])
  const [adminConsoleOpen, setAdminConsoleOpen] = useState(false)
  const openTrackedRef = useRef(false)

  const trackUsage = useCallback(
    (event) => {
      if (!isFeishuEnv() || !event) return
      const tk = profile.tenantKey || auth?.tenantKey || ''
      if (!tk) return
      trackUsageEvent({ tenantKey: String(tk), userKey: analyticsUserKey(), event }).catch(() => {})
    },
    [profile.tenantKey, auth?.tenantKey],
  )

  useEffect(() => {
    if (showAuthGate || openTrackedRef.current) return
    if (!profile.tenantKey) return
    openTrackedRef.current = true
    trackUsage('open')
  }, [showAuthGate, profile.tenantKey, trackUsage])

  useEffect(() => {
    let cancelled = false
    getFeishuUserProfile()
      .then((info) => enrichFeishuProfile(info))
      .then((info) => {
        if (cancelled || !info) return
        const tenantKey = info.tenantKey || ''
        const mappedCompany = info.remoteVerified
          ? info.company || ''
          : getTenantCompanyName(tenantKey) || (isFeishuEnv() ? DEFAULT_FEISHU_COMPANY : '')
        const resolvedCompany = mappedCompany || info.company || ''
        setProfile((p) => {
          const next = { ...p }
          let changed = false
          if (p.name !== '企业用户') {
            next.name = '企业用户'
            changed = true
          }
          if (info.avatar && (info.remoteVerified || !p.avatar) && p.avatar !== info.avatar) {
            next.avatar = info.avatar
            changed = true
          }
          if (tenantKey && p.tenantKey !== tenantKey) {
            next.tenantKey = tenantKey
            changed = true
          }
          if (info.userId && p.userId !== info.userId) {
            next.userId = info.userId
            changed = true
          }
          if (info.baseUserId && p.baseUserId !== info.baseUserId) {
            next.baseUserId = info.baseUserId
            changed = true
          }
          const nextUid = info.baseUserId || info.userId || p.uid || ''
          if (nextUid && p.uid !== nextUid) {
            next.uid = nextUid
            changed = true
          }
          if (resolvedCompany && p.company !== resolvedCompany) {
            next.company = mappedCompany || (p.company && p.company !== '当前飞书组织' ? p.company : resolvedCompany)
            changed = true
          }
          if (!changed) return p
          try {
            localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
            const savedAuth = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null')
            if (savedAuth && savedAuth.loggedIn) {
              localStorage.setItem(
                AUTH_KEY,
                JSON.stringify({
                  ...savedAuth,
                  tenantKey: tenantKey || savedAuth.tenantKey,
                  tenantName: next.company || savedAuth.tenantName,
                }),
              )
            }
          } catch (e) {
            // ignore
          }
          return next
        })
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])
  const refreshAdminStatus = useCallback(async () => {
    if (!isFeishuEnv()) return
    const tk = profile.tenantKey || auth?.tenantKey || ''
    const uid = profile.uid || profile.baseUserId || profile.userId || ''
    if (!tk || !uid) return
    try {
      const res = await fetchAdminStatus({ tenantKey: String(tk), userId: String(uid) })
      const nextAdmin = !!res?.isAdmin
      const nextSuperAdmin = !!res?.isSuperAdmin
      setProfile((p) => {
        if (!!p.isAdmin === nextAdmin && !!p.isSuperAdmin === nextSuperAdmin) return p
        const next = { ...p, isAdmin: nextAdmin, isSuperAdmin: nextSuperAdmin }
        try {
          localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
        } catch (e) {
          // ignore
        }
        return next
      })
    } catch (e) {
      // ignore
    }
  }, [profile.tenantKey, profile.uid, profile.baseUserId, profile.userId, auth?.tenantKey])

  useEffect(() => {
    refreshAdminStatus()
  }, [refreshAdminStatus])

  const [zoom, setZoom] = useState(0.9)
  const [previewZoom, setPreviewZoom] = useState(0.9)
  const [toastMsg, setToastMsg] = useState('')
  const viewportWidth = useViewportWidth()
  // 侧边栏占一半或大半都统一使用同一套侧栏排版，避免宽度变化时布局跳变
  const isNarrow = true
  // 只有在真正窄的容器里才用抽屉；中/大容器左侧面板常驻，保持同一排版
  const useLeftDrawer = viewportWidth < 700
  const [leftOpen, setLeftOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(false)
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [pagePanelOpen, setPagePanelOpen] = useState(false)
  const [thumbHover, setThumbHover] = useState(null)
  const leftBeforeEditRef = useRef({ collapsed: false, open: false })
  const prevModeRef = useRef(mode)
  const previewScrollRef = useRef(null)
  const [previewAvailWidth, setPreviewAvailWidth] = useState(0)
  const viewportRef = useRef(null)
  const canvasRef = useRef(null)
  const toastTimer = useRef(null)
  const sealInputRef = useRef(null)
  const sealImageRef = useRef(doc.sealImage || '')
  const sealPendingRef = useRef(null)
  const recordsRef = useRef(data.records)
  recordsRef.current = data.records
  const selectedIdsRef = useRef(selectedIds)
  selectedIdsRef.current = selectedIds

  const toast = useCallback((msg) => {
    setToastMsg(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastMsg(''), 2400)
  }, [])

  const applyDemoDataset = useCallback((tplOrKey) => {
    const ds =
      tplOrKey && typeof tplOrKey === 'object'
        ? getTemplateDataset(tplOrKey)
        : getTemplateDataset({ dataset: tplOrKey || 'inventory' })
    setData(ds)
    setSelectedIds(ds.records.map((r) => r.recordId))
    setCurrentIndex(0)
  }, [])

  // 自动保存
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: STORAGE_VERSION,
          templates,
          activeId: doc.activeId,
          logoKey: doc.logoKey || DEFAULT_LOGO_KEY,
          sealImage: doc.sealImage || '',
          signers: doc.signers || [],
          signFlowWebhook: doc.signFlowWebhook || '',
        }),
      )
    } catch (e) {
      // 存储空间不足时忽略
    }
  }, [templates, doc.activeId, doc.logoKey, doc.sealImage, doc.signers, doc.signFlowWebhook])

  const applyFeishuResult = useCallback((res, opts = {}) => {
    const { keepSelection = false, selectedRecordId = null } = opts
    const list = res.records || []
    setData({
      source: 'feishu',
      tableId: res.tableId || '',
      tableName: res.tableName || '当前数据表',
      fields: res.fields || [],
      linkedFields: res.linkedFields || {},
      records: list,
      totalRecords: res.totalRecords ?? list.length,
      error: null,
    })
    if (!list.length) {
      setSelectedIds([])
      setCurrentIndex(0)
      return
    }
    const incomingSelected = (res.selectedRecordIds || []).filter((id) =>
      list.some((r) => rid(r) === id),
    )
    if (keepSelection) {
      const prev = selectedIdsRef.current
      const keep = prev.filter((id) => list.some((r) => rid(r) === id))
      if (incomingSelected.length) {
        setSelectedIds(incomingSelected)
      } else if (keep.length) {
        setSelectedIds(keep)
      } else {
        setSelectedIds([rid(list[0])])
      }
      setCurrentIndex((ci) => (ci < list.length ? ci : 0))
      return
    }
    const targetId = selectedRecordId || rid(list[0])
    const idx = Math.max(0, list.findIndex((r) => rid(r) === targetId))
    setCurrentIndex(idx)
    setSelectedIds(incomingSelected.length ? incomingSelected : [rid(list[idx])])
  }, [])

  // 首次读取飞书多维表格数据；独立网页环境使用演示数据
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      let res = null
      try {
        res = await loadFeishuTable()
      } catch (e) {
        res = { ok: false, error: e?.message || '读取飞书多维表格失败' }
      }
      if (cancelled) return
      try {
        if (res === null) {
          setSelectedIds(recordsRef.current.map((r) => rid(r)))
        } else if (res.ok) {
          applyFeishuResult(res)
          const count = res.records.length
          if (count) {
            toast(`已连接飞书多维表格「${res.tableName}」，共 ${res.totalRecords || count} 条记录`)
          } else {
            toast(`已连接飞书多维表格「${res.tableName}」，当前暂无记录`)
          }
        } else {
          setData({
            source: 'feishu',
            tableName: '未连接数据表',
            fields: [],
            records: [],
            error: res.error || '读取飞书多维表格失败',
          })
          setSelectedIds([])
          setCurrentIndex(0)
          toast('读取飞书多维表格失败，请检查插件权限或刷新重试')
        }
      } finally {
        setLoadingData(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applyFeishuResult, toast])

  // 监听飞书表格选中记录、数据表切换及字段/记录变化（插件模式）
  useEffect(() => {
    if (data.source !== 'feishu') return undefined
    let off = () => {}
    let cancelled = false
    let reloading = false
    const reload = async () => {
      if (reloading || cancelled) return
      reloading = true
      try {
        const res = await loadFeishuTable()
        if (cancelled) return
        if (res && res.ok) {
          applyFeishuResult(res, { keepSelection: true })
        }
      } finally {
        reloading = false
      }
    }
    watchFeishuEvents({
      onSelection: (sel) => {
        if (cancelled) return
        const recordId = sel?.recordId
        if (recordId) {
          const idx = recordsRef.current.findIndex((r) => rid(r) === recordId)
          if (idx >= 0) setCurrentIndex(idx)
        }
        // 读取当前视图多选（勾选）记录，支持一次打印多行
        getFeishuSelectedRecordIds().then((ids) => {
          if (cancelled) return
          const valid = (ids || []).filter((id) => recordsRef.current.some((r) => rid(r) === id))
          if (valid.length > 1) setSelectedIds(valid)
          else if (valid.length === 1 && selectedIdsRef.current.length <= 1) setSelectedIds(valid)
          else if (recordId && selectedIdsRef.current.length <= 1) setSelectedIds([recordId])
        })
      },
      onDataChange: reload,
    }).then((fn) => {
      if (cancelled) fn && fn()
      else off = fn || (() => {})
    })
    return () => {
      cancelled = true
      if (typeof off === 'function') off()
    }
  }, [data.source, data.tableId, applyFeishuResult])

  const refreshData = useCallback(async () => {
    if (data.source === 'demo') {
      const ds = getTemplateDataset(activeTemplate)
      setData(ds)
      setSelectedIds(ds.records.map((r) => rid(r)))
      setCurrentIndex(0)
      toast('当前为本地演示数据，已刷新')
      return
    }
    setLoadingData(true)
    const res = await loadFeishuTable()
    if (res && res.ok) {
      applyFeishuResult(res, { keepSelection: true })
      toast(
        res.records.length
          ? `已刷新「${res.tableName}」，共 ${res.totalRecords || res.records.length} 条记录`
          : `「${res.tableName}」暂无记录`,
      )
    } else if (!data.records?.length) {
      setData({
        source: 'feishu',
        tableName: data.tableName || '未连接数据表',
        fields: [],
        records: [],
        error: res?.error || '读取飞书多维表格失败',
      })
      setSelectedIds([])
      toast('读取飞书数据失败，请稍后重试')
    } else {
      toast('读取飞书数据失败，已保留当前数据')
    }
    setLoadingData(false)
  }, [data.source, data.tableName, data.records, activeTemplate, applyFeishuResult, toast])

  const records = data.records || []
  const safeIndex = records.length ? clamp(currentIndex, 0, records.length - 1) : 0
  const currentRecord = records[safeIndex] || {}
  const archiveFields = useMemo(
    () =>
      (data.fields || [])
        .filter((f) => f.attachment || f.type === 'image' || /附件|存档/.test(f.name))
        .map((f) => f.name),
    [data.fields],
  )
  const changeArchiveField = useCallback((name) => {
    setArchiveField(name)
    try {
      localStorage.setItem('paiban.archiveField.v1', name || '')
    } catch (e) {
      // ignore
    }
  }, [])

  const selectRecordIndex = useCallback(
    (idx) => {
      if (!records.length) return
      const next = clamp(idx, 0, records.length - 1)
      setCurrentIndex(next)
      if (mode === 'preview') {
        const id = rid(records[next])
        if (id) setSelectedIds([id])
      }
    },
    [records, mode],
  )

  const templateFields = useMemo(
    () => (activeTemplate ? collectTemplateFields(activeTemplate) : []),
    [activeTemplate],
  )

  const missingFields = useMemo(() => {
    if (!activeTemplate || data.source !== 'feishu' || !data.fields?.length) return []
    const fieldSet = new Set(data.fields.map((f) => f.name))
    return templateFields.filter((n) => !fieldSet.has(n))
  }, [activeTemplate, data.source, data.fields, templateFields])

  const matchedFields = useMemo(() => {
    if (!templateFields.length) return 0
    const fieldSet = new Set((data.fields || []).map((f) => f.name))
    if (!fieldSet.size) return templateFields.length
    return templateFields.filter((n) => fieldSet.has(n)).length
  }, [templateFields, data.fields])

  const selectedElement = activeTemplate?.elements?.find((el) => el.id === selectedElementId) || null

  const updateActive = useCallback(
    (updater, options = {}) => {
      const active = templates.find((t) => t.id === doc.activeId)
      if (active?.locked && !options.force) {
        toast('模板已锁定，请先在右侧「模板」中解锁编辑')
        return
      }
      history.update((d) => ({
        ...d,
        templates: d.templates.map((t) => (t.id === d.activeId ? updater(t) : t)),
      }), options)
    },
    [history, templates, doc.activeId, toast],
  )

  const selectTemplate = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      const changed = id !== doc.activeId
      history.update((d) => (d.activeId === id ? d : { ...d, activeId: id }))
      if (changed && tpl && data.source === 'demo') applyDemoDataset(tpl)
      setSelectedElementId(null)
      setPlacingModule(null)
      if (isNarrow) setLeftOpen(false)
    },
    [history, templates, doc.activeId, data.source, applyDemoDataset, isNarrow],
  )

  const changeBrandLogo = useCallback(
    (key) => {
      const logo = getBrandLogo(key)
      if (!logo || logo.key === (doc.logoKey || DEFAULT_LOGO_KEY)) return
      setPlacingModule(null)
      history.update((d) => ({
        ...d,
        logoKey: logo.key,
        templates: applyBrandLogoToTemplates(d.templates, logo.key),
      }))
      toast(`已切换公司 Logo：${logo.name}`)
    },
    [history, doc.logoKey, toast],
  )

  useEffect(() => {
    sealImageRef.current = doc.sealImage || ''
  }, [doc.sealImage])

  const pickSeal = useCallback((after) => {
    sealPendingRef.current = typeof after === 'function' ? after : null
    sealInputRef.current?.click()
  }, [])

  const onSealFileChange = useCallback(
    (e) => {
      const file = e.target.files?.[0]
      e.target.value = ''
      if (!file) return
      if (!file.type.startsWith('image/')) {
        toast('请选择 PNG / JPG 等图片格式的印章文件')
        return
      }
      if (file.size > 2 * 1024 * 1024) {
        toast('印章图片请控制在 2MB 以内')
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        const dataUrl = String(reader.result || '')
        if (!dataUrl) {
          toast('读取印章图片失败')
          return
        }
        sealImageRef.current = dataUrl
        history.update((d) => ({ ...d, sealImage: dataUrl }))
        toast('印章已导入')
        const pending = sealPendingRef.current
        sealPendingRef.current = null
        if (pending) setTimeout(() => pending(), 0)
      }
      reader.onerror = () => toast('读取印章图片失败')
      reader.readAsDataURL(file)
    },
    [history, toast],
  )

  // 切换模板后自动适配缩放
  const fitZoom = useCallback(() => {
    const vp = viewportRef.current
    if (!vp || !activeTemplate) return
    const page = activeTemplate.page
    const availW = Math.max(180, vp.clientWidth - (isNarrow ? 24 : 96))
    const availH = Math.max(180, vp.clientHeight - (isNarrow ? 100 : 110))
    const z = Math.min(availW / (page.width * PX_PER_MM), availH / (page.height * PX_PER_MM))
    setZoom(Math.round(clamp(z, 0.25, 1.6) * 100) / 100)
  }, [activeTemplate, isNarrow])

  useEffect(() => {
    if (mode !== 'design') return
    const t = setTimeout(fitZoom, 80)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.activeId, mode, isNarrow, rightOpen])

  // 退出编辑后恢复进入编辑前左侧面板的展开状态
  useEffect(() => {
    const prev = prevModeRef.current
    prevModeRef.current = mode
    if (prev === 'design' && mode === 'preview') {
      setLeftCollapsed(leftBeforeEditRef.current.collapsed)
      if (useLeftDrawer) setLeftOpen(leftBeforeEditRef.current.open)
      setRightOpen(false)
    }
  }, [mode, useLeftDrawer])

  useEffect(() => {
    if (!isNarrow) {
      setLeftOpen(false)
      setRightOpen(false)
    }
  }, [isNarrow])

  useEffect(() => {
    if (isNarrow && !selectedElementId) setRightOpen(false)
  }, [isNarrow, selectedElementId])

  const updatePage = useCallback(
    (patch) => {
      updateActive((t) => ({ ...t, page: { ...t.page, ...patch } }))
    },
    [updateActive],
  )

  const changeMargin = useCallback(
    (preset, customMm) => {
      const map = { 无: 0, 窄: 6, 标准: 12, 宽: 18 }
      const raw = preset === '自定义' ? Number(customMm) : map[preset]
      const mm = Math.max(0, Math.min(Number.isFinite(raw) ? raw : 10, 60))
      updateActive((t) => {
        const next = applyPageMargin(t, mm)
        return { ...next, page: { ...next.page, marginPreset: preset, margin: mm } }
      })
      toast(preset === '自定义' ? `已应用自定义边距 ${mm}mm` : `已应用「${preset}」边距（${mm}mm）`)
    },
    [updateActive, toast],
  )

  const updateTemplateMeta = useCallback(
    (patch) => {
      updateActive((t) => ({ ...t, ...patch }))
    },
    [updateActive],
  )

  const onChangeElement = useCallback(
    (nextEl, withHistory = true) => {
      const list = Array.isArray(nextEl) ? nextEl : [nextEl]
      const map = new Map(list.map((el) => [el.id, el]))
      updateActive(
        (t) => ({
          ...t,
          elements: t.elements.map((el) => map.get(el.id) || el),
        }),
        { history: withHistory },
      )
    },
    [updateActive],
  )

  const addElementWith = useCallback(
    (el) => {
      const page = activeTemplate.page
      updateActive((t) => {
        const count = t.elements.length
        const offset = (count % 6) * 3
        const nx = clamp(round((page.width - el.w) / 2 + offset - 9, 1), 2, Math.max(2, page.width - el.w - 2))
        const ny = clamp(round((page.height - el.h) / 3 + offset, 1), 2, Math.max(2, page.height - el.h - 2))
        const placed = { ...el, x: nx, y: ny }
        return { ...t, elements: [...t.elements, placed] }
      })
      setSelectedElementId(el.id)
      setMode('design')
      if (isNarrow) {
        setLeftOpen(false)
        setRightOpen(true)
      }
    },
    [activeTemplate, updateActive, isNarrow],
  )

  const addElement = useCallback(
    (type) => {
      if (type === 'seal' && !sealImageRef.current) {
        toast('请先导入印章图片，再添加印章')
        pickSeal(() => {
          const el = makeElement('seal')
          addElementWith(el)
          toast('印章已导入并添加，可拖动调整位置')
        })
        return
      }
      const el = makeElement(type)
      if (type === 'table') el.w = Math.min(el.w, activeTemplate.page.width - 24)
      addElementWith(el)
    },
    [activeTemplate, addElementWith, pickSeal, toast],
  )

  const insertModule = useCallback(
    (mod, opts = {}) => {
      if (mod?.id === 'mod_company_seal' && !sealImageRef.current && !opts.skipSealCheck) {
        toast('印章需先导入印章图片才能使用')
        pickSeal(() => insertModule(mod, { skipSealCheck: true }))
        return
      }
      const page = activeTemplate.page
      const ctx = {
        fields: data.fields || [],
        record: currentRecord,
        tableName: data.tableName || '',
        logoKey: doc.logoKey || DEFAULT_LOGO_KEY,
        sealImage: sealImageRef.current || doc.sealImage || '',
      }
      const rawEls = buildModuleElements(mod, ctx)
      const bounds = getModuleBounds(rawEls)
      const scale = Math.min(1, (page.width - 16) / bounds.w)
      const els = rawEls.map((el) => {
        const next = {
          ...el,
          x: round(Math.max(0, el.x * scale), 0.5),
          y: round(Math.max(0, el.y * scale), 0.5),
          w: round(Math.max(1, el.w * scale), 0.5),
          h: round(Math.max(1, el.h * scale), 0.5),
        }
        if (scale < 1 && el.type === 'text') {
          next.style = {
            ...(el.style || {}),
            fontSize: round(Math.max(6, (el.style?.fontSize || 10) * scale), 0.5),
          }
        }
        return next
      })
      setPlacingModule({
        mod,
        elements: els,
        w: round(bounds.w * scale, 0.5),
        h: round(bounds.h * scale, 0.5),
      })
      setSelectedElementId(null)
      setMode('design')
      if (isNarrow) {
        setLeftOpen(false)
        setRightOpen(false)
      }
      toast(`已预置「${mod.name}」推荐位置，移动自动吸附对齐，点击放置，Esc 取消`)
    },
    [activeTemplate, data.fields, data.tableName, currentRecord, doc.logoKey, isNarrow, pickSeal, toast],
  )

  const placeModuleAt = useCallback(
    (rawX, rawY) => {
      if (!placingModule) return
      const page = activeTemplate.page
      const { mod, elements, w, h } = placingModule
      const x = round(clamp(rawX, 0, Math.max(0, page.width - w)), 0.5)
      const y = round(clamp(rawY, 0, Math.max(0, page.height - h)), 0.5)
      const groupId = uid('mod')
      const placed = elements.map((el) => ({
        ...el,
        x: round(el.x + x, 0.5),
        y: round(el.y + y, 0.5),
        groupId,
        moduleId: mod.id,
        moduleName: mod.name,
      }))
      updateActive((t) => ({ ...t, elements: [...t.elements, ...placed] }))
      setSelectedElementId(placed[0]?.id || null)
      setPlacingModule(null)
      if (isNarrow) setRightOpen(false)
      toast(`已放置模块「${mod.name}」（可整体拖动位置）`)
    },
    [placingModule, activeTemplate, updateActive, isNarrow, toast],
  )

  const cancelPlacingModule = useCallback(() => {
    if (!placingModule) return
    setPlacingModule(null)
    toast('已取消放置模块')
  }, [placingModule, toast])

  const insertTokenIntoCurrentText = useCallback(
    (token) => {
      if (canvasRef.current?.insertToken(token)) {
        toast(`已插入变量 ${token}`)
        return true
      }
      if (!activeTemplate.locked && selectedElement?.type === 'text') {
        onChangeElement({ ...selectedElement, text: `${selectedElement.text || ''}${token}` })
        toast(`已插入变量 ${token}`)
        return true
      }
      return false
    },
    [activeTemplate.locked, selectedElement, onChangeElement, toast],
  )

  const insertField = useCallback(
    (field) => {
      let el
      if (field.type !== 'image' && field.type !== 'array' && field.type !== 'link') {
        if (insertTokenIntoCurrentText(`{{${field.name}}}`)) return
      }
      if (field.type === 'image') {
        el = makeElement('image', { field: field.name })
      } else if (field.type === 'array') {
        const base = makeElement('table')
        base.table = { ...base.table, mode: 'array', field: field.name, showSeq: true }
        base.w = Math.min(base.w, activeTemplate.page.width - 24)
        el = base
      } else if (field.type === 'link') {
        const base = makeElement('table')
        const meta = data.linkedFields?.[field.name]
        const cols = meta?.fields?.length
          ? meta.fields
              .filter((f) => f.type !== 'link')
              .map((f) => ({
                field: f.name,
                label: f.name,
                width: /金额|单价|数量|序号|日期/.test(f.name) ? 18 : 28,
              }))
          : base.table.columns
        base.table = {
          ...base.table,
          mode: 'loop',
          loopField: field.name,
          field: field.name,
          columns: cols,
          showSeq: true,
          minRows: 4,
        }
        base.w = Math.min(base.w, activeTemplate.page.width - 24)
        el = base
      } else {
        el = makeElement('text', { text: `{{${field.name}}}`, w: Math.min(70, activeTemplate.page.width - 30), h: 7 })
      }
      addElementWith(el)
      toast(`已插入字段「${field.name}」`)
    },
    [activeTemplate, addElementWith, data.linkedFields, insertTokenIntoCurrentText, toast],
  )

  const insertVariable = useCallback(
    (key) => {
      if (insertTokenIntoCurrentText(`{{${key}}}`)) return
      const el = makeElement('text', {
        text: `{{${key}}}`,
        w: Math.min(70, activeTemplate.page.width - 30),
        h: 7,
      })
      addElementWith(el)
      toast(`已插入系统变量 {{${key}}}`)
    },
    [activeTemplate, addElementWith, insertTokenIntoCurrentText, toast],
  )

  const insertSeq = useCallback(() => {
    if (insertTokenIntoCurrentText('[#]')) return
    const el = makeElement('text', {
      text: '[#]',
      w: 20,
      h: 7,
    })
    addElementWith(el)
    toast('已插入自动序号 [#]')
  }, [activeTemplate, addElementWith, insertTokenIntoCurrentText, toast])

  const deleteElement = useCallback(
    (id) => {
      updateActive((t) => ({ ...t, elements: t.elements.filter((el) => el.id !== id) }))
      setSelectedElementId((cur) => (cur === id ? null : cur))
    },
    [updateActive],
  )

  const duplicateElement = useCallback(
    (id) => {
      const src = activeTemplate.elements.find((el) => el.id === id)
      if (!src) return
      const page = activeTemplate.page
      const copy = {
        ...deepClone(src),
        id: uid(src.type),
        x: clamp(round(src.x + 4, 0.5), 0, Math.max(0, page.width - src.w)),
        y: clamp(round(src.y + 4, 0.5), 0, Math.max(0, page.height - src.h)),
      }
      delete copy.groupId
      delete copy.moduleId
      delete copy.moduleName
      updateActive((t) => {
        const idx = t.elements.findIndex((el) => el.id === id)
        const next = [...t.elements]
        next.splice(idx + 1, 0, copy)
        return { ...t, elements: next }
      })
      setSelectedElementId(copy.id)
    },
    [activeTemplate, updateActive],
  )

  const reorder = useCallback(
    (id, action) => {
      updateActive((t) => {
        const arr = [...t.elements]
        const i = arr.findIndex((el) => el.id === id)
        if (i < 0) return t
        const [item] = arr.splice(i, 1)
        if (action === 'up') arr.splice(Math.min(arr.length, i + 1), 0, item)
        else if (action === 'down') arr.splice(Math.max(0, i - 1), 0, item)
        else if (action === 'front') arr.push(item)
        else if (action === 'back') arr.unshift(item)
        return { ...t, elements: arr }
      })
    },
    [updateActive],
  )

  const openSign = useCallback((el, key) => {
    setSignTarget({ elId: el.id, sigKey: key, label: el.label || '签名区' })
  }, [])

  const changeProfile = useCallback((patch) => {
    setProfile((p) => {
      const next = { ...p, ...patch, name: '企业用户' }
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
      } catch (e) {
        // ignore
      }
      return next
    })
  }, [])

  const handleLogout = useCallback(() => {
    try {
      localStorage.removeItem(AUTH_KEY)
    } catch (e) {
      // ignore
    }
    setAuth(null)
    setShowAuthGate(isFeishuEnv())
    setUserModalOpen(false)
    toast('已退出当前登录，请重新授权')
  }, [toast])

  const bumpUsage = useCallback((field, amount = 1) => {
    if (!amount) return
    setUsage((u) => {
      const next = { ...u, [field]: (u[field] || 0) + amount }
      try {
        localStorage.setItem(USAGE_KEY, JSON.stringify(next))
      } catch (e) {
        // ignore
      }
      return next
    })
  }, [])

  const saveSignature = useCallback(
    (elId, key, dataUrl) => {
      updateActive((t) => ({
        ...t,
        signatures: {
          ...(t.signatures || {}),
          [elId]: { ...((t.signatures || {})[elId] || {}), [key]: { dataUrl, signedAt: Date.now() } },
        },
      }), { force: true })
      setSignTarget(null)
      bumpUsage('signatures', 1)
      toast('签名已保存，将随打印 / PDF 导出')
    },
    [updateActive, toast, bumpUsage],
  )

  const removeSignature = useCallback(
    (elId, key) => {
      updateActive((t) => {
        const group = t.signatures?.[elId]
        if (!group || !group[key]) return t
        const nextGroup = { ...group }
        delete nextGroup[key]
        const next = { ...t.signatures }
        if (Object.keys(nextGroup).length) next[elId] = nextGroup
        else delete next[elId]
        return { ...t, signatures: next }
      }, { force: true })
      setSignTarget(null)
      toast('签名已清除')
    },
    [updateActive, toast],
  )

  const clearElementSignatures = useCallback(
    (elId) => {
      updateActive((t) => {
        if (!t.signatures?.[elId]) return t
        const next = { ...t.signatures }
        delete next[elId]
        return { ...t, signatures: next }
      }, { force: true })
      toast('已清除该签名区的所有签名')
    },
    [updateActive, toast],
  )

  const addSigner = useCallback(
    (info) => {
      const signer = {
        id: uid('signer'),
        name: info.name,
        role: info.role || '',
        feishuId: info.feishuId || '',
        signature: '',
        updatedAt: Date.now(),
      }
      history.update((d) => ({ ...d, signers: [...(d.signers || []), signer] }))
      toast(`已添加签名人「${info.name}」，请为其设置签名`)
    },
    [history, toast],
  )

  const updateSigner = useCallback(
    (id, patch) => {
      history.update(
        (d) => ({
          ...d,
          signers: (d.signers || []).map((s) =>
            s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s,
          ),
        }),
        { history: false },
      )
    },
    [history],
  )

  const removeSigner = useCallback(
    (id) => {
      history.update((d) => ({ ...d, signers: (d.signers || []).filter((s) => s.id !== id) }))
      toast('已删除签名人')
    },
    [history, toast],
  )

  const openSignerSignature = useCallback((signer) => {
    setSignerSignTarget(signer)
  }, [])

  const saveSignerSignature = useCallback(
    (dataUrl) => {
      if (!signerSignTarget) return
      history.update((d) => ({
        ...d,
        signers: (d.signers || []).map((s) =>
          s.id === signerSignTarget.id ? { ...s, signature: dataUrl, updatedAt: Date.now() } : s,
        ),
      }))
      toast(`已保存「${signerSignTarget.name}」的签名`)
      setSignerSignTarget(null)
    },
    [history, signerSignTarget, toast],
  )

  const removeSignerSignature = useCallback(() => {
    if (!signerSignTarget) return
    history.update((d) => ({
      ...d,
      signers: (d.signers || []).map((s) =>
        s.id === signerSignTarget.id ? { ...s, signature: '', updatedAt: Date.now() } : s,
      ),
    }))
    toast(`已清除「${signerSignTarget.name}」的签名`)
    setSignerSignTarget(null)
  }, [history, signerSignTarget, toast])

  const applyBatchSignatures = useCallback(
    (pairs, scope) => {
      if (!pairs?.length) return { records: 0, signatures: 0 }
      const signers = doc.signers || []
      const valid = pairs
        .map(({ elId, signerId }) => ({ elId, signer: signers.find((s) => s.id === signerId) }))
        .filter((p) => p.signer && p.signer.signature)
      if (!valid.length) return { records: 0, signatures: 0 }
      let targetRecords = [currentRecord]
      if (activeTemplate?.singlePage) {
        targetRecords = [currentRecord || records[0] || {}]
      } else if (scope === 'all') {
        targetRecords = records
      } else if (scope === 'selected') {
        const chosen = records.filter((r) => selectedIds.includes(rid(r)))
        targetRecords = chosen.length ? chosen : [currentRecord]
      }
      const keys = activeTemplate?.singlePage
        ? ['__summary']
        : [...new Set(targetRecords.map((r) => sigKeyOf(r)))]
      const now = Date.now()
      updateActive((t) => {
        const signatures = { ...(t.signatures || {}) }
        valid.forEach(({ elId, signer }) => {
          const group = { ...(signatures[elId] || {}) }
          keys.forEach((key) => {
            group[key] = {
              dataUrl: signer.signature,
              signedAt: now,
              signerId: signer.id,
              signerName: signer.name,
            }
          })
          signatures[elId] = group
        })
        return { ...t, signatures }
      }, { force: true })
      bumpUsage('signatures', keys.length * valid.length)
      bumpUsage('batchSigns', 1)
      return { records: keys.length, signatures: keys.length * valid.length }
    },
    [doc.signers, activeTemplate, currentRecord, records, selectedIds, updateActive, bumpUsage],
  )

  const changeSignFlowWebhook = useCallback(
    (url) => {
      history.update((d) => ({ ...d, signFlowWebhook: url }), { history: false })
    },
    [history],
  )

  const addSignatureSlots = useCallback(
    (labels) => {
      if (!labels?.length) return
      const page = activeTemplate.page
      const count = Math.min(labels.length, 4)
      const gap = 6
      const usable = page.width - 32
      const w = Math.max(30, (usable - gap * (count - 1)) / count)
      const h = 16
      const y = Math.max(12, page.height - 34)
      const now = Date.now()
      const els = labels.slice(0, 4).map((label, i) => {
        const el = makeElement('signature', {
          x: round(16 + i * (w + gap), 0.5),
          y: round(y, 0.5),
          w: round(w, 0.5),
          h,
          label,
        })
        el.id = uid('sig')
        return el
      })
      updateActive((t) => ({ ...t, elements: [...t.elements, ...els] }))
      toast(`已添加 ${els.length} 个签名区，可拖动调整位置`)
    },
    [activeTemplate, updateActive, toast],
  )

  const newTemplate = useCallback((rawOptions) => {
    const options =
      rawOptions && typeof rawOptions === 'object' && !rawOptions.nativeEvent ? rawOptions : {}
    const tpl = buildBlankTemplate(activeTemplate?.dataset || 'inventory')
    const existing = new Set(templates.map((t) => t.name))
    const requestedName = String(options.name || '').trim()
    if (requestedName) {
      tpl.name = existing.has(requestedName) ? `${requestedName} ${Date.now().toString(36).slice(-3)}` : requestedName
    } else if (existing.has(tpl.name)) {
      let n = 2
      while (existing.has(`${tpl.name} ${n}`)) n += 1
      tpl.name = `${tpl.name} ${n}`
    }
    tpl.templateType = options.templateType || 'online'
    tpl.pageMode = options.pageMode || 'standard'
    if (options.orientation === 'landscape' && tpl.page.width < tpl.page.height) {
      tpl.page = { ...tpl.page, width: tpl.page.height, height: tpl.page.width }
    }
    tpl.orientation = options.orientation || (tpl.page.width > tpl.page.height ? 'landscape' : 'portrait')
    tpl.saved = false
    history.update((d) => ({ ...d, templates: [...d.templates, tpl], activeId: tpl.id }))
    setSelectedElementId(null)
    setLeftTab('data')
    if (isNarrow) setLeftOpen(false)
    const typeLabel =
      options.pageMode === 'label' ? '标签排版' : options.pageMode === 'continuous' ? '连续多页排版' : '空白排版'
    toast(`已新建${typeLabel}`)
  }, [activeTemplate, history, templates, toast, isNarrow])

  const duplicateTemplate = useCallback(
    (id) => {
      const src = templates.find((t) => t.id === id)
      if (!src) return
      const copy = deepClone(src)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
      copy.trashed = false
      copy.saved = false
      delete copy.scenarioId
      copy.name = `${src.name} 副本`
      history.update((d) => {
        const idx = d.templates.findIndex((t) => t.id === id)
        const next = [...d.templates]
        next.splice(idx + 1, 0, copy)
        return { ...d, templates: next, activeId: copy.id }
      })
      setSelectedElementId(null)
      toast(`已复制「${src.name}」`)
    },
    [history, templates, toast],
  )

  const renameTemplateById = useCallback(
    (id, nextName) => {
      const name = String(nextName || '').trim()
      const tpl = templates.find((t) => t.id === id)
      if (!tpl || !name) return
      history.update((d) => ({
        ...d,
        templates: d.templates.map((t) => (t.id === id ? { ...t, name, updatedAt: Date.now() } : t)),
      }))
      toast(`已重命名为「${name}」`)
    },
    [history, templates, toast],
  )

  const trashTemplate = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl) return
      history.update((d) => {
        const templatesNext = d.templates.map((t) =>
          t.id === id ? { ...t, trashed: true, trashedAt: Date.now() } : t,
        )
        let activeId = d.activeId
        if (activeId === id) {
          const fallback = templatesNext.find((t) => !t.trashed)
          activeId = fallback?.id || id
        }
        return { ...d, templates: templatesNext, activeId }
      })
      toast(`已将「${tpl.name}」移入废纸篓`)
    },
    [history, templates, toast],
  )

  const restoreTemplate = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl) return
      history.update((d) => ({
        ...d,
        templates: d.templates.map((t) =>
          t.id === id ? { ...t, trashed: false, trashedAt: undefined } : t,
        ),
      }))
      toast(`已恢复「${tpl.name}」`)
    },
    [history, templates, toast],
  )

  const purgeTemplate = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl || tpl.builtin) return
      if (!window.confirm(`彻底删除模板「${tpl.name}」？删除后无法恢复。`)) return
      history.update((d) => {
        const next = d.templates.filter((t) => t.id !== id)
        return {
          ...d,
          templates: next,
          activeId: d.activeId === id ? next.find((t) => !t.trashed)?.id || next[0]?.id : d.activeId,
        }
      })
      setSelectedElementId(null)
      toast('模板已彻底删除')
    },
    [history, templates, toast],
  )

  const deleteTemplate = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl || tpl.builtin) return
      trashTemplate(id)
    },
    [templates, trashTemplate],
  )

  const exportTemplateById = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl) return
      downloadJson(`${tpl.name || '排版模板'}.json`, tpl)
      toast(`已导出模板「${tpl.name}」`)
    },
    [templates, toast],
  )

  const importTemplate = useCallback(
    (tpl) => {
      const copy = applyBrandLogoToTemplate(deepClone(tpl), doc.logoKey)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
      copy.saved = false
      copy.trashed = false
      copy.locked = false
      delete copy.scenarioId
      delete copy.teamTemplateId
      copy.dataset = copy.dataset || 'inventory'
      copy.updatedAt = Date.now()
      if (!copy.name) copy.name = '导入的排版'
      history.update((d) => ({ ...d, templates: [...d.templates, copy], activeId: copy.id }))
      if (data.source === 'demo') applyDemoDataset(copy)
      setSelectedElementId(null)
      toast(`已导入模板「${copy.name}」`)
    },
    [history, toast, data.source, applyDemoDataset, doc.logoKey],
  )

  const useScenarioTemplate = useCallback(
    (sc) => {
      if (sc.builtin) {
        const builtinExisting = templates.find((t) => t.builtin && t.name === sc.name)
        if (builtinExisting) {
          selectTemplate(builtinExisting.id)
          toast(`已切换到「${builtinExisting.name}」`)
          return
        }
      }
      const existing = templates.find((t) => t.scenarioId === sc.id || t.id === sc.id)
      if (existing) {
        selectTemplate(existing.id)
        toast(`已切换到「${existing.name}」`)
        return
      }
      const copy = applyBrandLogoToTemplate(deepClone(sc), doc.logoKey)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
      copy.saved = false
      copy.scenarioId = sc.id
      copy.dataset = copy.dataset || 'inventory'
      history.update((d) => ({ ...d, templates: [...d.templates, copy], activeId: copy.id }))
      if (data.source === 'demo') applyDemoDataset(copy)
      setSelectedElementId(null)
      if (isNarrow) setLeftOpen(false)
      toast(`已添加场景模板「${copy.name}」`)
    },
    [templates, selectTemplate, history, data.source, applyDemoDataset, toast, isNarrow, doc.logoKey],
  )

  const useEnterpriseTemplate = useCallback(
    (tpl) => {
      if (!tpl) return
      const existing = templates.find(
        (t) => (tpl.id && t.teamTemplateId === tpl.id) || (!tpl.id && t.name === tpl.name && t.teamTemplateId),
      )
      if (existing) {
        selectTemplate(existing.id)
        toast(`已切换到企业模板「${existing.name}」`)
        return
      }
      const copy = applyBrandLogoToTemplate(deepClone(tpl), doc.logoKey)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
      copy.saved = false
      copy.teamTemplateId = tpl.id || ''
      delete copy.scenarioId
      copy.dataset = copy.dataset || 'inventory'
      history.update((d) => ({ ...d, templates: [...d.templates, copy], activeId: copy.id }))
      if (data.source === 'demo') applyDemoDataset(copy)
      setSelectedElementId(null)
      if (isNarrow) setLeftOpen(false)
      toast(`已使用企业模板「${copy.name}」`)
    },
    [templates, selectTemplate, history, data.source, applyDemoDataset, toast, isNarrow, doc.logoKey],
  )

  const generateFromFields = useCallback(() => {
    const skip = new Set(['明细', '教育经历', '产品图片', '员工照片'])
    const fields = (data.fields || []).filter((f) => !skip.has(f.name))
    const tpl = buildBlankTemplate(activeTemplate?.dataset || 'inventory')
    tpl.name = `${data.tableName || '当前表'} · 字段排版`
    const els = [
      makeElement('text', {
        x: 16,
        y: 12,
        w: 178,
        h: 10,
        text: tpl.name,
        style: { ...TEXT_STYLE, fontSize: 16, bold: true, align: 'center', color: '#123B7A' },
      }),
      makeElement('line', {
        x: 16,
        y: 25,
        w: 178,
        h: 1,
        style: { color: '#123B7A', thickness: 0.4, dashed: false },
      }),
    ]
    const list = fields.slice(0, 26)
    list.forEach((f, i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      els.push(
        makeElement('text', {
          x: col === 0 ? 16 : 108,
          y: 31 + row * 9,
          w: 86,
          h: 7,
          text: `${f.name}：{{${f.name}}}`,
          style: { ...TEXT_STYLE, fontSize: 9, lineHeight: 1.4 },
        }),
      )
    })
    if (!list.length) {
      els.push(
        makeElement('text', {
          x: 16,
          y: 40,
          w: 178,
          h: 10,
          text: '当前数据表暂无可用字段',
          style: { ...TEXT_STYLE, fontSize: 10, align: 'center', color: '#8A919F' },
        }),
      )
    } else if (fields.length > list.length) {
      els.push(
        makeElement('text', {
          x: 16,
          y: 31 + 13 * 9,
          w: 178,
          h: 6,
          text: `其余 ${fields.length - list.length} 个字段可在编辑器中补充`,
          style: { ...TEXT_STYLE, fontSize: 8, color: '#8A919F' },
        }),
      )
    }
    tpl.elements = els
    tpl.saved = false
    history.update((d) => ({ ...d, templates: [...d.templates, tpl], activeId: tpl.id }))
    setSelectedElementId(null)
    toast(`已按当前表字段生成「${tpl.name}」`)
  }, [data.fields, data.tableName, activeTemplate, history, toast])

  const generateViewTemplate = useCallback(() => {
    const skip = new Set(['明细', '教育经历', '产品图片', '员工照片'])
    const fields = (data.fields || []).filter((f) => !skip.has(f.name))
    const tpl = buildBlankTemplate(activeTemplate?.dataset || 'inventory')
    tpl.name = `${data.tableName || '当前表'} · 视图汇总`
    tpl.singlePage = true
    tpl.page = { width: 297, height: 210, bg: '#FFFFFF' }
    const cols = fields.slice(0, 8).map((f) => ({ field: f.name, label: f.name, width: 32 }))
    tpl.elements = [
      makeElement('text', {
        x: 12,
        y: 10,
        w: 273,
        h: 10,
        text: tpl.name,
        style: { ...TEXT_STYLE, fontSize: 16, bold: true, align: 'center', color: '#123B7A' },
      }),
      makeElement('table', {
        x: 12,
        y: 24,
        w: 273,
        h: 172,
        table: {
          mode: 'records',
          field: '',
          columns: cols.length ? cols : [{ field: '内容', label: '内容', width: 40 }],
          showHeader: true,
          showSeq: true,
          seqLabel: '序号',
          minRows: 5,
          style: {
            fontSize: 8,
            headerBg: '#EAF1FF',
            headerColor: '#123B7A',
            borderColor: '#9CA3AF',
            zebra: false,
            align: 'left',
            padding: 1.2,
          },
        },
      }),
    ]
    tpl.saved = false
    history.update((d) => ({ ...d, templates: [...d.templates, tpl], activeId: tpl.id }))
    setSelectedElementId(null)
    toast(`已生成视图汇总模板「${tpl.name}」`)
  }, [data.fields, data.tableName, activeTemplate, history, toast])

  const adaptActiveTemplate = useCallback(() => {
    if (!activeTemplate) return
    const logo = getBrandLogo(doc.logoKey || DEFAULT_LOGO_KEY)
    const res = adaptTemplateToData(activeTemplate, {
      fields: data.fields || [],
      records,
      record: currentRecord,
      source: data.source,
      logoName: logo?.name || '公司名称',
    })
    const adapted = res.template
    if (!adapted.elements || !adapted.elements.length) {
      adapted.elements = buildAutoFieldElements(
        adapted.name || data.tableName || '排版模板',
        data.fields || [],
        data.tableName,
        data.records || [],
      )
    }
    adapted.id = uid('tpl')
    adapted.builtin = false
    adapted.draft = true
    adapted.saved = false
    delete adapted.scenarioId
    history.update((d) => ({
      ...d,
      templates: [...d.templates, adapted],
      activeId: adapted.id,
    }))
    setSelectedElementId(null)
    setPlacingModule(null)
    setMode('preview')
    toast(
      `已按当前表结构生成「${adapted.name}」${
        res.removed ? `，移除 ${res.removed} 处不匹配内容` : ''
      }`,
    )
  }, [activeTemplate, data.fields, data.source, records, currentRecord, doc.logoKey, history, toast])

  const layoutContext = useCallback(
    () => ({
      record: currentRecord,
      ctx: {
        allRecords: records,
        recordCount: records.length,
        index: currentIndex,
      },
    }),
    [currentRecord, records, currentIndex],
  )

  const handlePerfectLayout = useCallback(() => {
    if (!activeTemplate) return
    const res = perfectLayout(activeTemplate, layoutContext())
    updateActive(() => res.template)
    setPlacingModule(null)
    setSelectedElementId(null)
    toast(
      res.scale < 0.999
        ? `已一键完美调整：修正文字裁切、收紧行距和模块间距，并缩放至 ${Math.round(res.scale * 100)}% 适配一页`
        : '已一键完美调整：修正文字裁切、收紧行距和模块间距',
    )
  }, [activeTemplate, layoutContext, updateActive, toast])

  const handleSpacingChange = useCallback(
    (delta) => {
      if (!activeTemplate) return
      const res = adjustModuleSpacing(activeTemplate, delta)
      if (!res.changed) {
        toast('当前没有可调整的模块间距，或页面空间已到极限')
        return
      }
      updateActive(() => res.template)
      setPlacingModule(null)
      toast(delta < 0 ? '已收紧模块间距' : '已放宽模块间距')
    },
    [activeTemplate, updateActive, toast],
  )

  const handleFontScale = useCallback(
    (factor) => {
      if (!activeTemplate) return
      const res = scaleTemplateFonts(activeTemplate, factor, layoutContext())
      updateActive(() => res.template)
      setPlacingModule(null)
      toast(
        factor < 1
          ? '已缩小全部文字字号'
          : res.overflow
            ? '已放大全部文字字号，内容超出页面，可点「一页模式」'
            : '已放大全部文字字号',
      )
    },
    [activeTemplate, layoutContext, updateActive, toast],
  )

  const handleLineHeightChange = useCallback(
    (delta) => {
      if (!activeTemplate) return
      const res = adjustLineHeight(activeTemplate, delta, layoutContext())
      updateActive(() => res.template)
      setPlacingModule(null)
      toast(delta < 0 ? '已收紧行间距' : '已放宽行间距')
    },
    [activeTemplate, layoutContext, updateActive, toast],
  )

  const handleOnePage = useCallback(() => {
    if (!activeTemplate) return
    const res = fitOnePage(activeTemplate, layoutContext())
    updateActive(() => res.template)
    setPlacingModule(null)
    setSelectedElementId(null)
    toast(
      res.scale < 0.999
        ? `已按一页模式缩放（${Math.round(res.scale * 100)}%）`
        : '当前模板内容已在一页内',
    )
  }, [activeTemplate, layoutContext, updateActive, toast])

  const saveTemplate = useCallback(
    (id) => {
      const targetId = id || doc.activeId
      const tpl = templates.find((t) => t.id === targetId)
      if (!tpl) return
      if (!tpl.draft) {
        toast(`「${tpl.name}」已在「我的模板」中`)
        return
      }
      history.update((d) => ({
        ...d,
        templates: d.templates.map((t) =>
          t.id === targetId
            ? {
                ...t,
                draft: false,
                saved: true,
                version: bumpTemplateVersion(t.version),
                updatedAt: Date.now(),
                history: [makeVersionSnapshot(t), ...(t.history || [])].slice(0, 8),
              }
            : t,
        ),
      }))
      toast(`已保存「${tpl.name}」到「我的模板」`)
    },
    [doc.activeId, templates, history, toast],
  )

  const saveVersionSnapshot = useCallback(() => {
    updateActive(
      (t) => ({
        ...t,
        version: bumpTemplateVersion(t.version),
        updatedAt: Date.now(),
        history: [makeVersionSnapshot(t), ...(t.history || [])].slice(0, 8),
      }),
      { force: true },
    )
    toast('已保存当前版本')
  }, [updateActive, toast])

  const restoreVersion = useCallback(
    (versionId) => {
      const tpl = templates.find((t) => t.id === doc.activeId)
      const snap = (tpl?.history || []).find((h) => h.id === versionId)
      if (!snap) return
      updateActive(
        (t) => ({
          ...t,
          name: snap.name || t.name,
          page: JSON.parse(JSON.stringify(snap.page || t.page)),
          elements: JSON.parse(JSON.stringify(snap.elements || t.elements)),
          version: bumpTemplateVersion(t.version),
          updatedAt: Date.now(),
        }),
        { force: true },
      )
      toast(`已恢复到历史版本（${new Date(snap.savedAt).toLocaleString('zh-CN', { hour12: false })}）`)
    },
    [templates, doc.activeId, updateActive, toast],
  )

  const toggleTemplateLock = useCallback(() => {
    const tpl = templates.find((t) => t.id === doc.activeId)
    const nextLocked = !tpl?.locked
    updateActive((t) => ({ ...t, locked: nextLocked }), { force: true })
    setSelectedElementId(null)
    toast(nextLocked ? '模板已锁定，画布与属性编辑已禁用' : '已解锁模板编辑')
  }, [templates, doc.activeId, updateActive, toast])

  const toggleTemplateLockById = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl) return
      const nextLocked = !tpl.locked
      history.update((d) => ({
        ...d,
        templates: d.templates.map((t) => (t.id === id ? { ...t, locked: nextLocked } : t)),
      }))
      toast(nextLocked ? `已锁定「${tpl.name}」` : `已解锁「${tpl.name}」`)
    },
    [templates, history, toast],
  )

  const exportTemplate = useCallback(() => {
    if (!activeTemplate) return
    downloadJson(`${activeTemplate.name || '排版模板'}.json`, activeTemplate)
    toast('模板 JSON 已导出')
  }, [activeTemplate, toast])

  const toggleRecord = useCallback((id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }, [])
  const selectAllRecords = useCallback(() => {
    setSelectedIds(records.map((r) => rid(r)))
  }, [records])
  const selectNoneRecords = useCallback(() => setSelectedIds([]), [])

  // 切到「选中行」时主动刷新飞书当前视图勾选的记录（并定时同步勾选变化）
  useEffect(() => {
    if (data.source !== 'feishu' || printScope !== 'selected') return undefined
    let cancelled = false
    const syncSelected = () => {
      getFeishuSelectedRecordIds().then((ids) => {
        if (cancelled) return
        const valid = (ids || []).filter((id) => records.some((r) => rid(r) === id))
        if (!valid.length) return
        const cur = selectedIdsRef.current
        // 多选（>1）以表格选中行为准；单选不覆盖通过「选择记录」弹窗选出的多页
        if (valid.length === 1 && cur.length > 1) return
        const same =
          valid.length === cur.length && valid.every((id, i) => id === cur[i])
        if (!same) setSelectedIds(valid)
      })
    }
    syncSelected()
    const timer = setInterval(syncSelected, 1500)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [data.source, printScope, records])

  const previewRecords = useMemo(() => {
    if (!records.length) return [{}]
    if (printScope === 'all') return records
    if (printScope === 'selected') {
      const chosen = records.filter((r) => selectedIds.includes(rid(r)))
      return chosen.length ? chosen : [currentRecord]
    }
    return [currentRecord]
  }, [records, selectedIds, currentRecord, printScope])

  const pages = useMemo(
    () =>
      activeTemplate
        ? getRenderPages(activeTemplate, previewRecords, records, doc.sealImage || '')
        : [],
    [activeTemplate, previewRecords, records, doc.sealImage],
  )

  const previewPages = useMemo(() => {
    if (!batchMode || batchLayout !== 'label') return pages
    return pages.map((p, i) => ({
      ...p,
      ctx: { ...(p.ctx || {}), tagLabel: recordLabel(p.record, p.ctx?.index ?? i) },
    }))
  }, [pages, batchMode, batchLayout])

  const batchCopyCount = batchMode ? Math.max(1, Math.min(20, Math.floor(Number(batchCopies) || 1))) : 1

  const outputPages = useMemo(() => {
    if (batchCopyCount <= 1) return previewPages
    return previewPages.flatMap((p) => Array.from({ length: batchCopyCount }, () => p))
  }, [previewPages, batchCopyCount])

  const applySelectedRecordIds = useCallback(
    (ids) => {
      const valid = (ids || []).filter((id) => records.some((r) => rid(r) === id))
      if (valid.length) setSelectedIds(valid)
      return valid.length
    },
    [records],
  )

  const pickFeishuRows = useCallback(async () => {
    if (data.source !== 'feishu') return 0
    const picked = await pickFeishuRecordIds()
    const count = applySelectedRecordIds(picked)
    if (count) {
      setPrintScope('selected')
      toast(`已选择 ${count} 条记录`)
    } else {
      toast('未选择记录')
    }
    return count
  }, [data.source, applySelectedRecordIds, toast])

  const changePrintScope = useCallback(
    async (nextScope) => {
      setPrintScope(nextScope)
      if (nextScope !== 'selected' || data.source !== 'feishu') return
      const baseIds = await getFeishuSelectedRecordIds()
      if (applySelectedRecordIds(baseIds) > 1) return
      const picked = await pickFeishuRecordIds()
      const count = applySelectedRecordIds(picked)
      if (count) {
        toast(`已选择 ${count} 条记录`)
        return
      }
      if (applySelectedRecordIds(baseIds) === 1) {
        toast('当前仅识别到 1 条，可点「选择记录」多选')
        return
      }
      setPrintScope('current')
      toast('请在表格中选中行，或点击「选择记录」')
    },
    [data.source, applySelectedRecordIds, toast],
  )

  const toggleBatchMode = useCallback(() => {
    setBatchMode((v) => {
      const next = !v
      if (next) {
        setPrintScope('selected')
        if (data.source === 'feishu') {
          getFeishuSelectedRecordIds().then((ids) => {
            const valid = (ids || []).filter((id) => records.some((r) => rid(r) === id))
            if (valid.length) setSelectedIds(valid)
            else if (!selectedIdsRef.current.length) setSelectedIds(records.map(rid))
          })
        } else if (!selectedIdsRef.current.length) {
          setSelectedIds(records.map(rid))
        }
      } else {
        setPrintScope('current')
      }
      return next
    })
  }, [records, data.source])

  const handlePrint = useCallback(() => {
    bumpUsage('prints', 1)
    trackUsage('print')
    const prevTitle = document.title
    const fileName = (activeTemplate?.name || '大族智排').replace(/[\\/:*?"<>|]/g, '_')
    document.title = fileName
    const fire = () => {
      window.print()
      setTimeout(() => {
        document.title = prevTitle
      }, 800)
    }
    if (mode !== 'preview') {
      setMode('preview')
      setTimeout(fire, 320)
    } else {
      setTimeout(fire, 50)
    }
  }, [mode, activeTemplate, bumpUsage, trackUsage])

  const handleDownload = useCallback(async () => {
    if (pdfBusy) return
    setPdfBusy(true)
    try {
      if (mode !== 'preview') {
        setMode('preview')
        await new Promise((r) => setTimeout(r, 380))
      }
      const blob = await exportPagesToPdfBlob({})
      const fileName = `${(activeTemplate?.name || '大族智排').replace(/[\\/:*?"<>|]/g, '_')}.pdf`
      downloadBlob(blob, fileName)
      bumpUsage('downloads', 1)
      trackUsage('pdf')
      toast(`已生成 PDF（${outputPages.length} 页）并开始下载`)
    } catch (e) {
      toast(`直接生成 PDF 失败：${e?.message || e}，已切换系统打印`)
      handlePrint()
    } finally {
      setPdfBusy(false)
    }
  }, [pdfBusy, mode, activeTemplate, outputPages.length, bumpUsage, toast, handlePrint, trackUsage])

  const handleDownloadPng = useCallback(async () => {
    if (pdfBusy) return
    setPdfBusy(true)
    try {
      if (mode !== 'preview') {
        setMode('preview')
        await new Promise((r) => setTimeout(r, 380))
      }
      const { blobs } = await renderPagesToPng({})
      const baseName = (activeTemplate?.name || '大族智排').replace(/[\\/:*?"<>|]/g, '_')
      blobs.forEach((blob, i) => {
        const fileName = blobs.length > 1 ? `${baseName}-${i + 1}.png` : `${baseName}.png`
        downloadBlob(blob, fileName)
      })
      bumpUsage('downloads', 1)
      trackUsage('pdf')
      toast(`已生成 PNG 图片（${blobs.length} 张）并开始下载`)
    } catch (e) {
      toast(`生成图片失败：${e?.message || e}`)
    } finally {
      setPdfBusy(false)
    }
  }, [pdfBusy, mode, activeTemplate, bumpUsage, toast, trackUsage])

  const handleDownloadZip = useCallback(async () => {
    if (pdfBusy) return
    setPdfBusy(true)
    try {
      if (mode !== 'preview') {
        setMode('preview')
        await new Promise((r) => setTimeout(r, 380))
      }
      let blobs
      try {
        blobs = (await renderPagesToPng({ scale: 1.5 })).blobs
      } catch (err) {
        // 图片较大时降低分辨率重试，避免嵌入环境内存不足
        blobs = (await renderPagesToPng({ scale: 1 })).blobs
      }
      const baseName = (activeTemplate?.name || '大族智排').replace(/[\\/:*?"<>|]/g, '_')
      const files = blobs.map((blob, i) => ({
        name: blobs.length > 1 ? `${baseName}-${i + 1}.png` : `${baseName}.png`,
        blob,
      }))
      const zip = await createZipBlob(files)
      const now = new Date()
      const pad = (n) => String(n).padStart(2, '0')
      const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
      const fileName = `${baseName}_${stamp}.zip`
      let embedded = false
      try {
        embedded = window.top !== window.self
      } catch (err) {
        embedded = true
      }
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : ''
      const feishuClient = /Lark|Feishu|飞书/i.test(ua)
      bumpUsage('downloads', 1)
      trackUsage('pdf')
      if (embedded || feishuClient) {
        // 飞书等内嵌环境对异步触发的下载会拦截，改为弹窗让用户手动点击保存
        setZipReady((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url)
          return {
            url: URL.createObjectURL(zip),
            name: fileName,
            count: blobs.length,
            size: zip.size,
          }
        })
        toast('压缩包已生成，请点击弹窗中的「保存压缩包」')
      } else {
        downloadBlob(zip, fileName)
        toast(`已生成压缩包（${blobs.length} 张图片）并开始下载`)
      }
    } catch (e) {
      toast(`生成压缩包失败：${e?.message || e}`)
    } finally {
      setPdfBusy(false)
    }
  }, [pdfBusy, mode, activeTemplate, bumpUsage, toast, trackUsage])

  const handleArchivePdf = useCallback(async () => {
    if (pdfBusy) return
    if (data.source !== 'feishu') {
      toast('写入附件需在飞书多维表格插件内使用，演示数据仅支持下载 PDF')
      return
    }
    if (!pages.length) {
      toast('当前没有可写入的页面')
      return
    }
    setPdfBusy(true)
    try {
      const fieldName = archiveField || '大族智排附件'
      const createField = !archiveField
      let ok = 0
      let lastErr = ''
      for (let i = 0; i < pages.length; i += 1) {
        const rec = pages[i].record
        const recordId = rec?.recordId || rec?.__recordId
        if (!recordId) continue
        try {
          const blob = await exportPagesToPdfBlob({ pageIndexes: [i] })
          const safeName = (activeTemplate?.name || '大族智慧排版').replace(/[\\/:*?"<>|]/g, '_')
          const fileName = `${safeName}-${String(recordLabel(rec, i)).replace(/[\\/:*?"<>|]/g, '_')}.pdf`
          await uploadFileToRecord({ recordId, fieldName, blob, fileName, createField })
          ok += 1
        } catch (err) {
          lastErr = err?.message || String(err)
        }
      }
      if (ok > 0) {
        bumpUsage('attachments', ok)
        toast(`已生成 PDF 并写入 ${ok} 条记录的「${fieldName}」附件`)
        if (!archiveField) {
          changeArchiveField(fieldName)
          refreshData()
        }
      } else {
        toast(`写入附件失败：${lastErr || '没有可写入的记录'}`)
      }
    } catch (e) {
      toast(`写入附件失败：${e?.message || e}`)
    } finally {
      setPdfBusy(false)
    }
  }, [pdfBusy, data.source, pages, archiveField, activeTemplate, bumpUsage, changeArchiveField, refreshData, toast])

  const syncSignTaskSignatures = useCallback(
    (task) => {
      const sigs = task?.template?.signatures
      if (!sigs) return
      updateActive((t) => {
        const nextSig = { ...(t.signatures || {}) }
        Object.entries(sigs).forEach(([elId, byKey]) => {
          nextSig[elId] = { ...(nextSig[elId] || {}), ...(byKey || {}) }
        })
        return { ...t, signatures: nextSig }
      }, { force: true })
    },
    [updateActive],
  )

  const archiveSignedPdfFromTask = useCallback(
    async (task) => {
      if (!task?.token) return
      if (data.source !== 'feishu') {
        toast('写入附件需在飞书多维表格插件内使用，演示数据仅支持下载已签 PDF')
        return
      }
      setPdfBusy(true)
      try {
        let blob = null
        try {
          blob = await fetchSignedPdfBlob(task.token)
        } catch (e) {
          blob = null
        }
        if (!blob) {
          await new Promise((r) => setTimeout(r, 320))
          blob = await exportPagesToPdfBlob({})
        }
        const fieldName = archiveField || '大族智排附件'
        const createField = !archiveField
        let ok = 0
        for (const rec of task.records || []) {
          const recordId = rec?.recordId || rec?.__recordId
          if (!recordId) continue
          const safeName = (task.template?.name || '文档').replace(/[\\/:*?"<>|]/g, '_')
          await uploadFileToRecord({
            recordId,
            fieldName,
            blob,
            fileName: `${safeName}-已签.pdf`,
            createField,
          })
          ok += 1
        }
        if (ok > 0) {
          bumpUsage('attachments', ok)
          toast(`已把已签 PDF 写入 ${ok} 条记录的「${fieldName}」附件`)
          if (!archiveField) {
            changeArchiveField(fieldName)
            refreshData()
          }
        } else {
          toast('没有可写入附件的记录')
        }
      } catch (e) {
        toast(`写入已签 PDF 失败：${e?.message || e}`)
      } finally {
        setPdfBusy(false)
      }
    },
    [data.source, archiveField, bumpUsage, changeArchiveField, refreshData, toast],
  )

  const handlePublishAutomation = useCallback(async () => {
    if (automationBusy) return
    setAutomationBusy(true)
    try {
      const res = await publishAutomationTemplate(activeTemplate)
      setAutomationInfo(res)
      bumpUsage('automation', 1)
      toast(`已发布模板到自动化服务（模板 ID：${res.templateId}）`)
    } catch (e) {
      toast(`发布模板失败：${e?.message || e}`)
    } finally {
      setAutomationBusy(false)
    }
  }, [automationBusy, activeTemplate, bumpUsage, toast])

  // 键盘快捷键
  useEffect(() => {
    const onKeyDown = (e) => {
      const target = e.target
      const tag = (target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return
      const cmd = e.metaKey || e.ctrlKey
      if (cmd && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) history.redo()
        else history.undo()
        return
      }
      if (cmd && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        history.redo()
        return
      }
      if (mode !== 'design') return
      if (cmd && e.key.toLowerCase() === 'd') {
        e.preventDefault()
        if (selectedElementId) duplicateElement(selectedElementId)
        return
      }
      if (e.key === 'Escape') {
        setSelectedElementId(null)
        return
      }
      if (!selectedElementId || !selectedElement) return
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        deleteElement(selectedElementId)
        return
      }
      const step = e.shiftKey ? 5 : 1
      let patch = null
      if (e.key === 'ArrowLeft') patch = { x: Math.max(0, selectedElement.x - step) }
      else if (e.key === 'ArrowRight') patch = { x: Math.min(activeTemplate.page.width - selectedElement.w, selectedElement.x + step) }
      else if (e.key === 'ArrowUp') patch = { y: Math.max(0, selectedElement.y - step) }
      else if (e.key === 'ArrowDown') patch = { y: Math.min(activeTemplate.page.height - selectedElement.h, selectedElement.y + step) }
      if (patch) {
        e.preventDefault()
        onChangeElement({ ...selectedElement, ...patch })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeTemplate, deleteElement, duplicateElement, history, mode, onChangeElement, selectedElement, selectedElementId])

  if (!activeTemplate) return null

  const designCtx = {
    allRecords: records,
    recordCount: records.length,
    index: safeIndex,
    sealImage: doc.sealImage || '',
  }
  const noRecords = records.length === 0

  const pageInfo = (() => {
    const p = activeTemplate.page || {}
    const landscape = p.width > p.height
    const preset = PAGE_PRESETS.filter((x) => x.key !== 'custom').find(
      (x) =>
        (Math.abs(p.width - x.w) < 0.2 && Math.abs(p.height - x.h) < 0.2) ||
        (Math.abs(p.width - x.h) < 0.2 && Math.abs(p.height - x.w) < 0.2),
    )
    return { label: preset ? preset.key : 'Custom', landscape }
  })()
  const pageLabel = pageInfo.label
  const isLandscape = pageInfo.landscape
  const thumbPxW = (activeTemplate.page?.width || 210) * PX_PER_MM
  const thumbPxH = (activeTemplate.page?.height || 297) * PX_PER_MM
  const popScale = Math.min(306 / thumbPxW, 420 / thumbPxH)

  // 实测预览滚动区域可用宽度，避免用窗口宽度估算导致中/大容器里预览被裁切
  useEffect(() => {
    if (mode !== 'preview') return undefined
    const el = previewScrollRef.current
    if (!el) return undefined
    const measure = () => {
      const cs = window.getComputedStyle(el)
      const padL = parseFloat(cs.paddingLeft) || 0
      const padR = parseFloat(cs.paddingRight) || 0
      const next = Math.max(0, el.clientWidth - padL - padR - 2)
      setPreviewAvailWidth((prev) => (Math.abs(prev - next) > 1 ? Math.round(next) : prev))
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (ro) ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      if (ro) ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [mode, isNarrow, doc.activeId, activeTemplate?.id, useLeftDrawer])

  const previewFit = useMemo(() => {
    if (!activeTemplate) return 1
    const pagePxW = activeTemplate.page.width * PX_PER_MM
    const fallback = Math.max(180, viewportWidth - (useLeftDrawer ? 26 : 262 + 26))
    const avail = previewAvailWidth || fallback
    const fit = Math.floor(Math.min(1, avail / pagePxW) * 100) / 100
    return Math.max(0.1, fit)
  }, [activeTemplate, previewAvailWidth, viewportWidth, useLeftDrawer])

  const fitPreviewZoom = useCallback(() => setPreviewZoom(previewFit), [previewFit])

  const togglePreviewZoom = useCallback(() => {
    setPreviewZoom((z) =>
      z <= previewFit + 0.05
        ? Math.round(clamp(previewFit * 2.4, 0.9, 1.2) * 100) / 100
        : previewFit,
    )
  }, [previewFit])

  useEffect(() => {
    if (mode !== 'preview') return
    setPreviewZoom(previewFit)
  }, [mode, isNarrow, doc.activeId, activeTemplate.page.width, activeTemplate.page.height, previewFit])

  return (
    <>
      {showAuthGate && (
        <AuthGate
          onAuthed={(next) => {
            setAuth(next)
            setShowAuthGate(false)
            setProfile((p) => {
              const nextProfile = {
                ...p,
                name: '企业用户',
                avatar: next.avatar || p.avatar,
                company: next.tenantName || p.company,
                tenantKey: next.tenantKey || p.tenantKey,
                userId: next.userId || p.userId || '',
                baseUserId: next.baseUserId || p.baseUserId || '',
                uid: next.uid || next.baseUserId || next.userId || p.uid || '',
              }
              try {
                localStorage.setItem(PROFILE_KEY, JSON.stringify(nextProfile))
              } catch (e) {
                // ignore
              }
              return nextProfile
            })
          }}
          onSkip={() => {
            setShowAuthGate(false)
            setAuth((cur) => cur || { loggedIn: false, demo: true, plan: 'team', tenantName: '演示组织' })
          }}
        />
      )}
      <div id="app-shell" className={`app-shell ${!isFeishuEnv() ? 'web-embed' : ''}`}>
        {isNarrow && mode !== 'preview' && (
          <TopBar
            template={activeTemplate}
            onRenameTemplate={(name) => updateTemplateMeta({ name })}
            mode={mode}
            setMode={(m) => {
              setMode(m)
              if (m === 'preview') setSelectedElementId(null)
              else setSignTarget(null)
              setLeftOpen(false)
              setRightOpen(m === 'design')
            }}
            isNarrow={isNarrow}
            leftOpen={leftOpen}
            rightOpen={rightOpen}
            onToggleLeft={() => {
              setLeftOpen((v) => !v)
              setRightOpen(false)
            }}
            onToggleRight={() => {
              setRightOpen((v) => !v)
              setLeftOpen(false)
            }}
            records={records}
            currentIndex={safeIndex}
            setCurrentIndex={selectRecordIndex}
            selectedCount={previewRecords.length}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onUndo={history.undo}
            onRedo={history.redo}
            onPrint={handlePrint}
            source={data.source === 'feishu' && data.error ? 'error' : data.source}
            logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
            onChangeLogo={changeBrandLogo}
            onOpenTemplates={() => setTemplateModalOpen(true)}
            onSaveTemplate={saveTemplate}
            onOpenSignFlow={() => setSignFlowOpen(true)}
            onAdaptTemplate={adaptActiveTemplate}
            profile={profile}
            onOpenUser={() => setUserModalOpen(true)}
            onPerfectLayout={handlePerfectLayout}
            onOnePage={handleOnePage}
            onSpacingChange={handleSpacingChange}
            onFontScale={handleFontScale}
            onLineHeightChange={handleLineHeightChange}
          />
        )}

        {!isNarrow && mode === 'preview' && (
          <RefTabsBar
            title={currentRecord ? recordLabel(currentRecord, safeIndex) : activeTemplate.name}
            onDetail={() =>
              toast(
                `当前记录：${currentRecord ? recordLabel(currentRecord, safeIndex) : '暂无记录'} · 数据表：${data.tableName || '演示数据'}，共 ${records.length} 条记录、${(data.fields || []).length} 个字段`,
              )
            }
            onHistory={() => {
              setMode('design')
              setSelectedElementId(null)
              setPagePanelOpen(true)
              toast('可在右侧「页面设置 → 模板 → 历史版本」中查看和恢复版本')
            }}
            onAddPlugin={() => toast('请在飞书多维表格中继续添加其他插件；当前已打开「大族智慧排版」插件')}
          />
        )}

        {!isNarrow && mode === 'design' && (
          <EditorBar
            template={activeTemplate}
            selectedEl={selectedElement}
            onChangeElement={onChangeElement}
            onRenameTemplate={(name) => updateTemplateMeta({ name })}
            onExit={() => {
              setMode('preview')
              setSelectedElementId(null)
              setSignTarget(null)
              setPagePanelOpen(false)
            }}
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            onUndo={history.undo}
            onRedo={history.redo}
            pageLabel={`${pageLabel} / ${isLandscape ? '横向' : '纵向'}`}
            onModifyPage={() => {
              setSelectedElementId(null)
              setPagePanelOpen(true)
            }}
            onSaveTemplate={saveTemplate}
            onToast={toast}
          />
        )}

        <div className={`workspace ${mode === 'design' ? 'design-mode' : ''} ${mode === 'design' && rightOpen ? 'right-docked' : ''}`}>
          {!useLeftDrawer && leftCollapsed && (
            <div className="left-rail">
              <button
                className="icon-btn"
                onClick={() => setLeftCollapsed(false)}
                title="展开左侧面板"
              >
                <Icon name="menu" size={16} />
              </button>
            </div>
          )}

          <div
            className={`panel-slot left-slot ${useLeftDrawer ? 'drawer' : ''} ${
              useLeftDrawer && leftOpen ? 'open' : ''
            } ${!useLeftDrawer && leftCollapsed ? 'collapsed' : ''}`}
          >
            {!isNarrow && mode === 'preview' && (
              <TemplateRail
                templates={templates}
                activeId={activeTemplate.id}
                activeTemplate={activeTemplate}
                profile={profile}
                onSelect={selectTemplate}
                onNew={newTemplate}
                onOpenTemplates={() => setTemplateModalOpen(true)}
                onToggleLock={toggleTemplateLock}
                onTrashTemplate={trashTemplate}
                onOpenUser={() => setUserModalOpen(true)}
                onToast={toast}
              />
            )}
            {(isNarrow || mode === 'design') && (
              <LeftPanel
                tab={leftTab}
                setTab={setLeftTab}
                variant={!isNarrow && mode === 'design' ? 'ref' : 'default'}
                data={data}
                selectedIds={selectedIds}
                onToggleRecord={toggleRecord}
                onSelectAll={selectAllRecords}
                onSelectNone={selectNoneRecords}
                onInsertField={insertField}
                onInsertVariable={insertVariable}
                onInsertSeq={insertSeq}
                onToast={toast}
                onAddElement={addElement}
                onInsertModule={insertModule}
                onRefreshData={refreshData}
                onOpenTemplates={() => setTemplateModalOpen(true)}
                onCollapse={() => {
                  if (useLeftDrawer) setLeftOpen(false)
                  else setLeftCollapsed(true)
                }}
                logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
                hasSeal={!!doc.sealImage}
                onImportSeal={() => pickSeal()}
                moduleCtx={{
                  fields: data.fields || [],
                  record: currentRecord,
                  tableName: data.tableName || '',
                  logoKey: doc.logoKey || DEFAULT_LOGO_KEY,
                  sealImage: doc.sealImage || '',
                }}
              />
            )}
          </div>

          {useLeftDrawer && (leftOpen || (rightOpen && mode !== 'design')) && (
            <div
              className="drawer-mask"
              onClick={() => {
                setLeftOpen(false)
                setRightOpen(false)
              }}
            />
          )}

          {mode === 'design' ? (
            <>
              <div className={`design-shell ${!isNarrow && pagePanelOpen ? 'with-right' : ''}`}>
                {records.length > 0 && (
                  <div className="design-pages" role="tablist" aria-label="页面缩略图">
                    {records.slice(0, 24).map((rec, idx) => {
                      const pw = activeTemplate.page.width * PX_PER_MM
                      const ph = activeTemplate.page.height * PX_PER_MM
                      const maxW = isNarrow ? 40 : 94
                      const maxH = isNarrow ? 55 : 129
                      const sc = Math.min(maxW / pw, maxH / ph)
                      const thumbCtx = {
                        allRecords: records,
                        recordCount: records.length,
                        index: idx,
                        sealImage: doc.sealImage || '',
                        pageNo: idx + 1,
                        totalPages: records.length,
                        templateName: activeTemplate.name || '',
                      }
                      return (
                        <button
                          key={rid(rec) || idx}
                          type="button"
                          className={`design-page-thumb ${idx === safeIndex ? 'active' : ''}`}
                          onClick={() => {
                            selectRecordIndex(idx)
                            setSelectedElementId(null)
                            setThumbHover(null)
                          }}
                          onMouseEnter={() => setThumbHover(idx)}
                          onMouseLeave={() => setThumbHover((cur) => (cur === idx ? null : cur))}
                          onFocus={() => setThumbHover(idx)}
                          onBlur={() => setThumbHover((cur) => (cur === idx ? null : cur))}
                          title={`第 ${idx + 1} 页 · ${recordLabel(rec, idx)}`}
                        >
                          <span
                            className="design-page-mini"
                            style={{ width: `${pw * sc}px`, height: `${ph * sc}px` }}
                          >
                            <span
                              className="design-page-mini-inner"
                              style={{
                                width: `${pw}px`,
                                height: `${ph}px`,
                                transform: `scale(${sc})`,
                                transformOrigin: 'top left',
                              }}
                            >
                              <Sheet
                                template={activeTemplate}
                                record={rec}
                                ctx={thumbCtx}
                                sigKey={sigKeyOf(rec, `__row_${idx}`)}
                                mode="print"
                              />
                            </span>
                          </span>
                          <span className="design-page-meta">
                            <span className="design-page-num">{idx + 1}</span>
                            {!isNarrow && (
                              <span className="design-page-name">{recordLabel(rec, idx)}</span>
                            )}
                          </span>
                        </button>
                      )
                    })}
                    {records.length > 24 && <span className="design-pages-more">+{records.length - 24}</span>}
                    <span className="design-pages-label">Page</span>
                  </div>
                )}
                {!isNarrow && thumbHover !== null && records[thumbHover] && (
                  <div className="design-page-pop" aria-hidden="true">
                    <div
                      className="design-page-pop-paper"
                      style={{
                        width: `${thumbPxW * popScale}px`,
                        height: `${thumbPxH * popScale}px`,
                      }}
                    >
                      <div
                        style={{
                          width: `${thumbPxW}px`,
                          height: `${thumbPxH}px`,
                          transform: `scale(${popScale})`,
                          transformOrigin: 'top left',
                        }}
                      >
                        <Sheet
                          template={activeTemplate}
                          record={records[thumbHover]}
                          ctx={{
                            allRecords: records,
                            recordCount: records.length,
                            index: thumbHover,
                            sealImage: doc.sealImage || '',
                            pageNo: thumbHover + 1,
                            totalPages: records.length,
                            templateName: activeTemplate.name || '',
                          }}
                          sigKey={sigKeyOf(records[thumbHover], `__row_${thumbHover}`)}
                          mode="print"
                        />
                      </div>
                    </div>
                    <div className="design-page-pop-caption">
                      第 {thumbHover + 1} 页 · {recordLabel(records[thumbHover], thumbHover)}
                    </div>
                  </div>
                )}
                <main
                  className="canvas-viewport"
                  ref={viewportRef}
                  onPointerDown={(e) => {
                    if (e.target === e.currentTarget) setSelectedElementId(null)
                  }}
                >
                  <div className="canvas-topline">
                    <span className="canvas-hint">
                      <Icon name="sparkle" size={13} />
                      {records.length
                        ? `正在编辑「${activeTemplate.name}」 · 第 ${safeIndex + 1} / ${records.length} 条记录`
                        : `正在编辑「${activeTemplate.name}」 · 暂无记录`}
                      {loadingData ? ' · 正在连接飞书数据…' : ''}
                      {data.source === 'feishu' && !loadingData && !records.length
                        ? ' · 请先在多维表格中添加记录'
                        : ''}
                    </span>
                    <span className="canvas-subhint">
                      {activeTemplate.locked ? '模板已锁定 · 解锁后可编辑' : '拖动元素排版 · 选中后右角缩放 · Delete 删除'}
                    </span>
                  </div>
                <div
                  className="canvas-stage"
                  style={{
                    width: `${activeTemplate.page.width * PX_PER_MM * zoom}px`,
                    height: `${activeTemplate.page.height * PX_PER_MM * zoom}px`,
                  }}
                >
                  <div
                    className="canvas-scale"
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top left',
                    }}
                  >
                    <CanvasPage
                      ref={canvasRef}
                      template={activeTemplate}
                      record={currentRecord}
                      ctx={designCtx}
                      selectedId={selectedElementId}
                      onSelect={(id) => {
                        setSelectedElementId(id)
                        if (isNarrow && id) {
                          setRightOpen(true)
                          setLeftOpen(false)
                        }
                      }}
                      onChange={onChangeElement}
                      onHistoryStart={history.begin}
                      zoom={zoom}
                      placing={placingModule}
                      onPlaceModule={placeModuleAt}
                      onCancelPlacing={cancelPlacingModule}
                    />
                  </div>
                  {selectedElement && !activeTemplate.locked && (() => {
                    const sc = PX_PER_MM * zoom
                    const sw = activeTemplate.page.width * sc
                    const sh = activeTemplate.page.height * sc
                    const tbW = Math.min(540, Math.max(280, sw))
                    const left = clamp(selectedElement.x * sc, 8, Math.max(8, sw - tbW))
                    const elTop = selectedElement.y * sc
                    const elBottom = (selectedElement.y + selectedElement.h) * sc
                    const top = elTop >= 48 ? elTop - 44 : Math.min(elBottom + 10, Math.max(0, sh - 46))
                    return (
                      <DesignToolbar
                        el={selectedElement}
                        style={{ left: `${left}px`, top: `${Math.max(0, top)}px` }}
                        onChangeStyle={(patch) =>
                          onChangeElement({ ...selectedElement, style: { ...(selectedElement.style || {}), ...patch } })
                        }
                        onDuplicate={() => duplicateElement(selectedElement.id)}
                        onDelete={() => deleteElement(selectedElement.id)}
                        onOpenProps={() => setPagePanelOpen(true)}
                      />
                    )
                  })()}
                  {activeTemplate.locked && (
                    <div className="canvas-lock-mask">
                      <Icon name="lock" size={24} />
                      <div className="canvas-lock-title">模板已锁定，解锁后可继续编辑</div>
                      <button type="button" className="btn btn-primary btn-sm" onClick={toggleTemplateLock}>
                        <Icon name="unlock" size={13} />
                        解锁编辑
                      </button>
                    </div>
                  )}
                </div>

                <div className="zoom-bar">
                  <button className="icon-btn" onClick={() => setZoom((z) => clamp(Math.round((z - 0.1) * 100) / 100, 0.2, 2))} title="缩小">
                    <Icon name="zoomOut" size={15} />
                  </button>
                  <span className="zoom-val">{Math.round(zoom * 100)}%</span>
                  <button className="icon-btn" onClick={() => setZoom((z) => clamp(Math.round((z + 0.1) * 100) / 100, 0.2, 2))} title="放大">
                    <Icon name="zoomIn" size={15} />
                  </button>
                  <span className="zoom-sep" />
                  <button className="icon-btn" onClick={fitZoom} title="适应窗口">
                    <Icon name="fit" size={15} />
                  </button>
                </div>
                <div className="zoom-meta">
                  {activeTemplate.page.width} × {activeTemplate.page.height} mm · A4 打印即用
                </div>
              </main>
              </div>

              <div className={`panel-slot right-slot ${isNarrow ? 'drawer' : ''} ${isNarrow && rightOpen ? 'open' : ''} ${!isNarrow && !pagePanelOpen ? 'collapsed' : ''}`}>
                <RightPanel
                  template={activeTemplate}
                  selectedEl={selectedElement}
                  fields={data.fields || []}
                  onChangeElement={onChangeElement}
                  onDeleteElement={deleteElement}
                  onDuplicateElement={duplicateElement}
                  onReorder={reorder}
                  onUpdateTemplate={updateTemplateMeta}
                  onUpdatePage={updatePage}
                  onClearSignatures={clearElementSignatures}
                  onPerfectLayout={handlePerfectLayout}
                  onOnePage={handleOnePage}
                  onSpacingChange={handleSpacingChange}
                  onFontScale={handleFontScale}
                  onLineHeightChange={handleLineHeightChange}
                  logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
                  onChangeLogo={changeBrandLogo}
                  linkedFields={data.linkedFields || {}}
                  currentRecord={currentRecord}
                  onDownload={handleDownload}
                  onArchivePdf={handleArchivePdf}
                  archiveFields={archiveFields}
                  archiveField={archiveField}
                  onChangeArchiveField={changeArchiveField}
                  pdfBusy={pdfBusy}
                  isFeishu={data.source === 'feishu'}
                  automationInfo={automationInfo}
                  automationBusy={automationBusy}
                  onPublishAutomation={handlePublishAutomation}
                  onToggleLock={toggleTemplateLock}
                  onSaveVersion={saveVersionSnapshot}
                  onRestoreVersion={restoreVersion}
                  sealImage={doc.sealImage || ''}
                  onImportSeal={() => pickSeal()}
                  onOpenSignFlow={() => setSignFlowOpen(true)}
                  onToast={toast}
                  onClose={!isNarrow ? () => { setPagePanelOpen(false); setSelectedElementId(null) } : undefined}
                />
              </div>
            </>
          ) : isNarrow ? (
            <SidebarView
              template={activeTemplate}
              data={data}
              records={records}
              currentRecord={currentRecord}
              currentIndex={safeIndex}
              onSelectRecordIndex={selectRecordIndex}
              pages={pages}
              previewScrollRef={previewScrollRef}
              previewZoom={previewZoom}
              setPreviewZoom={setPreviewZoom}
              onFitZoom={fitPreviewZoom}
              onToggleZoom={togglePreviewZoom}
              scope={printScope}
              setScope={changePrintScope}
              selectedCount={selectedIds.length}
              onPickRecords={pickFeishuRows}
              matchedFields={matchedFields}
              totalFields={templateFields.length}
              missingFields={missingFields}
              onOpenDrawer={() => {
                setLeftOpen(true)
                setLeftCollapsed(false)
                setRightOpen(false)
              }}
              onOpenTemplates={() => setTemplateModalOpen(true)}
              onStartTour={() => setTourOpen(true)}
              onOpenSignFlow={() => setSignFlowOpen(true)}
              onAdaptTemplate={adaptActiveTemplate}
              profile={profile}
              onOpenUser={() => setUserModalOpen(true)}
              onEdit={() => {
                leftBeforeEditRef.current = { collapsed: leftCollapsed, open: leftOpen }
                setMode('design')
                setSelectedElementId(null)
                setSignTarget(null)
                setLeftCollapsed(true)
                setLeftOpen(false)
                setRightOpen(true)
              }}
              onPrint={handlePrint}
              onDownload={handleDownload}
              onDownloadZip={handleDownloadZip}
              onArchivePdf={handleArchivePdf}
              archiveFields={archiveFields}
              archiveField={archiveField}
              onChangeArchiveField={changeArchiveField}
              pdfBusy={pdfBusy}
              onUpdatePage={updatePage}
              onChangeMargin={changeMargin}
              onRenameTemplate={(name) => updateTemplateMeta({ name })}
              onSign={openSign}
              onRefreshData={refreshData}
              onExportTemplate={exportTemplate}
              loadingData={loadingData}
              templates={templates}
              activeId={activeTemplate.id}
              onSwitchTemplate={selectTemplate}
              onSaveTemplate={saveTemplate}
              onNewTemplate={newTemplate}
              onUseScenarioTemplate={useScenarioTemplate}
              onGenerateFromFields={generateFromFields}
              onGenerateViewTemplate={generateViewTemplate}
              onToast={toast}
              logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
              onChangeLogo={changeBrandLogo}
            />
          ) : (
            <main className="preview-viewport ref-preview">
              <RefPreviewHeader
                template={activeTemplate}
                pageLabel={pageLabel}
                isLandscape={isLandscape}
                records={records}
                currentIndex={safeIndex}
                onSelectRecordIndex={selectRecordIndex}
                onRenameTemplate={(name) => updateTemplateMeta({ name })}
                onEdit={() => {
                  leftBeforeEditRef.current = { collapsed: leftCollapsed, open: leftOpen }
                  setMode('design')
                  setSelectedElementId(null)
                  setSignTarget(null)
                  setLeftCollapsed(true)
                  setPagePanelOpen(true)
                  setRightOpen(true)
                }}
                onModifyPage={() => {
                  setMode('design')
                  setSelectedElementId(null)
                  setSignTarget(null)
                  setPagePanelOpen(true)
                }}
                onDownload={handleDownload}
                onDownloadPng={handleDownloadPng}
                onPrint={handlePrint}
                pdfBusy={pdfBusy}
                batchMode={batchMode}
                onToggleBatch={toggleBatchMode}
                batchLayout={batchLayout}
                setBatchLayout={setBatchLayout}
                batchCopies={batchCopies}
                setBatchCopies={setBatchCopies}
                batchCopyCount={batchCopyCount}
                previewCount={previewRecords.length}
                outputCount={outputPages.length}
                onSelectAll={selectAllRecords}
                onSelectNone={selectNoneRecords}
                onOpenTemplates={() => setTemplateModalOpen(true)}
                onSaveTemplate={saveTemplate}
                onExportTemplate={exportTemplate}
                onAdaptTemplate={adaptActiveTemplate}
                onOpenSignFlow={() => setSignFlowOpen(true)}
                onPerfectLayout={handlePerfectLayout}
                onOnePage={handleOnePage}
                onOpenUser={() => setUserModalOpen(true)}
                logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
                onChangeLogo={changeBrandLogo}
                source={data.source}
                onToast={toast}
              />
              <div className="preview-mobile-hint">双击页面放大 / 缩小 · 左右滑动查看 · 右下角可缩放或点「适应宽度」</div>
              <div className={`preview-scroll ${batchMode && batchLayout === 'continuous' ? 'batch-continuous' : ''}`}>
                {missingFields.length > 0 && (
                  <div className="mismatch-banner">
                    <span>
                      当前模板有 {missingFields.length} 个字段不在本数据表中：{missingFields.slice(0, 4).join('、')}
                      {missingFields.length > 4 ? ' 等' : ''}。可点「编辑」重新插入字段，或换一个模板。
                    </span>
                    <button
                      className="btn btn-sm btn-primary"
                      onClick={adaptActiveTemplate}
                    >
                      <Icon name="sparkle" size={13} />
                      按当前表适配
                    </button>
                    <button
                      className="btn btn-sm"
                      onClick={() => {
                        setMode('design')
                        setSelectedElementId(null)
                        setSignTarget(null)
                        setLeftOpen(false)
                        setRightOpen(false)
                      }}
                    >
                      <Icon name="edit" size={13} />
                      去编辑
                    </button>
                  </div>
                )}
                {noRecords ? (
                  <div className="data-empty-state">
                    <Icon name="database" size={28} />
                    <div className="data-empty-title">
                      {data.error ? '读取飞书多维表格失败' : '当前数据表暂无记录'}
                    </div>
                    <div className="data-empty-desc">
                      {data.error
                        ? `${data.error}，请确认插件已获得当前多维表格的访问权限后重试。`
                        : '请先在多维表格中添加记录，再点击下方按钮重新读取数据。'}
                    </div>
                    <button className="btn btn-primary" onClick={refreshData}>
                      <Icon name="refresh" size={15} />
                      重新读取数据
                    </button>
                  </div>
                ) : (
                  previewPages.map((p, i) => (
                    <div className="preview-block" key={i}>
                      <div className="preview-label">
                        <span className="preview-label-index">{i + 1}</span>
                        {p.label}
                      </div>
                      <div
                        className="preview-paper"
                        style={{ zoom: previewZoom }}
                        onDoubleClick={togglePreviewZoom}
                        title="双击放大 / 缩小"
                      >
                        <Sheet
                          template={activeTemplate}
                          record={p.record}
                          ctx={p.ctx}
                          sigKey={p.sigKey}
                          mode="preview"
                          onSign={openSign}
                        />
                      </div>
                    </div>
                  ))
                )}
                {!noRecords && pages.length === 0 && (
                  <div className="empty-hint">请先在左侧勾选要打印的记录</div>
                )}
              </div>
              <div className="zoom-bar preview-zoom-bar">
                <button
                  className="icon-btn"
                  onClick={() => setPreviewZoom((z) => clamp(Math.round((z - 0.1) * 100) / 100, 0.3, 2))}
                  title="缩小"
                >
                  <Icon name="zoomOut" size={15} />
                </button>
                <span className="zoom-val">{Math.round(previewZoom * 100)}%</span>
                <button
                  className="icon-btn"
                  onClick={() => setPreviewZoom((z) => clamp(Math.round((z + 0.1) * 100) / 100, 0.3, 2))}
                  title="放大"
                >
                  <Icon name="zoomIn" size={15} />
                </button>
                <span className="zoom-sep" />
                <button className="icon-btn" onClick={fitPreviewZoom} title="适应宽度">
                  <Icon name="fit" size={15} />
                </button>
              </div>
            </main>
          )}
        </div>
      </div>

      <PrintRoot template={activeTemplate} pages={outputPages} />

      {zipReady && (
        <div className="zip-ready-mask" onClick={() => setZipReady(null)}>
          <div className="zip-ready-card" onClick={(e) => e.stopPropagation()}>
            <div className="zip-ready-title">压缩包已生成</div>
            <div className="zip-ready-desc">
              共 {zipReady.count} 张图片 · {(zipReady.size / 1024 / 1024).toFixed(2)} MB
            </div>
            <a
              className="btn btn-primary zip-ready-save"
              href={zipReady.url}
              download={zipReady.name}
              onClick={() => toast('已开始保存压缩包')}
            >
              保存压缩包
            </a>
            <button type="button" className="btn zip-ready-close" onClick={() => setZipReady(null)}>
              关闭
            </button>
          </div>
        </div>
      )}

      <input
        ref={sealInputRef}
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={onSealFileChange}
      />

      {templateModalOpen && (
        <TemplateModal
          onClose={() => setTemplateModalOpen(false)}
          templates={templates}
          activeId={activeTemplate.id}
          data={data}
          currentRecord={currentRecord}
          records={records}
          onSwitchTemplate={selectTemplate}
          onSaveTemplate={saveTemplate}
          onNewTemplate={newTemplate}
          onCreateTemplate={newTemplate}
          onUseScenarioTemplate={useScenarioTemplate}
          onUseEnterpriseTemplate={useEnterpriseTemplate}
          profile={profile}
          onGenerateFromFields={generateFromFields}
          onGenerateViewTemplate={generateViewTemplate}
          onImportTemplate={importTemplate}
          onRenameTemplate={renameTemplateById}
          onDuplicateTemplate={duplicateTemplate}
          onTrashTemplate={trashTemplate}
          onRestoreTemplate={restoreTemplate}
          onPurgeTemplate={purgeTemplate}
          onExportTemplate={exportTemplateById}
          onToast={toast}
          onAdminChanged={refreshAdminStatus}
          logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
          sealImage={doc.sealImage || ''}
          onToggleLockTemplate={toggleTemplateLockById}
          guideStep={tourStepKey}
        />
      )}

      {signTarget && (
        <SignaturePad
          key={`${signTarget.elId}:${signTarget.sigKey}`}
          title={`${signTarget.label} · 签名`}
          existing={activeTemplate.signatures?.[signTarget.elId]?.[signTarget.sigKey]?.dataUrl}
          onCancel={() => setSignTarget(null)}
          onConfirm={(dataUrl) => saveSignature(signTarget.elId, signTarget.sigKey, dataUrl)}
          onRemove={() => removeSignature(signTarget.elId, signTarget.sigKey)}
        />
      )}

      {signFlowOpen && (
        <SignFlowModal
          template={activeTemplate}
          records={records}
          currentRecord={currentRecord}
          selectedIds={selectedIds}
          signers={doc.signers || []}
          onAddSigner={addSigner}
          onUpdateSigner={updateSigner}
          onRemoveSigner={removeSigner}
          onEditSignerSignature={openSignerSignature}
          onBatchSign={applyBatchSignatures}
          onAddSignatureSlots={addSignatureSlots}
          webhook={doc.signFlowWebhook || ''}
          onChangeWebhook={changeSignFlowWebhook}
          onSyncSignTask={syncSignTaskSignatures}
          onArchiveSignedPdf={archiveSignedPdfFromTask}
          onClose={() => setSignFlowOpen(false)}
          onToast={toast}
        />
      )}

      {signerSignTarget && (
        <SignaturePad
          key={`signer:${signerSignTarget.id}:${signerSignTarget.updatedAt || 0}`}
          title={`签名人 · ${signerSignTarget.name}`}
          existing={signerSignTarget.signature}
          onCancel={() => setSignerSignTarget(null)}
          onConfirm={saveSignerSignature}
          onRemove={removeSignerSignature}
        />
      )}

      {userModalOpen && (
        <UserModal
          profile={profile}
          onChangeProfile={changeProfile}
          usage={usage}
          counts={{
            templates: templates.length,
            signers: (doc.signers || []).length,
            records: records.length,
          }}
          onClose={() => setUserModalOpen(false)}
          onOpenAdminConsole={() => {
            setUserModalOpen(false)
            setAdminConsoleOpen(true)
          }}
          onLogout={handleLogout}
          onToast={toast}
        />
      )}

      {adminConsoleOpen && (
        <AdminConsole
          profile={profile}
          tenantKey={profile.tenantKey || auth?.tenantKey || ''}
          onClose={() => setAdminConsoleOpen(false)}
          onToast={toast}
        />
      )}

      {tourOpen && (
        <OnboardingTour
          open={tourOpen}
          onStepChange={handleTourStep}
          onClose={() => {
            setTourOpen(false)
            setTourStepKey('')
            setTemplateModalOpen(false)
          }}
        />
      )}

      {toastMsg && (
        <div className="toast">
          <Icon name="check" size={14} />
          <span>{toastMsg}</span>
        </div>
      )}
    </>
  )
}
