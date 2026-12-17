import { makeElement, TEXT_STYLE, builtinTemplates } from './templates'
import { HANS_LASER_LOGO } from '../data/brand'

const T = TEXT_STYLE

const text = (x, y, w, h, str, style = {}) =>
  makeElement('text', { x, y, w, h, text: str, style: { ...T, ...style } })

const line = (x, y, w, h, color = '#123B7A', thickness = 0.35, dashed = false) =>
  makeElement('line', { x, y, w, h, style: { color, thickness, dashed } })

const cell = (x, y, w, h, str, style = {}) =>
  text(x, y, w, h, str, {
    fontSize: 9,
    borderWidth: 0.2,
    borderColor: '#9CA3AF',
    padding: 2,
    valign: 'middle',
    ...style,
  })

const table = (x, y, w, h, columns, opts = {}) =>
  makeElement('table', {
    x,
    y,
    w,
    h,
    table: {
      mode: 'array',
      field: '明细',
      columns,
      showHeader: true,
      showSeq: true,
      seqLabel: '序号',
      minRows: 5,
      style: {
        fontSize: 9,
        headerBg: '#EAF1FF',
        headerColor: '#123B7A',
        borderColor: '#9CA3AF',
        zebra: false,
        align: 'left',
        padding: 1.4,
      },
      ...opts,
    },
  })

/* ==================== 进销存 ==================== */

function buildPurchaseOrder() {
  const A = '#123B7A'
  const elements = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(50, 11, 120, 8, '大族激光科技产业集团股份有限公司', { fontSize: 12, bold: true, color: A }),
    text(50, 20, 120, 5, '采购部 · PURCHASE ORDER', { fontSize: 7, color: '#6B7280', letterSpacing: 0.5 }),
    text(16, 34, 178, 12, '采 购 订 单', { fontSize: 21, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 50, 96, 6, '采购单号：{{采购单号}}', { fontSize: 9.5 }),
    text(98, 50, 96, 6, '下单日期：{{下单日期}}', { fontSize: 9.5, align: 'right' }),
    line(16, 58.5, 178, 1, A, 0.45),
    cell(16, 64, 89, 12, '供应商：{{供应商}}'),
    cell(105, 64, 89, 12, '联系人：{{联系人}}'),
    cell(16, 76, 89, 12, '联系电话：{{联系电话}}'),
    cell(105, 76, 89, 12, '交货日期：{{交货日期}}'),
    cell(16, 88, 89, 12, '交货地址：{{交货地址}}', { fontSize: 8.5 }),
    cell(105, 88, 89, 12, '制单人：{{制单人}}'),
    table(
      16,
      106,
      178,
      98,
      [
        { field: '品名', label: '品名', width: 42 },
        { field: '规格', label: '规格型号', width: 36 },
        { field: '单位', label: '单位', width: 12 },
        { field: '数量', label: '数量', width: 16 },
        { field: '单价', label: '单价', width: 22 },
        { field: '金额', label: '金额', width: 30 },
      ],
      { minRows: 5 },
    ),
    text(16, 209, 178, 9, '合计金额：￥{{合计金额}}', { fontSize: 12, bold: true, align: 'right', color: A }),
    text(
      16,
      223,
      178,
      28,
      '说明：\n1. 交货地点：{{交货地址}}；\n2. 质量标准：按国家及行业标准执行，随货提供质检报告；\n3. 付款方式：验收合格后 30 日内电汇结算；\n4. 逾期交货的，每逾期一日按合同总额的 0.5% 承担违约责任。',
      { fontSize: 8.5, lineHeight: 1.8, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2.5 },
    ),
    text(16, 257, 52, 5, '采购人：{{制单人}}', { fontSize: 9 }),
    text(78, 257, 52, 5, '供应商确认：', { fontSize: 9 }),
    text(140, 257, 54, 5, '审批：', { fontSize: 9 }),
    line(16, 267, 50, 1, '#6B7280', 0.2),
    line(78, 267, 50, 1, '#6B7280', 0.2),
    line(140, 267, 50, 1, '#6B7280', 0.2),
    makeElement('barcode', { x: 16, y: 273, w: 46, h: 14, data: '{{采购单号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    text(66, 279, 128, 5, '本订单经双方签字盖章后生效 · 第 {{__index}} / {{__count}} 页', { fontSize: 7.5, color: '#6B7280', align: 'right' }),
  ]
  return {
    id: 'sc-purchase-order',
    name: '采购订单',
    desc: '供应商下单、交货约定与双方签章',
    category: 'inventory',
    dataset: 'inventory',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildStockOut() {
  const A = '#123B7A'
  const elements = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(50, 11, 120, 9, '大族激光科技产业集团股份有限公司', { fontSize: 12, bold: true, color: A }),
    text(50, 21, 120, 5, '仓储部 · MATERIAL ISSUE', { fontSize: 7.5, color: '#6B7280', letterSpacing: 0.6 }),
    makeElement('qrcode', { x: 170, y: 11, w: 24, h: 24, data: '{{出库单号}}' }),
    text(16, 36, 178, 11, '材 料 出 库 单', { fontSize: 21, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 50, 96, 6, '出库单号：{{出库单号}}', { fontSize: 9.5 }),
    text(108, 50, 86, 6, '出库日期：{{出库日期}}', { fontSize: 9.5, align: 'right' }),
    line(16, 58.5, 178, 1, A, 0.4),
    cell(16, 63, 89, 11.5, '领用部门：{{领用部门}}'),
    cell(105, 63, 89, 11.5, '领用人：{{领用人}}'),
    cell(16, 74.5, 89, 11.5, '仓库：{{仓库}}'),
    cell(105, 74.5, 89, 11.5, '用途：{{用途}}', { fontSize: 8.5 }),
    cell(16, 86, 89, 11.5, '制单人：{{制单人}}'),
    cell(105, 86, 89, 11.5, '单据状态：{{状态}}'),
    table(
      16,
      102,
      178,
      100,
      [
        { field: '品名', label: '品名', width: 42 },
        { field: '规格', label: '规格型号', width: 36 },
        { field: '单位', label: '单位', width: 12 },
        { field: '数量', label: '数量', width: 16 },
        { field: '单价', label: '单价', width: 24 },
        { field: '金额', label: '金额', width: 30 },
      ],
      { minRows: 6 },
    ),
    text(16, 207, 178, 9, '合计金额：￥{{合计金额}}', { fontSize: 12, bold: true, align: 'right', color: A }),
    text(16, 220, 178, 17, '备注：{{备注}}', { fontSize: 8.5, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2, lineHeight: 1.7 }),
    text(16, 245, 52, 5, '领用人签字：', { fontSize: 9 }),
    text(78, 245, 52, 5, '仓库发料：', { fontSize: 9 }),
    text(140, 245, 54, 5, '审批：', { fontSize: 9 }),
    line(16, 255, 50, 1, '#6B7280', 0.2),
    line(78, 255, 50, 1, '#6B7280', 0.2),
    line(140, 255, 50, 1, '#6B7280', 0.2),
    makeElement('barcode', { x: 16, y: 264, w: 46, h: 14, data: '{{出库单号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    text(66, 270, 128, 5, '本单作为领料凭证 · 第 {{__index}} / {{__count}} 页', { fontSize: 7.5, color: '#6B7280', align: 'right' }),
  ]
  return {
    id: 'sc-stock-out',
    name: '材料出库单',
    desc: '生产领料、出库登记与领用签收',
    category: 'inventory',
    dataset: 'inventory',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildStocktake() {
  const A = '#123B7A'
  const elements = [
    makeElement('image', { x: 16, y: 6.5, w: 22, h: 8.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(42, 6.5, 140, 5, '大族激光科技产业集团股份有限公司', { fontSize: 8, bold: true, color: A }),
    text(16, 17, 265, 13, '库 存 盘 点 表', { fontSize: 21, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 32, 120, 6, '盘点日期：{{__today}}', { fontSize: 9, color: '#6B7280' }),
    text(161, 32, 120, 6, '共 {{__count}} 条记录', { fontSize: 9, color: '#6B7280', align: 'right' }),
    line(16, 40, 265, 1, A, 0.4),
    table(
      16,
      46,
      265,
      128,
      [
        { field: '物料编码', label: '物料编码', width: 34 },
        { field: '品名', label: '品名', width: 56 },
        { field: '规格', label: '规格型号', width: 52 },
        { field: '仓库', label: '仓库', width: 28 },
        { field: '账面数量', label: '账面数量', width: 24 },
        { field: '实盘数量', label: '实盘数量', width: 24 },
        { field: '差异', label: '差异', width: 18 },
        { field: '盘点人', label: '盘点人', width: 19 },
      ],
      {
        mode: 'records',
        field: '',
        minRows: 8,
        style: {
          fontSize: 9.5,
          headerBg: '#EAF1FF',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: true,
          align: 'left',
          padding: 1.8,
        },
      },
    ),
    text(16, 180, 265, 6, '盘点人：{{盘点人}}          监盘人：                仓库主管：                日期：{{__today}}', { fontSize: 9 }),
    text(16, 190, 265, 5, '本盘点表由「排版打印」生成 · 数据来自多维台账实时记录', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
  ]
  return {
    id: 'sc-stocktake',
    name: '库存盘点表',
    desc: '整表盘点差异一页汇总，适合归档',
    category: 'inventory',
    dataset: 'inventory',
    singlePage: true,
    page: { width: 297, height: 210, bg: '#FFFFFF' },
    elements,
  }
}

/* ==================== 财务 ==================== */

function buildExpense() {
  const A = '#0F6B5C'
  const elements = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(50, 11, 120, 8, '大族激光科技产业集团股份有限公司', { fontSize: 12, bold: true, color: A }),
    text(50, 20, 120, 5, '财务部 · EXPENSE REIMBURSEMENT', { fontSize: 7, color: '#6B7280', letterSpacing: 0.5 }),
    makeElement('qrcode', { x: 170, y: 11, w: 24, h: 24, data: '{{报销单号}}' }),
    text(16, 35, 178, 12, '费 用 报 销 单', { fontSize: 21, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 50, 96, 6, '报销单号：{{报销单号}}', { fontSize: 9.5 }),
    text(98, 50, 96, 6, '报销日期：{{报销日期}}', { fontSize: 9.5, align: 'right' }),
    line(16, 58.5, 178, 1, A, 0.4),
    cell(16, 63, 89, 11, '报销人：{{报销人}}'),
    cell(105, 63, 89, 11, '部门：{{部门}}'),
    cell(16, 74, 89, 11, '费用类型：{{费用类型}}'),
    cell(105, 74, 89, 11, '审批状态：{{审批状态}}'),
    cell(16, 85, 89, 11, '收款账户：{{收款账户}}', { fontSize: 8.5 }),
    cell(105, 85, 89, 11, '制单人：{{制单人}}'),
    cell(16, 96, 178, 10, '费用事由：{{费用事由}}'),
    table(
      16,
      112,
      178,
      92,
      [
        { field: '费用项目', label: '费用项目', width: 34 },
        { field: '发生日期', label: '发生日期', width: 24 },
        { field: '金额', label: '金额', width: 24 },
        { field: '说明', label: '说明', width: 44 },
        { field: '发票号', label: '发票号', width: 28 },
      ],
      {
        minRows: 5,
        style: {
          fontSize: 9,
          headerBg: '#E5F4F0',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: false,
          align: 'left',
          padding: 1.4,
        },
      },
    ),
    text(16, 209, 178, 9, '报销金额（小写）：￥{{合计金额}}', { fontSize: 12, bold: true, align: 'right', color: A }),
    text(16, 222, 178, 16, '备注：{{备注}}', { fontSize: 8.5, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2, lineHeight: 1.7 }),
    text(16, 243, 178, 5, '审批意见', { fontSize: 9.5, bold: true, color: A }),
    cell(16, 250, 57.3, 20, '部门负责人：', { valign: 'top' }),
    cell(75.3, 250, 57.3, 20, '财务审核：', { valign: 'top' }),
    cell(134.6, 250, 59.4, 20, '总经理审批：', { valign: 'top' }),
    text(16, 276, 178, 5, '报销人签字：{{报销人}}          日期：{{报销日期}}', { fontSize: 9 }),
    text(16, 285, 178, 5, '本单据由「排版打印」生成 · 第 {{__index}} / {{__count}} 页', { fontSize: 7.5, color: '#9CA3AF', align: 'right' }),
  ]
  return {
    id: 'sc-expense',
    name: '费用报销单',
    desc: '差旅、采购、招待费用逐项列明并审批',
    category: 'finance',
    dataset: 'finance',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildPayment() {
  const A = '#0F6B5C'
  const elements = [
    text(16, 14, 178, 15, '付 款 申 请 单', { fontSize: 19, bold: true, color: '#FFFFFF', align: 'center', valign: 'middle', bg: A, radius: 1, letterSpacing: 3 }),
    makeElement('image', { x: 16, y: 33.5, w: 26, h: 9.7, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(46, 34, 100, 6, '大族激光科技产业集团股份有限公司', { fontSize: 11, bold: true, color: A }),
    text(124, 34, 70, 6, '付款单号：{{付款单号}}', { fontSize: 9, align: 'right' }),
    line(16, 43.5, 178, 1, A, 0.35),
    cell(16, 48, 89, 11, '申请部门：{{申请部门}}'),
    cell(105, 48, 89, 11, '申请人：{{申请人}}'),
    cell(16, 59, 89, 11, '申请日期：{{申请日期}}'),
    cell(105, 59, 89, 11, '合同编号：{{合同编号}}'),
    cell(16, 70, 89, 11, '收款单位：{{收款单位}}', { fontSize: 8.5 }),
    cell(105, 70, 89, 11, '开户银行：{{开户银行}}', { fontSize: 8.5 }),
    cell(16, 81, 89, 11, '银行账号：{{银行账号}}', { fontSize: 8.5 }),
    cell(105, 81, 89, 11, '付款方式：{{付款方式}}'),
    cell(16, 92, 178, 13, '付款用途：{{付款用途}}'),
    cell(16, 110, 178, 16, '付款金额（人民币）：￥{{付款金额}}', { fontSize: 13, bold: true, color: A, padding: 3 }),
    cell(16, 130, 89, 12, '制单人：{{制单人}}'),
    cell(105, 130, 89, 12, '审批状态：{{审批状态}}'),
    text(
      16,
      148,
      178,
      30,
      '付款说明：\n1. 请按合同约定账号付款，付款后回传银行回单；\n2. 本申请单经审批通过后生效，超期未付需重新确认；\n3. 备注：{{备注}}',
      { fontSize: 8.5, lineHeight: 1.8, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2.5 },
    ),
    text(16, 186, 178, 5, '审批流程', { fontSize: 10, bold: true, color: A }),
    cell(16, 194, 57.3, 42, '部门负责人意见：', { valign: 'top' }),
    cell(75.3, 194, 57.3, 42, '财务审核：', { valign: 'top' }),
    cell(134.6, 194, 59.4, 42, '总经理审批：', { valign: 'top' }),
    text(16, 246, 178, 6, '申请人：{{申请人}}          出纳：                付款日期：', { fontSize: 9 }),
    makeElement('barcode', { x: 16, y: 262, w: 46, h: 14, data: '{{付款单号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    makeElement('qrcode', { x: 170, y: 258, w: 24, h: 24, data: '{{付款单号}}' }),
    text(66, 270, 100, 5, '大族激光科技产业集团股份有限公司 · {{__today}}', { fontSize: 7.5, color: '#6B7280' }),
    text(16, 284, 178, 5, '第 {{__index}} / {{__count}} 页', { fontSize: 7.5, color: '#9CA3AF', align: 'right' }),
  ]
  return {
    id: 'sc-payment',
    name: '付款申请单',
    desc: '对公付款、收款账户信息与审批流',
    category: 'finance',
    dataset: 'finance',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildExpenseSummary() {
  const A = '#0F6B5C'
  const elements = [
    makeElement('image', { x: 16, y: 6, w: 22, h: 8.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(42, 6, 140, 5, '大族激光科技产业集团股份有限公司', { fontSize: 8, bold: true, color: A }),
    text(16, 14, 265, 13, '费 用 报 销 汇 总 表', { fontSize: 20, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 30, 120, 6, '统计日期：{{__today}}', { fontSize: 9, color: '#6B7280' }),
    text(161, 30, 120, 6, '共 {{__count}} 条记录', { fontSize: 9, color: '#6B7280', align: 'right' }),
    line(16, 38.5, 265, 1, A, 0.4),
    table(
      16,
      45,
      265,
      128,
      [
        { field: '报销单号', label: '报销单号', width: 34 },
        { field: '报销日期', label: '报销日期', width: 24 },
        { field: '报销人', label: '报销人', width: 20 },
        { field: '部门', label: '部门', width: 32 },
        { field: '费用类型', label: '费用类型', width: 24 },
        { field: '合计金额', label: '合计金额', width: 26 },
        { field: '审批状态', label: '审批状态', width: 22 },
        { field: '制单人', label: '制单人', width: 18 },
      ],
      {
        mode: 'records',
        field: '',
        minRows: 8,
        style: {
          fontSize: 9.5,
          headerBg: '#E5F4F0',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: true,
          align: 'left',
          padding: 1.8,
        },
      },
    ),
    text(16, 178, 265, 6, '制表人：{{制单人}}          财务审核：                日期：{{__today}}', { fontSize: 9 }),
    text(16, 188, 265, 5, '本汇总表由「排版打印」生成 · 数据来自多维台账实时记录', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
  ]
  return {
    id: 'sc-expense-summary',
    name: '费用汇总表',
    desc: '报销记录一页汇总，便于财务对账',
    category: 'finance',
    dataset: 'finance',
    singlePage: true,
    page: { width: 297, height: 210, bg: '#FFFFFF' },
    elements,
  }
}

/* ==================== 人力 ==================== */

function buildApplicationForm() {
  const A = '#5A3FC0'
  const elements = [
    makeElement('image', { x: 16, y: 11, w: 26, h: 9.7, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(46, 12, 100, 7, '大族激光科技产业集团股份有限公司', { fontSize: 11, bold: true, color: A }),
    text(46, 20, 100, 5, '人力资源部 · 应聘人员登记表', { fontSize: 7.5, color: '#6B7280' }),
    text(130, 12, 64, 5, '填表日期：{{__today}}', { fontSize: 8, color: '#6B7280', align: 'right' }),
    text(16, 30, 178, 12, '应 聘 人 员 登 记 表', { fontSize: 20, bold: true, align: 'center', letterSpacing: 3, color: A }),
    line(16, 44, 178, 1, A, 0.4),
    cell(16, 50, 74, 11, '应聘岗位：{{应聘岗位}}'),
    cell(90, 50, 74, 11, '姓名：{{姓名}}'),
    cell(16, 61, 74, 11, '性别：{{性别}}'),
    cell(90, 61, 74, 11, '出生日期：{{出生日期}}'),
    cell(16, 72, 74, 11, '学历：{{学历}}'),
    cell(90, 72, 74, 11, '毕业院校：{{毕业院校}}', { fontSize: 8.5 }),
    cell(16, 83, 74, 11, '专业：{{专业}}'),
    cell(90, 83, 74, 11, '工作年限：{{工作年限}}'),
    makeElement('image', { x: 168, y: 50, w: 26, h: 34, field: '员工照片', fit: 'contain', style: { radius: 0, borderWidth: 0.2, borderColor: '#9CA3AF' } }),
    text(168, 86, 26, 8, '近期免冠照', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
    cell(16, 94, 178, 10, '身份证号：{{身份证号}}'),
    cell(16, 104, 89, 10, '手机号码：{{手机号码}}'),
    cell(105, 104, 89, 10, '电子邮箱：{{邮箱}}', { fontSize: 8.5 }),
    cell(16, 114, 178, 10, '现居住地址：{{现居住地址}}'),
    cell(16, 124, 89, 10, '紧急联系人：{{紧急联系人}}'),
    cell(105, 124, 89, 10, '紧急联系电话：{{紧急联系电话}}'),
    text(16, 141, 178, 6, '教育及工作经历', { fontSize: 10, bold: true, color: A }),
    line(16, 148, 178, 1, A, 0.3),
    table(
      16,
      152,
      178,
      42,
      [
        { field: '起止时间', label: '起止时间', width: 34 },
        { field: '学校单位', label: '学校 / 单位', width: 48 },
        { field: '专业岗位', label: '专业 / 岗位', width: 34 },
        { field: '学历职务', label: '学历 / 职务', width: 26 },
        { field: '证明人', label: '证明人', width: 20 },
      ],
      {
        field: '教育经历',
        minRows: 3,
        style: {
          fontSize: 8.5,
          headerBg: '#EFEAFF',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: false,
          align: 'left',
          padding: 1.2,
        },
      },
    ),
    text(16, 200, 178, 5, '自我评价', { fontSize: 10, bold: true, color: A }),
    text(16, 207, 178, 22, '{{备注}}', { fontSize: 8.5, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2, lineHeight: 1.7 }),
    text(16, 233, 178, 6, '本人承诺以上所填信息真实有效，如有虚假愿承担相应责任。', { fontSize: 8.5, color: '#4B5563' }),
    text(16, 247, 120, 6, '应聘人签名：                日期：{{__today}}', { fontSize: 9 }),
    line(16, 258, 56, 1, '#6B7280', 0.2),
    makeElement('qrcode', { x: 170, y: 258, w: 22, h: 22, data: '{{工号}}' }),
    text(16, 276, 140, 5, '本登记表由「排版打印」生成 · 人力资源部留存', { fontSize: 7.5, color: '#9CA3AF' }),
  ]
  return {
    id: 'sc-application',
    name: '应聘登记表',
    desc: '候选人信息、教育与工作经历登记',
    category: 'hr',
    dataset: 'hr',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildOnboardingForm() {
  const A = '#5A3FC0'
  const elements = [
    text(16, 14, 178, 15, '员 工 入 职 登 记 表', { fontSize: 19, bold: true, color: '#FFFFFF', align: 'center', valign: 'middle', bg: A, radius: 1, letterSpacing: 3 }),
    makeElement('image', { x: 16, y: 33.5, w: 26, h: 9.7, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(46, 34, 100, 6, '大族激光科技产业集团股份有限公司', { fontSize: 11, bold: true, color: A }),
    text(124, 34, 70, 6, '工号：{{工号}}', { fontSize: 9, align: 'right' }),
    line(16, 43.5, 178, 1, A, 0.35),
    cell(16, 48, 74, 11, '姓名：{{姓名}}'),
    cell(90, 48, 74, 11, '性别：{{性别}}'),
    cell(16, 59, 74, 11, '出生日期：{{出生日期}}'),
    cell(90, 59, 74, 11, '学历：{{学历}}'),
    cell(16, 70, 74, 11, '手机号码：{{手机号码}}'),
    cell(90, 70, 74, 11, '电子邮箱：{{邮箱}}', { fontSize: 8.5 }),
    cell(16, 81, 74, 11, '部门：{{部门}}'),
    cell(90, 81, 74, 11, '岗位：{{岗位}}'),
    makeElement('image', { x: 168, y: 48, w: 26, h: 32, field: '员工照片', fit: 'contain', style: { radius: 0, borderWidth: 0.2, borderColor: '#9CA3AF' } }),
    text(168, 82, 26, 8, '员工照片', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
    cell(16, 92, 178, 10, '身份证号：{{身份证号}}'),
    cell(16, 102, 89, 10, '毕业院校：{{毕业院校}}'),
    cell(105, 102, 89, 10, '专业：{{专业}}'),
    cell(16, 112, 89, 10, '入职日期：{{入职日期}}'),
    cell(105, 112, 89, 10, '薪资等级：{{薪资等级}}'),
    cell(16, 122, 178, 10, '现居住地址：{{现居住地址}}'),
    cell(16, 132, 89, 10, '紧急联系人：{{紧急联系人}}'),
    cell(105, 132, 89, 10, '紧急联系电话：{{紧急联系电话}}'),
    cell(16, 142, 89, 10, '状态：{{状态}}'),
    cell(105, 142, 89, 10, '制单人：{{制单人}}'),
    text(16, 160, 178, 6, '入职须知', { fontSize: 10, bold: true, color: A }),
    line(16, 167, 178, 1, A, 0.3),
    text(
      16,
      172,
      178,
      36,
      '1. 请于入职当日携带身份证、学历证书原件及复印件各一份；\n2. 公司将为员工办理社保及公积金，请配合提供相关材料；\n3. 试用期按劳动合同约定执行，试用期满经考核合格后转正；\n4. 员工须遵守公司各项规章制度及保密协议。',
      { fontSize: 8.5, lineHeight: 1.85, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2.5 },
    ),
    text(16, 216, 178, 5, '员工签字：                部门负责人：                人事经办：', { fontSize: 9 }),
    line(16, 228, 50, 1, '#6B7280', 0.2),
    line(78, 228, 50, 1, '#6B7280', 0.2),
    line(140, 228, 50, 1, '#6B7280', 0.2),
    makeElement('barcode', { x: 16, y: 244, w: 46, h: 14, data: '{{工号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    makeElement('qrcode', { x: 170, y: 240, w: 24, h: 24, data: '{{工号}}' }),
    text(66, 250, 100, 5, '大族激光科技产业集团股份有限公司 · 人力资源部', { fontSize: 7.5, color: '#6B7280' }),
    text(16, 278, 178, 5, '第 {{__index}} / {{__count}} 页', { fontSize: 7.5, color: '#9CA3AF', align: 'right' }),
  ]
  return {
    id: 'sc-onboarding',
    name: '员工入职登记表',
    desc: '新员工档案采集与入职须知确认',
    category: 'hr',
    dataset: 'hr',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildPayslip() {
  const A = '#5A3FC0'
  const colW = 37.2
  const label = (i, str) =>
    cell(12 + i * colW, 44, colW, 7, str, {
      fontSize: 8.5,
      bold: true,
      align: 'center',
      valign: 'middle',
      bg: '#EFEAFF',
      color: A,
      borderColor: '#B9AEE8',
      padding: 1.2,
    })
  const value = (i, str, extra = {}) =>
    cell(12 + i * colW, 51, colW, 11, str, {
      fontSize: 10,
      align: 'right',
      padding: 2,
      borderColor: '#B9AEE8',
      ...extra,
    })
  const dW = 46.5
  const dLabel = (i, str) =>
    cell(12 + i * dW, 65, dW, 7, str, {
      fontSize: 8.5,
      bold: true,
      align: 'center',
      valign: 'middle',
      bg: '#F5F2FF',
      color: '#4B5563',
      borderColor: '#CFC7EE',
      padding: 1.2,
    })
  const dValue = (i, str, extra = {}) =>
    cell(12 + i * dW, 72, dW, 12, str, {
      fontSize: 10.5,
      align: 'right',
      padding: 2,
      borderColor: '#CFC7EE',
      ...extra,
    })

  const elements = [
    text(12, 10, 186, 11, '大族激光科技产业集团股份有限公司 · 工资条', { fontSize: 14, bold: true, color: '#FFFFFF', align: 'center', valign: 'middle', bg: A, radius: 1, letterSpacing: 2 }),
    text(12, 25, 90, 5, '发放月份：{{发放月份}}', { fontSize: 8.5 }),
    text(108, 25, 90, 5, '工号：{{工号}}', { fontSize: 8.5, align: 'right' }),
    text(12, 32, 186, 8, '姓名：{{姓名}}          部门：{{部门}}          岗位：{{岗位}}', { fontSize: 9.5 }),
    label(0, '基本工资'),
    label(1, '岗位津贴'),
    label(2, '绩效奖金'),
    label(3, '加班费'),
    label(4, '应发合计'),
    value(0, '{{基本工资}}'),
    value(1, '{{岗位津贴}}'),
    value(2, '{{绩效奖金}}'),
    value(3, '{{加班费}}'),
    value(4, '{{应发合计}}', { bold: true, color: A, bg: '#F7F5FF' }),
    dLabel(0, '社保公积金'),
    dLabel(1, '个人所得税'),
    dLabel(2, '其他扣款'),
    dLabel(3, '实发工资'),
    dValue(0, '{{社保公积金}}'),
    dValue(1, '{{个人所得税}}'),
    dValue(2, '{{其他扣款}}'),
    dValue(3, '{{实发工资}}', { bold: true, fontSize: 12, color: A, bg: '#F7F5FF' }),
    text(12, 89, 186, 5, '备注：本工资条为电子工资单，请妥善保管；如有疑问请联系人力资源部核对。', { fontSize: 7.5, color: '#6B7280' }),
    makeElement('barcode', { x: 12, y: 100, w: 48, h: 14, data: '{{工号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    text(12, 118, 120, 5, '人力资源部：            日期：{{__today}}', { fontSize: 8.5 }),
    makeElement('image', { x: 12, y: 132, w: 20, h: 7.4, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(36, 133, 162, 5, '大族激光科技产业集团股份有限公司 · 薪酬保密 · 本工资条由「排版打印」生成', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
    makeElement('qrcode', { x: 174, y: 96, w: 24, h: 24, data: '{{工号}}' }),
  ]
  return {
    id: 'sc-payslip',
    name: '工资条',
    desc: '应发、扣款与实发明细，可批量裁切发放',
    category: 'hr',
    dataset: 'hr',
    singlePage: false,
    page: { width: 210, height: 148, bg: '#FFFFFF' },
    elements,
  }
}

/* ==================== 行政 ==================== */

function buildRequisition() {
  const A = '#B45309'
  const elements = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(50, 11, 120, 9, '大族激光科技产业集团股份有限公司', { fontSize: 12, bold: true, color: A }),
    text(50, 21, 120, 5, '行政部 · SUPPLIES REQUISITION', { fontSize: 7.5, color: '#6B7280', letterSpacing: 0.6 }),
    makeElement('qrcode', { x: 170, y: 11, w: 24, h: 24, data: '{{申领单号}}' }),
    text(16, 36, 178, 11, '物 品 申 领 单', { fontSize: 21, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 50, 96, 6, '申领单号：{{申领单号}}', { fontSize: 9.5 }),
    text(108, 50, 86, 6, '申领日期：{{申领日期}}', { fontSize: 9.5, align: 'right' }),
    line(16, 58.5, 178, 1, A, 0.4),
    cell(16, 63, 89, 11.5, '申领部门：{{申领部门}}'),
    cell(105, 63, 89, 11.5, '申领人：{{申领人}}'),
    cell(16, 74.5, 89, 11.5, '物品类别：{{物品类别}}'),
    cell(105, 74.5, 89, 11.5, '领用状态：{{领用状态}}'),
    cell(16, 86, 89, 11.5, '发放人：{{发放人}}'),
    cell(105, 86, 89, 11.5, '制单人：{{制单人}}'),
    table(
      16,
      102,
      178,
      96,
      [
        { field: '物品名称', label: '物品名称', width: 40 },
        { field: '规格', label: '规格', width: 38 },
        { field: '单位', label: '单位', width: 12 },
        { field: '数量', label: '数量', width: 16 },
        { field: '单价', label: '单价', width: 22 },
        { field: '金额', label: '金额', width: 28 },
      ],
      {
        minRows: 5,
        style: {
          fontSize: 9,
          headerBg: '#FDF3E7',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: false,
          align: 'left',
          padding: 1.4,
        },
      },
    ),
    text(16, 203, 178, 9, '合计金额：￥{{合计金额}}', { fontSize: 12, bold: true, align: 'right', color: A }),
    cell(16, 215, 178, 14, '申领事由：{{申领事由}}'),
    text(16, 232, 178, 16, '备注：{{备注}}', { fontSize: 8.5, borderWidth: 0.2, borderColor: '#9CA3AF', radius: 0.6, padding: 2, lineHeight: 1.7 }),
    text(16, 252, 52, 5, '申领人签字：', { fontSize: 9 }),
    text(78, 252, 52, 5, '部门负责人：', { fontSize: 9 }),
    text(140, 252, 54, 5, '行政审核：', { fontSize: 9 }),
    line(16, 262, 50, 1, '#6B7280', 0.2),
    line(78, 262, 50, 1, '#6B7280', 0.2),
    line(140, 262, 50, 1, '#6B7280', 0.2),
    makeElement('barcode', { x: 16, y: 272, w: 44, h: 13, data: '{{申领单号}}', style: { format: 'CODE128', showText: true, color: '#111827' } }),
    text(64, 278, 130, 5, '本单作为领用凭证 · 第 {{__index}} / {{__count}} 页', { fontSize: 7.5, color: '#6B7280', align: 'right' }),
  ]
  return {
    id: 'sc-requisition',
    name: '物品申领单',
    desc: '办公用品、设备领用与三级签批',
    category: 'admin',
    dataset: 'admin',
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildCertificate() {
  const A = '#B45309'
  const elements = [
    makeElement('text', { x: 12, y: 12, w: 273, h: 186, text: '', style: { ...T, borderWidth: 0.9, borderColor: A, radius: 2 } }),
    makeElement('text', { x: 17, y: 17, w: 263, h: 176, text: '', style: { ...T, borderWidth: 0.25, borderColor: '#D9A05B', radius: 1 } }),
    makeElement('image', { x: 28, y: 29, w: 32, h: 12, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(64, 27, 122, 7, '大族激光科技产业集团股份有限公司', { fontSize: 10.5, bold: true, color: A }),
    text(64, 35, 122, 5, "HAN'S LASER TECHNOLOGY INDUSTRY GROUP CO., LTD.", { fontSize: 5.6, color: '#9CA3AF', letterSpacing: 0.3 }),
    text(190, 27, 80, 5, '证书编号：{{证书编号}}', { fontSize: 8.5, align: 'right' }),
    text(30, 56, 237, 18, '培 训 结 业 证 书', { fontSize: 30, bold: true, align: 'center', letterSpacing: 8, color: A }),
    text(30, 77, 237, 6, 'CERTIFICATE OF COMPLETION', { fontSize: 9, align: 'center', letterSpacing: 2, color: '#9CA3AF' }),
    text(46, 96, 205, 32, '兹 证 明   {{学员姓名}}   同 志\n于 {{培训日期}} 参加「{{培训课程}}」培训，\n完成全部课程（{{培训学时}} 学时），考核成绩 {{考核成绩}}，\n成绩合格，特发此证。', { fontSize: 11.5, align: 'center', lineHeight: 2, color: '#1F2329' }),
    text(58, 152, 70, 6, '讲师签名：{{讲师}}', { fontSize: 9 }),
    text(128, 152, 98, 6, '发证机构：{{发证机构}}', { fontSize: 9, align: 'center' }),
    text(212, 152, 58, 6, '发证日期：{{发证日期}}', { fontSize: 9, align: 'right' }),
    makeElement('qrcode', { x: 30, y: 150, w: 22, h: 22, data: '{{证书编号}}' }),
    text(30, 173, 24, 4, '扫码验真', { fontSize: 6.5, color: '#9CA3AF', align: 'center' }),
    text(110, 178, 140, 5, '本证书由「排版打印」生成，可在发证机构核验', { fontSize: 7, color: '#9CA3AF', align: 'center' }),
  ]
  return {
    id: 'sc-certificate',
    name: '培训证书',
    desc: '结业证书横版，含证书编号与验真二维码',
    category: 'admin',
    dataset: 'admin',
    singlePage: false,
    page: { width: 297, height: 210, bg: '#FFFFFF' },
    elements,
  }
}

function buildAttendance() {
  const A = '#B45309'
  const elements = [
    makeElement('image', { x: 16, y: 6.5, w: 22, h: 8.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(42, 6.5, 140, 5, '大族激光科技产业集团股份有限公司', { fontSize: 8, bold: true, color: A }),
    text(16, 17, 265, 13, '员 工 考 勤 统 计 表', { fontSize: 21, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 32, 120, 6, '统计日期：{{__today}}', { fontSize: 9, color: '#6B7280' }),
    text(161, 32, 120, 6, '共 {{__count}} 条记录', { fontSize: 9, color: '#6B7280', align: 'right' }),
    line(16, 40, 265, 1, A, 0.4),
    table(
      16,
      46,
      265,
      128,
      [
        { field: '申领部门', label: '部门', width: 34 },
        { field: '申领人', label: '姓名', width: 24 },
        { field: '应出勤天数', label: '应出勤天数', width: 28 },
        { field: '实出勤天数', label: '实出勤天数', width: 28 },
        { field: '迟到次数', label: '迟到次数', width: 24 },
        { field: '请假天数', label: '请假天数', width: 24 },
        { field: '加班时长', label: '加班时长(h)', width: 26 },
        { field: '出勤率', label: '出勤率', width: 24 },
      ],
      {
        mode: 'records',
        field: '',
        minRows: 8,
        style: {
          fontSize: 9.5,
          headerBg: '#FDF3E7',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: true,
          align: 'left',
          padding: 1.8,
        },
      },
    ),
    text(16, 180, 265, 6, '制表人：{{制单人}}          部门负责人：            行政审核：            日期：{{__today}}', { fontSize: 9 }),
    text(16, 190, 265, 5, '本考勤表由「排版打印」生成 · 数据来自多维台账实时记录', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
  ]
  return {
    id: 'sc-attendance',
    name: '考勤统计表',
    desc: '出勤、迟到、请假与加班一页汇总',
    category: 'admin',
    dataset: 'admin',
    singlePage: true,
    page: { width: 297, height: 210, bg: '#FFFFFF' },
    elements,
  }
}


/* ==================== 通用表单 / 汇总表 / 标签构造器 ==================== */

function buildFormDoc(cfg) {
  const A = cfg.accent || '#123B7A'
  const elements = [
    makeElement('image', { x: 16, y: 12.5, w: 30, h: 11.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(50, 11, 118, 8, '大族激光科技产业集团股份有限公司', { fontSize: 11.5, bold: true, color: A }),
    text(50, 20, 118, 5, cfg.subtitle || '', { fontSize: 7, color: '#6B7280', letterSpacing: 0.4 }),
  ]
  if (cfg.qrField) {
    elements.push(makeElement('qrcode', { x: 170, y: 11, w: 24, h: 24, data: `{{${cfg.qrField}}}` }))
  }
  elements.push(text(16, 36, 178, 12, cfg.title, { fontSize: 20, bold: true, align: 'center', letterSpacing: 3, color: A }))
  let y = 51
  elements.push(text(16, y, 96, 6, `${cfg.noLabel || '编号'}：{{${cfg.noField}}}`, { fontSize: 9.5 }))
  if (cfg.dateField) {
    elements.push(text(108, y, 86, 6, `${cfg.dateLabel || '日期'}：{{${cfg.dateField}}}`, { fontSize: 9.5, align: 'right' }))
  }
  y += 8
  elements.push(line(16, y, 178, 1, A, 0.4))
  y += 4.5
  const info = cfg.info || []
  const cw = 87
  for (let i = 0; i < info.length; i += 2) {
    const a = info[i]
    const b = info[i + 1]
    if (a) elements.push(cell(16, y, b ? cw : 178, 11, `${a.label}：{{${a.field}}}`, { fontSize: a.fontSize || 9 }))
    if (b) elements.push(cell(16 + cw + 4, y, cw, 11, `${b.label}：{{${b.field}}}`, { fontSize: b.fontSize || 9 }))
    y += 11
  }
  y += 3
  if (cfg.columns && cfg.columns.length) {
    const tableH = Math.max(54, 206 - y)
    elements.push(
      table(16, y, 178, tableH, cfg.columns, {
        minRows: cfg.minRows || 5,
        style: {
          fontSize: 8.8,
          headerBg: cfg.headerBg || '#EAF1FF',
          headerColor: A,
          borderColor: '#9CA3AF',
          zebra: false,
          align: 'left',
          padding: 1.3,
        },
      }),
    )
    y += tableH + 3
    if (cfg.totalField) {
      elements.push(
        text(16, y, 178, 8, `${cfg.totalLabel || '合计金额'}：￥{{${cfg.totalField}}}`, {
          fontSize: 12,
          bold: true,
          align: 'right',
          color: A,
        }),
      )
      y += 11
    }
  } else {
    y = 62 + Math.ceil(info.length / 2) * 11 + 4
  }
  if (cfg.noteField) {
    elements.push(
      text(16, y, 178, cfg.noteH || 16, `${cfg.noteLabel || '备注'}：{{${cfg.noteField}}}`, {
        fontSize: 8.5,
        borderWidth: 0.2,
        borderColor: '#9CA3AF',
        radius: 0.6,
        padding: 2,
        lineHeight: 1.7,
      }),
    )
    y += (cfg.noteH || 16) + 3
  }
  if (cfg.extraText) {
    elements.push(
      text(16, y, 178, cfg.extraH || 28, cfg.extraText, {
        fontSize: 8.5,
        lineHeight: 1.8,
        borderWidth: 0.2,
        borderColor: '#9CA3AF',
        radius: 0.6,
        padding: 2.5,
      }),
    )
    y += (cfg.extraH || 28) + 3
  }
  const signY = Math.max(y + 6, 232)
  const signs = cfg.signs || ['制单人：{{制单人}}', '审核：', '负责人：']
  const sw = (178 - 8) / 3
  signs.forEach((str, i) => {
    const sx = 16 + i * (sw + 4)
    elements.push(text(sx, signY, sw, 5, str, { fontSize: 9 }))
    elements.push(line(sx, signY + 11, sw - 4, 1, '#6B7280', 0.2))
  })
  if (cfg.barcodeField) {
    elements.push(
      makeElement('barcode', {
        x: 16,
        y: 268,
        w: 44,
        h: 13,
        data: `{{${cfg.barcodeField}}}`,
        style: { format: 'CODE128', showText: true, color: '#111827' },
      }),
    )
  }
  elements.push(
    text(62, 274, 132, 5, cfg.footer || '本单据由「排版打印」生成 · 第 {{__index}} / {{__count}} 页', {
      fontSize: 7.5,
      color: '#9CA3AF',
      align: 'right',
    }),
  )
  return {
    id: cfg.id,
    name: cfg.name,
    desc: cfg.desc,
    category: cfg.category,
    dataset: cfg.dataset,
    singlePage: false,
    page: { width: 210, height: 297, bg: '#FFFFFF' },
    elements,
  }
}

function buildSummaryDoc(cfg) {
  const A = cfg.accent || '#123B7A'
  const elements = [
    makeElement('image', { x: 16, y: 10, w: 26, h: 9.7, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(46, 10, 150, 7, '大族激光科技产业集团股份有限公司', { fontSize: 10.5, bold: true, color: A }),
    text(46, 18, 150, 5, cfg.subtitle || '', { fontSize: 6.8, color: '#6B7280', letterSpacing: 0.3 }),
    text(16, 31, 265, 12, cfg.title, { fontSize: 20, bold: true, align: 'center', letterSpacing: 4, color: A }),
    text(16, 45, 120, 6, '统计日期：{{__today}}', { fontSize: 9, color: '#6B7280' }),
    text(161, 45, 120, 6, '共 {{__count}} 条记录', { fontSize: 9, color: '#6B7280', align: 'right' }),
    line(16, 53, 265, 1, A, 0.4),
    table(16, 59, 265, 122, cfg.columns, {
      mode: 'records',
      field: '',
      minRows: cfg.minRows || 8,
      style: {
        fontSize: 9.2,
        headerBg: cfg.headerBg || '#EAF1FF',
        headerColor: A,
        borderColor: '#9CA3AF',
        zebra: true,
        align: 'left',
        padding: 1.5,
      },
    }),
    text(16, 188, 265, 6, cfg.signLine || '制表人：{{制单人}}          审核：                日期：{{__today}}', { fontSize: 9 }),
    text(16, 198, 265, 5, '本表由「排版打印」生成 · 数据来自多维台账实时记录', { fontSize: 7.5, color: '#9CA3AF', align: 'center' }),
  ]
  return {
    id: cfg.id,
    name: cfg.name,
    desc: cfg.desc,
    category: cfg.category,
    dataset: cfg.dataset,
    singlePage: true,
    page: { width: 297, height: 210, bg: '#FFFFFF' },
    elements,
  }
}

function buildLabelDoc(cfg) {
  const A = cfg.accent || '#123B7A'
  const elements = [
    makeElement('image', { x: 5, y: 5, w: 22, h: 8.2, src: HANS_LASER_LOGO, fit: 'contain' }),
    text(29, 5, 66, 5, cfg.brandText || '大族激光', { fontSize: 9, bold: true, color: A }),
    text(5, 17, 90, 9, '{{品名}}', { fontSize: 16, bold: true, color: '#1F2329' }),
    text(5, 28, 90, 5, '规格：{{规格}}', { fontSize: 8.5 }),
    text(5, 35, 90, 5, '物料编码：{{物料编码}}', { fontSize: 8.5 }),
    text(5, 42, 90, 5, '仓库：{{仓库}}    数量：{{账面数量}}', { fontSize: 8 }),
    text(5, 50, 64, 5, '盘点人：{{盘点人}}    状态：{{状态}}', { fontSize: 7.2, color: '#6B7280' }),
    makeElement('qrcode', { x: 73, y: 41, w: 21, h: 21, data: '{{物料编码}}' }),
    text(5, 59, 90, 4, cfg.labelNote || '本标签由「排版打印」生成', { fontSize: 6, color: '#9CA3AF' }),
  ]
  return {
    id: cfg.id,
    name: cfg.name,
    desc: cfg.desc,
    category: cfg.category,
    dataset: cfg.dataset,
    singlePage: false,
    page: { width: 100, height: 66, bg: '#FFFFFF' },
    elements,
  }
}

const ITEM_COLUMNS = [
  { field: '品名', label: '品名', width: 42 },
  { field: '规格', label: '规格型号', width: 36 },
  { field: '单位', label: '单位', width: 12 },
  { field: '数量', label: '数量', width: 16 },
  { field: '单价', label: '单价', width: 24 },
  { field: '金额', label: '金额', width: 30 },
]

const SUPPLY_COLUMNS = [
  { field: '物品名称', label: '物品名称', width: 40 },
  { field: '规格', label: '规格', width: 38 },
  { field: '单位', label: '单位', width: 12 },
  { field: '数量', label: '数量', width: 16 },
  { field: '单价', label: '单价', width: 22 },
  { field: '金额', label: '金额', width: 28 },
]

const EXPENSE_COLUMNS = [
  { field: '费用项目', label: '费用项目', width: 34 },
  { field: '发生日期', label: '发生日期', width: 24 },
  { field: '金额', label: '金额', width: 24 },
  { field: '说明', label: '说明', width: 44 },
  { field: '发票号', label: '发票号', width: 28 },
]

/* ==================== 销售 ==================== */

const SALES_ACCENT = '#1D4ED8'

const salesDocs = [
  buildFormDoc({
    id: 'sc-sales-order',
    name: '销售订单',
    desc: '客户下单、交期约定与金额确认',
    category: 'sales',
    dataset: 'inventory',
    accent: SALES_ACCENT,
    subtitle: '销售部 · SALES ORDER',
    title: '销 售 订 单',
    noField: '报价单号',
    dateField: '报价日期',
    dateLabel: '下单日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '交货日期', field: '交货日期' },
      { label: '交货地址', field: '交货地址', fontSize: 8.5 },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    qrField: '报价单号',
    barcodeField: '报价单号',
    signs: ['制单人：{{制单人}}', '审核：', '客户确认：'],
  }),
  buildFormDoc({
    id: 'sc-delivery-note',
    name: '销售送货单',
    desc: '随货同行，客户签收与金额明细',
    category: 'sales',
    dataset: 'inventory',
    accent: SALES_ACCENT,
    subtitle: '销售部 · DELIVERY NOTE',
    title: '送 货 单',
    noField: '单据编号',
    dateField: '入库日期',
    dateLabel: '送货日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '交货地址', field: '交货地址', fontSize: 8.5 },
      { label: '仓库', field: '仓库' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    qrField: '单据编号',
    barcodeField: '单据编号',
    signs: ['送货人：{{制单人}}', '收货人签字：', '日期：{{__today}}'],
  }),
  buildFormDoc({
    id: 'sc-sales-out',
    name: '销售出库单',
    desc: '销售发货出库，仓库与客户双方确认',
    category: 'sales',
    dataset: 'inventory',
    accent: SALES_ACCENT,
    subtitle: '销售部 · SALES OUTBOUND',
    title: '销 售 出 库 单',
    noField: '出库单号',
    dateField: '出库日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '仓库', field: '仓库' },
      { label: '领用部门', field: '领用部门' },
      { label: '领用人', field: '领用人' },
      { label: '用途', field: '用途', fontSize: 8.5 },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    barcodeField: '出库单号',
    signs: ['制单人：{{制单人}}', '仓库复核：', '客户签收：'],
  }),
  buildSummaryDoc({
    id: 'sc-sales-statement',
    name: '销售对账单',
    desc: '客户报价与订单金额一页对账',
    category: 'sales',
    dataset: 'inventory',
    accent: SALES_ACCENT,
    subtitle: '销售部 · STATEMENT',
    title: '销 售 对 账 单',
    columns: [
      { field: '报价单号', label: '单号', width: 32 },
      { field: '客户名称', label: '客户名称', width: 52 },
      { field: '报价日期', label: '报价日期', width: 26 },
      { field: '有效期至', label: '有效期至', width: 26 },
      { field: '合计金额', label: '金额', width: 26 },
      { field: '状态', label: '状态', width: 22 },
      { field: '制单人', label: '制单人', width: 22 },
    ],
    signLine: '制表人：{{制单人}}          销售负责人：            客户确认：            日期：{{__today}}',
  }),
  buildFormDoc({
    id: 'sc-sales-contract',
    name: '销售合同审批单',
    desc: '合同金额、交期与法务审批留档',
    category: 'sales',
    dataset: 'inventory',
    accent: SALES_ACCENT,
    subtitle: '销售部 · CONTRACT APPROVAL',
    title: '销售合同审批单',
    noField: '报价单号',
    dateField: '报价日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '有效期至', field: '有效期至' },
      { label: '交货日期', field: '交货日期' },
      { label: '交货地址', field: '交货地址', fontSize: 8.5 },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['销售代表：{{制单人}}', '法务审核：', '总经理审批：'],
  }),
]

/* ==================== 采购 ==================== */

const PURCHASE_ACCENT = '#0E7490'

const purchaseDocs = [
  buildFormDoc({
    id: 'sc-purchase-request',
    name: '采购申请单',
    desc: '采购需求提报与部门审批',
    category: 'purchase',
    dataset: 'inventory',
    accent: PURCHASE_ACCENT,
    subtitle: '采购部 · PURCHASE REQUISITION',
    title: '采 购 申 请 单',
    noField: '采购单号',
    dateField: '下单日期',
    info: [
      { label: '供应商', field: '供应商' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '交货日期', field: '交货日期' },
      { label: '交货地址', field: '交货地址', fontSize: 8.5 },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    barcodeField: '采购单号',
    signs: ['申请人：{{制单人}}', '部门负责人：', '总经理审批：'],
  }),
  buildFormDoc({
    id: 'sc-purchase-in',
    name: '采购入库单',
    desc: '采购到货验收与入库明细',
    category: 'purchase',
    dataset: 'inventory',
    accent: PURCHASE_ACCENT,
    subtitle: '采购部 · PURCHASE RECEIPT',
    title: '采 购 入 库 单',
    noField: '采购单号',
    dateField: '入库日期',
    info: [
      { label: '供应商', field: '供应商' },
      { label: '仓库', field: '仓库' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    qrField: '采购单号',
    barcodeField: '采购单号',
    signs: ['仓管员：', '质检员：', '制单人：{{制单人}}'],
  }),
  buildFormDoc({
    id: 'sc-purchase-requisition',
    name: '请购单',
    desc: '物料请购、交期与到货地址',
    category: 'purchase',
    dataset: 'inventory',
    accent: PURCHASE_ACCENT,
    subtitle: '采购部 · PURCHASE REQUEST',
    title: '请 购 单',
    noField: '采购单号',
    dateField: '下单日期',
    info: [
      { label: '供应商', field: '供应商' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '交货日期', field: '交货日期' },
      { label: '交货地址', field: '交货地址', fontSize: 8.5 },
      { label: '仓库', field: '仓库' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['请购人：{{制单人}}', '部门负责人：', '采购审核：'],
  }),
  buildFormDoc({
    id: 'sc-purchase-inquiry',
    name: '采购询价单',
    desc: '多家供应商比价与报价有效期',
    category: 'purchase',
    dataset: 'inventory',
    accent: PURCHASE_ACCENT,
    subtitle: '采购部 · INQUIRY SHEET',
    title: '采 购 询 价 单',
    noField: '采购单号',
    dateField: '下单日期',
    info: [
      { label: '供应商', field: '供应商' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '交货日期', field: '交货日期' },
      { label: '有效期至', field: '有效期至' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['询价人：{{制单人}}', '供应商报价：', '审核：'],
  }),
  buildSummaryDoc({
    id: 'sc-purchase-statement',
    name: '采购对账单',
    desc: '供应商采购订单一页汇总对账',
    category: 'purchase',
    dataset: 'inventory',
    accent: PURCHASE_ACCENT,
    subtitle: '采购部 · STATEMENT',
    title: '采 购 对 账 单',
    columns: [
      { field: '采购单号', label: '采购单号', width: 34 },
      { field: '供应商', label: '供应商', width: 50 },
      { field: '下单日期', label: '下单日期', width: 26 },
      { field: '交货日期', label: '交货日期', width: 26 },
      { field: '合计金额', label: '合计金额', width: 26 },
      { field: '状态', label: '状态', width: 22 },
      { field: '制单人', label: '制单人', width: 22 },
    ],
  }),
]

/* ==================== 仓储 ==================== */

const WAREHOUSE_ACCENT = '#0F766E'

const warehouseDocs = [
  buildFormDoc({
    id: 'sc-material-requisition',
    name: '领料单',
    desc: '车间领料、用途与发料确认',
    category: 'warehouse',
    dataset: 'inventory',
    accent: WAREHOUSE_ACCENT,
    subtitle: '仓储部 · MATERIAL REQUISITION',
    title: '领 料 单',
    noField: '出库单号',
    dateField: '出库日期',
    info: [
      { label: '领用部门', field: '领用部门' },
      { label: '领用人', field: '领用人' },
      { label: '仓库', field: '仓库' },
      { label: '用途', field: '用途', fontSize: 8.5 },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    barcodeField: '出库单号',
    signs: ['领料人：{{领用人}}', '发料人：', '制单人：{{制单人}}'],
  }),
  buildFormDoc({
    id: 'sc-material-return',
    name: '退料单',
    desc: '余料退库与仓库验收',
    category: 'warehouse',
    dataset: 'inventory',
    accent: WAREHOUSE_ACCENT,
    subtitle: '仓储部 · MATERIAL RETURN',
    title: '退 料 单',
    noField: '出库单号',
    dateField: '出库日期',
    info: [
      { label: '领用部门', field: '领用部门' },
      { label: '领用人', field: '领用人' },
      { label: '仓库', field: '仓库' },
      { label: '用途', field: '用途', fontSize: 8.5 },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['退料人：{{领用人}}', '仓管员：', '制单人：{{制单人}}'],
  }),
  buildFormDoc({
    id: 'sc-stock-transfer',
    name: '库存调拨单',
    desc: '跨仓库调拨与双方交接',
    category: 'warehouse',
    dataset: 'inventory',
    accent: WAREHOUSE_ACCENT,
    subtitle: '仓储部 · STOCK TRANSFER',
    title: '库 存 调 拨 单',
    noField: '出库单号',
    dateField: '出库日期',
    info: [
      { label: '仓库', field: '仓库' },
      { label: '领用部门', field: '领用部门' },
      { label: '领用人', field: '领用人' },
      { label: '用途', field: '用途', fontSize: 8.5 },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['调出仓：', '调入仓：', '制单人：{{制单人}}'],
  }),
  buildLabelDoc({
    id: 'sc-material-card',
    name: '物料卡',
    desc: '货架物料标识卡，含编码与二维码',
    category: 'warehouse',
    dataset: 'inventory',
    accent: WAREHOUSE_ACCENT,
    labelNote: '大族激光 · 物料卡',
  }),
  buildLabelDoc({
    id: 'sc-product-cert',
    name: '产品合格证',
    desc: '产品合格标签，含规格与状态',
    category: 'warehouse',
    dataset: 'inventory',
    accent: WAREHOUSE_ACCENT,
    labelNote: '大族激光 · 产品合格证',
  }),
  buildSummaryDoc({
    id: 'sc-stock-summary',
    name: '出入库汇总表',
    desc: '入库记录与金额一页汇总',
    category: 'warehouse',
    dataset: 'inventory',
    accent: WAREHOUSE_ACCENT,
    subtitle: '仓储部 · IN/OUT SUMMARY',
    title: '出 入 库 汇 总 表',
    columns: [
      { field: '单据编号', label: '单据编号', width: 34 },
      { field: '入库日期', label: '入库日期', width: 26 },
      { field: '供应商', label: '供应商', width: 44 },
      { field: '仓库', label: '仓库', width: 28 },
      { field: '合计金额', label: '合计金额', width: 26 },
      { field: '状态', label: '状态', width: 22 },
      { field: '制单人', label: '制单人', width: 22 },
    ],
  }),
]

/* ==================== 财务（扩展） ==================== */

const FIN_ACCENT = '#0F6B5C'

const financeDocs = [
  buildFormDoc({
    id: 'sc-travel-expense',
    name: '差旅费报销单',
    desc: '出差交通、住宿与补贴逐项报销',
    category: 'finance',
    dataset: 'finance',
    accent: FIN_ACCENT,
    subtitle: '财务部 · TRAVEL EXPENSE',
    title: '差旅费报销单',
    noField: '报销单号',
    dateField: '报销日期',
    info: [
      { label: '报销人', field: '报销人' },
      { label: '部门', field: '部门' },
      { label: '费用类型', field: '费用类型' },
      { label: '审批状态', field: '审批状态' },
      { label: '收款账户', field: '收款账户', fontSize: 8.5 },
      { label: '制单人', field: '制单人' },
    ],
    columns: EXPENSE_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['报销人：{{报销人}}', '部门负责人：', '财务审核：'],
  }),
  buildFormDoc({
    id: 'sc-loan-note',
    name: '借款单',
    desc: '员工借款申请与还款约定',
    category: 'finance',
    dataset: 'finance',
    accent: FIN_ACCENT,
    subtitle: '财务部 · LOAN NOTE',
    title: '借 款 单',
    noField: '付款单号',
    dateField: '申请日期',
    info: [
      { label: '申请人', field: '申请人' },
      { label: '申请部门', field: '申请部门' },
      { label: '收款账户', field: '收款账户', fontSize: 8.5 },
      { label: '付款方式', field: '付款方式' },
      { label: '审批状态', field: '审批状态' },
      { label: '制单人', field: '制单人' },
    ],
    totalField: '合计金额',
    noteField: '备注',
    signs: ['借款人：{{申请人}}', '部门负责人：', '财务审批：'],
  }),
  buildFormDoc({
    id: 'sc-receipt',
    name: '收款收据',
    desc: '对外收款凭证，含金额与账户信息',
    category: 'finance',
    dataset: 'finance',
    accent: FIN_ACCENT,
    subtitle: '财务部 · RECEIPT',
    title: '收 款 收 据',
    noField: '付款单号',
    dateField: '申请日期',
    info: [
      { label: '收款单位', field: '收款单位' },
      { label: '申请人', field: '申请人' },
      { label: '申请部门', field: '申请部门' },
      { label: '付款方式', field: '付款方式' },
      { label: '开户银行', field: '开户银行', fontSize: 8.5 },
      { label: '银行账号', field: '银行账号', fontSize: 8.5 },
    ],
    totalField: '付款金额',
    totalLabel: '收款金额',
    noteField: '备注',
    signs: ['收款人：', '交款人：', '财务盖章：'],
  }),
  buildFormDoc({
    id: 'sc-payment-voucher',
    name: '付款凭证',
    desc: '付款账户、用途与金额凭证',
    category: 'finance',
    dataset: 'finance',
    accent: FIN_ACCENT,
    subtitle: '财务部 · PAYMENT VOUCHER',
    title: '付 款 凭 证',
    noField: '付款单号',
    dateField: '申请日期',
    info: [
      { label: '收款单位', field: '收款单位' },
      { label: '开户银行', field: '开户银行', fontSize: 8.5 },
      { label: '银行账号', field: '银行账号', fontSize: 8.5 },
      { label: '付款方式', field: '付款方式' },
      { label: '合同编号', field: '合同编号' },
      { label: '制单人', field: '制单人' },
    ],
    totalField: '付款金额',
    totalLabel: '付款金额',
    noteField: '付款用途',
    noteLabel: '付款用途',
    signs: ['制单：{{制单人}}', '审核：', '出纳：'],
  }),
  buildSummaryDoc({
    id: 'sc-payable-statement',
    name: '应付对账单',
    desc: '付款申请记录一页汇总对账',
    category: 'finance',
    dataset: 'finance',
    accent: FIN_ACCENT,
    subtitle: '财务部 · PAYABLE STATEMENT',
    title: '应 付 对 账 单',
    columns: [
      { field: '付款单号', label: '付款单号', width: 34 },
      { field: '收款单位', label: '收款单位', width: 52 },
      { field: '申请日期', label: '申请日期', width: 26 },
      { field: '付款金额', label: '付款金额', width: 26 },
      { field: '付款方式', label: '付款方式', width: 26 },
      { field: '审批状态', label: '审批状态', width: 22 },
      { field: '制单人', label: '制单人', width: 22 },
    ],
  }),
  buildSummaryDoc({
    id: 'sc-expense-detail',
    name: '费用明细表',
    desc: '报销费用类型与金额一页明细',
    category: 'finance',
    dataset: 'finance',
    accent: FIN_ACCENT,
    subtitle: '财务部 · EXPENSE DETAIL',
    title: '费 用 明 细 表',
    columns: [
      { field: '报销单号', label: '报销单号', width: 34 },
      { field: '报销日期', label: '报销日期', width: 26 },
      { field: '报销人', label: '报销人', width: 22 },
      { field: '部门', label: '部门', width: 32 },
      { field: '费用类型', label: '费用类型', width: 28 },
      { field: '合计金额', label: '合计金额', width: 26 },
      { field: '审批状态', label: '审批状态', width: 22 },
    ],
  }),
]

/* ==================== 人事（扩展） ==================== */

const HR_ACCENT = '#5A3FC0'

const hrDocs = [
  buildSummaryDoc({
    id: 'sc-roster',
    name: '员工花名册',
    desc: '员工基础信息与在职状态汇总',
    category: 'hr',
    dataset: 'hr',
    accent: HR_ACCENT,
    subtitle: '人力资源部 · EMPLOYEE ROSTER',
    title: '员 工 花 名 册',
    columns: [
      { field: '工号', label: '工号', width: 28 },
      { field: '姓名', label: '姓名', width: 24 },
      { field: '性别', label: '性别', width: 18 },
      { field: '部门', label: '部门', width: 36 },
      { field: '岗位', label: '岗位', width: 34 },
      { field: '入职日期', label: '入职日期', width: 28 },
      { field: '手机号码', label: '手机号码', width: 36 },
      { field: '状态', label: '状态', width: 20 },
    ],
  }),
  buildFormDoc({
    id: 'sc-resign-cert',
    name: '离职证明',
    desc: '员工离职证明，含入职信息与盖章',
    category: 'hr',
    dataset: 'hr',
    accent: HR_ACCENT,
    subtitle: '人力资源部 · RESIGNATION CERTIFICATE',
    title: '离 职 证 明',
    noField: '工号',
    dateField: '入职日期',
    dateLabel: '入职日期',
    info: [
      { label: '姓名', field: '姓名' },
      { label: '性别', field: '性别' },
      { label: '部门', field: '部门' },
      { label: '岗位', field: '岗位' },
      { label: '入职日期', field: '入职日期' },
      { label: '学历', field: '学历' },
      { label: '手机号码', field: '手机号码' },
      { label: '状态', field: '状态' },
    ],
    extraText:
      '兹证明 {{姓名}} 同志（工号：{{工号}}）于 {{入职日期}} 入职我司，在 {{部门}} 担任 {{岗位}} 岗位。现因个人原因申请离职，双方劳动关系已按公司规定办理完毕。\n\n特此证明。',
    extraH: 34,
    noteField: '备注',
    noteLabel: '离职说明',
    signs: ['员工签字：', '部门负责人：', '人事盖章：'],
  }),
  buildFormDoc({
    id: 'sc-interview-eval',
    name: '面试评价表',
    desc: '候选人背景、期望薪资与面试评价',
    category: 'hr',
    dataset: 'hr',
    accent: HR_ACCENT,
    subtitle: '人力资源部 · INTERVIEW EVALUATION',
    title: '面 试 评 价 表',
    noField: '工号',
    dateField: '入职日期',
    dateLabel: '面试日期',
    info: [
      { label: '姓名', field: '姓名' },
      { label: '应聘岗位', field: '应聘岗位' },
      { label: '学历', field: '学历' },
      { label: '毕业院校', field: '毕业院校', fontSize: 8.5 },
      { label: '专业', field: '专业' },
      { label: '工作年限', field: '工作年限' },
      { label: '期望薪资', field: '期望薪资' },
      { label: '手机号码', field: '手机号码' },
    ],
    noteField: '备注',
    noteLabel: '面试评价',
    noteH: 40,
    signs: ['面试官：', '部门负责人：', 'HR 复核：'],
  }),
  buildFormDoc({
    id: 'sc-regularization',
    name: '转正申请表',
    desc: '试用期转正申请与部门审批',
    category: 'hr',
    dataset: 'hr',
    accent: HR_ACCENT,
    subtitle: '人力资源部 · REGULARIZATION',
    title: '转 正 申 请 表',
    noField: '工号',
    dateField: '入职日期',
    info: [
      { label: '姓名', field: '姓名' },
      { label: '部门', field: '部门' },
      { label: '岗位', field: '岗位' },
      { label: '入职日期', field: '入职日期' },
      { label: '薪资等级', field: '薪资等级' },
      { label: '状态', field: '状态' },
      { label: '手机号码', field: '手机号码' },
      { label: '邮箱', field: '邮箱', fontSize: 8.5 },
    ],
    noteField: '备注',
    noteLabel: '试用期工作总结',
    noteH: 40,
    signs: ['员工签字：{{姓名}}', '部门负责人：', '人事审批：'],
  }),
  buildFormDoc({
    id: 'sc-overtime',
    name: '加班申请单',
    desc: '加班事由、时段与审批记录',
    category: 'hr',
    dataset: 'hr',
    accent: HR_ACCENT,
    subtitle: '人力资源部 · OVERTIME REQUEST',
    title: '加 班 申 请 单',
    noField: '工号',
    dateField: '入职日期',
    dateLabel: '申请日期',
    info: [
      { label: '姓名', field: '姓名' },
      { label: '部门', field: '部门' },
      { label: '岗位', field: '岗位' },
      { label: '手机号码', field: '手机号码' },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    noteField: '备注',
    noteLabel: '加班事由',
    noteH: 46,
    signs: ['申请人：{{姓名}}', '部门负责人：', '人事审核：'],
  }),
  buildFormDoc({
    id: 'sc-salary-confirm',
    name: '薪资确认单',
    desc: '月度工资构成与实发金额确认',
    category: 'hr',
    dataset: 'hr',
    accent: HR_ACCENT,
    subtitle: '人力资源部 · SALARY CONFIRMATION',
    title: '薪 资 确 认 单',
    noField: '工号',
    dateField: '发放月份',
    dateLabel: '发放月份',
    info: [
      { label: '姓名', field: '姓名' },
      { label: '部门', field: '部门' },
      { label: '岗位', field: '岗位' },
      { label: '基本工资', field: '基本工资' },
      { label: '岗位津贴', field: '岗位津贴' },
      { label: '绩效奖金', field: '绩效奖金' },
      { label: '应发合计', field: '应发合计' },
      { label: '实发工资', field: '实发工资' },
    ],
    totalField: '实发工资',
    totalLabel: '实发工资',
    noteField: '备注',
    noteLabel: '确认说明',
    noteH: 26,
    signs: ['员工签字：{{姓名}}', '制单人：{{制单人}}', '日期：{{__today}}'],
  }),
]

/* ==================== 行政（扩展） ==================== */

const ADMIN_ACCENT = '#B45309'

const adminDocs = [
  buildFormDoc({
    id: 'sc-leave-note',
    name: '请假条',
    desc: '员工请假事由与审批',
    category: 'admin',
    dataset: 'admin',
    accent: ADMIN_ACCENT,
    subtitle: '行政部 · LEAVE APPLICATION',
    title: '请 假 条',
    noField: '申领单号',
    dateField: '申领日期',
    info: [
      { label: '申请人', field: '申领人' },
      { label: '部门', field: '申领部门' },
      { label: '领用状态', field: '领用状态' },
      { label: '发放人', field: '发放人' },
      { label: '制单人', field: '制单人' },
    ],
    noteField: '申领事由',
    noteLabel: '请假事由',
    noteH: 50,
    signs: ['申请人：{{申领人}}', '部门负责人：', '人事审批：'],
  }),
  buildSummaryDoc({
    id: 'sc-training-sign',
    name: '培训签到表',
    desc: '培训学员签到与考核成绩汇总',
    category: 'admin',
    dataset: 'admin',
    accent: ADMIN_ACCENT,
    subtitle: '行政部 · TRAINING SIGN-IN',
    title: '培 训 签 到 表',
    columns: [
      { field: '学员姓名', label: '学员姓名', width: 30 },
      { field: '培训课程', label: '培训课程', width: 52 },
      { field: '培训日期', label: '培训日期', width: 28 },
      { field: '培训学时', label: '学时', width: 18 },
      { field: '考核成绩', label: '考核成绩', width: 24 },
      { field: '讲师', label: '讲师', width: 24 },
      { field: '发证机构', label: '发证机构', width: 48 },
    ],
  }),
  buildFormDoc({
    id: 'sc-meeting-minutes',
    name: '会议纪要',
    desc: '会议议题、内容与待办事项记录',
    category: 'admin',
    dataset: 'admin',
    accent: ADMIN_ACCENT,
    subtitle: '行政部 · MEETING MINUTES',
    title: '会 议 纪 要',
    noField: '申领单号',
    dateField: '申领日期',
    dateLabel: '会议日期',
    info: [
      { label: '会议主题', field: '申领事由', fontSize: 8.5 },
      { label: '主持人', field: '发放人' },
      { label: '参会部门', field: '申领部门' },
      { label: '记录人', field: '申领人' },
      { label: '状态', field: '领用状态' },
      { label: '制单人', field: '制单人' },
    ],
    noteField: '备注',
    noteLabel: '会议内容',
    noteH: 36,
    extraText: '待办事项：\n1. \n2. \n3. ',
    extraH: 32,
    signs: ['记录人：{{申领人}}', '主持人：', '审核：'],
  }),
  buildFormDoc({
    id: 'sc-office-purchase',
    name: '办公用品采购申请单',
    desc: '办公用品采购明细与审批',
    category: 'admin',
    dataset: 'admin',
    accent: ADMIN_ACCENT,
    subtitle: '行政部 · OFFICE PURCHASE',
    title: '办公用品采购申请单',
    noField: '申领单号',
    dateField: '申领日期',
    info: [
      { label: '申领部门', field: '申领部门' },
      { label: '申领人', field: '申领人' },
      { label: '物品类别', field: '物品类别' },
      { label: '领用状态', field: '领用状态' },
      { label: '发放人', field: '发放人' },
      { label: '制单人', field: '制单人' },
    ],
    columns: SUPPLY_COLUMNS,
    totalField: '合计金额',
    noteField: '申领事由',
    noteLabel: '申领事由',
    signs: ['申请人：{{申领人}}', '部门负责人：', '行政审核：'],
  }),
  buildFormDoc({
    id: 'sc-training-notice',
    name: '培训通知',
    desc: '培训课程安排与参训通知',
    category: 'admin',
    dataset: 'admin',
    accent: ADMIN_ACCENT,
    subtitle: '行政部 · TRAINING NOTICE',
    title: '培 训 通 知',
    noField: '申领单号',
    dateField: '申领日期',
    dateLabel: '发布日期',
    info: [
      { label: '培训课程', field: '培训课程' },
      { label: '培训日期', field: '培训日期' },
      { label: '培训学时', field: '培训学时' },
      { label: '讲师', field: '讲师' },
      { label: '发证机构', field: '发证机构' },
      { label: '制单人', field: '制单人' },
    ],
    noteField: '备注',
    noteLabel: '培训说明',
    noteH: 40,
    signs: ['发布部门：行政部', '讲师：{{讲师}}', '日期：{{__today}}'],
  }),
  buildSummaryDoc({
    id: 'sc-supplies-register',
    name: '物品发放登记表',
    desc: '办公物品发放记录一页汇总',
    category: 'admin',
    dataset: 'admin',
    accent: ADMIN_ACCENT,
    subtitle: '行政部 · SUPPLIES REGISTER',
    title: '物 品 发 放 登 记 表',
    columns: [
      { field: '申领单号', label: '申领单号', width: 34 },
      { field: '申领日期', label: '申领日期', width: 26 },
      { field: '申领部门', label: '申领部门', width: 34 },
      { field: '申领人', label: '申领人', width: 24 },
      { field: '物品类别', label: '物品类别', width: 28 },
      { field: '领用状态', label: '领用状态', width: 24 },
      { field: '发放人', label: '发放人', width: 22 },
    ],
  }),
]

/* ==================== 行业 ==================== */

const IND_ACCENT = '#7C3AED'

const industryDocs = [
  buildFormDoc({
    id: 'sc-property-notice',
    name: '物业费缴费通知单',
    desc: '物业费用明细、缴费期限与金额',
    category: 'industry',
    dataset: 'inventory',
    accent: IND_ACCENT,
    subtitle: '物业服务中心 · PAYMENT NOTICE',
    title: '物业费缴费通知单',
    noField: '报价单号',
    dateField: '报价日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '有效期至', field: '有效期至' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    signs: ['收费单位：', '复核：', '日期：{{__today}}'],
  }),
  buildFormDoc({
    id: 'sc-property-reminder',
    name: '物业费催缴通知单',
    desc: '逾期费用催缴与缴费提醒',
    category: 'industry',
    dataset: 'inventory',
    accent: IND_ACCENT,
    subtitle: '物业服务中心 · REMINDER',
    title: '物业费催缴通知单',
    noField: '报价单号',
    dateField: '报价日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '有效期至', field: '有效期至' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    noteLabel: '催缴说明',
    signs: ['催缴人：', '复核：', '日期：{{__today}}'],
  }),
  buildFormDoc({
    id: 'sc-equipment-check',
    name: '设备巡检表',
    desc: '设备日常巡检项目与异常记录',
    category: 'industry',
    dataset: 'inventory',
    accent: IND_ACCENT,
    subtitle: '设备部 · INSPECTION SHEET',
    title: '设 备 巡 检 表',
    noField: '单据编号',
    dateField: '入库日期',
    info: [
      { label: '设备名称', field: '品名' },
      { label: '规格型号', field: '规格' },
      { label: '所在仓库', field: '仓库' },
      { label: '设备状态', field: '状态' },
      { label: '巡检人', field: '盘点人' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    noteField: '备注',
    noteLabel: '巡检记录',
    signs: ['巡检人：', '设备负责人：', '日期：{{__today}}'],
  }),
  buildFormDoc({
    id: 'sc-repair-order',
    name: '维修工单',
    desc: '设备报修、维修费用与验收',
    category: 'industry',
    dataset: 'inventory',
    accent: IND_ACCENT,
    subtitle: '设备部 · REPAIR ORDER',
    title: '维 修 工 单',
    noField: '单据编号',
    dateField: '入库日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '仓库', field: '仓库' },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    noteLabel: '故障描述',
    signs: ['报修人：', '维修人：', '验收人：'],
  }),
  buildFormDoc({
    id: 'sc-restaurant-menu',
    name: '餐饮点菜单',
    desc: '餐桌点单、数量金额与客户签字',
    category: 'industry',
    dataset: 'inventory',
    accent: IND_ACCENT,
    subtitle: '餐饮部 · ORDER SHEET',
    title: '餐 饮 点 菜 单',
    noField: '单据编号',
    dateField: '入库日期',
    info: [
      { label: '客户名称', field: '客户名称' },
      { label: '联系人', field: '联系人' },
      { label: '联系电话', field: '联系电话' },
      { label: '桌号', field: '仓库' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    totalField: '合计金额',
    noteField: '备注',
    noteLabel: '忌口备注',
    signs: ['服务员：', '收银员：', '客户签字：'],
  }),
  buildFormDoc({
    id: 'sc-dispatch-order',
    name: '派工单',
    desc: '任务派发、执行与验收确认',
    category: 'industry',
    dataset: 'inventory',
    accent: IND_ACCENT,
    subtitle: '调度中心 · DISPATCH ORDER',
    title: '派 工 单',
    noField: '出库单号',
    dateField: '出库日期',
    info: [
      { label: '执行部门', field: '领用部门' },
      { label: '执行人', field: '领用人' },
      { label: '仓库', field: '仓库' },
      { label: '用途', field: '用途', fontSize: 8.5 },
      { label: '状态', field: '状态' },
      { label: '制单人', field: '制单人' },
    ],
    columns: ITEM_COLUMNS,
    noteField: '备注',
    noteLabel: '派工内容',
    signs: ['派工：', '执行人：', '验收：'],
  }),
]

export const SCENARIO_CATEGORIES = [
  {
    key: 'general',
    label: '通用',
    desc: '入库单 · 报价单 · 汇总表',
    templates: [...builtinTemplates()],
  },
  {
    key: 'sales',
    label: '销售',
    desc: '订单 · 送货 · 对账',
    templates: salesDocs,
  },
  {
    key: 'purchase',
    label: '采购',
    desc: '请购 · 订单 · 入库',
    templates: [buildPurchaseOrder(), ...purchaseDocs],
  },
  {
    key: 'warehouse',
    label: '仓储',
    desc: '出库 · 领料 · 盘点',
    templates: [buildStockOut(), buildStocktake(), ...warehouseDocs],
  },
  {
    key: 'finance',
    label: '财务',
    desc: '报销 · 付款 · 对账',
    templates: [buildExpense(), buildPayment(), buildExpenseSummary(), ...financeDocs],
  },
  {
    key: 'hr',
    label: '人事',
    desc: '招聘 · 入职 · 薪酬',
    templates: [buildApplicationForm(), buildOnboardingForm(), buildPayslip(), ...hrDocs],
  },
  {
    key: 'admin',
    label: '行政',
    desc: '申领 · 培训 · 考勤',
    templates: [buildRequisition(), buildCertificate(), buildAttendance(), ...adminDocs],
  },
  {
    key: 'industry',
    label: '行业',
    desc: '物业 · 维修 · 餐饮',
    templates: industryDocs,
  },
]

export function scenarioTemplateCount() {
  return SCENARIO_CATEGORIES.reduce((n, c) => n + c.templates.length, 0)
}
