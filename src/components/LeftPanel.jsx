import React, { useMemo, useRef, useState } from 'react'
import Icon from './Icon'
import { Sheet } from './PrintSheet'
import { ELEMENT_META } from '../lib/templates'
import { SCENARIO_CATEGORIES, scenarioTemplateCount } from '../lib/scenarioTemplates'
import { MODULE_CATEGORIES, buildModuleElements, collectModuleFields } from '../lib/modules'
import { getDemoDataset } from '../data/demo'
import { applyBrandLogoToTemplate } from '../data/brand'
import { recordLabel, sigKeyOf } from '../lib/utils'

function TemplateThumb({ template, record, records }) {
  const pxPerMm = 96 / 25.4
  const scale = 108 / (template.page.width * pxPerMm)
  const h = template.page.height * pxPerMm * scale
  return (
    <div className="thumb-frame" style={{ height: h }}>
      <div
        className="thumb-inner"
        style={{
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        <Sheet
          template={template}
          record={record}
          ctx={{ allRecords: records, recordCount: records.length, index: 0 }}
          sigKey={sigKeyOf(record)}
          mode="print"
        />
      </div>
    </div>
  )
}

const FIELD_TYPE_LABEL = {
  text: '文本',
  number: '数字',
  select: '单选',
  array: '明细',
  image: '图片',
}

export default function LeftPanel({
  tab,
  setTab,
  templates,
  activeId,
  activeTemplate,
  onSwitchTemplate,
  onNewTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onImportTemplate,
  onExportTemplate,
  onUseScenarioTemplate,
  data,
  selectedIds,
  onToggleRecord,
  onSelectAll,
  onSelectNone,
  onInsertField,
  onAddElement,
  onInsertModule,
  onRefreshData,
  onCollapse,
  logoKey,
  moduleCtx,
}) {
  const fileRef = useRef(null)
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState('all')
  const records = data.records || []
  const previewRecord = records[0] || {}

  const moduleFieldNames = useMemo(() => {
    const set = new Set()
    ;(moduleCtx?.fields || []).forEach((f) => {
      if (f?.name) set.add(f.name)
    })
    const rec = moduleCtx?.record || {}
    Object.entries(rec).forEach(([key, value]) => {
      set.add(key)
      if (Array.isArray(value)) {
        value.forEach((row) => {
          if (row && typeof row === 'object') Object.keys(row).forEach((k) => set.add(k))
        })
      }
    })
    return set
  }, [moduleCtx])
  const scenarioTotal = scenarioTemplateCount()
  const visibleCategories =
    category === 'all' ? SCENARIO_CATEGORIES : SCENARIO_CATEGORIES.filter((c) => c.key === category)

  const filteredRecords = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return records
    return records.filter((r) =>
      Object.values(r).some((v) => String(v || '').toLowerCase().includes(kw)),
    )
  }, [records, keyword])

  const handleImportFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const tpl = JSON.parse(String(reader.result))
        if (!tpl || !tpl.page || !Array.isArray(tpl.elements)) throw new Error('bad')
        onImportTemplate(tpl)
      } catch (err) {
        window.alert('导入失败：模板 JSON 格式不正确')
      }
      e.target.value = ''
    }
    reader.readAsText(file)
  }

  return (
    <aside className="left-panel">
      <div className="lp-tabs">
        <button className={tab === 'templates' ? 'active' : ''} onClick={() => setTab('templates')}>
          <Icon name="template" size={15} />
          模板
        </button>
        <button className={tab === 'data' ? 'active' : ''} onClick={() => setTab('data')}>
          <Icon name="database" size={15} />
          数据
        </button>
        <button className={tab === 'components' ? 'active' : ''} onClick={() => setTab('components')}>
          <Icon name="components" size={15} />
          组件
        </button>
        <button className={tab === 'modules' ? 'active' : ''} onClick={() => setTab('modules')}>
          <Icon name="module" size={15} />
          模块
        </button>
        <button className={tab === 'scenarios' ? 'active' : ''} onClick={() => setTab('scenarios')}>
          <Icon name="library" size={15} />
          场景
        </button>
        {onCollapse && (
          <button className="lp-collapse" onClick={onCollapse} title="收起面板">
            <Icon name="left" size={14} />
          </button>
        )}
      </div>

      {tab === 'templates' && (
        <div className="lp-body">
          <div className="lp-actions">
            <button className="btn btn-primary btn-block" onClick={onNewTemplate}>
              <Icon name="plus" size={15} />
              新建空白排版
            </button>
          </div>
          <div className="lp-section-title">
            <span>排版模板</span>
            <span className="muted">{templates.length} 个</span>
          </div>
          <div className="tpl-list">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className={`tpl-card ${tpl.id === activeId ? 'active' : ''}`}
                onClick={() => onSwitchTemplate(tpl.id)}
              >
                <TemplateThumb template={tpl} record={previewRecord} records={records} />
                <div className="tpl-meta">
                  <div className="tpl-name" title={tpl.name}>
                    {tpl.name}
                  </div>
                  <div className="tpl-sub">
                    {tpl.page.width}×{tpl.page.height}mm · {tpl.elements.length} 个元素
                    {tpl.builtin && <span className="tag tag-blue">内置</span>}
                  </div>
                </div>
                <div className="tpl-hover-actions">
                  <button
                    title="复制模板"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDuplicateTemplate(tpl.id)
                    }}
                  >
                    <Icon name="copy" size={14} />
                  </button>
                  {!tpl.builtin && (
                    <button
                      title="删除模板"
                      className="danger"
                      onClick={(e) => {
                        e.stopPropagation()
                        onDeleteTemplate(tpl.id)
                      }}
                    >
                      <Icon name="trash" size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="lp-footer-actions">
            <button className="btn btn-ghost" onClick={onExportTemplate} disabled={!activeTemplate}>
              <Icon name="download" size={14} />
              导出模板
            </button>
            <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" size={14} />
              导入模板
            </button>
            <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={handleImportFile} />
          </div>
        </div>
      )}

      {tab === 'modules' && (
        <div className="lp-body">
          <div className="scenario-hero">
            <div className="scenario-hero-title">
              <Icon name="module" size={14} />
              模块预制
            </div>
            <div className="scenario-hero-desc">
              模块会按当前选中的表格行和字段自动生成内容；点击后在页面上点击选择放置位置，放好后可整体拖动调整。
            </div>
          </div>
          {MODULE_CATEGORIES.map((cat) => (
            <div key={cat.key} className="sc-group">
              <div className="sc-group-head">
                <span className="sc-group-title">{cat.label}</span>
                <span className="sc-group-desc">{cat.desc}</span>
              </div>
              <div className="module-list">
                {cat.modules.map((mod) => {
                  const built = buildModuleElements(mod, moduleCtx)
                  const allFields = collectModuleFields(built).filter((name) => moduleFieldNames.has(name))
                  const usedFields = allFields.slice(0, 4)
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      className="module-card"
                      onClick={() => onInsertModule(mod)}
                    >
                      <span className="module-icon">
                        <Icon name={mod.icon || 'module'} size={16} />
                      </span>
                      <span className="module-main">
                        <span className="module-name">{mod.name}</span>
                        <span className="module-desc">{mod.desc}</span>
                        {usedFields.length > 0 && (
                          <span className="module-fields">
                            当前行字段：{usedFields.join('、')}
                            {allFields.length > 4 ? '…' : ''}
                          </span>
                        )}
                      </span>
                      <span className="module-add">
                        <Icon name="plus" size={14} />
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'scenarios' && (
        <div className="lp-body">
          <div className="scenario-hero">
            <div className="scenario-hero-title">
              <Icon name="library" size={14} />
              场景模板库
            </div>
            <div className="scenario-hero-desc">
              按业务场景挑选模板，点击即可添加到「我的模板」，字段可自由替换绑定。
            </div>
          </div>
          <div className="cat-chips">
            <button
              className={`cat-chip ${category === 'all' ? 'active' : ''}`}
              onClick={() => setCategory('all')}
            >
              全部<em>{scenarioTotal}</em>
            </button>
            {SCENARIO_CATEGORIES.map((c) => (
              <button
                key={c.key}
                className={`cat-chip ${category === c.key ? 'active' : ''}`}
                onClick={() => setCategory(c.key)}
              >
                {c.label}
                <em>{c.templates.length}</em>
              </button>
            ))}
          </div>
          {visibleCategories.map((cat) => (
            <div key={cat.key} className="sc-group">
              <div className="sc-group-head">
                <span className="sc-group-title">{cat.label}</span>
                <span className="sc-group-desc">{cat.desc}</span>
              </div>
              <div className="tpl-list">
                {cat.templates.map((sc) => {
                  const ds = getDemoDataset(sc.dataset)
                  const claimed = templates.some((t) => t.id === sc.id || t.scenarioId === sc.id)
                  return (
                    <div
                      key={sc.id}
                      className={`tpl-card sc-card ${claimed ? 'claimed' : ''}`}
                      onClick={() => onUseScenarioTemplate(sc)}
                    >
                      <TemplateThumb
                        template={applyBrandLogoToTemplate(sc, logoKey)}
                        record={ds.records[0]}
                        records={ds.records}
                      />
                      <div className="tpl-meta">
                        <div className="tpl-name" title={sc.name}>
                          {sc.name}
                        </div>
                        <div className="sc-desc">{sc.desc}</div>
                        <div className="tpl-sub">
                          {sc.page.width}×{sc.page.height}mm · {sc.elements.length} 个元素
                          {claimed ? (
                            <span className="tag tag-green">已添加</span>
                          ) : (
                            <span className="tag tag-blue">可领取</span>
                          )}
                        </div>
                      </div>
                      <button className="sc-use-btn" type="button">
                        {claimed ? '切换使用' : '使用模板'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'data' && (
        <div className="lp-body">
          <div className="source-card">
            <div className="source-row">
              <span className={`source-dot ${data.source === 'feishu' && !data.error ? 'live' : ''} ${data.error ? 'error' : ''}`} />
              <div className="source-info">
                <div className="source-name">
                  {data.source === 'feishu' ? '飞书多维表格' : '本地演示数据'}
                </div>
                <div className="source-table">{data.tableName}</div>
              </div>
              <button className="icon-btn" title="重新读取数据" onClick={onRefreshData}>
                <Icon name="refresh" size={15} />
              </button>
            </div>
            <div className="source-stats">
              <span>
                {records.length} 条记录
                {data.totalRecords > records.length ? ` / 共 ${data.totalRecords}` : ''}
              </span>
              <span>{data.fields?.length || 0} 个字段</span>
              <span>已选 {selectedIds.length}</span>
            </div>
          </div>

          {data.source === 'feishu' && (data.error || records.length === 0) && (
            <div className="data-notice">
              <div className="data-notice-title">
                {data.error ? '读取飞书数据失败' : '当前数据表暂无记录'}
              </div>
              <div className="data-notice-desc">
                {data.error
                  ? `${data.error}，请确认插件已获得当前多维表格的访问权限。`
                  : '请在多维表格中添加记录，插件会自动同步字段与记录。'}
              </div>
              <button className="btn btn-primary btn-block" onClick={onRefreshData}>
                <Icon name="refresh" size={14} />
                重新读取数据
              </button>
            </div>
          )}

          <div className="lp-section-title">
            <span>打印记录</span>
            <span className="link-group">
              <button className="text-btn" onClick={onSelectAll}>
                全选
              </button>
              <button className="text-btn" onClick={onSelectNone}>
                清空
              </button>
            </span>
          </div>
          <div className="search-box">
            <Icon name="search" size={14} />
            <input
              placeholder="搜索记录…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <div className="record-list">
            {filteredRecords.map((rec, i) => {
              const checked = selectedIds.includes(rec.__recordId) || selectedIds.includes(rec.recordId)
              const rid = rec.recordId || rec.__recordId
              return (
                <label key={rid || i} className={`record-item ${checked ? 'checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleRecord(rec.recordId || rec.__recordId)}
                  />
                  <span className="record-index">{records.indexOf(rec) + 1}</span>
                  <span className="record-main">
                    <span className="record-title">{recordLabel(rec, i)}</span>
                    <span className="record-sub">
                      {rec['供应商'] || rec['客户名称'] || rec['入库日期'] || rec['报销日期'] || rec['入职日期'] || rec['申领日期'] || '—'}
                    </span>
                  </span>
                </label>
              )
            })}
            {filteredRecords.length === 0 && <div className="empty-hint">没有匹配的记录</div>}
          </div>

          <div className="lp-section-title">
            <span>字段 · 点击插入</span>
            <span className="muted">支持 {'{{字段}}'}</span>
          </div>
          <div className="field-list">
            {(data.fields || []).map((f) => (
              <button key={f.id || f.name} className="field-item" onClick={() => onInsertField(f)}>
                <span className="field-type">{FIELD_TYPE_LABEL[f.type] || '字段'}</span>
                <span className="field-name">{f.name}</span>
                <span className="field-add">
                  <Icon name="plus" size={13} />
                </span>
              </button>
            ))}
          </div>
          <div className="token-tip">
            <div className="token-tip-title">特殊变量</div>
            <code>{'{{__count}}'}</code> 记录总数 · <code>{'{{__index}}'}</code> 当前页码 ·{' '}
            <code>{'{{__today}}'}</code> 今天日期
          </div>
        </div>
      )}

      {tab === 'components' && (
        <div className="lp-body">
          <div className="lp-section-title">
            <span>拖入排版元素</span>
            <span className="muted">点击添加</span>
          </div>
          <div className="comp-grid">
            {ELEMENT_META.map((m) => (
              <button key={m.type} className="comp-card" onClick={() => onAddElement(m.type)}>
                <span className="comp-icon">
                  <Icon name={m.icon} size={20} />
                </span>
                <span className="comp-label">{m.label}</span>
                <span className="comp-desc">{m.desc}</span>
              </button>
            ))}
          </div>
          <div className="tips-card">
            <div className="tips-title">
              <Icon name="sparkle" size={14} />
              使用技巧
            </div>
            <ul>
              <li>拖动画布中的元素可自由排版，拖动边角可缩放。</li>
              <li>文本中写 {'{{字段名}}'} 即可在打印时替换为记录数据。</li>
              <li>表格元素支持「明细数组」和「整表记录」两种数据源。</li>
              <li>选中元素后按 Delete 删除，方向键微调 1mm，Shift+方向键 5mm。</li>
              <li>「模块」页签提供表头、信息栏、明细表、签章栏、页脚等预制组合，一键插入。</li>
              <li>「签名区」组件在预览时可点击手写签名，每条记录分别保存。</li>
              <li>点击右上角「退出」返回预览，再点「打印 / 导出 PDF」输出。</li>
            </ul>
          </div>
        </div>
      )}
    </aside>
  )
}
