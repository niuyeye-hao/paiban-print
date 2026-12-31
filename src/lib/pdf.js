import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'

function parseMm(value, fallback) {
  const n = parseFloat(String(value || ''))
  return Number.isFinite(n) && n > 0 ? n : fallback
}

export function downloadBlob(blob, fileName = '大族智慧排版.pdf') {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/**
 * 把 #print-root 中的页面直接渲染为真实 PDF 文件（不依赖系统打印对话框）。
 * pageIndexes 可指定只导出其中几页。
 */
export async function renderPagesToPdf({
  pageIndexes = null,
  scale = 1.5,
  concurrency = 2,
  jpegQuality = 0.9,
  onProgress,
} = {}) {
  const root = document.getElementById('print-root')
  if (!root) throw new Error('未找到打印内容')
  const sheets = Array.from(root.querySelectorAll('.print-page .sheet'))
  if (!sheets.length) throw new Error('当前没有可导出的页面')
  const idxList = Array.isArray(pageIndexes) && pageIndexes.length ? pageIndexes : sheets.map((_, i) => i)
  const targets = idxList.map((i) => ({ index: i, el: sheets[i] })).filter((x) => x.el)
  if (!targets.length) throw new Error('当前没有可导出的页面')

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch (e) {
      // ignore
    }
  }

  const prev = {
    display: root.style.display,
    position: root.style.position,
    left: root.style.left,
    top: root.style.top,
    visibility: root.style.visibility,
    zIndex: root.style.zIndex,
  }
  root.style.display = 'block'
  root.style.position = 'fixed'
  root.style.left = '-100000px'
  root.style.top = '0'
  root.style.visibility = 'visible'
  root.style.zIndex = '-1'
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

  try {
    const first = targets[0].el
    const rect = first.getBoundingClientRect()
    const pxPerMm = 96 / 25.4
    const pageW = parseMm(first.style.width, rect.width / pxPerMm || 210)
    const pageH = parseMm(first.style.height, rect.height / pxPerMm || 297)
    const shortSide = Math.min(pageW, pageH)
    const longSide = Math.max(pageW, pageH)
    const orientation = pageW > pageH ? 'landscape' : 'portrait'
    const pdf = new jsPDF({ orientation, unit: 'mm', format: [shortSide, longSide], compress: true })

    onProgress?.(0, targets.length)
    // 多页时并行渲染（默认 2 页并发），再按顺序写入 PDF，显著缩短长文档生成时间
    const canvases = new Array(targets.length)
    let cursor = 0
    let done = 0
    const renderOne = (el) =>
      html2canvas(el, {
        scale,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        scrollX: 0,
        scrollY: 0,
        onclone: (doc) => {
          doc.querySelectorAll('#print-root .sheet').forEach((node) => {
            node.style.boxShadow = 'none'
            node.style.margin = '0'
          })
          doc.querySelectorAll('.print-page').forEach((node) => {
            node.style.margin = '0'
            node.style.padding = '0'
          })
        },
      })
    const worker = async () => {
      while (cursor < targets.length) {
        const idx = cursor
        cursor += 1
        canvases[idx] = await renderOne(targets[idx].el)
        done += 1
        onProgress?.(done, targets.length)
      }
    }
    const workers = Math.max(1, Math.min(concurrency, targets.length))
    await Promise.all(Array.from({ length: workers }, () => worker()))
    for (let i = 0; i < canvases.length; i += 1) {
      const img = canvases[i].toDataURL('image/jpeg', jpegQuality)
      if (i > 0) pdf.addPage([shortSide, longSide], orientation)
      pdf.addImage(img, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST')
    }
    return { blob: pdf.output('blob'), pageCount: targets.length }
  } finally {
    root.style.display = prev.display
    root.style.position = prev.position
    root.style.left = prev.left
    root.style.top = prev.top
    root.style.visibility = prev.visibility
    root.style.zIndex = prev.zIndex
  }
}

export async function exportPagesToPdfBlob(options = {}) {
  const { blob } = await renderPagesToPdf(options)
  return blob
}

/** 把 #print-root 中的页面渲染为 PNG 图片 Blob 列表 */
export async function renderPagesToPng({ pageIndexes = null, scale = 2, onProgress } = {}) {
  const root = document.getElementById('print-root')
  if (!root) throw new Error('未找到打印内容')
  const sheets = Array.from(root.querySelectorAll('.print-page .sheet'))
  if (!sheets.length) throw new Error('当前没有可导出的页面')
  const idxList = Array.isArray(pageIndexes) && pageIndexes.length ? pageIndexes : sheets.map((_, i) => i)
  const targets = idxList.map((i) => ({ index: i, el: sheets[i] })).filter((x) => x.el)
  if (!targets.length) throw new Error('当前没有可导出的页面')

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready
    } catch (e) {
      // ignore
    }
  }

  const prev = {
    display: root.style.display,
    position: root.style.position,
    left: root.style.left,
    top: root.style.top,
    visibility: root.style.visibility,
    zIndex: root.style.zIndex,
  }
  root.style.display = 'block'
  root.style.position = 'fixed'
  root.style.left = '-100000px'
  root.style.top = '0'
  root.style.visibility = 'visible'
  root.style.zIndex = '-1'
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))

  try {
    const blobs = []
    onProgress?.(0, targets.length)
    for (let i = 0; i < targets.length; i += 1) {
      const canvas = await html2canvas(targets[i].el, {
        scale,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        scrollX: 0,
        scrollY: 0,
        onclone: (doc) => {
          doc.querySelectorAll('#print-root .sheet').forEach((node) => {
            node.style.boxShadow = 'none'
            node.style.margin = '0'
          })
          doc.querySelectorAll('.print-page').forEach((node) => {
            node.style.margin = '0'
            node.style.padding = '0'
          })
        },
      })
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('生成图片失败'))), 'image/png')
      })
      blobs.push(blob)
      onProgress?.(i + 1, targets.length)
    }
    return { blobs, pageCount: targets.length }
  } finally {
    root.style.display = prev.display
    root.style.position = prev.position
    root.style.left = prev.left
    root.style.top = prev.top
    root.style.visibility = prev.visibility
    root.style.zIndex = prev.zIndex
  }
}
