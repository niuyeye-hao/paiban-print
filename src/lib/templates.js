import { uid } from './utils'
import { HANS_LASER_LOGO } from '../data/brand'

export const PAGE_PRESETS = [
  { key: 'A4', label: 'A4 210×297', w: 210, h: 297 },
  { key: 'A5', label: 'A5 148×210', w: 148, h: 210 },
  { key: 'B5', label: 'B5 176×250', w: 176, h: 250 },
  { key: 'Letter', label: 'Letter 215.9×279.4', w: 215.9, h: 279.4 },
  { key: 'Card', label: '工牌 90×54', w: 90, h: 54 },
  { key: 'custom', label: '自定义', w: 210, h: 297 },
]

export const ELEMENT_META = [
  { type: 'text', label: '文本', desc: '静态文字或 {{字段}} 绑定', icon: 'text' },
  { type: 'table', label: '表格', desc: '明细数组 / 整表记录', icon: 'table' },
  { type: 'image', label: '图片', desc: '上传或字段图片', icon: 'image' },
  { type: 'qrcode', label: '二维码', desc: '内容可绑定字段', icon: 'qrcode' },
  { type: 'barcode', label: '条形码', desc: 'Code128 / Code39', icon: 'barcode' },
  { type: 'signature', label: '签名区', desc: '手写签名，支持多处签名', icon: 'signature' },
  { type: 'line', label: '线条', desc: '分隔线 / 表单框线', icon: 'line' },
  { type: 'rect', label: '矩形', desc: '色块 / 边框 / 底纹', icon: 'rect' },
  { type: 'checkbox', label: '复选框', desc: '绑定字段勾选标记', icon: 'checkbox' },
  { type: 'seal', label: '印章', desc: '圆形电子印章', icon: 'seal' },
]

export const ELEMENT_LABELS = {
  text: '文本',
  table: '表格',
  image: '图片',
  qrcode: '二维码',
  barcode: '条形码',
  signature: '签名区',
  line: '线条',
  rect: '矩形',
  checkbox: '复选框',
  seal: '印章',
}

export const TEXT_STYLE = {
  fontSize: 10,
  bold: false,
  italic: false,
  underline: false,
  color: '#1F2329',
  align: 'left',
  valign: 'top',
  lineHeight: 1.5,
  letterSpacing: 0,
  bg: '',
  borderWidth: 0,
  borderColor: '#D0D3D6',
  radius: 0,
  padding: 0,
}

export function makeElement(type, partial = {}) {
  const base = { id: uid(type), type, x: 20, y: 20, w: 60, h: 10 }
  if (type === 'text') {
    return {
      ...base,
      w: 60,
      h: 8,
      text: '文本内容',
      style: { ...TEXT_STYLE },
      ...partial,
    }
  }
  if (type === 'line') {
    return {
      ...base,
      w: 80,
      h: 1,
      style: { color: '#1F2329', thickness: 0.3, dashed: false },
      ...partial,
    }
  }
  if (type === 'table') {
    return {
      ...base,
      w: 160,
      h: 70,
      table: {
        mode: 'array',
        field: '明细',
        columns: [
          { field: '品名', label: '品名', width: 30 },
          { field: '规格', label: '规格', width: 30 },
          { field: '数量', label: '数量', width: 14 },
          { field: '金额', label: '金额', width: 16 },
        ],
        showHeader: true,
        showSeq: false,
        seqLabel: '序号',
        minRows: 4,
        style: {
          fontSize: 9,
          headerBg: '#F2F3F5',
          headerColor: '#1F2329',
          borderColor: '#D0D3D6',
          zebra: false,
          align: 'left',
          padding: 1.2,
        },
      },
      ...partial,
    }
  }
  if (type === 'qrcode') {
    return {
      ...base,
      w: 24,
      h: 24,
      data: '{{单据编号}}',
      style: { color: '#000000', margin: 1 },
      ...partial,
    }
  }
  if (type === 'barcode') {
    return {
      ...base,
      w: 48,
      h: 16,
      data: '{{单据编号}}',
      style: { format: 'CODE128', showText: true, color: '#000000' },
      ...partial,
    }
  }
  if (type === 'signature') {
    return {
      ...base,
      w: 50,
      h: 14,
      label: '签名区',
      style: { color: '#111827' },
      ...partial,
    }
  }
  if (type === 'image') {
    return {
      ...base,
      w: 36,
      h: 36,
      src: '',
      field: '',
      fit: 'contain',
      style: { radius: 0, borderWidth: 0, borderColor: '#D0D3D6' },
      ...partial,
    }
  }
  if (type === 'rect') {
    return {
      ...base,
      w: 80,
      h: 20,
      style: { fill: '#F5F8FF', borderWidth: 0.3, borderColor: '#C7D6F5', radius: 1.5, opacity: 1 },
      ...partial,
    }
  }
  if (type === 'checkbox') {
    return {
      ...base,
      w: 50,
      h: 7,
      field: '',
      text: '已确认',
      checked: false,
      style: { fontSize: 9.5, color: '#1F2329', boxColor: '#1F2329' },
      ...partial,
    }
  }
  if (type === 'seal') {
    return {
      ...base,
      w: 38,
      h: 38,
      text: '公司名称',
      sub: '合同专用章',
      style: { color: '#D93025', rotate: -12, fontSize: 7.5 },
      ...partial,
    }
  }
  return { ...base, ...partial }
}

const t = (partial) => makeElement('text', partial)
const line = (x, y, w, h, extra = {}) => makeElement('line', { x, y, w, h, ...extra })

function buildReceiptTemplate() {
  const elements = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    t({ x: 50, y: 11, w: 120, h: 9, text: '大族激光科技产业集团股份有限公司', style: { ...TEXT_STYLE, fontSize: 15, bold: true, color: '#123B7A' } }),
    t({
      x: 50,
      y: 21,
      w: 120,
      h: 5,
      text: '材料入库单 · MATERIAL RECEIPT',
      style: { ...TEXT_STYLE, fontSize: 7.5, color: '#6B7280', letterSpacing: 0.6 },
    }),
    makeElement('qrcode', { x: 170, y: 11, w: 24, h: 24, data: '{{单据编号}}' }),
    t({ x: 16, y: 35, w: 178, h: 12, text: '材 料 入 库 单', style: { ...TEXT_STYLE, fontSize: 22, bold: true, align: 'center', letterSpacing: 4, valign: 'middle' } }),
    t({ x: 16, y: 49.5, w: 96, h: 6, text: '单据编号：{{单据编号}}', style: { ...TEXT_STYLE, fontSize: 9.5 } }),
    t({ x: 108, y: 49.5, w: 86, h: 6, text: '入库日期：{{入库日期}}', style: { ...TEXT_STYLE, fontSize: 9.5, align: 'right' } }),
    line(16, 57.5, 178, 1, { style: { color: '#123B7A', thickness: 0.45, dashed: false } }),
    // 信息表格框线
    line(16, 62, 178, 1, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    line(16, 74, 178, 1, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    line(16, 86, 178, 1, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    line(16, 98, 178, 1, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    line(16, 62, 1, 36, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    line(194, 62, 1, 36, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    line(112, 62, 1, 36, { style: { color: '#4B5563', thickness: 0.25, dashed: false } }),
    t({ x: 18.5, y: 62.5, w: 92, h: 11, text: '供应商：{{供应商}}', style: { ...TEXT_STYLE, fontSize: 9.5, valign: 'middle' } }),
    t({ x: 114.5, y: 62.5, w: 78, h: 11, text: '仓库：{{仓库}}', style: { ...TEXT_STYLE, fontSize: 9.5, valign: 'middle' } }),
    t({ x: 18.5, y: 74.5, w: 92, h: 11, text: '联系人：{{联系人}}', style: { ...TEXT_STYLE, fontSize: 9.5, valign: 'middle' } }),
    t({ x: 114.5, y: 74.5, w: 78, h: 11, text: '联系电话：{{联系电话}}', style: { ...TEXT_STYLE, fontSize: 9.5, valign: 'middle' } }),
    t({ x: 18.5, y: 86.5, w: 92, h: 11, text: '单据状态：{{状态}}', style: { ...TEXT_STYLE, fontSize: 9.5, valign: 'middle' } }),
    t({ x: 114.5, y: 86.5, w: 78, h: 11, text: '制单人：{{制单人}}', style: { ...TEXT_STYLE, fontSize: 9.5, valign: 'middle' } }),
    makeElement('table', {
      x: 16,
      y: 104,
      w: 178,
      h: 104,
      table: {
        mode: 'array',
        field: '明细',
        columns: [
          { field: '品名', label: '品名', width: 42 },
          { field: '规格', label: '规格型号', width: 36 },
          { field: '单位', label: '单位', width: 12 },
          { field: '数量', label: '数量', width: 16 },
          { field: '单价', label: '单价', width: 24 },
          { field: '金额', label: '金额', width: 30 },
        ],
        showHeader: true,
        showSeq: true,
        seqLabel: '序号',
        minRows: 6,
        style: {
          fontSize: 9,
          headerBg: '#EAF1FF',
          headerColor: '#123B7A',
          borderColor: '#9CA3AF',
          zebra: false,
          align: 'left',
          padding: 1.4,
        },
      },
    }),
    t({ x: 16, y: 211, w: 178, h: 8, text: '合计金额：￥{{合计金额}}', style: { ...TEXT_STYLE, fontSize: 12, bold: true, align: 'right', color: '#123B7A' } }),
    t({
      x: 16,
      y: 223,
      w: 178,
      h: 17,
      text: '备注：{{备注}}',
      style: { ...TEXT_STYLE, fontSize: 8.5, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2, lineHeight: 1.7 },
    }),
    t({ x: 16, y: 247, w: 52, h: 5, text: '供应商签章：', style: { ...TEXT_STYLE, fontSize: 9 } }),
    t({ x: 78, y: 247, w: 52, h: 5, text: '仓库验收：', style: { ...TEXT_STYLE, fontSize: 9 } }),
    t({ x: 140, y: 247, w: 54, h: 5, text: '制单人：{{制单人}}', style: { ...TEXT_STYLE, fontSize: 9 } }),
    line(16, 257, 50, 1, { style: { color: '#6B7280', thickness: 0.2, dashed: false } }),
    line(78, 257, 50, 1, { style: { color: '#6B7280', thickness: 0.2, dashed: false } }),
    line(140, 257, 50, 1, { style: { color: '#6B7280', thickness: 0.2, dashed: false } }),
    makeElement('barcode', { x: 16, y: 264, w: 46, h: 14, data: '{{单据编号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    t({
      x: 66,
      y: 269,
      w: 128,
      h: 6,
      text: '本单据由「排版打印」生成 · 第 {{__index}} / {{__count}} 页',
      style: { ...TEXT_STYLE, fontSize: 7.5, color: '#6B7280', align: 'right' },
    }),
  ]
  return {
    id: 'tpl-receipt',
    name: '材料入库单',
    desc: '入库验收、质检报告与签章留档',
    category: 'inventory',
    dataset: 'inventory',
    builtin: true,
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildQuoteTemplate() {
  const elements = [
    t({
      x: 16,
      y: 14,
      w: 178,
      h: 16,
      text: '销 售 报 价 单',
      style: { ...TEXT_STYLE, fontSize: 20, bold: true, color: '#FFFFFF', align: 'center', valign: 'middle', bg: '#123B7A', radius: 1, letterSpacing: 4 },
    }),
    makeElement('image', { x: 16, y: 33.5, w: 26, h: 9.7, src: HANS_LASER_LOGO, fit: 'contain' }),
    t({ x: 46, y: 34, w: 100, h: 6, text: '大族激光科技产业集团股份有限公司', style: { ...TEXT_STYLE, fontSize: 11, bold: true, color: '#123B7A' } }),
    t({ x: 120, y: 34, w: 74, h: 6, text: '报价单号：{{报价单号}}', style: { ...TEXT_STYLE, fontSize: 9, align: 'right' } }),
    line(16, 43.5, 178, 1, { style: { color: '#123B7A', thickness: 0.35, dashed: false } }),
    t({ x: 16, y: 48, w: 96, h: 7, text: '客户名称：{{客户名称}}', style: { ...TEXT_STYLE, fontSize: 9.5 } }),
    t({ x: 114, y: 48, w: 80, h: 7, text: '报价日期：{{报价日期}}', style: { ...TEXT_STYLE, fontSize: 9.5, align: 'right' } }),
    t({ x: 16, y: 57.5, w: 96, h: 7, text: '联 系 人：{{联系人}}', style: { ...TEXT_STYLE, fontSize: 9.5 } }),
    t({ x: 114, y: 57.5, w: 80, h: 7, text: '有效期至：{{有效期至}}', style: { ...TEXT_STYLE, fontSize: 9.5, align: 'right' } }),
    makeElement('table', {
      x: 16,
      y: 70,
      w: 178,
      h: 106,
      table: {
        mode: 'array',
        field: '明细',
        columns: [
          { field: '品名', label: '品名', width: 40 },
          { field: '规格', label: '规格型号', width: 32 },
          { field: '单位', label: '单位', width: 11 },
          { field: '数量', label: '数量', width: 14 },
          { field: '单价', label: '单价', width: 22 },
          { field: '金额', label: '金额', width: 26 },
          { field: '备注', label: '备注', width: 18 },
        ],
        showHeader: true,
        showSeq: true,
        seqLabel: '序号',
        minRows: 6,
        style: {
          fontSize: 9,
          headerBg: '#EAF1FF',
          headerColor: '#123B7A',
          borderColor: '#9CA3AF',
          zebra: true,
          align: 'left',
          padding: 1.4,
        },
      },
    }),
    t({ x: 16, y: 180, w: 178, h: 9, text: '合计金额：￥{{合计金额}}', style: { ...TEXT_STYLE, fontSize: 13, bold: true, align: 'right', color: '#123B7A' } }),
    t({
      x: 16,
      y: 194,
      w: 178,
      h: 32,
      text: '报价说明：\n1. 以上报价含 13% 增值税，不含运费；\n2. 付款方式：月结 30 天；\n3. 交货周期：合同签订后 7 个工作日内；\n4. 本报价单在有效期内有效，逾期请重新询价。',
      style: { ...TEXT_STYLE, fontSize: 8.5, lineHeight: 1.85, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2.5 },
    }),
    t({ x: 16, y: 236, w: 52, h: 5, text: '报价人：{{制单人}}', style: { ...TEXT_STYLE, fontSize: 9 } }),
    t({ x: 78, y: 236, w: 52, h: 5, text: '审核：', style: { ...TEXT_STYLE, fontSize: 9 } }),
    t({ x: 140, y: 236, w: 54, h: 5, text: '客户确认：', style: { ...TEXT_STYLE, fontSize: 9 } }),
    line(16, 246, 50, 1, { style: { color: '#6B7280', thickness: 0.2, dashed: false } }),
    line(78, 246, 50, 1, { style: { color: '#6B7280', thickness: 0.2, dashed: false } }),
    line(140, 246, 50, 1, { style: { color: '#6B7280', thickness: 0.2, dashed: false } }),
    makeElement('qrcode', { x: 16, y: 258, w: 24, h: 24, data: '{{报价单号}}' }),
    makeElement('barcode', { x: 46, y: 264, w: 44, h: 13, data: '{{报价单号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    t({ x: 96, y: 268, w: 98, h: 6, text: '大族激光科技产业集团股份有限公司 · {{__today}}', style: { ...TEXT_STYLE, fontSize: 7.5, color: '#6B7280', align: 'right' } }),
  ]
  return {
    id: 'tpl-quote',
    name: '销售报价单',
    desc: '对外报价、价格有效期与客户确认',
    category: 'inventory',
    dataset: 'inventory',
    builtin: true,
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildSummaryTemplate() {
  const elements = [
    makeElement('image', { x: 16, y: 6.5, w: 22, h: 8.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    t({ x: 42, y: 6.5, w: 140, h: 5, text: '大族激光科技产业集团股份有限公司', style: { ...TEXT_STYLE, fontSize: 8, bold: true, color: '#123B7A' } }),
    t({ x: 16, y: 14, w: 265, h: 14, text: '入库明细汇总表', style: { ...TEXT_STYLE, fontSize: 22, bold: true, align: 'center', letterSpacing: 3, color: '#123B7A' } }),
    t({ x: 16, y: 31, w: 130, h: 6, text: '生成日期：{{__today}}', style: { ...TEXT_STYLE, fontSize: 9, color: '#6B7280' } }),
    t({ x: 151, y: 31, w: 130, h: 6, text: '共 {{__count}} 条记录', style: { ...TEXT_STYLE, fontSize: 9, color: '#6B7280', align: 'right' } }),
    line(16, 40, 265, 1, { style: { color: '#123B7A', thickness: 0.4, dashed: false } }),
    makeElement('table', {
      x: 16,
      y: 47,
      w: 265,
      h: 136,
      table: {
        mode: 'records',
        field: '',
        columns: [
          { field: '单据编号', label: '单据编号', width: 32 },
          { field: '入库日期', label: '入库日期', width: 24 },
          { field: '供应商', label: '供应商', width: 52 },
          { field: '仓库', label: '仓库', width: 28 },
          { field: '状态', label: '状态', width: 18 },
          { field: '合计金额', label: '合计金额', width: 24 },
          { field: '制单人', label: '制单人', width: 16 },
        ],
        showHeader: true,
        showSeq: true,
        seqLabel: '序号',
        minRows: 8,
        style: {
          fontSize: 9.5,
          headerBg: '#EAF1FF',
          headerColor: '#123B7A',
          borderColor: '#9CA3AF',
          zebra: true,
          align: 'left',
          padding: 1.8,
        },
      },
    }),
    t({ x: 16, y: 190, w: 265, h: 6, text: '制表人：{{制单人}}          审核：                日期：{{__today}}', style: { ...TEXT_STYLE, fontSize: 9 } }),
    t({ x: 16, y: 198, w: 265, h: 5, text: '本汇总表由「排版打印」生成 · 数据来自多维表格实时记录', style: { ...TEXT_STYLE, fontSize: 7.5, color: '#9CA3AF', align: 'center' } }),
  ]
  return {
    id: 'tpl-summary',
    name: '入库明细汇总表',
    desc: '整表记录一页汇总，适合归档打印',
    category: 'inventory',
    dataset: 'inventory',
    builtin: true,
    singlePage: true,
    page: { width: 297, height: 210, bg: '#FFFFFF' },
    elements,
  }
}

export function buildBlankTemplate(dataset = 'inventory') {
  return {
    id: uid('tpl'),
    name: '未命名排版',
    dataset,
    builtin: false,
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements: [],
  }
}

export function builtinTemplates() {
  return [buildReceiptTemplate(), buildQuoteTemplate(), buildSummaryTemplate()]
}
