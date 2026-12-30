function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    c ^= bytes[i]
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}

function dosTimeDate(date = new Date()) {
  const time = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff
  const day = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff
  return { time, day }
}

/** 生成无压缩 ZIP 文件（浏览器端，不依赖第三方库） */
export async function createZipBlob(files = []) {
  const encoder = new TextEncoder()
  const { time, day } = dosTimeDate()
  const chunks = []
  const entries = []
  let offset = 0

  for (const file of files) {
    if (!file?.blob || !file?.name) continue
    const data = new Uint8Array(await file.blob.arrayBuffer())
    const nameBytes = encoder.encode(file.name)
    const crc = crc32(data)

    const header = new Uint8Array(30 + nameBytes.length)
    const hv = new DataView(header.buffer)
    hv.setUint32(0, 0x04034b50, true)
    hv.setUint16(4, 20, true)
    hv.setUint16(6, 0x0800, true)
    hv.setUint16(8, 0, true)
    hv.setUint16(10, time, true)
    hv.setUint16(12, day, true)
    hv.setUint32(14, crc, true)
    hv.setUint32(18, data.length, true)
    hv.setUint32(22, data.length, true)
    hv.setUint16(26, nameBytes.length, true)
    hv.setUint16(28, 0, true)
    header.set(nameBytes, 30)

    chunks.push(header, data)
    entries.push({ nameBytes, crc, size: data.length, offset })
    offset += header.length + data.length
  }

  const centralStart = offset
  let centralSize = 0
  for (const entry of entries) {
    const cd = new Uint8Array(46 + entry.nameBytes.length)
    const dv = new DataView(cd.buffer)
    dv.setUint32(0, 0x02014b50, true)
    dv.setUint16(4, 20, true)
    dv.setUint16(6, 20, true)
    dv.setUint16(8, 0x0800, true)
    dv.setUint16(10, 0, true)
    dv.setUint16(12, time, true)
    dv.setUint16(14, day, true)
    dv.setUint32(16, entry.crc, true)
    dv.setUint32(20, entry.size, true)
    dv.setUint32(24, entry.size, true)
    dv.setUint16(28, entry.nameBytes.length, true)
    dv.setUint16(30, 0, true)
    dv.setUint16(32, 0, true)
    dv.setUint16(34, 0, true)
    dv.setUint16(36, 0, true)
    dv.setUint32(38, 0, true)
    dv.setUint32(42, entry.offset, true)
    cd.set(entry.nameBytes, 46)
    chunks.push(cd)
    centralSize += cd.length
  }

  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true)
  ev.setUint16(4, 0, true)
  ev.setUint16(6, 0, true)
  ev.setUint16(8, entries.length, true)
  ev.setUint16(10, entries.length, true)
  ev.setUint32(12, centralSize, true)
  ev.setUint32(16, centralStart, true)
  ev.setUint16(20, 0, true)
  chunks.push(end)

  return new Blob(chunks, { type: 'application/zip' })
}
