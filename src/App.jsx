import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import TopBar from './components/TopBar.jsx'
import SidebarView from './components/SidebarView.jsx'
import TemplateModal from './components/TemplateModal.jsx'
import LeftPanel from './components/LeftPanel.jsx'
import RightPanel from './components/RightPanel.jsx'
import CanvasPage from './components/CanvasPage.jsx'
import SignaturePad from './components/SignaturePad.jsx'
import SignFlowModal from './components/SignFlowModal.jsx'
import UserModal from './components/UserModal.jsx'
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
import { SCENARIO_CATEGORIES } from './lib/scenarioTemplates.js'
import { buildModuleElements, getModuleBounds } from './lib/modules.js'
import { adaptTemplateToData } from './lib/adaptTemplate.js'
import { adjustModuleSpacing, adjustLineHeight, scaleTemplateFonts, fitOnePage, perfectLayout, applyPageMargin } from './lib/autoLayout.js'
import { getTemplateDataset } from './lib/exampleData.js'
import { TEXT_STYLE, buildBlankTemplate, builtinTemplates, makeElement } from './lib/templates.js'
import { clamp, downloadJson, round, sigKeyOf, uid } from './lib/utils.js'
import { loadFeishuTable, watchFeishuEvents, getFeishuSelectedRecordIds, getFeishuUserProfile } from './lib/feishu.js'

const STORAGE_KEY = 'paiban.print.templates.v1'
const STORAGE_VERSION = 5
const PROFILE_KEY = 'paiban.profile.v1'
const USAGE_KEY = 'paiban.usage.v1'
const PX_PER_MM = 96 / 25.4

function loadProfile() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null')
    if (parsed && typeof parsed === 'object') {
      return {
        name: parsed.name || '企业用户',
        avatar: parsed.avatar || '',
        company: parsed.company || '',
      }
    }
  } catch (e) {
    // ignore
  }
  return { name: '企业用户', avatar: '', company: '' }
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
  const templates = parsed.templates.map((t) => {
    if (t.builtin && builtinById.has(t.id)) {
      const fresh = builtinById.get(t.id)
      return { ...fresh, name: t.name || fresh.name }
    }
    if (t.scenarioId && freshScenarios.has(t.scenarioId)) {
      const fresh = structuredClone(freshScenarios.get(t.scenarioId))
      return {
        ...fresh,
        id: t.id,
        name: t.name || fresh.name,
        builtin: false,
        scenarioId: t.scenarioId,
        draft: t.draft !== undefined ? t.draft : true,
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
  const [signerSignTarget, setSignerSignTarget] = useState(null)
  const [userModalOpen, setUserModalOpen] = useState(false)
  const [profile, setProfile] = useState(loadProfile)
  const [usage, setUsage] = useState(loadUsage)

  useEffect(() => {
    let cancelled = false
    getFeishuUserProfile()
      .then((info) => {
        if (cancelled || !info) return
        setProfile((p) => {
          const next = { ...p }
          let changed = false
          if (info.name && (!p.name || p.name === '企业用户')) {
            next.name = info.name
            changed = true
          }
          if (info.avatar && !p.avatar) {
            next.avatar = info.avatar
            changed = true
          }
          if (info.company && !p.company) {
            next.company = info.company
            changed = true
          }
          if (!changed) return p
          try {
            localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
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
  const [zoom, setZoom] = useState(0.9)
  const [previewZoom, setPreviewZoom] = useState(0.9)
  const [toastMsg, setToastMsg] = useState('')
  const viewportWidth = useViewportWidth()
  const isNarrow = viewportWidth <= 860
  const [leftOpen, setLeftOpen] = useState(false)
  const [rightOpen, setRightOpen] = useState(false)
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const viewportRef = useRef(null)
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
          if (valid.length) setSelectedIds(valid)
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
    (updater, options) => {
      history.update((d) => ({
        ...d,
        templates: d.templates.map((t) => (t.id === d.activeId ? updater(t) : t)),
      }), options)
    },
    [history],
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
    const t = setTimeout(fitZoom, 60)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.activeId, mode, isNarrow])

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

  const insertField = useCallback(
    (field) => {
      let el
      if (field.type === 'image') {
        el = makeElement('image', { field: field.name })
      } else if (field.type === 'array') {
        const base = makeElement('table')
        base.table = { ...base.table, mode: 'array', field: field.name, showSeq: true }
        base.w = Math.min(base.w, activeTemplate.page.width - 24)
        el = base
      } else {
        el = makeElement('text', { text: `{{${field.name}}}`, w: Math.min(70, activeTemplate.page.width - 30), h: 7 })
      }
      addElementWith(el)
      toast(`已插入字段「${field.name}」`)
    },
    [activeTemplate, addElementWith, toast],
  )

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
        ...structuredClone(src),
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
      const next = { ...p, ...patch }
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(next))
      } catch (e) {
        // ignore
      }
      return next
    })
  }, [])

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
      }))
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
      })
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
      })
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
      })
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

  const newTemplate = useCallback(() => {
    const tpl = buildBlankTemplate(activeTemplate?.dataset || 'inventory')
    const existing = new Set(templates.map((t) => t.name))
    if (existing.has(tpl.name)) {
      let n = 2
      while (existing.has(`${tpl.name} ${n}`)) n += 1
      tpl.name = `${tpl.name} ${n}`
    }
    history.update((d) => ({ ...d, templates: [...d.templates, tpl], activeId: tpl.id }))
    setSelectedElementId(null)
    setLeftTab('templates')
    if (isNarrow) setLeftOpen(false)
    toast('已新建空白排版')
  }, [activeTemplate, history, templates, toast, isNarrow])

  const duplicateTemplate = useCallback(
    (id) => {
      const src = templates.find((t) => t.id === id)
      if (!src) return
      const copy = structuredClone(src)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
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

  const deleteTemplate = useCallback(
    (id) => {
      const tpl = templates.find((t) => t.id === id)
      if (!tpl || tpl.builtin) return
      if (!window.confirm(`确定删除模板「${tpl.name}」吗？`)) return
      history.update((d) => {
        const next = d.templates.filter((t) => t.id !== id)
        return {
          ...d,
          templates: next,
          activeId: d.activeId === id ? next[0]?.id : d.activeId,
        }
      })
      setSelectedElementId(null)
      toast('模板已删除')
    },
    [history, templates, toast],
  )

  const importTemplate = useCallback(
    (tpl) => {
      const copy = applyBrandLogoToTemplate(structuredClone(tpl), doc.logoKey)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
      delete copy.scenarioId
      copy.dataset = copy.dataset || 'inventory'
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
      const copy = applyBrandLogoToTemplate(structuredClone(sc), doc.logoKey)
      copy.id = uid('tpl')
      copy.builtin = false
      copy.draft = true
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
    adapted.id = uid('tpl')
    adapted.builtin = false
    adapted.draft = true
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
        templates: d.templates.map((t) => (t.id === targetId ? { ...t, draft: false } : t)),
      }))
      toast(`已保存「${tpl.name}」到「我的模板」`)
    },
    [doc.activeId, templates, history, toast],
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

  const handlePrint = useCallback(() => {
    bumpUsage('prints', 1)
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
  }, [mode, activeTemplate, bumpUsage])

  const handleDownload = useCallback(() => {
    toast('在打印对话框中选择「另存为 PDF」即可下载')
    handlePrint()
  }, [handlePrint, toast])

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

  const previewFit = useMemo(() => {
    if (!activeTemplate) return 1
    const pagePxW = activeTemplate.page.width * PX_PER_MM
    const avail = Math.max(180, viewportWidth - (isNarrow ? 26 : 96))
    return Math.round(Math.min(1, Math.max(0.25, avail / pagePxW)) * 100) / 100
  }, [activeTemplate, viewportWidth, isNarrow])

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isNarrow, doc.activeId, activeTemplate.page.width])

  return (
    <>
      <div id="app-shell" className="app-shell">
        {!(isNarrow && mode === 'preview') && (
          <TopBar
            template={activeTemplate}
            onRenameTemplate={(name) => updateTemplateMeta({ name })}
            mode={mode}
            setMode={(m) => {
              setMode(m)
              if (m === 'preview') setSelectedElementId(null)
              else setSignTarget(null)
              setLeftOpen(false)
              setRightOpen(false)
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

        <div className="workspace">
          {!isNarrow && leftCollapsed && (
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
            className={`panel-slot left-slot ${isNarrow ? 'drawer' : ''} ${
              isNarrow && leftOpen ? 'open' : ''
            } ${!isNarrow && leftCollapsed ? 'collapsed' : ''}`}
          >
            <LeftPanel
            tab={leftTab}
            setTab={setLeftTab}
            data={data}
            selectedIds={selectedIds}
            onToggleRecord={toggleRecord}
            onSelectAll={selectAllRecords}
            onSelectNone={selectNoneRecords}
            onInsertField={insertField}
            onAddElement={addElement}
            onInsertModule={insertModule}
            onRefreshData={refreshData}
            onCollapse={() => {
              if (isNarrow) setLeftOpen(false)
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
          </div>

          {isNarrow && (leftOpen || rightOpen) && (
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
                  <span className="canvas-subhint">拖动元素排版 · 选中后右角缩放 · Delete 删除</span>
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

              <div className={`panel-slot right-slot ${isNarrow ? 'drawer' : ''} ${isNarrow && rightOpen ? 'open' : ''}`}>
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
                  sealImage={doc.sealImage || ''}
                  onImportSeal={() => pickSeal()}
                  onOpenSignFlow={() => setSignFlowOpen(true)}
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
              previewZoom={previewZoom}
              setPreviewZoom={setPreviewZoom}
              onFitZoom={fitPreviewZoom}
              onToggleZoom={togglePreviewZoom}
              scope={printScope}
              setScope={setPrintScope}
              matchedFields={matchedFields}
              totalFields={templateFields.length}
              missingFields={missingFields}
              onOpenDrawer={() => {
                setLeftOpen(true)
                setRightOpen(false)
              }}
              onOpenTemplates={() => setTemplateModalOpen(true)}
              onOpenSignFlow={() => setSignFlowOpen(true)}
              onAdaptTemplate={adaptActiveTemplate}
              profile={profile}
              onOpenUser={() => setUserModalOpen(true)}
              onEdit={() => {
                setMode('design')
                setSelectedElementId(null)
                setSignTarget(null)
                setLeftOpen(false)
                setRightOpen(false)
              }}
              onPrint={handlePrint}
              onDownload={handleDownload}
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
            <main className="preview-viewport">
              <div className="preview-toolbar">
                <div className="preview-toolbar-left">
                  <span className="preview-title">打印预览</span>
                  <span className="preview-desc">
                    共 {pages.length} 页 · 纸张 {activeTemplate.page.width}×{activeTemplate.page.height}mm
                    {activeTemplate.singlePage ? ' · 整表汇总模式' : ' · 每条记录一页'}
                  </span>
                </div>
                <div className="preview-toolbar-right">
                  <span className="preview-tip">提示：点击虚线签名区可手写或上传签名照片；点「签名协作」可批量签单与发送飞书通知</span>
                  <button
                    className="btn btn-ghost tb-signflow-btn"
                    onClick={() => setSignFlowOpen(true)}
                    title="管理签名人、批量签单、发送飞书签单通知"
                  >
                    <Icon name="signature" size={14} />
                    签名协作
                  </button>
                  <button
                    className="btn btn-ghost tb-adapt-btn"
                    onClick={adaptActiveTemplate}
                    title="按当前多维表格的字段结构自动适配当前模板"
                  >
                    <Icon name="sparkle" size={14} />
                    适配当前表
                  </button>
                  <button className="btn btn-primary" onClick={handlePrint}>
                    <Icon name="print" size={15} />
                    打印 / 导出 PDF
                  </button>
                </div>
              </div>
              <div className="preview-mobile-hint">双击页面放大 / 缩小 · 左右滑动查看 · 右下角可缩放或点「适应宽度」</div>
              <div className="preview-scroll">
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
                  pages.map((p, i) => (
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

      <PrintRoot template={activeTemplate} pages={pages} />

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
          onUseScenarioTemplate={useScenarioTemplate}
          onGenerateFromFields={generateFromFields}
          onGenerateViewTemplate={generateViewTemplate}
          onToast={toast}
          logoKey={doc.logoKey || DEFAULT_LOGO_KEY}
          sealImage={doc.sealImage || ''}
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
          onToast={toast}
        />
      )}

      {toastMsg && <div className="toast">{toastMsg}</div>}
    </>
  )
}
