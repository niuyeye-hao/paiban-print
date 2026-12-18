function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片读取失败'))
    img.src = src
  })
}

function otsuThreshold(gray, total) {
  const hist = new Uint32Array(256)
  for (let i = 0; i < total; i += 1) hist[gray[i]] += 1
  let sum = 0
  for (let i = 0; i < 256; i += 1) sum += i * hist[i]
  let sumB = 0
  let wB = 0
  let best = 128
  let bestVar = -1
  for (let t = 0; t < 256; t += 1) {
    wB += hist[t]
    if (!wB) continue
    const wF = total - wB
    if (!wF) break
    sumB += t * hist[t]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const v = wB * wF * (mB - mF) * (mB - mF)
    if (v > bestVar) {
      bestVar = v
      best = t
    }
  }
  return Math.max(60, Math.min(210, best))
}

/**
 * 将纸上签名照片处理为纯白背景、高对比度的签名 PNG：
 * 1. 灰度 + 局部亮度归一化（消除阴影、纸面偏色）
 * 2. Otsu 自动阈值二值化
 * 3. 去除孤立噪点、自动裁剪签名区域
 * 4. 输出纯白背景 + 黑色笔迹
 */
export async function processSignaturePhoto(source) {
  let url = source
  let revoke = false
  if (typeof source !== 'string') {
    url = URL.createObjectURL(source)
    revoke = true
  }
  try {
    const img = await loadImage(url)
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    if (!iw || !ih) throw new Error('图片尺寸无效')
    const maxSide = 1400
    const scale = Math.min(1, maxSide / Math.max(iw, ih))
    const w = Math.max(1, Math.round(iw * scale))
    const h = Math.max(1, Math.round(ih * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(img, 0, 0, w, h)
    const imgData = ctx.getImageData(0, 0, w, h)
    const data = imgData.data
    const total = w * h

    const gray = new Uint8Array(total)
    for (let i = 0, p = 0; i < total; i += 1, p += 4) {
      gray[i] = Math.round(data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114)
    }

    // 积分图用于局部平均亮度，归一化光照不均
    const integral = new Float64Array((w + 1) * (h + 1))
    for (let y = 0; y < h; y += 1) {
      let rowSum = 0
      for (let x = 0; x < w; x += 1) {
        rowSum += gray[y * w + x]
        integral[(y + 1) * (w + 1) + (x + 1)] = integral[y * (w + 1) + (x + 1)] + rowSum
      }
    }
    const radius = Math.max(10, Math.round(Math.min(w, h) / 24))
    const norm = new Uint8Array(total)
    for (let y = 0; y < h; y += 1) {
      const y0 = Math.max(0, y - radius)
      const y1 = Math.min(h - 1, y + radius)
      for (let x = 0; x < w; x += 1) {
        const x0 = Math.max(0, x - radius)
        const x1 = Math.min(w - 1, x + radius)
        const area = (x1 - x0 + 1) * (y1 - y0 + 1)
        const sum =
          integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
          integral[y0 * (w + 1) + (x1 + 1)] -
          integral[(y1 + 1) * (w + 1) + x0] +
          integral[y0 * (w + 1) + x0]
        const mean = sum / area
        const v = Math.round((gray[y * w + x] * 255) / Math.max(24, mean))
        norm[y * w + x] = v > 255 ? 255 : v
      }
    }

    const threshold = otsuThreshold(norm, total)
    const ink = new Uint8Array(total)
    for (let i = 0; i < total; i += 1) ink[i] = norm[i] < threshold ? 1 : 0

    // 去除孤立噪点：保留 3x3 邻域中至少 2 个墨点的像素
    const clean = new Uint8Array(total)
    for (let y = 1; y < h - 1; y += 1) {
      for (let x = 1; x < w - 1; x += 1) {
        const i = y * w + x
        if (!ink[i]) continue
        let n = 0
        for (let dy = -1; dy <= 1; dy += 1) {
          for (let dx = -1; dx <= 1; dx += 1) {
            if (dx === 0 && dy === 0) continue
            n += ink[(y + dy) * w + (x + dx)]
          }
        }
        if (n >= 1) clean[i] = 1
      }
    }

    // 裁剪签名区域
    let minX = w
    let minY = h
    let maxX = -1
    let maxY = -1
    let inkCount = 0
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (!clean[y * w + x]) continue
        inkCount += 1
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    if (inkCount < 24 || maxX < minX || maxY < minY) {
      throw new Error('未识别到清晰签名，请换一张白纸上的签名照片重试')
    }

    const bw = maxX - minX + 1
    const bh = maxY - minY + 1
    const pad = Math.max(8, Math.round(Math.max(bw, bh) * 0.04))
    const cx0 = Math.max(0, minX - pad)
    const cy0 = Math.max(0, minY - pad)
    const cx1 = Math.min(w - 1, maxX + pad)
    const cy1 = Math.min(h - 1, maxY + pad)
    const cw = cx1 - cx0 + 1
    const ch = cy1 - cy0 + 1

    const out = document.createElement('canvas')
    out.width = cw
    out.height = ch
    const octx = out.getContext('2d')
    const outData = octx.createImageData(cw, ch)
    const od = outData.data
    for (let y = 0; y < ch; y += 1) {
      for (let x = 0; x < cw; x += 1) {
        const si = (cy0 + y) * w + (cx0 + x)
        const di = (y * cw + x) * 4
        const isInk = clean[si] === 1
        const c = isInk ? 0 : 255
        od[di] = c
        od[di + 1] = c
        od[di + 2] = c
        od[di + 3] = 255
      }
    }
    octx.putImageData(outData, 0, 0)
    return out.toDataURL('image/png')
  } finally {
    if (revoke) {
      try {
        URL.revokeObjectURL(url)
      } catch (e) {
        // ignore
      }
    }
  }
}
