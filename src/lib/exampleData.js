import { getDemoDataset } from '../data/demo'

const NOTE_RULES = [
  [/加班/, '因生产订单交付节点临近，申请延时完成装配与检验工作。'],
  [/请假/, '因个人事务需请假 1 天，手头工作已安排同事交接。'],
  [/差旅/, '客户拜访差旅费用，发票及行程明细已附。'],
  [/报销/, '客户拜访差旅费用，发票及行程明细已附。'],
  [/付款/, '按合同约定支付本期供应商货款。'],
  [/借款/, '因项目差旅预支备用金，出差结束后按实报销。'],
  [/合同/, '合同金额、交期及付款条款已与客户确认。'],
  [/询价/, '就所需物料向三家供应商询价，报价及交期已对比。'],
  [/请购|采购/, '生产物料补货采购，请审批。'],
  [/领料/, '生产工单领用原材料，用于当班生产。'],
  [/退料/, '生产余料退回仓库，规格数量已核对。'],
  [/调拨/, '因生产排期调整，将物料调拨至对应仓库。'],
  [/送货/, '随货同行，货物数量及规格已核对无误。'],
  [/入库/, '到货验收合格，数量与送货单一致。'],
  [/出库|销售/, '按客户订单安排发货，数量与交期已确认。'],
  [/盘点/, '本期盘点账实相符，无异常差异。'],
  [/离职/, '因个人原因申请离职，工作交接已完成。'],
  [/转正/, '试用期工作按计划完成，申请按期转正。'],
  [/应聘|面试/, '沟通表达清晰，专业基础扎实，建议进入下一轮。'],
  [/培训/, '本次培训共 8 学时，考核合格。'],
  [/会议/, '围绕项目进度、交付风险与下阶段计划进行讨论。'],
  [/巡检/, '设备运行正常，无异常记录。'],
  [/维修/, '设备运行出现异响，需更换轴承并重新校准。'],
  [/派工/, '按计划完成本批次装配与检验任务。'],
  [/物业/, '请于月底前缴纳本期物业及公共能耗费用。'],
  [/餐饮|点菜/, '少辣，不要香菜。'],
  [/申领|发放|办公用品/, '新员工工位配置及日常办公用品补充。'],
  [/薪资|工资|确认/, '本月薪资构成及实发金额核对无误。'],
  [/入职/, '新员工入职资料已齐全，请办理入职手续。'],
  [/应聘登记/, '性格开朗，具备相关岗位经验，希望加入贵公司。'],
]

function noteFor(template) {
  const name = template?.name || ''
  const rule = NOTE_RULES.find(([re]) => re.test(name))
  return rule ? rule[1] : '示例说明，仅用于模板预览。'
}

function statusFor(template, label) {
  const n = template?.name || ''
  if (/审批/.test(label || '')) return '待审批'
  if (/请假条/.test(n)) return '待审批'
  if (/发放登记|物品申领|物品发放/.test(n)) return '已发放'
  if (/员工|花名册|薪资|工资|加班|转正|离职|面试|入职/.test(n)) return '在职'
  if (/合格证/.test(n)) return '合格'
  if (/巡检/.test(n)) return '正常'
  if (/维修/.test(n)) return '待维修'
  if (/派工/.test(n)) return '待执行'
  if (/餐饮|点菜/.test(n)) return '待制作'
  if (/出库/.test(n)) return '待出库'
  if (/入库/.test(n)) return '待验收'
  if (/盘点/.test(n)) return '账实相符'
  if (/对账|汇总/.test(n)) return '已完成'
  if (/申请|审批|报销|付款|借款|采购|请购|询价|合同|物业/.test(n)) return '待审批'
  return '正常'
}

function codeFor(label, field) {
  const s = `${field || ''} ${label || ''}`
  if (/报价单号/.test(s)) return 'BJ-2026-0001'
  if (/采购单号/.test(s)) return 'CG-2026-0001'
  if (/出库单号/.test(s)) return 'CK-2026-0001'
  if (/入库|单据编号/.test(s)) return 'RK-2026-0001'
  if (/报销单号/.test(s)) return 'BX-2026-0001'
  if (/付款单号/.test(s)) return 'FK-2026-0001'
  if (/申领单号/.test(s)) return 'XZ-2026-0001'
  if (/工号/.test(s)) return 'EMP-2026-001'
  if (/合同/.test(s)) return 'HT-2026-0001'
  if (/证书/.test(s)) return 'ZS-2026-0001'
  if (/发票/.test(s)) return 'FP-2026-0001'
  if (/物料/.test(s)) return 'M-2026-0001'
  return 'NO-2026-0001'
}

function amountFor(label) {
  const l = label || ''
  if (/基本工资/.test(l)) return '9,000.00'
  if (/岗位津贴/.test(l)) return '1,200.00'
  if (/绩效/.test(l)) return '2,400.00'
  if (/加班费/.test(l)) return '480.00'
  if (/应发/.test(l)) return '13,080.00'
  if (/社保|公积金/.test(l)) return '1,860.00'
  if (/所得税/.test(l)) return '316.40'
  if (/其他扣款/.test(l)) return '0.00'
  if (/实发/.test(l)) return '10,903.60'
  if (/单价/.test(l)) return '42.00'
  if (/付款金额/.test(l)) return '18,600.00'
  return '420.00'
}

function numFor(label, template) {
  const l = label || ''
  const n = template?.name || ''
  if (/应出勤/.test(l)) return 22
  if (/实出勤/.test(l)) return 21
  if (/请假/.test(l)) return 0
  if (/迟到/.test(l)) return 0
  if (/加班时长/.test(l)) return 4
  if (/学时/.test(l)) return 8
  if (/天数/.test(l)) return 22
  if (/次数/.test(l)) return 0
  if (/数量/.test(l)) return /餐饮|点菜/.test(n) ? 2 : 10
  return 1
}

function nameFor(template) {
  const n = template?.name || ''
  if (/设备|巡检|维修/.test(n)) return '数控加工中心'
  if (/餐饮|点菜/.test(n)) return '招牌套餐'
  if (/物业/.test(n)) return '物业管理费'
  if (/办公用品|申领|发放/.test(n)) return 'A4 复印纸'
  if (/培训/.test(n)) return '培训教材'
  if (/费用|报销|差旅/.test(n)) return '交通费'
  return '铝合金压铸外壳'
}

function specFor(template) {
  const n = template?.name || ''
  if (/设备|巡检|维修/.test(n)) return 'VMC-850'
  if (/餐饮|点菜/.test(n)) return '双人份'
  if (/物业/.test(n)) return '按建筑面积'
  if (/办公用品|申领|发放/.test(n)) return '500 张/包'
  return 'AL-6061 / 120×80'
}

function unitFor(template) {
  const n = template?.name || ''
  if (/餐饮|点菜/.test(n)) return '份'
  if (/设备|巡检|维修/.test(n)) return '台'
  if (/物业/.test(n)) return '项'
  if (/办公用品|申领|发放/.test(n)) return '箱'
  return '件'
}

function valueForText(l, field, template) {
  if (/身份证/.test(l)) return '4403**********0000'
  if (/电话|手机/.test(l)) return '138-0000-0000'
  if (/邮箱/.test(l)) return 'zhangsan@example.com'
  if (/地址|住址/.test(l)) return '深圳市南山区示例路 1 号'
  if (/开户|银行/.test(l)) return '示例银行深圳分行'
  if (/账号|账户/.test(l)) return '6225 **** **** 0001'
  if (/供应商/.test(l)) return '示例供应商有限公司'
  if (/收款单位/.test(l)) return '示例收款单位有限公司'
  if (/客户名称|单位名称|公司/.test(l)) return /物业/.test(template?.name || '') ? '示例业主有限公司' : '示例客户有限公司'
  if (/桌号/.test(l)) return '08号桌'
  if (/证明人/.test(l)) return '李老师'
  if (/状态/.test(l)) return statusFor(template, l)
  if (/联系人/.test(l)) return '王五'
  if (/制单人|制表人|记录人/.test(l)) return '李四'
  if (/盘点人|发放人|讲师|巡检人|经办人/.test(l)) return '赵六'
  if (/负责人|审核|审批|签字|验收|收银/.test(l)) return '王五'
  if (/姓名|申请人|申领人|报销人|领用人|执行人|学员|员工/.test(l)) return '张三'
  if (/部门/.test(l)) return '生产部'
  if (/费用类型|物品类别|类别|类型/.test(l)) return /费用/.test(l) ? '差旅费' : '办公用品'
  if (/付款方式/.test(l)) return '银行转账'
  if (/品名|物品名称|物品|项目|设备/.test(l)) return nameFor(template)
  if (/金额|工资|津贴|奖金|扣款|合计|单价|费用/.test(l)) return amountFor(l)
  if (/数量|学时|天数|次数|时长/.test(l)) return numFor(l, template)
  if (/率/.test(l)) return '100%'
  if (/仓库|库位/.test(l)) return '成品仓'
  if (/规格/.test(l)) return specFor(template)
  if (/起止时间/.test(l)) return '2020.09-2024.06'
  if (/出生日期/.test(l)) return '1995-06-15'
  if (/入职日期/.test(l)) return '2024-03-01'
  if (/发放月份/.test(l)) return '2026-12'
  if (/有效期|截止/.test(l)) return '2026-12-31'
  if (/日期|时间/.test(l)) return '2026-12-18'
  if (/学历/.test(l)) return '本科'
  if (/性别/.test(l)) return '男'
  if (/专业/.test(l)) return '工商管理'
  if (/院校|学校/.test(l)) return '示例大学'
  if (/成绩/.test(l)) return '优秀'
  if (/等级/.test(l)) return 'P5'
  if (/期望薪资/.test(l)) return '10K-12K'
  if (/年限/.test(l)) return '3 年'
  if (/编号|单号|编码|工号|发票号|合同号/.test(l)) return codeFor(l, field)
  if (/课程/.test(l)) return '新员工入职培训课程'
  if (/主题/.test(l)) return '2026 年度项目复盘会议'
  if (/备注|事由|说明|用途|内容|描述|评价|总结|记录|原因|意见/.test(l)) return noteFor(template)
  if (/岗位|职位/.test(l)) return '工程师'
  if (/单位/.test(l)) return unitFor(template)
  if (/名称/.test(l)) return nameFor(template)
  return null
}

function valueForLabel(label, field, template) {
  const fromLabel = valueForText(label || '', field, template)
  if (fromLabel != null) return fromLabel
  if (field && field !== label) return valueForText(field, field, template)
  return null
}

function parseLabelMap(template) {
  const map = {}
  ;(template?.elements || []).forEach((el) => {
    if (el?.type !== 'text' || typeof el.text !== 'string') return
    const re = /([\u4e00-\u9fa5A-Za-z（）()]{1,10})\s*[：:]\s*\{\{\s*([^{}]+?)\s*\}\}/g
    let m
    while ((m = re.exec(el.text))) {
      const label = m[1].trim()
      const field = m[2].trim()
      if (field && !field.startsWith('__') && !map[field]) map[field] = label
    }
  })
  return map
}

function collectFields(template) {
  const names = new Set()
  const add = (s) => {
    if (typeof s !== 'string') return
    const re = /\{\{\s*([^{}]+?)\s*\}\}/g
    let m
    while ((m = re.exec(s))) {
      const n = m[1].trim()
      if (n && !n.startsWith('__')) names.add(n)
    }
  }
  ;(template?.elements || []).forEach((el) => {
    if (!el) return
    add(el.text)
    add(el.data)
    add(el.field)
    if (typeof el.field === 'string' && el.field) names.add(el.field)
    if (el.table) {
      add(el.table.field)
      add(el.table.loopField)
      if (typeof el.table.field === 'string' && el.table.field) names.add(el.table.field)
      if (typeof el.table.loopField === 'string' && el.table.loopField) names.add(el.table.loopField)
      ;(el.table.columns || []).forEach((c) => {
        add(c.field)
        if (typeof c.field === 'string' && c.field) names.add(c.field)
      })
    }
  })
  return [...names]
}

/** 按模板字段生成一条贴合模板的示例记录（不含真实人名，明细表只生成一行示例） */
export function buildExampleRecord(template, baseRecord = {}) {
  const rec = { ...baseRecord }
  const labelMap = parseLabelMap(template)
  const arrayTables = new Map()
  ;(template?.elements || []).forEach((el) => {
    if (
      el?.type === 'table' &&
      (el.table?.mode === 'array' || el.table?.mode === 'loop') &&
      (el.table.field || el.table.loopField)
    ) {
      arrayTables.set(el.table.field || el.table.loopField, el.table)
    }
  })
  collectFields(template).forEach((field) => {
    if (/照片|图片|头像/.test(field)) return
    const table = arrayTables.get(field)
    if (table) {
      const cols = table.columns || []
      const row = {}
      cols.forEach((c) => {
        const v = valueForLabel(c.label || c.field, c.field, template)
        row[c.field] = v != null ? v : ''
      })
      rec[field] = [row]
      return
    }
    const label = labelMap[field]
    const v = valueForLabel(label || field, field, template)
    if (v != null) rec[field] = v
  })
  return rec
}

/** 返回只含一条贴合模板示例记录的演示数据集 */
export function getTemplateDataset(template) {
  const ds = getDemoDataset(template?.dataset || 'inventory')
  const base = ds.records?.[0] || {}
  return {
    ...ds,
    records: [{ ...buildExampleRecord(template, base), recordId: 'rec_example_1' }],
  }
}
