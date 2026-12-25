import { TEXT_STYLE, makeElement } from './templates.js'

const PT_TO_MM = 25.4 / 72

let pdfjsPromise = null

async function getPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import('pdfjs-dist')
      try {
        const WorkerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?worker&inline')
        const Worker = WorkerMod?.default
        if (Worker) pdfjs.GlobalWorkerOptions.workerPort = new Worker()
      } catch (e) {
        // 无法创建 worker 时退回主线程解析
        pdfjs.GlobalWorkerOptions.workerSrc = ''
      }
      return pdfjs
    })()
  }
  return pdfjsPromise
}

function round1(n) {
  return Math.round(n * 10) / 10
}

function mergeLineItems(items) {
  const sorted = [...items].sort((a, b) => {
    const dy = b.y - a.y
    if (Math.abs(dy) > Math.max(a.h, b.h) * 0.35) return dy
    return a.x - b.x
  })
  const lines = []
  sorted.forEach((it) => {
    const line = lines[lines.length - 1]
    if (line && Math.abs(line.y - it.y) <= Math.max(line.h, it.h) * 0.35) {
      line.parts.push(it)
      line.x2 = Math.max(line.x2, it.x + it.w)
      line.h = Math.max(line.h, it.h)
    } else {
      lines.push({ y: it.y, h: it.h, x: it.x, x2: it.x + it.w, parts: [it] })
    }
  })
  return lines
}

/**
 * 解析 PDF 第 1 页文字与位置，转换为可编辑的排版模板
 */
export async function convertPdfFileToTemplate(file, { name } = {}) {
  if (!file) throw new Error('未选择 PDF 文件')
  const pdfjs = await getPdfjs()
  let doc
  try {
    const data = new Uint8Array(await file.arrayBuffer())
    doc = await pdfjs.getDocument({ data }).promise
  } catch (e) {
    throw new Error('PDF 解析失败，请确认文件未损坏且未加密')
  }
  const totalPages = doc.numPages || 1
  const page = await doc.getPage(1)
  const viewport = page.getViewport({ scale: 1 })
  const pageWpt = viewport.width
  const pageHpt = viewport.height
  const widthMm = round1(pageWpt * PT_TO_MM)
  const heightMm = round1(pageHpt * PT_TO_MM)

  const textContent = await page.getTextContent()
  const rawItems = []
  ;(textContent.items || []).forEach((item) => {
    if (!item || typeof item.str !== 'string') return
    const str = item.str.replace(/\s+/g, ' ').trim()
    if (!str) return
    const tr = item.transform || [1, 0, 0, 1, 0, 0]
    const xPt = tr[4]
    const yBaselinePt = tr[5]
    const hPt = Math.max(Math.abs(item.height) || Math.abs(tr[3]) || 10, 4)
    const wPt = Math.max(Math.abs(item.width) || str.length * hPt * 0.6, hPt * 0.5)
    rawItems.push({
      str,
      x: xPt,
      y: yBaselinePt + hPt,
      w: wPt,
      h: hPt,
    })
  })

  if (!rawItems.length) {
    throw new Error('未在 PDF 中识别到文字（可能是扫描件或纯图片），暂不支持自动转换')
  }

  const lines = mergeLineItems(rawItems)
  const elements = lines.map((line) => {
    const text = line.parts
      .sort((a, b) => a.x - b.x)
      .map((p) => p.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    const fontSize = Math.min(48, Math.max(6, Math.round(line.h * 10) / 10))
    const xMm = line.x * PT_TO_MM
    const yMm = (pageHpt - line.y) * PT_TO_MM
    const wMm = Math.max((line.x2 - line.x) * PT_TO_MM + 2, 6)
    const hMm = Math.max(line.h * PT_TO_MM * 1.7, 3)
    return makeElement('text', {
      x: round1(Math.max(xMm, 0)),
      y: round1(Math.max(yMm, 0)),
      w: round1(Math.min(wMm, widthMm)),
      h: round1(hMm),
      text,
      style: { ...TEXT_STYLE, fontSize, lineHeight: 1.2 },
    })
  })

  const templateName = String(name || '').trim() && !/未命名/.test(String(name || '').trim())
    ? String(name).trim()
    : file.name.replace(/\.pdf$/i, '') || 'PDF 转模板'

  return {
    name: templateName,
    templateType: 'online',
    pageMode: 'standard',
    dataset: 'inventory',
    builtin: false,
    draft: true,
    singlePage: false,
    page: { width: widthMm, height: heightMm, bg: '#FFFFFF' },
    elements,
    source: { type: 'pdf', fileName: file.name, pages: totalPages, parsedPage: 1 },
  }
}
