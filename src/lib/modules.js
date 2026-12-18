import { makeElement, TEXT_STYLE } from './templates'
import { getBrandLogo } from '../data/brand'
import { parseArrayValue } from './utils'

const t = (x, y, w, h, text, style = {}) =>
  makeElement('text', { x, y, w, h, text, style: { ...TEXT_STYLE, ...style } })
const rect = (x, y, w, h, style = {}) =>
  makeElement('rect', {
    x,
    y,
    w,
    h,
    style: { fill: '#FFFFFF', borderWidth: 0.3, borderColor: '#9CA3AF', radius: 0, opacity: 1, ...style },
  })
const line = (x, y, w, h = 1, style = {}) =>
  makeElement('line', { x, y, w, h, style: { color: '#4B5563', thickness: 0.25, dashed: false, ...style } })
const sig = (x, y, w, h, label) => makeElement('signature', { x, y, w, h, label })
const table = (x, y, w, h, tableDef) => makeElement('table', { x, y, w, h, table: tableDef })

const TABLE_STYLE = {
  fontSize: 9,
  headerBg: '#EAF1FF',
  headerColor: '#123B7A',
  borderColor: '#9CA3AF',
  zebra: false,
  align: 'left',
  padding: 1.4,
}

const isUsableField = (f) =>
  f &&
  f.name &&
  f.type !== 'array' &&
  f.type !== 'image' &&
  f.name !== 'recordId' &&
  f.name !== 'id' &&
  !String(f.name).startsWith('__')

function hasValue(record, name) {
  if (!record) return false
  const v = record[name]
  if (v === undefined || v === null) return false
  if (Array.isArray(v)) return v.length > 0
  return String(v).trim() !== ''
}

function fieldPool(ctx) {
  const record = ctx?.record || {}
  const fields = Array.isArray(ctx?.fields) && ctx.fields.length
    ? ctx.fields
    : Object.keys(record).map((name) => ({
        name,
        type: Array.isArray(record[name]) ? 'array' : typeof record[name] === 'number' ? 'number' : 'text',
      }))
  return fields.filter(isUsableField)
}

function pickFields(ctx, keywords = [], count = 4, { fill = true } = {}) {
  const record = ctx?.record || {}
  const pool = fieldPool(ctx)
  const withVal = pool.filter((f) => hasValue(record, f.name))
  const source = withVal.length ? withVal : pool
  const picked = []
  const add = (f) => {
    if (f && !picked.some((p) => p.name === f.name) && picked.length < count) picked.push(f)
  }
  keywords.forEach((kw) => add(source.find((f) => f.name.includes(kw))))
  if (fill) source.forEach(add)
  return picked
}

function pickArrayField(ctx) {
  const record = ctx?.record || {}
  const fields = Array.isArray(ctx?.fields) ? ctx.fields : []
  const candidates = fields.filter((f) => f && f.name && (f.type === 'array' || Array.isArray(record[f.name])))
  for (const f of candidates) {
    const rows = parseArrayValue(record[f.name])
    if (rows.length) return { name: f.name, rows }
  }
  for (const key of Object.keys(record)) {
    const rows = parseArrayValue(record[key])
    if (Array.isArray(rows) && rows.length) return { name: key, rows }
  }
  if (candidates.length) return { name: candidates[0].name, rows: [] }
  return { name: '明细', rows: [] }
}

function splitWidths(total, count) {
  if (count <= 0) return []
  const base = Math.floor((total / count) * 10) / 10
  const widths = Array.from({ length: count }, () => base)
  const used = base * (count - 1)
  widths[count - 1] = Math.round((total - used) * 10) / 10
  return widths
}

const placeholder = (name) => `{{${name}}}`

function buildCompanyHeader(ctx) {
  const logo = getBrandLogo(ctx?.logoKey)
  const companyField = pickFields(ctx, ['公司名称', '单位名称'], 1, { fill: false })[0]
  const companyText = companyField ? placeholder(companyField.name) : '公司名称'
  const subtitle = ctx?.tableName ? `HAN'S LASER · ${ctx.tableName}` : "HAN'S LASER · 单据标题"
  return [
    makeElement('image', { x: 0, y: 1, w: 32, h: 11.9, src: logo.src, fit: 'contain' }),
    t(36, 0, 142, 8, companyText, { fontSize: 12.5, bold: true, color: '#123B7A' }),
    t(36, 8.2, 142, 5, subtitle, { fontSize: 7.5, color: '#6B7280', letterSpacing: 0.4 }),
    line(0, 17.5, 178, 1),
  ]
}

function buildDocTitle(ctx) {
  const title = ctx?.tableName || '单据标题'
  const numField = pickFields(ctx, ['编号', '单号'], 1, { fill: false })[0]
  const dateField = pickFields(ctx, ['日期'], 1, { fill: false })[0]
  const parts = []
  if (numField) parts.push(`编号：${placeholder(numField.name)}`)
  parts.push(`日期：${placeholder(dateField ? dateField.name : '__today')}`)
  return [
    t(0, 0, 178, 11, title, { fontSize: 20, bold: true, align: 'center', color: '#123B7A' }),
    t(0, 12, 178, 5, parts.join('　　'), { fontSize: 8.5, align: 'center', color: '#6B7280' }),
  ]
}

function buildBasicInfo(ctx) {
  let items = pickFields(ctx, ['编号', '日期', '供应商', '客户', '仓库', '联系人', '电话', '部门', '项目'], 6)
  if (!items.length) {
    items = ['单据编号', '日期', '供应商', '仓库', '联系人', '联系电话'].map((name) => ({ name }))
  }
  const rows = Math.ceil(items.length / 2)
  const h = rows * 9
  const els = [rect(0, 0, 178, h)]
  if (rows > 1) els.push(line(89, 0, 1, h, { color: '#D0D3D6', thickness: 0.2 }))
  for (let r = 1; r < rows; r += 1) {
    els.push(line(0, r * 9, 178, 1, { color: '#D0D3D6', thickness: 0.2 }))
  }
  items.forEach((f, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    els.push(
      t(col === 0 ? 2 : 92, row * 9 + 0.5, 84, 8, `${f.name}：${placeholder(f.name)}`, {
        fontSize: 9,
        valign: 'middle',
      }),
    )
  })
  return els
}

function buildPartyInfo(ctx) {
  const items = pickFields(
    ctx,
    ['客户名称', '客户', '供应商', '单位名称', '联系人', '联系电话', '电话', '交货地址', '地址'],
    4,
    { fill: false },
  )
  const pool = items.length ? items : ['客户名称', '联系人', '联系电话', '地址'].map((name) => ({ name }))
  const title = pool.some((f) => f.name.includes('客户'))
    ? '客户信息'
    : pool.some((f) => f.name.includes('供应商'))
      ? '供应商信息'
      : '往来单位信息'
  const slots = [
    [2, 7],
    [2, 14],
    [92, 7],
    [92, 14],
  ]
  const els = [
    rect(0, 0, 178, 22),
    t(2, 0.5, 80, 6, title, { fontSize: 9, bold: true, color: '#123B7A' }),
    line(89, 6.5, 1, 15, { color: '#D0D3D6', thickness: 0.2 }),
  ]
  pool.slice(0, 4).forEach((f, i) => {
    const [x, y] = slots[i]
    els.push(t(x, y, 84, 7, `${f.name}：${placeholder(f.name)}`, { fontSize: 8.5, valign: 'middle' }))
  })
  return els
}

function buildBankInfo(ctx) {
  let items = pickFields(ctx, ['开户名', '公司名称', '开户行', '银行', '账号'], 3, { fill: false })
  if (!items.length) items = ['公司名称', '开户行', '银行账号'].map((name) => ({ name }))
  const els = [
    rect(0, 0, 178, 21),
    t(2, 0.5, 80, 6, '收款账户信息', { fontSize: 9, bold: true, color: '#123B7A' }),
  ]
  if (items[0]) els.push(t(2, 7, 84, 6, `${items[0].name}：${placeholder(items[0].name)}`, { fontSize: 8.5, valign: 'middle' }))
  if (items[1]) els.push(t(92, 7, 84, 6, `${items[1].name}：${placeholder(items[1].name)}`, { fontSize: 8.5, valign: 'middle' }))
  if (items[2]) els.push(t(2, 14, 174, 6, `${items[2].name}：${placeholder(items[2].name)}`, { fontSize: 8.5, valign: 'middle' }))
  return els
}

function pickArrayColumns(ctx, preferred = []) {
  const { name: arrayName, rows } = pickArrayField(ctx)
  const firstRow = rows[0] || {}
  let keys = Object.keys(firstRow).filter((k) => k && !k.startsWith('__'))
  if (keys.length && preferred.length) {
    const ordered = []
    preferred.forEach((p) => {
      const hit = keys.find((k) => k.includes(p))
      if (hit && !ordered.includes(hit)) ordered.push(hit)
    })
    keys.forEach((k) => {
      if (!ordered.includes(k)) ordered.push(k)
    })
    keys = ordered
  }
  if (!keys.length) keys = preferred.length ? preferred : ['品名', '规格', '单位', '数量', '单价', '金额']
  return { arrayName, keys: keys.slice(0, 6) }
}

function buildArrayTable(ctx, opts = {}) {
  const {
    preferred = [],
    seq = true,
    fontSize = 9,
    headerBg = '#EAF1FF',
    headerColor = '#123B7A',
    minRows = 5,
    h = 55,
  } = opts
  const { arrayName, keys } = pickArrayColumns(ctx, preferred)
  const widths = splitWidths(178, keys.length)
  return [
    table(0, 0, 178, h, {
      mode: 'array',
      field: arrayName,
      columns: keys.map((key, i) => ({ field: key, label: key, width: widths[i] })),
      showHeader: true,
      showSeq: seq,
      seqLabel: '序号',
      minRows,
      style: { ...TABLE_STYLE, fontSize, headerBg, headerColor },
    }),
  ]
}

function buildDetailTable(ctx) {
  return buildArrayTable(ctx, { preferred: ['品名', '规格', '单位', '数量', '单价', '金额'] })
}

function buildSimpleDetailTable(ctx) {
  return buildArrayTable(ctx, {
    preferred: ['品名', '规格', '单位', '数量', '单价', '金额'],
    seq: false,
    fontSize: 8.5,
    headerBg: '#F2F3F5',
    headerColor: '#1F2329',
    minRows: 4,
    h: 45,
  })
}

function buildProductTable(ctx) {
  return buildArrayTable(ctx, {
    preferred: ['产品', '品名', '名称', '规格', '型号', '单位', '数量', '单价', '金额'],
    fontSize: 9,
    headerBg: '#EAF1FF',
    headerColor: '#123B7A',
  })
}

function buildFeeTable(ctx) {
  return buildArrayTable(ctx, {
    preferred: ['费用', '项目', '类别', '摘要', '金额', '税率', '税额', '备注'],
    fontSize: 9,
    headerBg: '#F5F8FF',
    headerColor: '#123B7A',
    h: 50,
  })
}

function buildRecordsTable(ctx) {
  let items = pickFields(ctx, ['编号', '名称', '客户', '供应商', '日期', '金额', '状态', '备注'], 4)
  if (!items.length) items = ['名称', '类型', '状态', '备注'].map((name) => ({ name }))
  const widths = splitWidths(178, items.length)
  return [
    table(0, 0, 178, 70, {
      mode: 'records',
      field: '',
      columns: items.map((f, i) => ({ field: f.name, label: f.name, width: widths[i] })),
      showHeader: true,
      showSeq: true,
      seqLabel: '序号',
      minRows: 8,
      style: { ...TABLE_STYLE },
    }),
  ]
}

function buildAmountSummary(ctx) {
  const amountField = pickFields(ctx, ['合计金额', '金额', '合计', '总额', '应收', '应付'], 1, { fill: false })[0]
  const remarkField = pickFields(ctx, ['备注', '说明'], 1, { fill: false })[0]
  const amountText = amountField
    ? `${amountField.name}：￥${placeholder(amountField.name)}`
    : '合计金额：￥{{合计金额}}'
  const h = remarkField ? 16 : 11
  const els = [
    line(0, 0, 178, 1, { color: '#4B5563', thickness: 0.25 }),
    t(0, 1, 178, 8, amountText, { fontSize: 12, bold: true, align: 'right', color: '#123B7A' }),
  ]
  if (remarkField) {
    els.push(t(0, 9, 178, 6, `${remarkField.name}：${placeholder(remarkField.name)}`, { fontSize: 8.5, color: '#6B7280' }))
  }
  return els
}

function buildAmountWords(ctx) {
  const upperField = pickFields(ctx, ['大写金额', '大写'], 1, { fill: false })[0]
  const amountField = pickFields(ctx, ['合计金额', '金额', '小写'], 1, { fill: false })[0]
  const lines = []
  if (upperField) lines.push(`合计金额（大写）：${placeholder(upperField.name)}`)
  if (amountField) lines.push(`合计金额（小写）：￥${placeholder(amountField.name)}`)
  if (!lines.length) {
    lines.push('合计金额（大写）：{{大写金额}}', '合计金额（小写）：￥{{合计金额}}')
  }
  return lines.map((text, i) =>
    t(0, i * 6, 178, 6, text, {
      fontSize: 9,
      align: i === lines.length - 1 ? 'right' : 'left',
      bold: i === lines.length - 1,
    }),
  )
}

function buildApprovalSigns(ctx) {
  const picked = pickFields(ctx, ['制单', '审核', '批准', '审批', '复核', '经办'], 3, { fill: false })
  const labels = picked.map((f) => f.name)
  ;['制单人', '审核人', '批准人'].forEach((name) => {
    if (labels.length < 3 && !labels.includes(name)) labels.push(name)
  })
  const els = []
  labels.slice(0, 3).forEach((label, i) => {
    const x = [0, 66, 132][i]
    const field = picked.find((f) => f.name === label)
    els.push(t(x, 0, 46, 6, field ? `${label}：${placeholder(label)}` : `${label}：`, { fontSize: 9 }))
    els.push(sig(x, 7, 46, 13, label))
  })
  return els
}

function buildCustomerSign(ctx) {
  const field = pickFields(ctx, ['客户名称', '客户', '单位名称', '供应商'], 1, { fill: false })[0]
  return [
    t(0, 0, 100, 6, field ? `${field.name}：${placeholder(field.name)}` : '客户确认（签字/盖章）：', { fontSize: 9 }),
    sig(0, 7, 60, 16, '客户确认'),
    t(70, 13, 18, 6, '日期：', { fontSize: 9 }),
    line(88, 18, 60, 1, { color: '#4B5563', thickness: 0.25, dashed: true }),
  ]
}

function buildCompanySeal(ctx) {
  const field = pickFields(ctx, ['公司名称', '单位名称'], 1, { fill: false })[0]
  const logo = getBrandLogo(ctx?.logoKey)
  const sealText = field ? placeholder(field.name) : logo.name || '公司名称'
  return [
    makeElement('seal', { x: 0, y: 0, w: 38, h: 38, text: sealText, sub: '合同专用章' }),
    t(44, 14, 40, 8, '盖章处', { fontSize: 9, color: '#6B7280' }),
  ]
}

function buildFooterNote(ctx) {
  const remarkField = pickFields(ctx, ['备注', '说明'], 1, { fill: false })[0]
  const els = [line(0, 0, 178, 1, { color: '#D0D3D6', thickness: 0.2 })]
  if (remarkField) {
    els.push(t(0, 2, 178, 7, `${remarkField.name}：${placeholder(remarkField.name)}`, { fontSize: 8, color: '#4B5563' }))
    els.push(t(0, 10, 178, 5, '打印日期：{{__today}} · 第 {{__index}} 页', { fontSize: 7.5, color: '#9AA0AA' }))
  } else {
    els.push(t(0, 3, 178, 5, '打印日期：{{__today}} · 第 {{__index}} 页', { fontSize: 7.5, color: '#9AA0AA' }))
  }
  return els
}

function buildTerms(ctx) {
  const docName = ctx?.tableName || '单据'
  return [
    t(0, 0, 178, 12, `声明：本${docName}经双方签字盖章后生效，一式两份，双方各执一份。`, {
      fontSize: 8,
      color: '#6B7280',
      lineHeight: 1.5,
    }),
  ]
}

function buildCompactHeader(ctx) {
  const logo = getBrandLogo(ctx?.logoKey)
  const companyField = pickFields(ctx, ['公司名称', '单位名称'], 1, { fill: false })[0]
  const companyText = companyField ? placeholder(companyField.name) : logo.company || '公司名称'
  return [
    makeElement('image', { x: 0, y: 0, w: 30, h: 11, src: logo.src, fit: 'contain' }),
    t(34, 1, 144, 9, companyText, { fontSize: 13, bold: true, color: '#123B7A' }),
    line(0, 14.5, 178, 1),
  ]
}

function buildBilingualHeader(ctx) {
  const logo = getBrandLogo(ctx?.logoKey)
  const companyField = pickFields(ctx, ['公司名称', '单位名称'], 1, { fill: false })[0]
  const cn = companyField ? placeholder(companyField.name) : logo.company || '公司名称'
  return [
    makeElement('image', { x: 0, y: 0, w: 32, h: 12, src: logo.src, fit: 'contain' }),
    t(36, 0, 142, 8, cn, { fontSize: 12.5, bold: true, color: '#123B7A' }),
    t(36, 7.6, 142, 5, "HAN'S LASER TECHNOLOGY INDUSTRY GROUP CO., LTD.", {
      fontSize: 6.5,
      color: '#6B7280',
      letterSpacing: 0.2,
    }),
    line(0, 17, 178, 1),
  ]
}

function buildTitleMeta(ctx) {
  const title = ctx?.tableName || '单据标题'
  const fields = pickFields(ctx, ['编号', '单号', '日期', '制单', '部门', '客户', '供应商'], 4, { fill: false })
  const parts = fields.length
    ? fields.map((f) => `${f.name}：${placeholder(f.name)}`)
    : ['单据编号：{{单据编号}}', '日期：{{日期}}']
  return [
    t(0, 0, 178, 11, title, { fontSize: 19, bold: true, align: 'center', color: '#123B7A' }),
    t(0, 12, 178, 5, parts.join('　　'), { fontSize: 8.5, align: 'center', color: '#6B7280' }),
    line(0, 19, 178, 1, { color: '#123B7A', thickness: 0.5 }),
  ]
}

function buildInfo3Col(ctx) {
  let items = pickFields(ctx, ['编号', '日期', '客户', '供应商', '部门', '联系人', '电话', '仓库', '项目', '金额', '状态', '备注'], 9)
  if (!items.length) {
    items = ['单据编号', '日期', '部门', '经办人', '客户', '联系电话', '仓库', '状态', '备注'].map((name) => ({ name }))
  }
  const cols = 3
  const cellW = 178 / cols
  const rowH = 9
  const rows = Math.ceil(items.length / cols)
  const h = rows * rowH
  const els = [rect(0, 0, 178, h)]
  for (let c = 1; c < cols; c += 1) {
    els.push(line(Math.round(c * cellW * 10) / 10, 0, 1, h, { color: '#D0D3D6', thickness: 0.2 }))
  }
  for (let r = 1; r < rows; r += 1) {
    els.push(line(0, r * rowH, 178, 1, { color: '#D0D3D6', thickness: 0.2 }))
  }
  items.forEach((f, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    els.push(
      t(col * cellW + 1.5, row * rowH + 0.5, cellW - 3, rowH - 1, `${f.name}：${placeholder(f.name)}`, {
        fontSize: 8,
        valign: 'middle',
      }),
    )
  })
  return els
}

function buildSingleInfo(ctx) {
  let items = pickFields(ctx, ['编号', '日期', '客户名称', '供应商', '联系人', '电话', '地址', '备注'], 6)
  if (!items.length) {
    items = ['单据编号', '日期', '往来单位', '联系人', '联系电话', '地址'].map((name) => ({ name }))
  }
  const rowH = 8
  const els = [rect(0, 0, 178, items.length * rowH)]
  for (let r = 1; r < items.length; r += 1) {
    els.push(line(0, r * rowH, 178, 1, { color: '#D0D3D6', thickness: 0.2 }))
  }
  items.forEach((f, i) => {
    els.push(t(2, i * rowH + 0.5, 174, rowH - 1, `${f.name}：${placeholder(f.name)}`, { fontSize: 9, valign: 'middle' }))
  })
  return els
}

function buildDateCodeBar(ctx) {
  const fields = pickFields(ctx, ['编号', '单号', '日期', '制单', '部门', '经办'], 4, { fill: false })
  const parts = fields.length
    ? fields.map((f) => `${f.name}：${placeholder(f.name)}`)
    : ['单据编号：{{单据编号}}', '日期：{{日期}}']
  return [
    rect(0, 0, 178, 9, { fill: '#F5F8FF', borderColor: '#D6E4FF' }),
    t(3, 1.5, 172, 6, parts.join('　｜　'), { fontSize: 8.5, color: '#123B7A', valign: 'middle' }),
  ]
}

function buildShippingInfo(ctx) {
  let items = pickFields(ctx, ['收货人', '联系人', '联系电话', '电话', '收货地址', '地址', '物流', '运单', '发货'], 4, { fill: false })
  if (!items.length) items = ['收货人', '联系电话', '收货地址', '物流单号'].map((name) => ({ name }))
  const els = [
    rect(0, 0, 178, 23),
    t(2, 0.5, 80, 6, '收货 / 物流信息', { fontSize: 9, bold: true, color: '#123B7A' }),
    line(89, 6.5, 1, 15.5, { color: '#D0D3D6', thickness: 0.2 }),
  ]
  const slots = [
    [2, 7],
    [2, 14.5],
    [92, 7],
    [92, 14.5],
  ]
  items.slice(0, 4).forEach((f, i) => {
    const [x, y] = slots[i]
    els.push(t(x, y, 84, 7, `${f.name}：${placeholder(f.name)}`, { fontSize: 8.5, valign: 'middle' }))
  })
  return els
}

function buildProjectInfo(ctx) {
  let items = pickFields(ctx, ['项目名称', '项目编号', '负责人', '开始日期', '结束日期', '项目状态', '客户'], 6, { fill: false })
  if (!items.length) items = ['项目名称', '项目编号', '负责人', '开始日期', '结束日期', '项目状态'].map((name) => ({ name }))
  const rowH = 9
  const rows = Math.max(2, Math.ceil(items.length / 2))
  const headH = 6.5
  const h = headH + rows * rowH
  const els = [rect(0, 0, 178, h), t(2, 0.5, 80, 6, '项目信息', { fontSize: 9, bold: true, color: '#123B7A' })]
  for (let r = 0; r < rows; r += 1) {
    els.push(line(0, headH + r * rowH, 178, 1, { color: '#D0D3D6', thickness: 0.2 }))
  }
  els.push(line(89, headH, 1, h - headH, { color: '#D0D3D6', thickness: 0.2 }))
  items.slice(0, 6).forEach((f, i) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    els.push(
      t(col === 0 ? 2 : 92, headH + row * rowH + 0.5, 84, rowH - 1, `${f.name}：${placeholder(f.name)}`, {
        fontSize: 8.5,
        valign: 'middle',
      }),
    )
  })
  return els
}

function buildRemarkBox(ctx) {
  const remarkField = pickFields(ctx, ['备注', '说明', '原因'], 1, { fill: false })[0]
  return [
    rect(0, 0, 178, 18, { fill: '#FAFAFA' }),
    t(2, 1, 60, 5, '备注', { fontSize: 8.5, bold: true, color: '#4B5563' }),
    t(2, 6.5, 174, 10, remarkField ? placeholder(remarkField.name) : '请输入备注内容', {
      fontSize: 9,
      color: '#4B5563',
      lineHeight: 1.45,
    }),
  ]
}

function buildNotice(ctx) {
  const docName = ctx?.tableName || '单据'
  const lines = [
    `1. 请核对${docName}中的各项信息，如有错误请及时联系经办人更正。`,
    '2. 签字或盖章后视为确认，涂改部分需加盖印章确认。',
    '3. 本单据一式两份，双方各执一份，请妥善保管。',
    '4. 如有疑问，请联系相关经办人员。',
  ]
  return [t(0, 0, 178, 28, lines.join('\n'), { fontSize: 8, color: '#6B7280', lineHeight: 1.7 })]
}

function buildTermsLong(ctx) {
  const docName = ctx?.tableName || '单据'
  const text = `一、本${docName}经双方签字盖章后生效，一式两份，双方各执一份。\n二、双方应按照约定履行各自义务，如发生争议应友好协商解决。\n三、未尽事宜，双方可另行签订补充协议，补充协议与本文件具有同等效力。`
  return [t(0, 0, 178, 24, text, { fontSize: 8, color: '#6B7280', lineHeight: 1.6 })]
}

function buildContactFooter(ctx) {
  const fields = pickFields(ctx, ['地址', '电话', '邮箱', '网址', '公司名称'], 4, { fill: false })
  const parts = fields.length
    ? fields.map((f) => `${f.name}：${placeholder(f.name)}`)
    : ['公司地址：________', '联系电话：________', '电子邮箱：________']
  return [
    line(0, 0, 178, 1, { color: '#D0D3D6', thickness: 0.2 }),
    t(0, 2, 178, 5, parts.slice(0, 3).join('　　'), { fontSize: 8, color: '#6B7280', align: 'center' }),
    t(0, 7.5, 178, 5, parts.slice(3).join('　　') || '公司网址：________', { fontSize: 8, color: '#6B7280', align: 'center' }),
  ]
}

function buildSignatureTwo(ctx) {
  const clientField = pickFields(ctx, ['客户名称', '客户', '供应商', '单位名称'], 1, { fill: false })[0]
  const company = getBrandLogo(ctx?.logoKey)
  return [
    t(0, 0, 84, 6, clientField ? `甲方（客户）：${placeholder(clientField.name)}` : '甲方（客户）：', { fontSize: 9 }),
    sig(0, 7, 60, 14, '甲方签字'),
    t(90, 0, 88, 6, `乙方（我方）：${company.name || ''}`, { fontSize: 9 }),
    sig(90, 7, 60, 14, '乙方签字'),
    t(0, 22, 84, 6, '日期：____年____月____日', { fontSize: 8.5, color: '#4B5563' }),
    t(90, 22, 88, 6, '日期：____年____月____日', { fontSize: 8.5, color: '#4B5563' }),
  ]
}

function buildDateSign(ctx) {
  const fields = pickFields(ctx, ['经办', '制单', '审核', '部门', '日期'], 3, { fill: false })
  const lineText = fields.length
    ? fields.map((f) => `${f.name}：${placeholder(f.name)}`).join('　　')
    : '经办人：{{经办人}}　　日期：{{日期}}'
  return [
    t(0, 0, 178, 6, lineText, { fontSize: 9 }),
    sig(0, 7, 60, 14, '经办人签字'),
    t(70, 13, 30, 6, '日期：', { fontSize: 9 }),
    line(92, 18, 60, 1, { color: '#4B5563', thickness: 0.25, dashed: true }),
  ]
}

function buildDiscountTax(ctx) {
  const fields = pickFields(ctx, ['不含税', '税额', '税率', '价税合计', '折扣', '优惠'], 4, { fill: false })
  const list = fields.length ? fields : [{ name: '不含税金额' }, { name: '税额' }, { name: '价税合计' }]
  const h = 4 + list.length * 6.5
  const els = [rect(0, 0, 178, h, { fill: '#F8FAFF', borderColor: '#D6E4FF' })]
  list.slice(0, 4).forEach((f, i) => {
    els.push(
      t(3, 2 + i * 6.5, 172, 6, `${f.name}：￥${placeholder(f.name)}`, {
        fontSize: 8.5,
        align: 'right',
        color: '#123B7A',
      }),
    )
  })
  return els
}

function buildQuantitySummary(ctx) {
  const fields = pickFields(ctx, ['数量', '件数', '重量', '箱数', '体积', '总数量'], 4, { fill: false })
  const list = fields.length ? fields : [{ name: '总数量' }, { name: '总件数' }, { name: '总重量' }]
  const count = Math.min(4, list.length)
  const cw = 178 / count
  const els = [rect(0, 0, 178, 15)]
  for (let i = 1; i < count; i += 1) els.push(line(i * cw, 0, 1, 15, { color: '#D0D3D6', thickness: 0.2 }))
  list.slice(0, count).forEach((f, i) => {
    els.push(t(i * cw + 2, 2, cw - 4, 5, f.name, { fontSize: 8, color: '#6B7280', align: 'center' }))
    els.push(t(i * cw + 2, 7.5, cw - 4, 6, placeholder(f.name), { fontSize: 10, bold: true, color: '#123B7A', align: 'center' }))
  })
  return els
}

function buildSummaryCard(ctx) {
  const amountField = pickFields(ctx, ['合计金额', '价税合计', '金额', '合计', '总额', '应收', '应付'], 1, { fill: false })[0]
  const upperField = pickFields(ctx, ['大写金额', '大写'], 1, { fill: false })[0]
  const remarkField = pickFields(ctx, ['备注', '说明'], 1, { fill: false })[0]
  const lines = [
    amountField ? `${amountField.name}：￥${placeholder(amountField.name)}` : '合计金额：￥{{合计金额}}',
  ]
  if (upperField) lines.push(`${upperField.name}：${placeholder(upperField.name)}`)
  if (remarkField) lines.push(`${remarkField.name}：${placeholder(remarkField.name)}`)
  const els = [
    rect(0, 0, 178, lines.length * 7 + 5, { fill: '#F8FAFF', borderColor: '#C7D6F5' }),
    t(4, 2, 170, 7, lines[0], { fontSize: 11, bold: true, color: '#123B7A', align: 'right' }),
  ]
  lines.slice(1).forEach((text, i) => {
    els.push(t(4, 9 + i * 7, 170, 6, text, { fontSize: 8.5, color: '#4B5563' }))
  })
  return els
}

function buildLogoModule(ctx) {
  const logo = getBrandLogo(ctx?.logoKey)
  return [
    makeElement('image', { x: 0, y: 0, w: 36, h: 12, src: logo.src, fit: 'contain' }),
    t(40, 3, 90, 6, logo.company || logo.name || '公司名称', { fontSize: 9, color: '#4B5563' }),
  ]
}

function buildQrModule(ctx) {
  const numField = pickFields(ctx, ['编号', '单号', '订单号', '合同号'], 1, { fill: false })[0]
  const fieldName = numField ? numField.name : '单据编号'
  return [
    makeElement('qrcode', {
      x: 0,
      y: 0,
      w: 24,
      h: 24,
      data: placeholder(fieldName),
      style: { color: '#000000', margin: 1 },
    }),
    t(28, 4, 70, 7, `${fieldName}扫码查看`, { fontSize: 8.5, color: '#4B5563' }),
    t(28, 11, 70, 6, placeholder(fieldName), { fontSize: 8, color: '#8A919F' }),
  ]
}

function buildBarcodeModule(ctx) {
  const numField = pickFields(ctx, ['编号', '单号', '订单号', '合同号', '条形码'], 1, { fill: false })[0]
  const fieldName = numField ? numField.name : '单据编号'
  return [
    makeElement('barcode', { x: 0, y: 0, w: 60, h: 14, data: placeholder(fieldName) }),
    t(0, 14.5, 60, 5, placeholder(fieldName), { fontSize: 8, align: 'center', color: '#4B5563' }),
  ]
}

function buildImageSlot(ctx) {
  const imgField = (ctx?.fields || []).find((f) => f && f.type === 'image')
  if (imgField) {
    return [
      makeElement('image', {
        x: 0,
        y: 0,
        w: 40,
        h: 40,
        field: imgField.name,
        src: '',
        fit: 'contain',
        style: { radius: 1, borderWidth: 0.3, borderColor: '#D0D3D6' },
      }),
      t(0, 41, 40, 5, imgField.name, { fontSize: 8, align: 'center', color: '#6B7280' }),
    ]
  }
  return [
    rect(0, 0, 40, 40, { fill: '#FAFAFA', borderColor: '#9CA3AF', borderWidth: 0.3 }),
    t(2, 17, 36, 6, '图片区域', { fontSize: 8.5, align: 'center', color: '#8A919F' }),
  ]
}

function buildCompactRecordsTable(ctx) {
  let items = pickFields(ctx, ['编号', '名称', '客户', '供应商', '日期', '金额', '状态', '负责人'], 6)
  if (!items.length) items = ['名称', '类型', '状态', '负责人', '日期', '备注'].map((name) => ({ name }))
  const widths = splitWidths(178, items.length)
  return [
    table(0, 0, 178, 60, {
      mode: 'records',
      field: '',
      columns: items.map((f, i) => ({ field: f.name, label: f.name, width: widths[i] })),
      showHeader: true,
      showSeq: true,
      seqLabel: '序号',
      minRows: 6,
      style: { ...TABLE_STYLE, fontSize: 8, padding: 1.2 },
    }),
  ]
}

export const MODULE_CATEGORIES = [
  {
    key: 'header',
    label: '抬头',
    desc: '公司抬头、单据标题',
    modules: [
      {
        id: 'mod_company_header',
        name: '公司抬头',
        desc: '公司 Logo + 公司名称 + 副标题（随当前表和 Logo 生成）',
        icon: 'page',
        build: buildCompanyHeader,
      },
      {
        id: 'mod_compact_header',
        name: '简洁抬头',
        desc: 'Logo + 公司名称 + 分隔线，适合紧凑版面',
        icon: 'page',
        build: buildCompactHeader,
      },
      {
        id: 'mod_bilingual_header',
        name: '中英文抬头',
        desc: 'Logo + 中英文公司名称 + 分隔线',
        icon: 'template',
        build: buildBilingualHeader,
      },
      {
        id: 'mod_doc_title',
        name: '单据标题',
        desc: '当前表名大标题 + 当前行编号/日期',
        icon: 'text',
        build: buildDocTitle,
      },
      {
        id: 'mod_title_meta',
        name: '标题信息栏',
        desc: '居中大标题 + 编号/日期/部门等信息 + 强调线',
        icon: 'text',
        build: buildTitleMeta,
      },
    ],
  },
  {
    key: 'info',
    label: '信息栏',
    desc: '按当前行自动匹配字段生成信息格',
    modules: [
      {
        id: 'mod_basic_info',
        name: '两列信息格',
        desc: '自动选取当前行 6 个字段，两列排布',
        icon: 'table',
        build: buildBasicInfo,
      },
      {
        id: 'mod_info_3col',
        name: '三列信息格',
        desc: '自动选取当前行最多 9 个字段，三列紧凑排布',
        icon: 'table',
        build: buildInfo3Col,
      },
      {
        id: 'mod_single_info',
        name: '单列信息栏',
        desc: '自动选取当前行 6 个字段，逐行键值排布',
        icon: 'table',
        build: buildSingleInfo,
      },
      {
        id: 'mod_date_code_bar',
        name: '编号日期条',
        desc: '横向展示编号、日期、制单、部门等关键信息',
        icon: 'text',
        build: buildDateCodeBar,
      },
      {
        id: 'mod_party_info',
        name: '往来单位信息',
        desc: '自动匹配客户/供应商/联系人/地址字段',
        icon: 'template',
        build: buildPartyInfo,
      },
      {
        id: 'mod_bank_info',
        name: '收款账户信息',
        desc: '自动匹配开户名/开户行/账号字段',
        icon: 'library',
        build: buildBankInfo,
      },
      {
        id: 'mod_shipping_info',
        name: '收货物流信息',
        desc: '自动匹配收货人/电话/地址/物流单号字段',
        icon: 'template',
        build: buildShippingInfo,
      },
      {
        id: 'mod_project_info',
        name: '项目信息栏',
        desc: '自动匹配项目名称/编号/负责人/周期字段',
        icon: 'template',
        build: buildProjectInfo,
      },
    ],
  },
  {
    key: 'detail',
    label: '明细',
    desc: '按当前行明细数组 / 整表字段生成表格',
    modules: [
      {
        id: 'mod_detail_table',
        name: '明细表格',
        desc: '读取当前行明细数组，列头自动匹配，带序号',
        icon: 'table',
        build: buildDetailTable,
      },
      {
        id: 'mod_simple_detail_table',
        name: '简洁明细表',
        desc: '无序号、浅色表头、小字号，适合窄版面',
        icon: 'table',
        build: buildSimpleDetailTable,
      },
      {
        id: 'mod_product_table',
        name: '产品清单表',
        desc: '优先匹配产品/品名/规格/型号/数量/单价/金额',
        icon: 'table',
        build: buildProductTable,
      },
      {
        id: 'mod_fee_table',
        name: '费用明细表',
        desc: '优先匹配费用/项目/摘要/金额/税额/备注',
        icon: 'table',
        build: buildFeeTable,
      },
      {
        id: 'mod_records_table',
        name: '记录清单表',
        desc: '读取当前表记录，列自动匹配当前行字段',
        icon: 'table',
        build: buildRecordsTable,
      },
      {
        id: 'mod_compact_records_table',
        name: '精简记录表',
        desc: '小字号记录表，最多展示 6 列，适合一页多行',
        icon: 'table',
        build: buildCompactRecordsTable,
      },
    ],
  },
  {
    key: 'summary',
    label: '汇总',
    desc: '按当前行金额、数量字段生成',
    modules: [
      {
        id: 'mod_amount_summary',
        name: '金额合计栏',
        desc: '自动匹配金额字段 + 备注',
        icon: 'sparkle',
        build: buildAmountSummary,
      },
      {
        id: 'mod_amount_words',
        name: '大小写金额',
        desc: '自动匹配大写/小写金额字段',
        icon: 'text',
        build: buildAmountWords,
      },
      {
        id: 'mod_summary_card',
        name: '汇总卡片',
        desc: '带边框的合计金额 + 大写金额 + 备注',
        icon: 'sparkle',
        build: buildSummaryCard,
      },
      {
        id: 'mod_discount_tax',
        name: '金额明细栏',
        desc: '自动匹配不含税/税额/税率/价税合计/折扣',
        icon: 'text',
        build: buildDiscountTax,
      },
      {
        id: 'mod_quantity_summary',
        name: '数量统计栏',
        desc: '自动匹配数量/件数/重量/箱数等统计字段',
        icon: 'table',
        build: buildQuantitySummary,
      },
    ],
  },
  {
    key: 'sign',
    label: '签章',
    desc: '按当前行人员字段生成签章栏',
    modules: [
      {
        id: 'mod_approval_signs',
        name: '审批签章栏',
        desc: '自动匹配制单/审核/批准等字段',
        icon: 'signature',
        build: buildApprovalSigns,
      },
      {
        id: 'mod_customer_sign',
        name: '客户确认签章',
        desc: '自动带入当前行客户/供应商名称',
        icon: 'signature',
        build: buildCustomerSign,
      },
      {
        id: 'mod_signature_two',
        name: '双方签字栏',
        desc: '甲方（客户）与乙方（我方）双栏签字 + 日期',
        icon: 'signature',
        build: buildSignatureTwo,
      },
      {
        id: 'mod_date_sign',
        name: '经办签署栏',
        desc: '自动匹配经办/制单/审核字段 + 签字 + 日期线',
        icon: 'signature',
        build: buildDateSign,
      },
      {
        id: 'mod_company_seal',
        name: '公司印章',
        desc: '使用已导入的电子印章图片，需先导入印章',
        icon: 'seal',
        build: buildCompanySeal,
        requiresSeal: true,
      },
    ],
  },
  {
    key: 'media',
    label: '标识',
    desc: 'Logo、二维码、条形码、图片',
    modules: [
      {
        id: 'mod_logo',
        name: '公司 Logo',
        desc: '当前所选子公司 Logo + 公司名称',
        icon: 'image',
        build: buildLogoModule,
      },
      {
        id: 'mod_qrcode',
        name: '二维码',
        desc: '自动绑定编号/单号字段，扫码可查',
        icon: 'qrcode',
        build: buildQrModule,
      },
      {
        id: 'mod_barcode',
        name: '条形码',
        desc: '自动绑定编号/单号字段，Code128 条码',
        icon: 'barcode',
        build: buildBarcodeModule,
      },
      {
        id: 'mod_image_slot',
        name: '图片占位',
        desc: '有图片字段时自动绑定，否则生成图片框',
        icon: 'image',
        build: buildImageSlot,
      },
    ],
  },
  {
    key: 'note',
    label: '备注条款',
    desc: '备注框、注意事项、声明',
    modules: [
      {
        id: 'mod_remark_box',
        name: '备注框',
        desc: '带边框的备注区，自动绑定备注/说明字段',
        icon: 'text',
        build: buildRemarkBox,
      },
      {
        id: 'mod_notice',
        name: '注意事项',
        desc: '生成 4 条单据核对与保管注意事项',
        icon: 'text',
        build: buildNotice,
      },
      {
        id: 'mod_terms',
        name: '声明条款',
        desc: '按当前表名生成单据效力声明',
        icon: 'text',
        build: buildTerms,
      },
      {
        id: 'mod_terms_long',
        name: '完整条款',
        desc: '三条合同/单据通用条款，适合合同类模板',
        icon: 'text',
        build: buildTermsLong,
      },
    ],
  },
  {
    key: 'footer',
    label: '页脚',
    desc: '备注、联系方式、页码',
    modules: [
      {
        id: 'mod_footer_note',
        name: '页脚备注',
        desc: '自动匹配备注字段 + 打印日期 + 页码',
        icon: 'page',
        build: buildFooterNote,
      },
      {
        id: 'mod_contact_footer',
        name: '联系方式页脚',
        desc: '自动匹配地址/电话/邮箱/网址字段',
        icon: 'page',
        build: buildContactFooter,
      },
      {
        id: 'mod_page_number',
        name: '页码',
        desc: '居中显示当前页 / 总页数',
        icon: 'text',
        build: () => [t(0, 0, 178, 5, '第 {{__index}} / {{__count}} 页', { fontSize: 8, align: 'center', color: '#6B7280' })],
      },
    ],
  },
]

export function buildModuleElements(mod, ctx) {
  if (!mod || typeof mod.build !== 'function') return []
  return mod.build(ctx || {}) || []
}

export function getModuleBounds(elements) {
  const list = elements || []
  if (!list.length) return { w: 178, h: 20 }
  let maxX = 0
  let maxY = 0
  list.forEach((el) => {
    maxX = Math.max(maxX, (el.x || 0) + (el.w || 0))
    maxY = Math.max(maxY, (el.y || 0) + (el.h || 0))
  })
  return { w: Math.max(1, maxX), h: Math.max(1, maxY) }
}

export function collectModuleFields(elements) {
  const found = []
  const add = (name) => {
    if (!name || String(name).startsWith('__')) return
    const clean = String(name).trim()
    if (clean && !found.includes(clean)) found.push(clean)
  }
  const scanText = (text) => {
    if (typeof text !== 'string') return
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g
    let m
    while ((m = re.exec(text))) add(m[1])
  }
  ;(elements || []).forEach((el) => {
    if (!el) return
    if (el.type === 'text') scanText(el.text)
    if (el.type === 'seal') {
      scanText(el.text)
      scanText(el.sub)
    }
    if (el.type === 'table' && el.table) {
      add(el.table.field)
      ;(el.table.columns || []).forEach((col) => add(col.field))
    }
  })
  return found
}
