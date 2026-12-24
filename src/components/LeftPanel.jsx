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
  link: '关联',
}

const FIELD_TYPE_ICON = {
  text: 'text',
  number: 'text',
  select: 'text',
  array: 'table',
  image: 'image',
  link: 'link',
}

const SYSTEM_VARS = [
  ['当前日期', '当前日期'],
  ['当前时间', '当前时间'],
  ['页码', '页码'],
  ['总页数', '总页数'],
  ['记录数', '记录数'],
  ['模板名', '模板名'],
]

export default function LeftPanel({
  tab,
  setTab,
  variant = 'default',
  data,
  selectedIds,
  onToggleRecord,
  onSelectAll,
  onSelectNone,
  onInsertField,
  onInsertVariable,
  onInsertSeq,
  onAddElement,
  onInsertModule,
  onRefreshData,
  onCollapse,
  onOpenTemplates,
  moduleCtx,
  hasSeal,
  onImportSeal,
  onToast,
}) {
  const isRef = variant === 'ref'
  const [keyword, setKeyword] = useState('')
  const [fieldKeyword, setFieldKeyword] = useState('')
  const [fieldTab, setFieldTab] = useState('field')
  const [loopOpen, setLoopOpen] = useState({})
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

  const allFields = data.fields || []
  const loopFields = useMemo(
    () => allFields.filter((f) => f.type === 'array' || f.type === 'link'),
    [allFields],
  )
  const plainFields = useMemo(
    () => allFields.filter((f) => f.type !== 'array' && f.type !== 'link'),
    [allFields],
  )
  const fieldKw = fieldKeyword.trim().toLowerCase()
  const filteredPlain = useMemo(
    () => (fieldKw ? plainFields.filter((f) => f.name.toLowerCase().includes(fieldKw)) : plainFields),
    [plainFields, fieldKw],
  )
  const filteredLoop = useMemo(
    () => (fieldKw ? loopFields.filter((f) => f.name.toLowerCase().includes(fieldKw)) : loopFields),
    [loopFields, fieldKw],
  )
  const filteredSystem = useMemo(
    () =>
      fieldKw
        ? SYSTEM_VARS.filter(([key, label]) => `${key}${label}`.toLowerCase().includes(fieldKw))
        : SYSTEM_VARS,
    [fieldKw],
  )

  const copyToken = (token) => {
    try {
      navigator.clipboard?.writeText(token)
      onToast?.(`已复制 ${token}，可在画布的文本框或表格单元格粘贴该变量`)
    } catch (err) {
      onToast?.(`变量：${token}`)
    }
  }

  const renderRecordList = () => (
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
  )

  const renderRecordSourceCard = () => (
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
  )

  const renderDataNotice = () =>
    data.source === 'feishu' && (data.error || records.length === 0) ? (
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
    ) : null

  const renderRefData = () => (
    <div className="ds-panel">
      <div className="ds-banner">
        <div className="ds-banner-main">
          <span className="ds-banner-label">多维表格字段变量</span>
          <span className="ds-banner-src" title={data.tableName || ''}>
            {data.source === 'feishu' ? data.tableName || '当前数据表' : '演示'}
          </span>
        </div>
        <button
          type="button"
          className="tpl-rail-info"
          title="字段变量说明"
          onClick={() =>
            onToast?.('点击字段卡片可插入到当前文本框光标处；未选中文本框时会新建元素。点击复制按钮可复制变量，再粘贴到文本框中。')
          }
        >
          <Icon name="info" size={13} />
        </button>
      </div>

      <div className="ds-search">
        <Icon name="search" size={13} />
        <input
          placeholder="搜索字段"
          value={fieldKeyword}
          onChange={(e) => setFieldKeyword(e.target.value)}
        />
        {fieldKeyword && (
          <button type="button" className="ds-search-clear" onClick={() => setFieldKeyword('')}>
            <Icon name="close" size={12} />
          </button>
        )}
      </div>

      <div className="ds-subtabs">
        <button
          type="button"
          className={fieldTab === 'field' ? 'active' : ''}
          onClick={() => setFieldTab('field')}
        >
          字段
        </button>
        <button
          type="button"
          className={fieldTab === 'system' ? 'active' : ''}
          onClick={() => setFieldTab('system')}
        >
          系统
        </button>
      </div>

      {fieldTab === 'field' && (
        <>
          <div className="ds-field-list">
            {filteredPlain.map((f) => (
              <div
                key={f.id || f.name}
                className="ds-field-card"
                role="button"
                tabIndex={0}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsertField(f)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onInsertField(f)
                  }
                }}
                title="点击插入字段到画布"
              >
                <div className="ds-field-top">
                  <Icon name={FIELD_TYPE_ICON[f.type] || 'text'} size={13} />
                  <span className="ds-field-name">{f.name}</span>
                </div>
                <div className="ds-field-token">
                  <span>[{f.name}]</span>
                  <button
                    type="button"
                    className="ds-copy"
                    title={`复制变量 {{${f.name}}}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      copyToken(`{{${f.name}}}`)
                    }}
                  >
                    <Icon name="copy" size={12} />
                  </button>
                </div>
              </div>
            ))}
            {filteredPlain.length === 0 && fieldKw && (
              <div className="empty-hint">没有匹配的字段</div>
            )}
            {allFields.length === 0 && (
              <div className="empty-hint">当前数据表暂无字段</div>
            )}
          </div>

          {(filteredLoop.length > 0 || !fieldKw) && (
            <div className="ds-loop-section">
              <div className="ds-loop-title">循环字段</div>
              <button
                type="button"
                className="ds-loop-help"
                onClick={() =>
                  onToast?.(
                    '循环字段会按子表 / 关联表的每条记录逐行生成表格；在文本或表格列中使用 [#] 可显示自动序号。',
                  )
                }
              >
                <Icon name="info" size={12} />
                循环变量使用方法
              </button>
              <div className="ds-loop-list">
                {filteredLoop.map((f, idx) => {
                  const open = loopOpen[f.name] !== undefined ? loopOpen[f.name] : idx === 0
                  const linked = f.type === 'link' ? data.linkedFields?.[f.name] : null
                  return (
                    <div key={f.id || f.name} className={`ds-loop-card ${open ? 'open' : ''}`}>
                      <div
                        className="ds-loop-head"
                        role="button"
                        tabIndex={0}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onInsertField(f)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            onInsertField(f)
                          }
                        }}
                        title={f.type === 'link' ? '点击插入关联子表循环表格' : '点击插入明细循环表格'}
                      >
                        <Icon name={f.type === 'link' ? 'link' : 'table'} size={14} />
                        <span className="ds-loop-name">{f.name}</span>
                        <button
                          type="button"
                          className="ds-loop-toggle"
                          onClick={(e) => {
                            e.stopPropagation()
                            setLoopOpen((prev) => ({ ...prev, [f.name]: !open }))
                          }}
                        >
                          {open ? '收起' : '展开'}
                          <Icon
                            name="chevronDown"
                            size={11}
                            style={{ transform: open ? 'rotate(180deg)' : 'none' }}
                          />
                        </button>
                      </div>
                      {open && (
                        <div className="ds-loop-body">
                          <div className="ds-loop-token">
                            <span>[{f.name}]</span>
                            <button
                              type="button"
                              className="ds-copy"
                              title={`复制变量 {{${f.name}}}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                copyToken(`{{${f.name}}}`)
                              }}
                            >
                              <Icon name="copy" size={12} />
                            </button>
                          </div>
                          {linked?.tableName && (
                            <div className="ds-loop-meta">关联表：{linked.tableName}</div>
                          )}
                          {Array.isArray(linked?.fields) && linked.fields.length > 0 && (
                            <div className="ds-loop-subfields">
                              {linked.fields
                                .filter((x) => x.type !== 'link')
                                .slice(0, 8)
                                .map((x) => (
                                  <span key={x.name || x.id} className="ds-subfield">
                                    {x.name}
                                  </span>
                                ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
                <div className="ds-loop-card ds-seq-card open">
                  <div
                    className="ds-loop-head"
                    role="button"
                    tabIndex={0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onInsertSeq?.()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onInsertSeq?.()
                      }
                    }}
                    title="点击插入自动序号文本 [#]"
                  >
                    <span className="ds-seq-hash">#</span>
                    <span className="ds-loop-name">自动序号</span>
                  </div>
                  <div className="ds-loop-body">
                    <div className="ds-loop-token">
                      <span>[#]</span>
                      <button
                        type="button"
                        className="ds-copy"
                        title="复制 [#]"
                        onClick={(e) => {
                          e.stopPropagation()
                          copyToken('[#]')
                        }}
                      >
                        <Icon name="copy" size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {fieldTab === 'system' && (
        <>
          <div className="ds-field-list">
            {filteredSystem.map(([key, label]) => (
              <div
                key={key}
                className="ds-field-card"
                role="button"
                tabIndex={0}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onInsertVariable?.(key)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onInsertVariable?.(key)
                  }
                }}
                title="点击插入系统变量"
              >
                <div className="ds-field-top">
                  <Icon name="sparkle" size={13} />
                  <span className="ds-field-name">{label}</span>
                </div>
                <div className="ds-field-token">
                  <span>[{label}]</span>
                  <button
                    type="button"
                    className="ds-copy"
                    title={`复制变量 {{${key}}}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      copyToken(`{{${key}}}`)
                    }}
                  >
                    <Icon name="copy" size={12} />
                  </button>
                </div>
              </div>
            ))}
            {filteredSystem.length === 0 && <div className="empty-hint">没有匹配的系统变量</div>}
          </div>
          <div className="token-tip">
            <div className="token-tip-title">特殊变量</div>
            <code>{'{{__count}}'}</code> 记录总数 · <code>{'{{__today}}'}</code> 今天日期 ·{' '}
            <code>[#]</code> 自动序号 · 点击卡片插入，复制后可粘贴到文本或表格单元格。
          </div>
        </>
      )}

      {renderDataNotice()}

      <details className="ds-records">
        <summary>
          <span className="ds-records-title">
            <Icon name="database" size={13} />
            打印记录
          </span>
          <span className="ds-records-count">
            已选 {selectedIds.length}/{records.length}
          </span>
        </summary>
        <div className="ds-records-body">
          <div className="ds-records-actions">
            <button type="button" className="text-btn" onClick={onSelectAll}>
              全选
            </button>
            <button type="button" className="text-btn" onClick={onSelectNone}>
              清空
            </button>
            <button type="button" className="text-btn" onClick={onRefreshData}>
              <Icon name="refresh" size={12} />
              刷新
            </button>
          </div>
          <div className="search-box">
            <Icon name="search" size={14} />
            <input
              placeholder="搜索记录…"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          {renderRecordList()}
        </div>
      </details>
    </div>
  )

  const renderRefShell = () => (
    <aside className={`left-panel ${isRef ? 'ref-left' : ''}`}>
      {isRef && (
        <div className="lp-rail">
          <button
            type="button"
            className={`lp-rail-btn ${tab === 'data' ? 'active' : ''}`}
            title="数据源"
            onClick={() => setTab('data')}
          >
            <Icon name="fields" size={17} />
          </button>
          <button
            type="button"
            className={`lp-rail-btn ${tab === 'components' ? 'active' : ''}`}
            title="组件"
            onClick={() => setTab('components')}
          >
            <Icon name="components" size={17} />
          </button>
          <button
            type="button"
            className={`lp-rail-btn ${tab === 'modules' ? 'active' : ''}`}
            title="模块"
            onClick={() => setTab('modules')}
          >
            <Icon name="layers" size={17} />
          </button>
          <button
            type="button"
            className="lp-rail-btn lp-rail-extra"
            title="模板库"
            onClick={() => onOpenTemplates?.()}
          >
            <Icon name="template" size={17} />
          </button>
        </div>
      )}
      <div className={`lp-main ${isRef ? 'lp-ref-main' : ''}`}>
        {!isRef && (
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
        )}
        {isRef && (
          <div className="lp-ref-head">
            <span>{tab === 'data' ? '数据源' : tab === 'components' ? '组件' : '模块'}</span>
          </div>
        )}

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

        {tab === 'data' &&
          (isRef ? (
            <div className="lp-body ds-body">{renderRefData()}</div>
          ) : (
            <div className="lp-body">
              {renderRecordSourceCard()}
              {renderDataNotice()}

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
              {renderRecordList()}

              <div className="lp-section-title">
                <span>字段 · 点击插入</span>
                <span className="muted">支持 {'{{字段}}'}</span>
              </div>
              <div className="field-list">
                {(data.fields || []).map((f) => {
                  const linked = f.type === 'link' ? data.linkedFields?.[f.name] : null
                  return (
                    <div key={f.id || f.name} className="field-row">
                      <button
                        className="field-item"
                        onClick={() => onInsertField(f)}
                        title={
                          f.type === 'link'
                            ? `点击插入关联子表循环表格${linked?.tableName ? `（关联表：${linked.tableName}）` : ''}`
                            : '点击插入字段'
                        }
                      >
                        <span className={`field-type ${f.type === 'link' ? 'field-type-link' : ''}`}>
                          {FIELD_TYPE_LABEL[f.type] || '字段'}
                        </span>
                        <span className="field-name">{f.name}</span>
                        <span className="field-add">
                          <Icon name="plus" size={13} />
                        </span>
                      </button>
                      <span
                        className="field-copy"
                        role="button"
                        tabIndex={0}
                        title={`复制变量 {{${f.name}}}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          copyToken(`{{${f.name}}}`)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') e.currentTarget.click()
                        }}
                      >
                        <Icon name="copy" size={12} />
                      </span>
                    </div>
                  )
                })}
              </div>
              <div className="lp-section-title">
                <span>循环字段</span>
                <span className="muted">明细 / 关联</span>
              </div>
              <div className="var-grid">
                {loopFields.map((f) => (
                  <button
                    key={f.id || f.name}
                    type="button"
                    className="var-chip"
                    onClick={() => onInsertField(f)}
                    title="点击插入循环字段表格"
                  >
                    <span className="var-chip-brace">[</span>
                    {f.name}
                    <span className="var-chip-brace">]</span>
                  </button>
                ))}
                <button
                  type="button"
                  className="var-chip"
                  onClick={() => onInsertSeq?.()}
                  title="插入自动序号 [#]"
                >
                  <span className="var-chip-brace">[</span>#<span className="var-chip-brace">]</span>
                </button>
              </div>
              <div className="lp-section-title">
                <span>系统变量</span>
                <span className="muted">点击插入</span>
              </div>
              <div className="var-grid">
                {SYSTEM_VARS.map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className="var-chip"
                    onClick={() => onInsertVariable?.(key)}
                    title={`插入 {{${key}}}`}
                  >
                    <span className="var-chip-brace">{'{{'}</span>
                    {label}
                    <span className="var-chip-brace">{'}}'}</span>
                  </button>
                ))}
              </div>
              <div className="token-tip">
                <div className="token-tip-title">特殊变量</div>
                <code>{'{{__count}}'}</code> 记录总数 · <code>{'{{__today}}'}</code> 今天日期 ·{' '}
                <code>[#]</code> 自动序号 · 点击上方变量或字段即可插入；复制变量后可粘贴到文本或表格单元格。
              </div>
            </div>
          ))}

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
                <li>点击左上角「退出」返回预览，再点「打印」输出。</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </aside>
  )

  return renderRefShell()
}
