import React, { useMemo, useState } from 'react'
import Icon from './Icon'
import { Sheet } from './PrintSheet'
import { SCENARIO_CATEGORIES } from '../lib/scenarioTemplates'
import { getTemplateDataset } from '../lib/exampleData'
import { applyBrandLogoToTemplate } from '../data/brand'

const PX_PER_MM = 96 / 25.4

const TABS = [
  { key: 'create', label: '创建模板' },
  { key: 'draft', label: '草稿' },
  { key: 'mine', label: '我的模板' },
  { key: 'enterprise', label: '企业模板' },
  { key: 'share', label: '分享模板' },
  { key: 'recommend', label: '推荐模板' },
  { key: 'store', label: '模板商城' },
]

const STORE_CATS = ['全部', '通用', '销售', '采购', '仓储', '财务', '人事', '行政', '行业']

const CREATE_CARDS = [
  { key: 'blank', title: '新建空白记录模板', desc: '从空白页开始排版', icon: 'plus', tone: 'blue' },
  { key: 'fields', title: '按字段生成模板', desc: '自动带出当前表的字段和值', icon: 'table', tone: 'indigo' },
  { key: 'view', title: '新建视图模板', desc: '将视图中的多条记录合成一份', icon: 'module', tone: 'purple' },
  { key: 'ai', title: 'AI 智能生成模板', desc: '描述需求，一键生成排版', icon: 'sparkle', tone: 'teal' },
]

function TemplateThumb({ template, record, records, sealImage }) {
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
          ctx={{ allRecords: records, recordCount: records.length, index: 0, sealImage }}
          mode="print"
        />
      </div>
    </div>
  )
}

function TemplateCard({ item, badge, onUse, onSave, sealImage }) {
  const { template, record, records, category, isDraft } = item
  return (
    <div className="tm-card" onClick={onUse}>
      <div className="tm-thumb">
        {badge && <span className="tm-badge">{badge}</span>}
        <TemplateThumb template={template} record={record} records={records} sealImage={sealImage} />
      </div>
      <div className="tm-card-name" title={template.name}>
        {template.name}
      </div>
      <div className="tm-card-foot">
        <span className="tm-card-cat">{category || '通用'}</span>
        <div className="tm-card-actions">
          {isDraft && onSave && (
            <button
              type="button"
              className="tm-save-btn"
              onClick={(e) => {
                e.stopPropagation()
                onSave()
              }}
            >
              保存
            </button>
          )}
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
  onGenerateFromFields,
  onGenerateViewTemplate,
  onToast,
  logoKey,
  sealImage,
}) {
  const [tab, setTab] = useState('create')
  const [query, setQuery] = useState('')
  const [cat, setCat] = useState('全部')

  const scenarioItems = useMemo(
    () =>
      SCENARIO_CATEGORIES.flatMap((c) =>
        c.templates
          .filter((sc) => !sc.builtin)
          .map((sc) => {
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
      ),
    [logoKey],
  )

  const myItems = useMemo(
    () =>
      (templates || []).map((t) => {
        const ds = getTemplateDataset(t)
        return {
          key: t.id,
          template: t,
          source: 'mine',
          category: t.builtin ? '通用' : t.draft ? '草稿' : '我的',
          isDraft: !!t.draft,
          record: ds.records[0] || {},
          records: ds.records,
        }
      }),
    [templates],
  )

  const draftItems = useMemo(() => myItems.filter((x) => x.isDraft), [myItems])
  const savedMineItems = useMemo(() => myItems.filter((x) => !x.isDraft), [myItems])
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
          const badge = opts.badge ? opts.badge(item, i) : ''
          return (
            <TemplateCard
              key={item.key}
              item={item}
              badge={badge}
              onUse={() => handleUse(item)}
              onSave={() => onSaveTemplate?.(item.template.id)}
              sealImage={sealImage}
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

          {tab === 'draft' && (
            <>
              <div className="tm-search">
                <Icon name="search" size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索草稿"
                />
              </div>
              {renderCards(
                draftItems.filter(matchQuery).map((item) => ({ ...item, active: item.template.id === activeId })),
                { badge: () => '草稿' },
              )}
            </>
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
                savedMineItems.filter(matchQuery).map((item) => ({ ...item, active: item.template.id === activeId })),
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
