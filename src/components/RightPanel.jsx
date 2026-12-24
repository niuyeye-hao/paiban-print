import React, { useRef } from 'react'
import Icon from './Icon'
import { ELEMENT_LABELS, PAGE_PRESETS } from '../lib/templates'
import { BRAND_LOGOS, isBrandLogoSrc } from '../data/brand'

function Row({ label, children, tip }) {
  return (
    <div className="prop-row" title={tip}>
      <label>{label}</label>
      <div className="prop-ctl">{children}</div>
    </div>
  )
}

function NumInput({ value, onChange, step = 1, min = -9999, max = 9999, suffix, style }) {
  return (
    <span className="num-wrap" style={style}>
      <input
        type="number"
        value={Number.isFinite(Number(value)) ? value : 0}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const n = e.target.value === '' ? 0 : Number(e.target.value)
          onChange(Number.isFinite(n) ? n : 0)
        }}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </span>
  )
}

function ColorInput({ value, onChange, allowTransparent }) {
  const v = value || '#000000'
  return (
    <span className="color-input">
      <input type="color" value={/^#[0-9a-fA-F]{6}$/.test(v) ? v : '#000000'} onChange={(e) => onChange(e.target.value)} />
      <input
        className="hex"
        value={value || ''}
        placeholder={allowTransparent ? '透明' : ''}
        onChange={(e) => onChange(e.target.value.trim())}
      />
      {allowTransparent && value && (
        <button className="mini-x" title="清除" onClick={() => onChange('')}>
          <Icon name="close" size={12} />
        </button>
      )}
    </span>
  )
}

function Section({ title, children, right }) {
  return (
    <div className="prop-section">
      <div className="prop-section-head">
        <span>{title}</span>
        {right}
      </div>
      {children}
    </div>
  )
}

function SegBtn({ active, onClick, children, title }) {
  return (
    <button type="button" className={`seg-btn ${active ? 'active' : ''}`} onClick={onClick} title={title}>
      {children}
    </button>
  )
}

export default function RightPanel({
  template,
  selectedEl,
  fields,
  onChangeElement,
  onDeleteElement,
  onDuplicateElement,
  onReorder,
  onUpdateTemplate,
  onUpdatePage,
  onClearSignatures,
  onPerfectLayout,
  onOnePage,
  onSpacingChange,
  onFontScale,
  onLineHeightChange,
  logoKey,
  onChangeLogo,
  linkedFields,
  currentRecord,
  onDownload,
  onArchivePdf,
  archiveFields = [],
  archiveField = '',
  onChangeArchiveField,
  pdfBusy = false,
  isFeishu = false,
  automationInfo,
  automationBusy = false,
  onPublishAutomation,
  onToggleLock,
  onSaveVersion,
  onRestoreVersion,
  sealImage,
  onImportSeal,
  onOpenSignFlow,
  onClose,
  onToast,
}) {
  const fileRef = useRef(null)
  const logoFileRef = useRef(null)

  const copyText = (text, label) => {
    try {
      navigator.clipboard?.writeText(text)
      onToast?.(`已复制${label}，可粘贴到飞书自动化配置中`)
    } catch (e) {
      onToast?.(`${label}：${text}`)
    }
  }

  if (!selectedEl) {
    const page = template.page
    const findPreset = () => {
      for (const p of PAGE_PRESETS) {
        if (p.key === 'custom') continue
        if (
          (Math.abs(page.width - p.w) < 0.2 && Math.abs(page.height - p.h) < 0.2) ||
          (Math.abs(page.width - p.h) < 0.2 && Math.abs(page.height - p.w) < 0.2)
        )
          return p.key
      }
      return 'custom'
    }
    const presetKey = findPreset()
    const isLandscape = page.width > page.height
    const autoField = archiveField || automationInfo?.sampleBody?.attachmentField || '大族智排附件'
    const autoBody = automationInfo
      ? JSON.stringify(
          { ...(automationInfo.sampleBody || {}), templateId: automationInfo.templateId, attachmentField: autoField },
          null,
          2,
        )
      : ''
    const autoInlineBody = automationInfo
      ? JSON.stringify(
          { ...(automationInfo.inlineBody || {}), templateId: automationInfo.templateId, respond: 'pdf' },
          null,
          2,
        )
      : ''
    return (
      <aside className="right-panel">
        <div className="rp-head">
          <span>页面设置</span>
          {onClose && (
            <button type="button" className="icon-btn rp-close" onClick={onClose} title="收起属性面板">
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
        <div className="rp-body">
          <Section title="一键排版" right={<span className="rp-auto-tip">自动适配当前页面</span>}>
            <button className="btn btn-primary btn-block alp-perfect-btn" onClick={onPerfectLayout}>
              <Icon name="sparkle" size={14} />
              一键完美调整
            </button>
            <div className="rp-auto-row">
              <span>模块间距</span>
              <div className="rp-auto-btns">
                <button className="btn btn-ghost btn-sm" onClick={() => onSpacingChange?.(-2)}>
                  收紧
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => onSpacingChange?.(2)}>
                  放宽
                </button>
              </div>
            </div>
            <div className="rp-auto-row">
              <span>行间距</span>
              <div className="rp-auto-btns">
                <button className="btn btn-ghost btn-sm" onClick={() => onLineHeightChange?.(-0.15)}>
                  收紧
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => onLineHeightChange?.(0.15)}>
                  放宽
                </button>
              </div>
            </div>
            <div className="rp-auto-row">
              <span>字体大小</span>
              <div className="rp-auto-btns">
                <button className="btn btn-ghost btn-sm" onClick={() => onFontScale?.(0.9)}>
                  A−
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => onFontScale?.(1.1)}>
                  A+
                </button>
              </div>
            </div>
            <button className="btn btn-ghost btn-block" onClick={onOnePage}>
              <Icon name="page" size={14} />
              一页模式（缩放到一页内）
            </button>
          </Section>
          <Section title="自动化生成 PDF" right={<span className="rp-auto-tip">飞书自动化</span>}>
            <div className="auto-flow">
              <div className="auto-step">
                <div className="auto-step-head">
                  <span className="auto-step-no">1</span>
                  发布当前排版模板
                </div>
                <div className="auto-step-desc">
                  发布后模板会出现在自动化服务中，可在飞书自动化里按模板 ID 调用；模板修改后重新发布即可更新。
                </div>
                <button
                  className="btn btn-ghost btn-block"
                  onClick={onPublishAutomation}
                  disabled={automationBusy}
                >
                  <Icon name="send" size={14} />
                  {automationBusy ? '发布中…' : automationInfo ? '重新发布当前模板' : '发布当前模板到自动化服务'}
                </button>
                {automationInfo && (
                  <div className="hint-box auto-info">
                    <div className="auto-kv">
                      <span>模板 ID</span>
                      <code>{automationInfo.templateId}</code>
                    </div>
                    <div className="auto-kv">
                      <span>接口地址</span>
                      <code>POST {automationInfo.endpoint}</code>
                      <button
                        type="button"
                        className="auto-copy"
                        title="复制接口地址"
                        onClick={() => copyText(automationInfo.endpoint, '接口地址')}
                      >
                        <Icon name="copy" size={12} />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="auto-step">
                <div className="auto-step-head">
                  <span className="auto-step-no">2</span>
                  生成 PDF 文件
                </div>
                <div className="auto-step-desc">
                  在飞书多维表格自动化中添加触发条件（如「添加新记录时」），再添加「发送 HTTP 请求」动作，Body 参考：
                </div>
                {automationInfo ? (
                  <div className="hint-box auto-info">
                    <div className="auto-kv">
                      <span>请求 Body</span>
                      <button
                        type="button"
                        className="auto-copy"
                        title="复制请求 Body"
                        onClick={() => copyText(autoBody, '请求 Body')}
                      >
                        <Icon name="copy" size={12} />
                      </button>
                    </div>
                    <pre className="auto-pre">{autoBody}</pre>
                    <div className="auto-desc">
                      只需要返回 PDF 文件本身（供下一步「修改记录 → 文件存档」使用）时，Body 可改为：
                    </div>
                    <pre className="auto-pre">{autoInlineBody}</pre>
                  </div>
                ) : (
                  <div className="hint-box">先完成第 1 步发布模板，这里会生成可复制的接口地址和请求 Body。</div>
                )}
              </div>

              <div className="auto-step">
                <div className="auto-step-head">
                  <span className="auto-step-no">3</span>
                  写回文件字段
                </div>
                <div className="auto-step-desc">
                  在自动化中添加「修改记录」动作，把第 2 步生成的 PDF 文件写入附件字段（文件存档）。
                </div>
                <Row label="附件字段">
                  <select
                    className="select-input"
                    value={archiveField}
                    onChange={(e) => onChangeArchiveField?.(e.target.value)}
                  >
                    <option value="">自动创建「大族智排附件」</option>
                    {archiveField && !archiveFields.includes(archiveField) && (
                      <option value={archiveField}>{archiveField}</option>
                    )}
                    {archiveFields.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </Row>
                <button className="btn btn-primary btn-block" onClick={onArchivePdf} disabled={pdfBusy}>
                  <Icon name="page" size={14} />
                  {pdfBusy ? '正在生成并写入…' : '立即生成 PDF 并写入附件'}
                </button>
                <div className="hint-box">
                  {isFeishu
                    ? '按当前打印范围，为每条记录生成 PDF 并写入对应记录的附件字段，供自动化与归档使用。'
                    : '当前为本地演示数据，仅支持下载 PDF；在飞书多维表格插件内可直接写入附件字段。'}
                </div>
              </div>
            </div>
          </Section>
          <Section title="PDF 下载" right={<span className="rp-auto-tip">不经过打印对话框</span>}>
            <button className="btn btn-ghost btn-block" onClick={onDownload} disabled={pdfBusy}>
              <Icon name="download" size={14} />
              {pdfBusy ? '处理中…' : '下载真实 PDF 文件'}
            </button>
            <div className="hint-box">
              当前模板按打印范围生成真实 PDF 文件，可直接下载或用于签名归档。
            </div>
          </Section>
          <Section title="模板" right={<span className="rp-ver">v{template.version || '1.0'}</span>}>
            {template.locked && (
              <div className="locked-hint">
                <Icon name="lock" size={13} />
                当前模板已锁定，画布与属性编辑已禁用；打印、导出和签名不受影响。
              </div>
            )}
            <Row label="名称">
              <input
                className="text-input"
                value={template.name}
                onChange={(e) => onUpdateTemplate({ name: e.target.value })}
              />
            </Row>
            <Row label="整表汇总" tip="开启后无论选择多少条记录，只输出一张汇总页，表格可用 {{__count}} 统计全部记录">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={!!template.singlePage}
                  onChange={(e) => onUpdateTemplate({ singlePage: e.target.checked })}
                />
                <span>只打印一张页面</span>
              </label>
            </Row>
            <div className="rp-tpl-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onSaveVersion}>
                <Icon name="history" size={13} />
                保存版本
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onToggleLock}
              >
                <Icon name={template.locked ? 'unlock' : 'lock'} size={13} />
                {template.locked ? '解锁编辑' : '锁定编辑'}
              </button>
            </div>
            {Array.isArray(template.history) && template.history.length > 0 && (
              <div className="ver-list">
                <div className="ver-list-title">历史版本</div>
                {template.history.slice(0, 5).map((h) => (
                  <div className="ver-row" key={h.id}>
                    <span className="ver-time">
                      {new Date(h.savedAt).toLocaleString('zh-CN', { hour12: false })}
                    </span>
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => onRestoreVersion?.(h.id)}
                    >
                      恢复
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Section>
          <Section title="纸张">
            <Row label="尺寸">
              <select
                className="select-input"
                value={presetKey}
                onChange={(e) => {
                  const p = PAGE_PRESETS.find((x) => x.key === e.target.value)
                  if (!p || p.key === 'custom') return
                  const landscape = page.width > page.height
                  const shortSide = Math.min(p.w, p.h)
                  const longSide = Math.max(p.w, p.h)
                  onUpdatePage(
                    landscape
                      ? { width: longSide, height: shortSide }
                      : { width: shortSide, height: longSide },
                  )
                }}
              >
                {PAGE_PRESETS.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="方向">
              <div className="seg">
                <SegBtn
                  active={!isLandscape}
                  onClick={() => {
                    if (isLandscape) onUpdatePage({ width: page.height, height: page.width })
                  }}
                >
                  纵向
                </SegBtn>
                <SegBtn
                  active={isLandscape}
                  onClick={() => {
                    if (!isLandscape) onUpdatePage({ width: page.height, height: page.width })
                  }}
                >
                  横向
                </SegBtn>
              </div>
            </Row>
            <Row label="宽 / 高">
              <div className="two-num">
                <NumInput value={page.width} step={1} min={30} max={1000} suffix="mm" onChange={(v) => onUpdatePage({ width: v })} />
                <NumInput value={page.height} step={1} min={30} max={1000} suffix="mm" onChange={(v) => onUpdatePage({ height: v })} />
              </div>
            </Row>
            <Row label="背景色">
              <ColorInput value={page.bg} onChange={(v) => onUpdatePage({ bg: v || '#FFFFFF' })} />
            </Row>
          </Section>
          <Section title="页面与输出">
            <Row label="页面模式" tip="标准：每条记录独立一页；连续：多条记录连续排版；标签：每页右上角带记录标签">
              <div className="seg">
                {[
                  ['standard', '标准'],
                  ['continuous', '连续'],
                  ['label', '标签'],
                ].map(([val, label]) => (
                  <SegBtn
                    key={val}
                    active={(template.pageMode || 'standard') === val}
                    onClick={() => onUpdateTemplate({ pageMode: val })}
                  >
                    {label}
                  </SegBtn>
                ))}
              </div>
            </Row>
            <Row label="显示网格" tip="在编辑画布显示参考网格">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={!!template.showGrid}
                  onChange={(e) => onUpdateTemplate({ showGrid: e.target.checked })}
                />
                <span>显示参考网格</span>
              </label>
            </Row>
          </Section>
          <Section title="当前排版">
            <div className="stat-grid">
              <div className="stat-item">
                <div className="stat-v">{template.elements.length}</div>
                <div className="stat-k">元素</div>
              </div>
              <div className="stat-item">
                <div className="stat-v">
                  {page.width}×{page.height}
                </div>
                <div className="stat-k">尺寸(mm)</div>
              </div>
            </div>
          </Section>
          <div className="rp-tip">
            <div className="rp-tip-title">快速开始</div>
            <p>点击画布中的元素进行编辑；未选中元素时在这里调整纸张与模板设置。</p>
            <p>
              在左侧「数据」中点击字段，可一键插入绑定字段的文本 / 表格 / 图片。
            </p>
          </div>
        </div>
      </aside>
    )
  }

  const el = selectedEl
  const update = (patch) => onChangeElement({ ...el, ...patch })
  const updateStyle = (patch) => update({ style: { ...(el.style || {}), ...patch } })
  const st = el.style || {}

  const fieldNames = (fields || []).map((f) => f.name)

  const appendToken = (name) => {
    update({ text: `${el.text || ''}{{${name}}}` })
  }

  return (
    <aside className="right-panel">
      <div className="rp-head">
        <span>
          {ELEMENT_LABELS[el.type] || '元素'}
          <span className="rp-id">#{el.id.slice(-4)}</span>
        </span>
        <div className="rp-head-actions">
          <button className="icon-btn" title="上移一层" onClick={() => onReorder(el.id, 'up')}>
            <Icon name="layersUp" size={15} />
          </button>
          <button className="icon-btn" title="下移一层" onClick={() => onReorder(el.id, 'down')}>
            <Icon name="layersDown" size={15} />
          </button>
          <button className="icon-btn" title="置顶" onClick={() => onReorder(el.id, 'front')}>
            <Icon name="bringFront" size={15} />
          </button>
          <button className="icon-btn" title="置底" onClick={() => onReorder(el.id, 'back')}>
            <Icon name="sendBack" size={15} />
          </button>
          <button className="icon-btn" title="复制 Ctrl+D" onClick={() => onDuplicateElement(el.id)}>
            <Icon name="copy" size={15} />
          </button>
          <button className="icon-btn danger" title="删除 Delete" onClick={() => onDeleteElement(el.id)}>
            <Icon name="trash" size={15} />
          </button>
          {onClose && (
            <button type="button" className="icon-btn rp-close" onClick={onClose} title="收起属性面板">
              <Icon name="close" size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="rp-body">
        <Section title="位置与尺寸">
          <div className="grid2">
            <Row label="X">
              <NumInput value={el.x} step={0.5} suffix="mm" onChange={(v) => update({ x: v })} />
            </Row>
            <Row label="Y">
              <NumInput value={el.y} step={0.5} suffix="mm" onChange={(v) => update({ y: v })} />
            </Row>
            <Row label="宽">
              <NumInput value={el.w} step={0.5} min={0} suffix="mm" onChange={(v) => update({ w: Math.max(0.1, v) })} />
            </Row>
            <Row label="高">
              <NumInput value={el.h} step={0.5} min={0} suffix="mm" onChange={(v) => update({ h: Math.max(0.1, v) })} />
            </Row>
          </div>
        </Section>

        {el.type === 'text' && (
          <>
            <Section title="文本内容">
              <textarea
                className="text-area"
                rows={4}
                value={el.text || ''}
                onChange={(e) => update({ text: e.target.value })}
                placeholder="输入文字，可用 {{字段名}} 绑定数据"
              />
              <div className="hint-line">
                插入字段：
                {fieldNames.slice(0, 12).map((n) => (
                  <button key={n} className="chip" onClick={() => appendToken(n)}>
                    {`{{${n}}}`}
                  </button>
                ))}
              </div>
            </Section>
            <Section title="字体与排版">
              <Row label="字号">
                <div className="inline-ctl">
                  <NumInput value={st.fontSize} step={0.5} min={4} max={200} suffix="pt" onChange={(v) => updateStyle({ fontSize: v })} />
                  <div className="seg">
                    <SegBtn active={st.bold} title="加粗" onClick={() => updateStyle({ bold: !st.bold })}>
                      <b>B</b>
                    </SegBtn>
                    <SegBtn active={st.italic} title="斜体" onClick={() => updateStyle({ italic: !st.italic })}>
                      <i>I</i>
                    </SegBtn>
                    <SegBtn active={st.underline} title="下划线" onClick={() => updateStyle({ underline: !st.underline })}>
                      <u>U</u>
                    </SegBtn>
                  </div>
                </div>
              </Row>
              <Row label="颜色">
                <ColorInput value={st.color} onChange={(v) => updateStyle({ color: v || '#1F2329' })} />
              </Row>
              <Row label="水平对齐">
                <div className="seg">
                  <SegBtn active={st.align === 'left'} title="左对齐" onClick={() => updateStyle({ align: 'left' })}>
                    <Icon name="alignLeft" size={15} />
                  </SegBtn>
                  <SegBtn active={st.align === 'center'} title="居中" onClick={() => updateStyle({ align: 'center' })}>
                    <Icon name="alignCenter" size={15} />
                  </SegBtn>
                  <SegBtn active={st.align === 'right'} title="右对齐" onClick={() => updateStyle({ align: 'right' })}>
                    <Icon name="alignRight" size={15} />
                  </SegBtn>
                </div>
              </Row>
              <Row label="垂直对齐">
                <div className="seg">
                  <SegBtn active={st.valign === 'top'} title="顶部" onClick={() => updateStyle({ valign: 'top' })}>
                    <Icon name="top" size={15} />
                  </SegBtn>
                  <SegBtn active={st.valign === 'middle'} title="居中" onClick={() => updateStyle({ valign: 'middle' })}>
                    <Icon name="middle" size={15} />
                  </SegBtn>
                  <SegBtn active={st.valign === 'bottom'} title="底部" onClick={() => updateStyle({ valign: 'bottom' })}>
                    <Icon name="bottom" size={15} />
                  </SegBtn>
                </div>
              </Row>
              <div className="grid2">
                <Row label="行高">
                  <NumInput value={st.lineHeight} step={0.1} min={0.8} max={4} onChange={(v) => updateStyle({ lineHeight: v })} />
                </Row>
                <Row label="字间距">
                  <NumInput value={st.letterSpacing} step={0.2} suffix="pt" onChange={(v) => updateStyle({ letterSpacing: v })} />
                </Row>
              </div>
            </Section>
            <Section title="背景与边框">
              <Row label="背景色">
                <ColorInput value={st.bg} allowTransparent onChange={(v) => updateStyle({ bg: v })} />
              </Row>
              <div className="grid2">
                <Row label="边框">
                  <NumInput value={st.borderWidth} step={0.1} min={0} max={5} suffix="mm" onChange={(v) => updateStyle({ borderWidth: v })} />
                </Row>
                <Row label="边框色">
                  <ColorInput value={st.borderColor} onChange={(v) => updateStyle({ borderColor: v || '#D0D3D6' })} />
                </Row>
                <Row label="内边距">
                  <NumInput value={st.padding} step={0.5} min={0} max={20} suffix="mm" onChange={(v) => updateStyle({ padding: v })} />
                </Row>
                <Row label="圆角">
                  <NumInput value={st.radius} step={0.5} min={0} max={30} suffix="mm" onChange={(v) => updateStyle({ radius: v })} />
                </Row>
              </div>
            </Section>
          </>
        )}

        {el.type === 'table' && (
          <TableEditor
            el={el}
            update={update}
            fields={fields}
            linkedFields={linkedFields}
            currentRecord={currentRecord}
          />
        )}

        {el.type === 'image' && (
          <>
            {(isBrandLogoSrc(el.src) || el.logo) && (
              <Section title="公司 Logo" right={<span className="rp-auto-tip">点击切换或上传</span>}>
                <div className="logo-preset-grid">
                  {BRAND_LOGOS.map((logo) => (
                    <button
                      key={logo.key}
                      type="button"
                      className={`logo-preset-item ${el.src === logo.src ? 'active' : ''}`}
                      onClick={() => {
                        onChangeLogo?.(logo.key)
                        update({ src: logo.src, logo: true })
                      }}
                      title={logo.company || logo.name}
                    >
                      <span className="logo-preset-img">
                        <img src={logo.src} alt={logo.name} />
                      </span>
                      <span className="logo-preset-name">{logo.name}</span>
                    </button>
                  ))}
                </div>
                <button className="btn btn-ghost btn-block" onClick={() => logoFileRef.current?.click()}>
                  <Icon name="upload" size={13} />
                  上传自定义 Logo
                </button>
                <input
                  ref={logoFileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    if (!f.type.startsWith('image/')) return
                    const reader = new FileReader()
                    reader.onload = () => update({ src: String(reader.result || ''), logo: true })
                    reader.readAsDataURL(f)
                    e.target.value = ''
                  }}
                />
                <div className="hint-line">
                  选择预制 Logo 会同步替换模板中的公司 Logo；上传自定义 Logo 仅替换当前 Logo。
                </div>
              </Section>
            )}
            <Section title="图片">
              <Row label="上传">
                <button className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                  <Icon name="upload" size={13} />
                  选择本地图片
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    const reader = new FileReader()
                    reader.onload = () => update({ src: String(reader.result) })
                    reader.readAsDataURL(f)
                    e.target.value = ''
                  }}
                />
              </Row>
              <Row label="图片 URL">
                <input
                  className="text-input"
                  value={el.src || ''}
                  placeholder="https://… 或 data URL"
                  onChange={(e) => update({ src: e.target.value })}
                />
              </Row>
              <Row label="绑定字段" tip="绑定后优先读取当前记录该字段中的图片地址">
                <select className="select-input" value={el.field || ''} onChange={(e) => update({ field: e.target.value })}>
                  <option value="">不绑定（使用固定图片）</option>
                  {fieldNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="填充方式">
                <div className="seg">
                  <SegBtn active={el.fit !== 'cover'} onClick={() => update({ fit: 'contain' })}>
                    完整显示
                  </SegBtn>
                  <SegBtn active={el.fit === 'cover'} onClick={() => update({ fit: 'cover' })}>
                    裁剪填满
                  </SegBtn>
                </div>
              </Row>
              <div className="grid2">
                <Row label="圆角">
                  <NumInput value={st.radius} step={0.5} min={0} suffix="mm" onChange={(v) => updateStyle({ radius: v })} />
                </Row>
                <Row label="边框">
                  <NumInput value={st.borderWidth} step={0.1} min={0} suffix="mm" onChange={(v) => updateStyle({ borderWidth: v })} />
                </Row>
              </div>
              {st.borderWidth > 0 && (
                <Row label="边框色">
                  <ColorInput value={st.borderColor} onChange={(v) => updateStyle({ borderColor: v || '#D0D3D6' })} />
                </Row>
              )}
            </Section>
          </>
        )}

        {el.type === 'qrcode' && (
          <Section title="二维码">
            <Row label="内容">
              <input
                className="text-input"
                value={el.data || ''}
                placeholder="文字或 {{字段名}}"
                onChange={(e) => update({ data: e.target.value })}
              />
            </Row>
            <div className="hint-line">
              插入字段：
              {fieldNames.slice(0, 10).map((n) => (
                <button key={n} className="chip" onClick={() => update({ data: `{{${n}}}` })}>
                  {n}
                </button>
              ))}
            </div>
            <Row label="前景色">
              <ColorInput value={st.color} onChange={(v) => updateStyle({ color: v || '#000000' })} />
            </Row>
            <Row label="留白">
              <NumInput value={st.margin} step={1} min={0} max={6} onChange={(v) => updateStyle({ margin: v })} />
            </Row>
          </Section>
        )}

        {el.type === 'barcode' && (
          <Section title="条形码">
            <Row label="内容">
              <input
                className="text-input"
                value={el.data || ''}
                placeholder="文字或 {{字段名}}"
                onChange={(e) => update({ data: e.target.value })}
              />
            </Row>
            <div className="hint-line">
              插入字段：
              {fieldNames.slice(0, 10).map((n) => (
                <button key={n} className="chip" onClick={() => update({ data: `{{${n}}}` })}>
                  {n}
                </button>
              ))}
            </div>
            <Row label="编码格式">
              <select className="select-input" value={st.format || 'CODE128'} onChange={(e) => updateStyle({ format: e.target.value })}>
                <option value="CODE128">CODE128（推荐）</option>
                <option value="CODE39">CODE39</option>
                <option value="EAN13">EAN13（12/13 位数字）</option>
              </select>
            </Row>
            <Row label="显示文字">
              <label className="check-label">
                <input
                  type="checkbox"
                  checked={st.showText !== false}
                  onChange={(e) => updateStyle({ showText: e.target.checked })}
                />
                <span>条码下方显示内容</span>
              </label>
            </Row>
            <Row label="颜色">
              <ColorInput value={st.color} onChange={(v) => updateStyle({ color: v || '#000000' })} />
            </Row>
          </Section>
        )}

        {el.type === 'signature' && (
          <Section title="签名区">
            <Row label="名称" tip="显示在签名区占位提示中，例如：制单人、审核人、客户确认">
              <input
                className="text-input"
                value={el.label || ''}
                placeholder="签名区"
                onChange={(e) => update({ label: e.target.value })}
              />
            </Row>
            <div className="hint-line">
              切换到「预览打印」后，点击单据上的虚线签名区即可手写签名，或上传写在纸上的签名照片（自动裁剪、增强对比度并转为纯白背景）；每条记录单独保存，并随打印 / PDF 导出。
            </div>
            {onOpenSignFlow && (
              <button className="btn btn-ghost btn-block" onClick={onOpenSignFlow}>
                <Icon name="signature" size={14} />
                打开签名协作（签名人 / 批量签单 / 飞书通知）
              </button>
            )}
            <Row label="已签记录">
              <span className="sig-count">
                {Object.keys(template.signatures?.[el.id] || {}).length} 条
              </span>
            </Row>
            <button
              className="btn btn-ghost btn-block"
              disabled={!Object.keys(template.signatures?.[el.id] || {}).length}
              onClick={() => onClearSignatures?.(el.id)}
            >
              <Icon name="trash" size={14} />
              清除该签名区的所有签名
            </button>
          </Section>
        )}

        {el.type === 'line' && (
          <Section title="线条">
            <Row label="方向">
              <div className="seg">
                <SegBtn
                  active={el.w >= el.h}
                  onClick={() => {
                    const len = Math.max(el.w, el.h)
                    update({ w: len, h: 1 })
                  }}
                >
                  横向
                </SegBtn>
                <SegBtn
                  active={el.w < el.h}
                  onClick={() => {
                    const len = Math.max(el.w, el.h)
                    update({ w: 1, h: len })
                  }}
                >
                  竖向
                </SegBtn>
              </div>
            </Row>
            <Row label="粗细">
              <NumInput value={st.thickness} step={0.1} min={0.1} max={5} suffix="mm" onChange={(v) => updateStyle({ thickness: v })} />
            </Row>
            <Row label="颜色">
              <ColorInput value={st.color} onChange={(v) => updateStyle({ color: v || '#1F2329' })} />
            </Row>
            <Row label="虚线">
              <label className="check-label">
                <input type="checkbox" checked={!!st.dashed} onChange={(e) => updateStyle({ dashed: e.target.checked })} />
                <span>使用虚线</span>
              </label>
            </Row>
          </Section>
        )}

        {el.type === 'rect' && (
          <Section title="矩形样式">
            <Row label="填充色">
              <ColorInput value={st.fill} allowTransparent onChange={(v) => updateStyle({ fill: v })} />
            </Row>
            <div className="grid2">
              <Row label="边框">
                <NumInput value={st.borderWidth} step={0.1} min={0} max={5} suffix="mm" onChange={(v) => updateStyle({ borderWidth: v })} />
              </Row>
              <Row label="边框色">
                <ColorInput value={st.borderColor} onChange={(v) => updateStyle({ borderColor: v || '#C7D6F5' })} />
              </Row>
              <Row label="圆角">
                <NumInput value={st.radius} step={0.5} min={0} max={30} suffix="mm" onChange={(v) => updateStyle({ radius: v })} />
              </Row>
              <Row label="透明度">
                <NumInput value={st.opacity ?? 1} step={0.1} min={0} max={1} onChange={(v) => updateStyle({ opacity: v })} />
              </Row>
            </div>
          </Section>
        )}

        {el.type === 'checkbox' && (
          <Section title="复选框">
            <Row label="文字">
              <input
                className="text-input"
                value={el.text || ''}
                placeholder="例如：已确认"
                onChange={(e) => update({ text: e.target.value })}
              />
            </Row>
            <Row label="绑定字段" tip="字段值为 是/true/1 等非空值时显示为已勾选">
              <select className="select-input" value={el.field || ''} onChange={(e) => update({ field: e.target.value })}>
                <option value="">不绑定（固定勾选状态）</option>
                {fieldNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Row>
            {!el.field && (
              <Row label="默认勾选">
                <label className="check-label">
                  <input type="checkbox" checked={!!el.checked} onChange={(e) => update({ checked: e.target.checked })} />
                  <span>显示为已勾选</span>
                </label>
              </Row>
            )}
            <div className="grid2">
              <Row label="字号">
                <NumInput value={st.fontSize} step={0.5} min={5} max={40} suffix="pt" onChange={(v) => updateStyle({ fontSize: v })} />
              </Row>
              <Row label="颜色">
                <ColorInput value={st.color} onChange={(v) => updateStyle({ color: v || '#1F2329' })} />
              </Row>
            </div>
            <Row label="勾选框颜色">
              <ColorInput value={st.boxColor} onChange={(v) => updateStyle({ boxColor: v || '#1F2329' })} />
            </Row>
          </Section>
        )}

        {el.type === 'seal' && (
          <Section title="印章">
            <Row label="印章图片">
              <div className="seal-pick-row">
                {sealImage ? (
                  <img className="seal-thumb" src={sealImage} alt="印章预览" />
                ) : (
                  <span className="seal-empty">未导入印章</span>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={onImportSeal}>
                  {sealImage ? '更换印章' : '导入印章'}
                </button>
              </div>
            </Row>
            <Row label="旋转">
              <NumInput value={st.rotate ?? 0} step={1} min={-180} max={180} suffix="°" onChange={(v) => updateStyle({ rotate: v })} />
            </Row>
          </Section>
        )}

        {!['text', 'line', 'signature', 'rect', 'checkbox', 'seal'].includes(el.type) && (
          <Section title="通用样式">
            <Row label="边框">
              <NumInput value={st.borderWidth} step={0.1} min={0} suffix="mm" onChange={(v) => updateStyle({ borderWidth: v })} />
            </Row>
          </Section>
        )}

        <Section title="显示条件" right={<span className="rp-auto-tip">空值与条件显隐</span>}>
          <Row label="空值隐藏" tip="绑定的字段全部为空时，该元素在预览/打印中自动隐藏">
            <label className="check-label">
              <input
                type="checkbox"
                checked={!!el.hideEmpty}
                onChange={(e) => update({ hideEmpty: e.target.checked })}
              />
              <span>数据为空时隐藏该元素</span>
            </label>
          </Row>
          <Row label="条件字段">
            <select
              className="select-input"
              value={el.visibleWhen?.field || ''}
              onChange={(e) => {
                const field = e.target.value
                if (!field) {
                  update({ visibleWhen: undefined })
                  return
                }
                update({
                  visibleWhen: {
                    field,
                    op: el.visibleWhen?.op || 'notEmpty',
                    value: el.visibleWhen?.value || '',
                  },
                })
              }}
            >
              <option value="">不设置条件</option>
              {fieldNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </Row>
          {el.visibleWhen?.field && (
            <>
              <Row label="条件">
                <select
                  className="select-input"
                  value={el.visibleWhen?.op || 'notEmpty'}
                  onChange={(e) =>
                    update({ visibleWhen: { ...el.visibleWhen, op: e.target.value } })
                  }
                >
                  <option value="notEmpty">不为空</option>
                  <option value="empty">为空</option>
                  <option value="eq">等于</option>
                  <option value="neq">不等于</option>
                  <option value="contains">包含</option>
                  <option value="gt">大于</option>
                  <option value="lt">小于</option>
                </select>
              </Row>
              {!['empty', 'notEmpty'].includes(el.visibleWhen?.op || 'notEmpty') && (
                <Row label="比较值">
                  <input
                    className="text-input"
                    value={el.visibleWhen?.value || ''}
                    onChange={(e) =>
                      update({ visibleWhen: { ...el.visibleWhen, value: e.target.value } })
                    }
                    placeholder="输入比较值"
                  />
                </Row>
              )}
            </>
          )}
          <div className="rp-tip">
            <p>满足条件时显示该元素，适用于循环行内模块、可选签字区、条件说明等场景。</p>
          </div>
        </Section>
      </div>
    </aside>
  )
}

function TableEditor({ el, update, fields = [], linkedFields = {}, currentRecord }) {
  const tb = el.table || {}
  const st = tb.style || {}
  const updTable = (patch) => update({ table: { ...tb, ...patch } })
  const updStyle = (patch) => updTable({ style: { ...st, ...patch } })
  const cols = tb.columns || []
  const fieldNames = fields.map((f) => f.name)
  const linkFields = fields.filter((f) => f.type === 'link' || f.type === 'array')
  const loopField = tb.loopField || (tb.mode === 'loop' ? tb.field : '')
  const linkedMeta = linkedFields?.[loopField]
  const inferLoopFields = () => {
    if (linkedMeta?.fields?.length) return linkedMeta.fields.map((f) => f.name)
    const raw = currentRecord?.__links?.[loopField] || currentRecord?.[loopField]
    const first = Array.isArray(raw) ? raw.find((x) => x && typeof x === 'object') : null
    return first ? Object.keys(first).filter((k) => !k.startsWith('__') && k !== 'recordId') : []
  }
  const loopColumns = () => {
    const names = inferLoopFields().filter((n) => n !== '内容')
    if (!names.length) return null
    return names.map((name) => ({
      field: name,
      label: name,
      width: /金额|单价|数量|序号|日期/.test(name) ? 18 : 28,
    }))
  }
  const applyLoopField = (name) => {
    const meta = linkedFields?.[name]
    const names = meta?.fields?.map((f) => f.name) || inferLoopFields()
    const nextCols = names.length
      ? names
          .filter((n) => n !== '内容')
          .map((n) => ({
            field: n,
            label: n,
            width: /金额|单价|数量|序号|日期/.test(n) ? 18 : 28,
          }))
      : cols
    updTable({
      mode: 'loop',
      loopField: name,
      field: name,
      columns: nextCols.length ? nextCols : cols,
      showSeq: true,
      minRows: Math.max(Number(tb.minRows) || 0, 4),
    })
  }
  const colSuggestions =
    tb.mode === 'loop' && linkedMeta?.fields?.length
      ? linkedMeta.fields.map((f) => f.name)
      : fieldNames

  const setCol = (i, patch) => {
    const next = cols.map((c, idx) => (idx === i ? { ...c, ...patch } : c))
    updTable({ columns: next })
  }
  const moveCol = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= cols.length) return
    const next = [...cols]
    ;[next[i], next[j]] = [next[j], next[i]]
    updTable({ columns: next })
  }
  const removeCol = (i) => updTable({ columns: cols.filter((_, idx) => idx !== i) })
  const addCol = () => updTable({ columns: [...cols, { field: '字段', label: '列', width: 20 }] })

  return (
    <>
      <Section title="数据源">
        <Row label="模式">
          <div className="seg">
            <SegBtn active={(tb.mode || 'array') === 'array'} onClick={() => updTable({ mode: 'array' })}>
              明细数组
            </SegBtn>
            <SegBtn active={tb.mode === 'loop'} onClick={() => updTable({ mode: 'loop' })}>
              关联循环
            </SegBtn>
            <SegBtn active={tb.mode === 'records'} onClick={() => updTable({ mode: 'records' })}>
              整表记录
            </SegBtn>
          </div>
        </Row>
        {tb.mode === 'records' ? (
          <div className="hint-box">每条记录渲染为一行，适合做清单、汇总表、批量打印台账。</div>
        ) : tb.mode === 'loop' ? (
          <>
            <Row label="关联字段">
              <select
                className="select-input"
                value={loopField || ''}
                onChange={(e) => applyLoopField(e.target.value)}
              >
                <option value="">请选择关联/子表字段</option>
                {!linkFields.some((f) => f.name === loopField) && loopField && (
                  <option value={loopField}>{loopField}</option>
                )}
                {linkFields.map((f) => (
                  <option key={f.id || f.name} value={f.name}>
                    {f.name}（{f.type === 'link' ? '关联' : '明细'}）
                  </option>
                ))}
              </select>
            </Row>
            {loopField && (
              <div className="hint-box">
                循环字段「{loopField}」
                {linkedMeta?.tableName ? ` · 关联表「${linkedMeta.tableName}」` : ''}
                {inferLoopFields().length ? ` · ${inferLoopFields().length} 个字段` : ''}
                ，每条关联记录渲染为一行；列字段填 <code>[#]</code> 可显示自动序号。
              </div>
            )}
            {loopField && (!cols.length || cols.some((c) => !c.field || c.field === '字段')) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-block"
                onClick={() => {
                  const next = loopColumns()
                  if (next?.length) updTable({ columns: next, minRows: Math.max(Number(tb.minRows) || 0, 4) })
                }}
              >
                按子表字段生成列
              </button>
            )}
          </>
        ) : (
          <>
            <Row label="数组字段">
              <select className="select-input" value={tb.field || ''} onChange={(e) => updTable({ field: e.target.value })}>
                <option value="">请选择字段</option>
                {fieldNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </Row>
            <div className="hint-box">
              读取当前记录中该字段的数组（示例数据中的「明细」为对象数组），每个对象渲染为一行。
            </div>
          </>
        )}
        <Row label="显示表头">
          <label className="check-label">
            <input type="checkbox" checked={tb.showHeader !== false} onChange={(e) => updTable({ showHeader: e.target.checked })} />
            <span>显示表头行</span>
          </label>
        </Row>
        <Row label="序号列">
          <label className="check-label">
            <input type="checkbox" checked={!!tb.showSeq} onChange={(e) => updTable({ showSeq: e.target.checked })} />
            <span>自动序号</span>
          </label>
        </Row>
        {tb.showSeq && (
          <Row label="序号标题">
            <input className="text-input" value={tb.seqLabel || ''} onChange={(e) => updTable({ seqLabel: e.target.value })} />
          </Row>
        )}
        <Row label="最少行数">
          <NumInput value={tb.minRows} step={1} min={0} max={60} onChange={(v) => updTable({ minRows: v })} />
        </Row>
      </Section>

      <Section
        title={`列配置（${cols.length}）`}
        right={
          <button className="text-btn" onClick={addCol}>
            + 添加列
          </button>
        }
      >
        <datalist id="table-field-suggestions">
          <option value="[#]" />
          {colSuggestions.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <div className="col-list">
          {cols.map((c, i) => (
            <div className="col-item" key={i}>
              <div className="col-line">
                <input
                  className="text-input"
                  value={c.label || ''}
                  placeholder="表头名"
                  onChange={(e) => setCol(i, { label: e.target.value })}
                />
                <input
                  className="text-input"
                  value={c.field || ''}
                  placeholder="数据字段"
                  list="table-field-suggestions"
                  onChange={(e) => setCol(i, { field: e.target.value })}
                />
              </div>
              <div className="col-line">
                <NumInput value={c.width} step={1} min={1} max={200} style={{ width: 86 }} onChange={(v) => setCol(i, { width: v })} />
                <span className="col-actions">
                  <button title="上移" onClick={() => moveCol(i, -1)}>
                    <Icon name="layersUp" size={13} />
                  </button>
                  <button title="下移" onClick={() => moveCol(i, 1)}>
                    <Icon name="layersDown" size={13} />
                  </button>
                  <button title="删除列" className="danger" onClick={() => removeCol(i)}>
                    <Icon name="trash" size={13} />
                  </button>
                </span>
              </div>
            </div>
          ))}
          {cols.length === 0 && <div className="empty-hint">还没有列，点击右上角添加</div>}
        </div>
      </Section>

      <Section title="表格样式">
        <Row label="字号">
          <NumInput value={st.fontSize} step={0.5} min={4} max={100} suffix="pt" onChange={(v) => updStyle({ fontSize: v })} />
        </Row>
        <Row label="表头背景">
          <ColorInput value={st.headerBg} onChange={(v) => updStyle({ headerBg: v || '#F2F3F5' })} />
        </Row>
        <Row label="表头文字">
          <ColorInput value={st.headerColor} onChange={(v) => updStyle({ headerColor: v || '#1F2329' })} />
        </Row>
        <Row label="边框颜色">
          <ColorInput value={st.borderColor} onChange={(v) => updStyle({ borderColor: v || '#D0D3D6' })} />
        </Row>
        <Row label="内容对齐">
          <div className="seg">
            <SegBtn active={st.align === 'left'} onClick={() => updStyle({ align: 'left' })}>
              左
            </SegBtn>
            <SegBtn active={st.align === 'center'} onClick={() => updStyle({ align: 'center' })}>
              中
            </SegBtn>
            <SegBtn active={st.align === 'right'} onClick={() => updStyle({ align: 'right' })}>
              右
            </SegBtn>
          </div>
        </Row>
        <div className="grid2">
          <Row label="单元格内边距">
            <NumInput value={st.padding} step={0.2} min={0} max={10} suffix="mm" onChange={(v) => updStyle({ padding: v })} />
          </Row>
          <Row label="斑马纹">
            <label className="check-label">
              <input type="checkbox" checked={!!st.zebra} onChange={(e) => updStyle({ zebra: e.target.checked })} />
              <span>隔行底色</span>
            </label>
          </Row>
        </div>
      </Section>
    </>
  )
}
