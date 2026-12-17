import { makeElement, TEXT_STYLE } from './templates'
import { HANS_LASER_LOGO } from '../data/brand'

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

export const MODULE_CATEGORIES = [
  {
    key: 'header',
    label: '抬头',
    desc: '公司抬头、单据标题',
    modules: [
      {
        id: 'mod_company_header',
        name: '公司抬头',
        desc: '大族激光 Logo + 公司全称 + 副标题',
        icon: 'page',
        width: 178,
        height: 19,
        build: () => [
          makeElement('image', { x: 0, y: 1, w: 32, h: 11.9, src: HANS_LASER_LOGO, fit: 'contain' }),
          t(36, 0, 142, 8, '大族激光科技产业集团股份有限公司', { fontSize: 12.5, bold: true, color: '#123B7A' }),
          t(36, 8.2, 142, 5, "HAN'S LASER · 单据标题", { fontSize: 7.5, color: '#6B7280', letterSpacing: 0.4 }),
          line(0, 17.5, 178, 1),
        ],
      },
      {
        id: 'mod_doc_title',
        name: '单据标题',
        desc: '居中大标题 + 编号日期行',
        icon: 'text',
        width: 178,
        height: 18,
        build: () => [
          t(0, 0, 178, 11, '单据标题', { fontSize: 20, bold: true, align: 'center', color: '#123B7A' }),
          t(0, 12, 178, 5, '编号：{{单据编号}}　　日期：{{__today}}', { fontSize: 8.5, align: 'center', color: '#6B7280' }),
        ],
      },
    ],
  },
  {
    key: 'info',
    label: '信息栏',
    desc: '基础信息格、往来单位、账户信息',
    modules: [
      {
        id: 'mod_basic_info',
        name: '两列信息格',
        desc: '单据编号 / 供应商 / 联系人等 6 项',
        icon: 'table',
        width: 178,
        height: 27,
        build: () => [
          rect(0, 0, 178, 27, { fill: '#FFFFFF', borderColor: '#9CA3AF' }),
          line(89, 0, 1, 27, { color: '#D0D3D6', thickness: 0.2 }),
          line(0, 9, 178, 1, { color: '#D0D3D6', thickness: 0.2 }),
          line(0, 18, 178, 1, { color: '#D0D3D6', thickness: 0.2 }),
          t(2, 0.5, 84, 8, '单据编号：{{单据编号}}', { fontSize: 9, valign: 'middle' }),
          t(2, 9.5, 84, 8, '供应商：{{供应商}}', { fontSize: 9, valign: 'middle' }),
          t(2, 18.5, 84, 8, '联系人：{{联系人}}', { fontSize: 9, valign: 'middle' }),
          t(92, 0.5, 84, 8, '日期：{{__today}}', { fontSize: 9, valign: 'middle' }),
          t(92, 9.5, 84, 8, '仓库：{{仓库}}', { fontSize: 9, valign: 'middle' }),
          t(92, 18.5, 84, 8, '联系电话：{{联系电话}}', { fontSize: 9, valign: 'middle' }),
        ],
      },
      {
        id: 'mod_party_info',
        name: '往来单位信息',
        desc: '客户名称 / 联系人 / 电话 / 地址',
        icon: 'template',
        width: 178,
        height: 22,
        build: () => [
          rect(0, 0, 178, 22, { fill: '#FFFFFF', borderColor: '#9CA3AF' }),
          t(2, 0.5, 80, 6, '客户信息', { fontSize: 9, bold: true, color: '#123B7A' }),
          line(89, 6.5, 1, 15, { color: '#D0D3D6', thickness: 0.2 }),
          t(2, 7, 84, 7, '客户名称：{{客户名称}}', { fontSize: 8.5, valign: 'middle' }),
          t(2, 14, 84, 7, '联系人：{{联系人}}', { fontSize: 8.5, valign: 'middle' }),
          t(92, 7, 84, 7, '联系电话：{{联系电话}}', { fontSize: 8.5, valign: 'middle' }),
          t(92, 14, 84, 7, '地址：{{交货地址}}', { fontSize: 8.5, valign: 'middle' }),
        ],
      },
      {
        id: 'mod_bank_info',
        name: '收款账户信息',
        desc: '开户名 / 开户行 / 账号',
        icon: 'library',
        width: 178,
        height: 21,
        build: () => [
          rect(0, 0, 178, 21, { fill: '#FFFFFF', borderColor: '#9CA3AF' }),
          t(2, 0.5, 80, 6, '收款账户信息', { fontSize: 9, bold: true, color: '#123B7A' }),
          t(2, 7, 84, 6, '开户名：{{公司名称}}', { fontSize: 8.5, valign: 'middle' }),
          t(92, 7, 84, 6, '开户行：{{开户行}}', { fontSize: 8.5, valign: 'middle' }),
          t(2, 14, 174, 6, '账号：{{银行账号}}', { fontSize: 8.5, valign: 'middle' }),
        ],
      },
    ],
  },
  {
    key: 'detail',
    label: '明细',
    desc: '明细数组表、整表记录清单',
    modules: [
      {
        id: 'mod_detail_table',
        name: '明细表格',
        desc: '序号 + 品名/规格/数量/单价/金额',
        icon: 'table',
        width: 178,
        height: 55,
        build: () => [
          table(0, 0, 178, 55, {
            mode: 'array',
            field: '明细',
            columns: [
              { field: '品名', label: '品名', width: 42 },
              { field: '规格', label: '规格型号', width: 36 },
              { field: '单位', label: '单位', width: 14 },
              { field: '数量', label: '数量', width: 16 },
              { field: '单价', label: '单价', width: 24 },
              { field: '金额', label: '金额', width: 30 },
            ],
            showHeader: true,
            showSeq: true,
            seqLabel: '序号',
            minRows: 5,
            style: { ...TABLE_STYLE },
          }),
        ],
      },
      {
        id: 'mod_records_table',
        name: '记录清单表',
        desc: '整表记录，一页展示多行数据',
        icon: 'table',
        width: 178,
        height: 70,
        build: () => [
          table(0, 0, 178, 70, {
            mode: 'records',
            field: '',
            columns: [
              { field: '名称', label: '名称', width: 44 },
              { field: '类型', label: '类型', width: 28 },
              { field: '状态', label: '状态', width: 22 },
              { field: '备注', label: '备注', width: 56 },
            ],
            showHeader: true,
            showSeq: true,
            seqLabel: '序号',
            minRows: 8,
            style: { ...TABLE_STYLE },
          }),
        ],
      },
    ],
  },
  {
    key: 'summary',
    label: '汇总',
    desc: '金额合计、大小写金额',
    modules: [
      {
        id: 'mod_amount_summary',
        name: '金额合计栏',
        desc: '合计金额 + 备注',
        icon: 'sparkle',
        width: 178,
        height: 16,
        build: () => [
          line(0, 0, 178, 1, { color: '#4B5563', thickness: 0.25 }),
          t(0, 1, 178, 8, '合计金额：￥{{合计金额}}', { fontSize: 12, bold: true, align: 'right', color: '#123B7A' }),
          t(0, 9, 178, 6, '备注：{{备注}}', { fontSize: 8.5, color: '#6B7280' }),
        ],
      },
      {
        id: 'mod_amount_words',
        name: '大小写金额',
        desc: '大写金额 + 小写金额',
        icon: 'text',
        width: 178,
        height: 12,
        build: () => [
          t(0, 0, 178, 6, '合计金额（大写）：{{大写金额}}', { fontSize: 9 }),
          t(0, 6, 178, 6, '合计金额（小写）：￥{{合计金额}}', { fontSize: 9, align: 'right', bold: true }),
        ],
      },
    ],
  },
  {
    key: 'sign',
    label: '签章',
    desc: '审批签章栏、客户确认、印章',
    modules: [
      {
        id: 'mod_approval_signs',
        name: '审批签章栏',
        desc: '制单人 / 审核人 / 批准人 三处签名',
        icon: 'signature',
        width: 178,
        height: 21,
        build: () => [
          t(0, 0, 22, 6, '制单人：', { fontSize: 9 }),
          t(62, 0, 22, 6, '审核人：', { fontSize: 9 }),
          t(124, 0, 22, 6, '批准人：', { fontSize: 9 }),
          sig(0, 7, 46, 13, '制单人'),
          sig(62, 7, 46, 13, '审核人'),
          sig(124, 7, 46, 13, '批准人'),
        ],
      },
      {
        id: 'mod_customer_sign',
        name: '客户确认签章',
        desc: '客户签字/盖章 + 日期',
        icon: 'signature',
        width: 178,
        height: 24,
        build: () => [
          t(0, 0, 70, 6, '客户确认（签字/盖章）：', { fontSize: 9 }),
          sig(0, 7, 60, 16, '客户确认'),
          t(70, 13, 18, 6, '日期：', { fontSize: 9 }),
          line(88, 18, 60, 1, { color: '#4B5563', thickness: 0.25, dashed: true }),
        ],
      },
      {
        id: 'mod_company_seal',
        name: '公司印章',
        desc: '圆形电子印章 + 盖章处说明',
        icon: 'seal',
        width: 178,
        height: 38,
        build: () => [
          makeElement('seal', { x: 0, y: 0, w: 38, h: 38, text: '公司名称', sub: '合同专用章' }),
          t(44, 14, 40, 8, '盖章处', { fontSize: 9, color: '#6B7280' }),
        ],
      },
    ],
  },
  {
    key: 'footer',
    label: '页脚',
    desc: '页脚备注、声明条款、页码',
    modules: [
      {
        id: 'mod_footer_note',
        name: '页脚备注',
        desc: '备注 + 打印日期 + 页码',
        icon: 'page',
        width: 178,
        height: 16,
        build: () => [
          line(0, 0, 178, 1, { color: '#D0D3D6', thickness: 0.2 }),
          t(0, 2, 178, 7, '备注：{{备注}}', { fontSize: 8, color: '#4B5563' }),
          t(0, 10, 178, 5, '打印日期：{{__today}} · 第 {{__index}} 页', { fontSize: 7.5, color: '#9AA0AA' }),
        ],
      },
      {
        id: 'mod_terms',
        name: '声明条款',
        desc: '单据效力声明文字块',
        icon: 'text',
        width: 178,
        height: 12,
        build: () => [
          t(0, 0, 178, 12, '声明：本单据经双方签字盖章后生效，一式两份，双方各执一份。', {
            fontSize: 8,
            color: '#6B7280',
            lineHeight: 1.5,
          }),
        ],
      },
      {
        id: 'mod_page_number',
        name: '页码',
        desc: '居中显示当前页 / 总页数',
        icon: 'text',
        width: 178,
        height: 5,
        build: () => [
          t(0, 0, 178, 5, '第 {{__index}} / {{__count}} 页', { fontSize: 8, align: 'center', color: '#6B7280' }),
        ],
      },
    ],
  },
]
