/**
 * Minimal ZIP (store method, no compression) writer and reader.
 * Photos/videos are already compressed, so "store" costs almost nothing in
 * size and keeps memory low: files are processed one at a time and the
 * output Blob only references the source Blobs.
 * Used for backups and (Phase 3) carousel exports. Limit: 4 GB per archive.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

export function crc32(data: Uint8Array, crc = 0): number {
  let c = (crc ^ 0xffffffff) >>> 0
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

async function blobCrc(blob: Blob): Promise<number> {
  const CHUNK = 8 * 1024 * 1024
  let crc = 0
  for (let off = 0; off < blob.size; off += CHUNK) {
    crc = crc32(new Uint8Array(await blob.slice(off, off + CHUNK).arrayBuffer()), crc)
  }
  return crc
}

function dosDateTime(d: Date): [number, number] {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return [time, date]
}

export interface ZipInput {
  name: string
  data: Blob | string
}

export async function createZip(
  files: ZipInput[],
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const enc = new TextEncoder()
  const parts: BlobPart[] = []
  const central: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  const [time, date] = dosDateTime(new Date())

  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError')
    const f = files[i]
    const blob = typeof f.data === 'string' ? new Blob([f.data]) : f.data
    const nameBytes = enc.encode(f.name)
    const crc = await blobCrc(blob)
    const size = blob.size
    if (offset + size > 0xfffffff0) throw new Error('Archive larger than 4 GB is not supported.')

    const local = new DataView(new ArrayBuffer(30))
    local.setUint32(0, 0x04034b50, true)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x0800, true) // UTF-8 names
    local.setUint16(8, 0, true)
    local.setUint16(10, time, true)
    local.setUint16(12, date, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, size, true)
    local.setUint32(22, size, true)
    local.setUint16(26, nameBytes.length, true)
    local.setUint16(28, 0, true)
    parts.push(local.buffer, nameBytes, blob)

    const cd = new DataView(new ArrayBuffer(46))
    cd.setUint32(0, 0x02014b50, true)
    cd.setUint16(4, 20, true)
    cd.setUint16(6, 20, true)
    cd.setUint16(8, 0x0800, true)
    cd.setUint16(10, 0, true)
    cd.setUint16(12, time, true)
    cd.setUint16(14, date, true)
    cd.setUint32(16, crc, true)
    cd.setUint32(20, size, true)
    cd.setUint32(24, size, true)
    cd.setUint16(28, nameBytes.length, true)
    cd.setUint32(42, offset, true)
    const entry = new Uint8Array(new ArrayBuffer(46 + nameBytes.length))
    entry.set(new Uint8Array(cd.buffer), 0)
    entry.set(nameBytes, 46)
    central.push(entry)

    offset += 30 + nameBytes.length + size
    onProgress?.(i + 1, files.length)
  }

  const cdSize = central.reduce((s, e) => s + e.length, 0)
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, files.length, true)
  end.setUint16(10, files.length, true)
  end.setUint32(12, cdSize, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' })
}

export interface ZipEntry {
  name: string
  /** Lazily sliced from the archive; nothing is read until used. */
  blob: Blob
}

/** Reads archives made by createZip (stored entries only). */
export async function readZip(file: Blob): Promise<Map<string, ZipEntry>> {
  const tailSize = Math.min(file.size, 65557)
  const tail = new DataView(await file.slice(file.size - tailSize).arrayBuffer())
  let eocd = -1
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('This file is not a valid YUMORI STUDIO backup (ZIP).')
  const count = tail.getUint16(eocd + 10, true)
  const cdSize = tail.getUint32(eocd + 12, true)
  const cdOffset = tail.getUint32(eocd + 16, true)
  const cd = new DataView(await file.slice(cdOffset, cdOffset + cdSize).arrayBuffer())
  const dec = new TextDecoder()
  const out = new Map<string, ZipEntry>()
  let p = 0
  for (let i = 0; i < count; i++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw new Error('Backup archive is damaged.')
    const method = cd.getUint16(p + 10, true)
    const size = cd.getUint32(p + 20, true)
    const nameLen = cd.getUint16(p + 28, true)
    const extraLen = cd.getUint16(p + 30, true)
    const commentLen = cd.getUint16(p + 32, true)
    const localOffset = cd.getUint32(p + 42, true)
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen))
    if (method !== 0) throw new Error('Compressed archives are not supported. Use a backup made by YUMORI STUDIO.')
    const lh = new DataView(await file.slice(localOffset, localOffset + 30).arrayBuffer())
    const dataStart = localOffset + 30 + lh.getUint16(26, true) + lh.getUint16(28, true)
    out.set(name, { name, blob: file.slice(dataStart, dataStart + size) })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}
