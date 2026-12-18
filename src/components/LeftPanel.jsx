import React, { useMemo, useState } from 'react'
import Icon from './Icon'
import { ELEMENT_META } from '../lib/templates'
import { MODULE_CATEGORIES, buildModuleElements, collectModuleFields } from '../lib/modules'
import { recordLabel } from '../lib/utils'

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
  moduleCtx,
  hasSeal,
  onImportSeal,
}) {
  const [keyword, setKeyword] = useState('')
  const [moduleCat, setModuleCat] = useState('all')
  const records = data.records || []
  const totalModules = useMemo(
    () => MODULE_CATEGORIES.reduce((sum, cat) => sum + cat.modules.length, 0),
    [],
  )
  const visibleCats = useMemo(
    () => (moduleCat === 'all' ? MODULE_CATEGORIES : MODULE_CATEGORIES.filter((c) => c.key === moduleCat)),
    [moduleCat],
  )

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

  const filteredRecords = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return records
    return records.filter((r) =>
      Object.values(r).some((v) => String(v || '').toLowerCase().includes(kw)),
    )
  }, [records, keyword])

  return (
    <aside className="left-panel">
      <div className="lp-tabs">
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
        {onCollapse && (
          <button className="lp-collapse" onClick={onCollapse} title="收起面板">
            <Icon name="left" size={14} />
          </button>
        )}
      </div>

      {tab === 'modules' && (
        <div className="lp-body">
          <div className="scenario-hero">
            <div className="scenario-hero-title">
              <Icon name="module" size={14} />
              模块库
              <span className="module-total">{totalModules} 个</span>
            </div>
            <div className="scenario-hero-desc">
              模块按当前行数据自动生成；点击后自动预置推荐位置，移动时自动吸附对齐已有元素与页边距，点击放置。
            </div>
          </div>
          <div className="module-cats">
            <button
              type="button"
              className={`module-cat-btn ${moduleCat === 'all' ? 'active' : ''}`}
              onClick={() => setModuleCat('all')}
            >
              全部
              <span className="module-cat-count">{totalModules}</span>
            </button>
            {MODULE_CATEGORIES.map((cat) => (
              <button
                key={cat.key}
                type="button"
                className={`module-cat-btn ${moduleCat === cat.key ? 'active' : ''}`}
                onClick={() => setModuleCat(cat.key)}
              >
                {cat.label}
                <span className="module-cat-count">{cat.modules.length}</span>
              </button>
            ))}
          </div>
          {visibleCats.map((cat) => (
            <div key={cat.key} className="sc-group">
              <div className="sc-group-head module-cat-head">
                <span className="sc-group-title">
                  {cat.label}
                  <span className="module-cat-num">{cat.modules.length}</span>
                </span>
                <span className="sc-group-desc">{cat.desc}</span>
              </div>
              <div className="module-list">
                {cat.modules.map((mod) => {
                  const built = buildModuleElements(mod, moduleCtx)
                  const allFields = collectModuleFields(built).filter((name) => moduleFieldNames.has(name))
                  const usedFields = allFields.slice(0, 4)
                  const needSeal = mod.requiresSeal && !hasSeal
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      className={`module-card ${needSeal ? 'needs-seal' : ''}`}
                      onClick={() => onInsertModule(mod)}
                    >
                      <span className="module-icon">
                        <Icon name={mod.icon || 'module'} size={16} />
                      </span>
                      <span className="module-main">
                        <span className="module-name">{mod.name}</span>
                        <span className="module-desc">{mod.desc}</span>
                        {needSeal ? (
                          <span className="module-fields module-need-seal">需先导入印章图片</span>
                        ) : (
                          usedFields.length > 0 && (
                            <span className="module-fields">
                              当前行字段：{usedFields.join('、')}
                              {allFields.length > 4 ? '…' : ''}
                            </span>
                          )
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
            {ELEMENT_META.map((m) => {
              const needSeal = m.type === 'seal' && !hasSeal
              return (
                <button key={m.type} className="comp-card" onClick={() => onAddElement(m.type)}>
                  <span className="comp-icon">
                    <Icon name={m.icon} size={20} />
                  </span>
                  <span className="comp-label">{m.label}</span>
                  <span className="comp-desc">{needSeal ? '需先导入印章图片' : m.desc}</span>
                </button>
              )
            })}
          </div>
          <div className="seal-import-card">
            <div className="seal-import-main">
              <div className="seal-import-title">
                <Icon name="seal" size={14} />
                电子印章
              </div>
              <div className="seal-import-desc">
                {hasSeal ? '已导入印章，可在画布中直接添加或使用「公司印章」模块。' : '使用印章前需先导入透明底印章图片（PNG）。'}
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onImportSeal}>
              {hasSeal ? '更换印章' : '导入印章'}
            </button>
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
