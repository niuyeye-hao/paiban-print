import { parseArrayValue } from './utils'

const SEMANTIC_GROUPS = [
  ['单号', '编号', '号码'],
  ['日期', '时间', 'date'],
  ['客户', '买方', '购方', '需方', '收货单位'],
  ['供应商', '供货商', '卖方', '供方', '厂商'],
  ['联系人', '对接人', '联络人'],
  ['电话', '联系电话', '手机', '手机号', '联系方式', 'tel'],
  ['地址', '收货地址', '交货地址', '联系地址', '地点'],
  ['仓库', '库房', '仓位', '储位'],
  ['部门', '科室', '车间'],
  ['员工', '人员', '姓名', '领用人', '申请人', '报销人', '制单人', '经办人', '负责人'],
  ['金额', '合计', '总计', '总额', '总金额', '价税合计', '应收', '应付'],
  ['大写', '大写金额', '金额大写'],
  ['备注', '说明', '附注', 'note'],
  ['品名', '产品', '产品名称', '物料', '物料名称', '商品', '货物', '项目'],
  ['规格', '规格型号', '型号'],
  ['单位', '计量单位'],
  ['数量', '数目', '件数', 'qty'],
  ['单价', '价格', '单价元'],
  ['税率', '税点'],
  ['税额', '税金'],
  ['折扣', '优惠'],
  ['有效期', '有效期至', '截止日期', '到期日'],
  ['状态', '单据状态'],
  ['开户行', '开户银行', '银行'],
  ['账号', '银行账号', '账户', '帐号'],
  ['公司名称', '单位名称', '抬头'],
  ['明细', '清单', '列表', '条目', '商品明细', '报价明细', '费用明细', '明细表'],
]

function norm(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\s（）()【】\[\]·_\-—:：/\\]/g, '')
}

function bigrams(value) {
  const text = norm(value)
  const result = []
  for (let i = 0; i < text.length - 1; i += 1) result.push(text.slice(i, i + 2))
  return result
}

function dice(a, b) {
  const A = bigrams(a)
  const B = bigrams(b)
  if (!A.length || !B.length) return 0
  const counts = new Map()
  B.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1))
  let inter = 0
  A.forEach((x) => {
    const c = counts.get(x) || 0
    if (c > 0) {
      inter += 1
      counts.set(x, c - 1)
    }
  })
  return (2 * inter) / (A.length + B.length)
}

function groupHits(a, b) {
  const na = norm(a)
  const nb = norm(b)
  let shared = 0
  SEMANTIC_GROUPS.forEach((group) => {
    const hitA = group.some((k) => na.includes(norm(k)))
    const hitB = group.some((k) => nb.includes(norm(k)))
    if (hitA && hitB) shared += 1
  })
  return shared
}

function scoreName(oldName, newName) {
  if (!oldName || !newName) return 0
  if (oldName === newName) return 100
  const o = norm(oldName)
  const n = norm(newName)
  if (!o || !n) return 0
  if (o === n) return 95
  let score = 0
  const hits = groupHits(oldName, newName)
  if (hits > 0) score += 52 + Math.min(hits - 1, 2) * 6
  if (o.includes(n) || n.includes(o)) score += 20 + Math.min(o.length, n.length) * 4
  score += dice(oldName, newName) * 35
  return Math.round(score)
}

function buildFieldMap(oldNames, candidateNames) {
  const map = new Map()
  const candidates = [...new Set((candidateNames || []).filter(Boolean))]
  const used = new Set()
  const oldList = [...new Set((oldNames || []).filter(Boolean))]
  oldList.forEach((name) => {
    if (candidates.includes(name)) {
      map.set(name, name)
      used.add(name)
    }
  })
  oldList
    .filter((name) => !map.has(name))
    .forEach((name) => {
      const hit = candidates.find((c) => !used.has(c) && norm(c) === norm(name))
      if (hit) {
        map.set(name, hit)
        used.add(hit)
      }
    })
  const pairs = []
  oldList
    .filter((name) => !map.has(name))
    .forEach((name) => {
      candidates.forEach((c) => {
        if (used.has(c)) return
        const score = scoreName(name, c)
        if (score >= 38) pairs.push({ oldName: name, candidate: c, score })
      })
    })
  pairs.sort((a, b) => b.score - a.score)
  pairs.forEach(({ oldName, candidate }) => {
    if (!map.has(oldName) && !used.has(candidate)) {
      map.set(oldName, candidate)
      used.add(candidate)
    }
  })
  return map
}

function collectTextPlaceholders(text, target) {
  if (typeof text !== 'string') return
  const re = /\{\{\s*([^{}]+?)\s*\}\}/g
  let m
  while ((m = re.exec(text))) {
    const name = m[1].trim()
    if (name && !name.startsWith('__')) target.add(name)
  }
}

function remapText(input, fieldMap) {
  let had = false
  let unmatched = 0
  let out = String(input ?? '').replace(/([^\s：:]{0,16}[：:]\s*[￥¥$]?\s*)?\{\{\s*([^{}]+?)\s*\}\}/g, (match, label, rawName) => {
    had = true
    const name = rawName.trim()
    if (name.startsWith('__')) return match
    const mapped = fieldMap.get(name)
    if (!mapped) {
      unmatched += 1
      return ''
    }
    let nextLabel = label || ''
    if (nextLabel) {
      const core = nextLabel.replace(/[：:]\s*$/, '').trim()
      if (core === name) nextLabel = nextLabel.replace(name, mapped)
    }
    return `${nextLabel}{{${mapped}}}`
  })
  out = out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[\s：:·,，;；、]+|[\s：:·，,，;；、]+$/g, '')
    .trim()
  return { text: out, had, unmatched }
}

function getArrayRows(name, record, records) {
  const sources = [record, ...(records || [])]
  for (const rec of sources) {
    if (!rec) continue
    const rows = parseArrayValue(rec[name])
    if (Array.isArray(rows) && rows.length) {
      return rows.map((row) => (row && typeof row === 'object' ? row : { 内容: row }))
    }
  }
  return []
}

function keysFromRows(rows) {
  const keys = []
  ;(rows || []).forEach((row) => {
    Object.keys(row || {}).forEach((key) => {
      if (key && !String(key).startsWith('__') && !keys.includes(key)) keys.push(key)
    })
  })
  return keys
}

function inferFieldList(ctx) {
  const record = ctx.record || {}
  const fieldList = Array.isArray(ctx.fields) ? ctx.fields : []
  const meta = new Map(fieldList.map((f) => [f.name, f]))
  const recordKeys = Object.keys(record).filter(
    (key) => key !== 'recordId' && key !== 'id' && !String(key).startsWith('__'),
  )
  if (ctx.source === 'demo' && recordKeys.length) {
    return recordKeys.map(
      (name) =>
        meta.get(name) || {
          name,
          type: Array.isArray(record[name]) ? 'array' : typeof record[name] === 'number' ? 'number' : 'text',
        },
    )
  }
  if (fieldList.length) return fieldList
  return recordKeys.map((name) => ({
    name,
    type: Array.isArray(record[name]) ? 'array' : typeof record[name] === 'number' ? 'number' : 'text',
  }))
}

function chooseArrayColumns(actualKeys, oldColumns) {
  if (!actualKeys.length) return []
  if (actualKeys.length <= 6) return actualKeys
  const oldFields = (oldColumns || []).map((c) => c.field).filter(Boolean)
  const map = buildFieldMap(oldFields, actualKeys)
  const picked = []
  oldFields.forEach((oldName) => {
    const hit = map.get(oldName)
    if (hit && !picked.includes(hit)) picked.push(hit)
  })
  actualKeys.forEach((key) => {
    if (picked.length < 6 && !picked.includes(key)) picked.push(key)
  })
  return picked.slice(0, 6)
}

export function adaptTemplateToData(template, ctx = {}) {
  const adapted = structuredClone(template)
  const record = ctx.record || {}
  const records = ctx.records || []
  const logoName = ctx.logoName || '公司名称'
  const fields = inferFieldList(ctx)

  const scalarFields = fields.filter(
    (f) => f && f.name && f.type !== 'array' && f.type !== 'image' && !String(f.name).startsWith('__'),
  )
  const imageFields = fields.filter((f) => f && f.name && f.type === 'image')
  const arrayFields = fields.filter(
    (f) =>
      f &&
      f.name &&
      (f.type === 'array' || Array.isArray(record[f.name]) || records.some((r) => Array.isArray(r?.[f.name]))),
  )

  const scalarCandidates = scalarFields.map((f) => f.name)
  const imageCandidates = imageFields.map((f) => f.name)
  const arrayCandidates = arrayFields.map((f) => f.name)

  const scalarOld = new Set()
  const imageOld = new Set()
  const arrayOld = new Set()
  const arrayColumnOld = new Set()

  ;(adapted.elements || []).forEach((el) => {
    if (!el) return
    if (el.type === 'text') collectTextPlaceholders(el.text, scalarOld)
    if (el.type === 'qrcode' || el.type === 'barcode') collectTextPlaceholders(el.data, scalarOld)
    if (el.type === 'seal') {
      collectTextPlaceholders(el.text, scalarOld)
      collectTextPlaceholders(el.sub, scalarOld)
    }
    if (el.type === 'image' && el.field) imageOld.add(el.field)
    if (el.type === 'table' && el.table) {
      if (el.table.mode === 'records') {
        ;(el.table.columns || []).forEach((c) => {
          if (c?.field) scalarOld.add(c.field)
        })
      } else {
        if (el.table.field) arrayOld.add(el.table.field)
        ;(el.table.columns || []).forEach((c) => {
          if (c?.field) arrayColumnOld.add(c.field)
        })
      }
    }
  })

  const scalarMap = buildFieldMap([...scalarOld], scalarCandidates)
  const imageMap = buildFieldMap([...imageOld], imageCandidates)
  const arrayMap = buildFieldMap([...arrayOld], arrayCandidates)
  const allArrayNames = arrayFields.map((f) => f.name)

  // 未匹配到语义相近字段时，按顺序补齐当前表字段，保留原有版式而不是整块删除
  const usedScalars = new Set(scalarMap.values())
  ;[...scalarOld].forEach((name) => {
    if (scalarMap.has(name)) return
    const next = scalarCandidates.find((c) => !usedScalars.has(c))
    if (next) {
      scalarMap.set(name, next)
      usedScalars.add(next)
    }
  })
  const usedArrays = new Set(arrayMap.values())
  ;[...arrayOld].forEach((name) => {
    if (arrayMap.has(name)) return
    const next = arrayCandidates.find((c) => !usedArrays.has(c)) || allArrayNames[0]
    if (next) {
      arrayMap.set(name, next)
      usedArrays.add(next)
    }
  })

  let removed = 0
  const nextElements = []

  ;(adapted.elements || []).forEach((el) => {
    const next = structuredClone(el)
    if (next.type === 'text') {
      const res = remapText(next.text, scalarMap)
      if (res.had && !res.text) {
        removed += 1
        return
      }
      next.text = res.text
    } else if (next.type === 'qrcode' || next.type === 'barcode') {
      const res = remapText(next.data, scalarMap)
      if (res.had && !res.text) {
        removed += 1
        return
      }
      next.data = res.text
    } else if (next.type === 'seal') {
      const main = remapText(next.text, scalarMap)
      next.text = main.text || logoName
      if (next.sub) {
        const sub = remapText(next.sub, scalarMap)
        next.sub = sub.text
      }
    } else if (next.type === 'image' && next.field) {
      const mapped = imageMap.get(next.field)
      if (!mapped) {
        removed += 1
        return
      }
      next.field = mapped
    } else if (next.type === 'table' && next.table) {
      if (next.table.mode === 'records') {
        const oldCols = next.table.columns || []
        const cols = oldCols
          .map((col) => {
            const mapped = scalarMap.get(col.field)
            if (!mapped) return null
            return {
              ...col,
              field: mapped,
              label: col.label && col.label !== col.field ? col.label : mapped,
            }
          })
          .filter(Boolean)
        if (cols.length) {
          next.table.columns = cols
        } else if (scalarCandidates.length) {
          const picked = scalarCandidates.slice(0, 4)
          const width = Math.round((100 / picked.length) * 10) / 10
          next.table.columns = picked.map((name) => ({ field: name, label: name, width }))
        }
      } else {
        const oldField = next.table.field
        const actualArrayName = arrayMap.get(oldField) || allArrayNames[0] || ''
        const rows = actualArrayName ? getArrayRows(actualArrayName, record, records) : []
        const actualKeys = keysFromRows(rows)
        if (!actualArrayName || !actualKeys.length) {
          // 当前表没有可用明细字段时，保留表格改为按当前表字段逐行展示
          next.table.mode = 'records'
          const oldCols = next.table.columns || []
          const cols = oldCols
            .map((col) => {
              const mapped = scalarMap.get(col.field)
              if (!mapped) return null
              return {
                ...col,
                field: mapped,
                label: col.label && col.label !== col.field ? col.label : mapped,
              }
            })
            .filter(Boolean)
          if (cols.length) {
            next.table.columns = cols
          } else if (scalarCandidates.length) {
            const picked = scalarCandidates.slice(0, 4)
            const width = Math.round((100 / picked.length) * 10) / 10
            next.table.columns = picked.map((name) => ({ field: name, label: name, width }))
          }
        } else {
          next.table.field = actualArrayName
          const oldCols = next.table.columns || []
          const picked = chooseArrayColumns(actualKeys, oldCols)
          const width = Math.round((100 / Math.max(1, picked.length)) * 10) / 10
          next.table.columns = picked.map((key, i) => ({
            field: key,
            label: key,
            width: oldCols.length === picked.length && oldCols[i]?.width ? oldCols[i].width : width,
            align: oldCols[i]?.align,
          }))
        }
      }
    }
    nextElements.push(next)
  })

  adapted.elements = nextElements
  adapted.signatures = {}
  const baseName = String(template.name || '模板')
  adapted.name = /适配/.test(baseName) ? baseName : `${baseName}（适配当前表）`

  const mappedCount = new Set([
    ...[...scalarMap.values()],
    ...[...arrayMap.values()],
    ...[...imageMap.values()],
  ]).size
  return {
    template: adapted,
    mappedCount,
    removed,
    unmatched: [...scalarOld].filter((name) => !scalarMap.has(name)),
  }
}
