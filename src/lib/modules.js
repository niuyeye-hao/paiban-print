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

function buildDetailTable(ctx) {
  const { name: arrayName, rows } = pickArrayField(ctx)
  const firstRow = rows[0] || {}
  let keys = Object.keys(firstRow).filter((k) => k && !k.startsWith('__'))
  if (!keys.length) keys = ['品名', '规格', '单位', '数量', '单价', '金额']
  keys = keys.slice(0, 6)
  const widths = splitWidths(178, keys.length)
  const columns = keys.map((key, i) => ({ field: key, label: key, width: widths[i] }))
  return [
    table(0, 0, 178, 55, {
      mode: 'array',
      field: arrayName,
      columns,
      showHeader: true,
      showSeq: true,
      seqLabel: '序号',
      minRows: 5,
      style: { ...TABLE_STYLE },
    }),
  ]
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
        id: 'mod_doc_title',
        name: '单据标题',
        desc: '当前表名大标题 + 当前行编号/日期',
        icon: 'text',
        build: buildDocTitle,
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
        desc: '读取当前行明细数组，列头自动匹配',
        icon: 'table',
        build: buildDetailTable,
      },
      {
        id: 'mod_records_table',
        name: '记录清单表',
        desc: '读取当前表记录，列自动匹配当前行字段',
        icon: 'table',
        build: buildRecordsTable,
      },
    ],
  },
  {
    key: 'summary',
    label: '汇总',
    desc: '按当前行金额字段生成',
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
        id: 'mod_company_seal',
        name: '公司印章',
        desc: '印章文字随当前行公司名或所选 Logo 变化',
        icon: 'seal',
        build: buildCompanySeal,
      },
    ],
  },
  {
    key: 'footer',
    label: '页脚',
    desc: '备注、声明、页码',
    modules: [
      {
        id: 'mod_footer_note',
        name: '页脚备注',
        desc: '自动匹配备注字段 + 打印日期 + 页码',
        icon: 'page',
        build: buildFooterNote,
      },
      {
        id: 'mod_terms',
        name: '声明条款',
        desc: '按当前表名生成单据效力声明',
        icon: 'text',
        build: buildTerms,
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
