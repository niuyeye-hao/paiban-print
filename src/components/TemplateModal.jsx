import React, { useMemo, useState } from 'react'
import Icon from './Icon'
import { Sheet } from './PrintSheet'
import { SCENARIO_CATEGORIES } from '../lib/scenarioTemplates'
import { getDemoDataset } from '../data/demo'

const PX_PER_MM = 96 / 25.4

const TABS = [
  { key: 'create', label: '创建模板' },
  { key: 'mine', label: '我的模板' },
  { key: 'enterprise', label: '企业模板' },
  { key: 'share', label: '分享模板' },
  { key: 'recommend', label: '推荐模板' },
  { key: 'store', label: '模板商城' },
]

const SCENARIO_TAG = {
  'sc-purchase-order': '采购',
  'sc-stock-out': '仓储',
  'sc-stocktake': '仓储',
  'sc-expense': '财务',
  'sc-payment': '财务',
  'sc-expense-summary': '财务',
  'sc-application': '人事',
  'sc-onboarding': '人事',
  'sc-payslip': '人事',
  'sc-requisition': '行政',
  'sc-certificate': '人事',
  'sc-attendance': '行政',
}

const STORE_CATS = ['全部', '通用', '采购', '仓储', '财务', '人事', '行政']

const CREATE_CARDS = [
  { key: 'blank', title: '新建空白记录模板', desc: '从空白页开始排版', icon: 'plus', tone: 'blue' },
  { key: 'fields', title: '按字段生成模板', desc: '自动带出当前表的字段和值', icon: 'table', tone: 'indigo' },
  { key: 'view', title: '新建视图模板', desc: '将视图中的多条记录合成一份', icon: 'module', tone: 'purple' },
  { key: 'ai', title: 'AI 智能生成模板', desc: '描述需求，一键生成排版', icon: 'sparkle', tone: 'teal' },
]

function templateFieldNames(tpl) {
  const names = new Set()
  const addText = (s) => {
    if (typeof s !== 'string') return
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g
    let m
    while ((m = re.exec(s))) {
      const n = m[1].trim()
      if (n && !n.startsWith('__')) names.add(n)
    }
  }
  ;(tpl?.elements || []).forEach((el) => {
    addText(el.text)
    addText(el.data)
    if (typeof el.field === 'string' && el.field) names.add(el.field)
    if (el.table) {
      if (typeof el.table.field === 'string' && el.table.field) names.add(el.table.field)
      if (el.table.mode !== 'array') {
        ;(el.table.columns || []).forEach((c) => {
          if (c.field) names.add(c.field)
        })
      }
    }
  })
  return [...names]
}

function TemplateThumb({ template, record, records }) {
  const pw = template.page.width * PX_PER_MM
  const ph = template.page.height * PX_PER_MM
  const scale = Math.min(100 / pw, 82 / ph)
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
          ctx={{ allRecords: records, recordCount: records.length, index: 0 }}
          mode="print"
        />
      </div>
    </div>
  )
}

function TemplateCard({ item, matched, total, badge, onUse }) {
  const { template, record, records, category } = item
  return (
    <div className="tm-card" onClick={onUse}>
      <div className="tm-thumb">
        <span className="tm-watermark">
          <span className="tm-wm-logo">
            <Icon name="page" size={9} />
          </span>
          智能排版打印
        </span>
        {badge && <span className="tm-badge">{badge}</span>}
        <TemplateThumb template={template} record={record} records={records} />
      </div>
      <div className="tm-card-name" title={template.name}>
        {template.name}
      </div>
      <div className="tm-card-sub">
        {total ? `匹配 ${matched}/${total} 个字段` : '无需绑定字段'}
      </div>
      <div className="tm-card-foot">
        <span className="tm-card-cat">{category || '通用'}</span>
        <button
          type="button"
          className="tm-use-btn"
          onClick={(e) => {
            e.stopPropagation()
            onUse()
          }}
        >
          使用
        </button>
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
  onNewTemplate,
  onUseScenarioTemplate,
  onGenerateFromFields,
  onGenerateViewTemplate,
  onToast,
}) {
  const [tab, setTab] = useState('create')
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('全部')

  const fieldSet = useMemo(() => new Set((data.fields || []).map((f) => f.name)), [data.fields])

  const matchOf = (tpl) => {
    const names = templateFieldNames(tpl)
    if (!names.length) return { matched: 0, total: 0 }
    const matched = fieldSet.size ? names.filter((n) => fieldSet.has(n)).length : names.length
    return { matched, total: names.length }
  }

  const scenarioItems = useMemo(
    () =>
      SCENARIO_CATEGORIES.flatMap((c) =>
        c.templates.map((sc) => {
          const ds = getDemoDataset(sc.dataset || 'inventory')
          return {
            key: sc.id,
            template: sc,
            source: 'scenario',
            category: SCENARIO_TAG[sc.id] || c.label,
            record: ds.records[0] || {},
            records: ds.records || [],
          }
        }),
      ),
    [],
  )

  const myItems = useMemo(
    () =>
      (templates || []).map((t) => ({
        key: t.id,
        template: t,
        source: 'mine',
        category: t.builtin ? '通用' : '我的',
        record: currentRecord || records?.[0] || {},
        records: records || [],
      })),
    [templates, currentRecord, records],
  )

  const enterpriseItems = useMemo(() => myItems.filter((x) => x.template.builtin), [myItems])

  const kw = query.trim().toLowerCase()
  const matchQuery = (item) =>
    !kw ||
    String(item.template.name || '').toLowerCase().includes(kw) ||
    String(item.template.desc || '').toLowerCase().includes(kw)

  const recommendItems = scenarioItems.filter(matchQuery)
  const storeItems = [...enterpriseItems, ...scenarioItems].filter((item) => {
    if (!matchQuery(item)) return false
    if (cat === '全部') return true
    return item.category === cat
  })

  const handleUse = (item) => {
    if (item.source === 'scenario') onUseScenarioTemplate?.(item.template)
    else onSwitchTemplate?.(item.template.id)
    onClose?.()
  }

  const handleCreate = (key) => {
    if (key === 'blank') {
      onNewTemplate?.()
      onClose?.()
    } else if (key === 'fields') {
      onGenerateFromFields?.()
      onClose?.()
    } else if (key === 'view') {
      onGenerateViewTemplate?.()
      onClose?.()
    } else {
      onToast?.('AI 智能生成暂未接入，可先使用「按字段生成模板」')
    }
  }

  const renderCards = (items, opts = {}) => {
    if (!items.length) {
      return (
        <div className="tm-empty">
          <Icon name="template" size={24} />
          <div className="tm-empty-title">暂无匹配的模板</div>
          <div className="tm-empty-desc">换个关键词，或到「创建模板」新建一个排版</div>
        </div>
      )
    }
    return (
      <div className="tm-grid">
        {items.map((item, i) => {
          const { matched, total } = matchOf(item.template)
          const badge = opts.badge ? opts.badge(item, i) : ''
          return (
            <TemplateCard
              key={item.key}
              item={item}
              matched={matched}
              total={total}
              badge={badge}
              onUse={() => handleUse(item)}
            />
          )
        })}
      </div>
    )
  }

  return (
    <div
      className="tm-mask"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      <div className="tm-modal" role="dialog" aria-modal="true">
        <header className="tm-head">
          <div className="tm-title">选择模板</div>
          <button className="icon-btn tm-close" onClick={onClose} title="关闭">
            <Icon name="close" size={16} />
          </button>
        </header>
        <div className="tm-tabs">
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`tm-tab ${tab === t.key ? 'active' : ''}`}
              onClick={() => {
                setTab(t.key)
                setQuery('')
                setCat('全部')
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="tm-body">
          {tab === 'create' && (
            <div className="tm-create-grid">
              {CREATE_CARDS.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  className={`tm-create-card tone-${c.tone}`}
                  onClick={() => handleCreate(c.key)}
                >
                  <span className="tm-create-icon">
                    <Icon name={c.icon} size={26} />
                  </span>
                  <span className="tm-create-title">{c.title}</span>
                  <span className="tm-create-desc">{c.desc}</span>
                </button>
              ))}
            </div>
          )}

          {tab === 'mine' && (
            <>
              <div className="tm-search">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索我的模板"
                />
              </div>
              {renderCards(
                myItems.filter(matchQuery).map((item) => ({ ...item, active: item.template.id === activeId })),
              )}
            </>
          )}

          {tab === 'enterprise' && (
            <>
              <div className="tm-search">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索企业模板"
                />
              </div>
              {renderCards(enterpriseItems.filter(matchQuery))}
            </>
          )}

          {tab === 'share' && (
            <>
              <div className="tm-search">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索分享模板"
                />
              </div>
              {renderCards(scenarioItems.filter(matchQuery), { badge: () => '分享' })}
            </>
          )}

          {tab === 'recommend' && (
            <>
              <div className="tm-search">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索模板"
                />
              </div>
              {renderCards(recommendItems, {
                badge: (item, i) => (i < 3 ? '推荐' : ''),
              })}
            </>
          )}

          {tab === 'store' && (
            <>
              <div className="tm-search">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索模板名称或简介"
                />
              </div>
              <div className="tm-chips">
                {STORE_CATS.map((c) => (
                  <button
                    key={c}
                    className={`tm-chip ${cat === c ? 'active' : ''}`}
                    onClick={() => setCat(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              {renderCards(storeItems)}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
