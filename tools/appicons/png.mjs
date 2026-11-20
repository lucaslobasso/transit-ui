// PNG and ICO encoding by hand (node:zlib only), plus a tiny PNG/ICO reader used for self-checks.
import { deflateSync, inflateSync } from 'node:zlib'

const crcTable = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  crcTable[n] = c >>> 0
}
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

/**
 * Encodes 8-bit RGBA (or RGB when `opaque`) pixels as a PNG.
 * `rgba` is a Uint8Array of w*h*4 straight (non-premultiplied) values.
 * Rows use the Paeth filter (smaller files for gradients); output is byte-for-byte deterministic.
 */
export function encodePng(w, h, rgba, { opaque = false } = {}) {
  const ch = opaque ? 3 : 4
  const stride = w * ch
  const raw = Buffer.alloc(h * (stride + 1))
  const prev = new Uint8Array(stride)
  const cur = new Uint8Array(stride)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) for (let k = 0; k < ch; k++) cur[x * ch + k] = rgba[(y * w + x) * 4 + k]
    const o = y * (stride + 1)
    raw[o] = 4 // Paeth
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0
      const b = prev[i]
      const c = i >= ch ? prev[i - ch] : 0
      const p = a + b - c
      const pa = Math.abs(p - a)
      const pb = Math.abs(p - b)
      const pc = Math.abs(p - c)
      const pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c
      raw[o + 1 + i] = (cur[i] - pred) & 0xff
    }
    prev.set(cur)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = opaque ? 2 : 6 // RGB : RGBA
  // compression, filter, interlace = 0
  // 72 DPI (2835 px/m): Samsung's Seller Office asks for 72 DPI images.
  const phys = Buffer.alloc(9)
  phys.writeUInt32BE(2835, 0)
  phys.writeUInt32BE(2835, 4)
  phys[8] = 1
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('pHYs', phys),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** PNG-compressed ICO (Windows Vista+). `images` = [{ size, png }], sorted ascending by the caller. */
export function encodeIco(images) {
  const head = Buffer.alloc(6 + 16 * images.length)
  head.writeUInt16LE(0, 0) // reserved
  head.writeUInt16LE(1, 2) // type: icon
  head.writeUInt16LE(images.length, 4)
  let offset = head.length
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i
    head[e] = size >= 256 ? 0 : size // 0 means 256
    head[e + 1] = size >= 256 ? 0 : size
    head[e + 2] = 0 // palette
    head[e + 3] = 0 // reserved
    head.writeUInt16LE(1, e + 4) // planes
    head.writeUInt16LE(32, e + 6) // bpp
    head.writeUInt32LE(png.length, e + 8)
    head.writeUInt32LE(offset, e + 12)
    offset += png.length
  })
  return Buffer.concat([head, ...images.map((i) => i.png)])
}

/** Reads width/height/colour type of a PNG and checks every chunk CRC. Throws on malformed data. */
export function inspectPng(buf) {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('bad PNG signature')
  let off = 8
  let info = null
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const body = buf.subarray(off + 4, off + 8 + len)
    if (crc32(body) !== buf.readUInt32BE(off + 8 + len)) throw new Error(`bad CRC in ${type}`)
    if (type === 'IHDR') info = { width: body.readUInt32BE(4), height: body.readUInt32BE(8), colorType: body[13] }
    if (type === 'IDAT') idat.push(body.subarray(4))
    off += 12 + len
  }
  if (!info) throw new Error('no IHDR')
  const ch = info.colorType === 6 ? 4 : 3
  const raw = inflateSync(Buffer.concat(idat))
  if (raw.length !== info.height * (info.width * ch + 1)) throw new Error('IDAT size mismatch')
  return info
}

/** Parses an ICO directory and validates each embedded PNG against its entry. */
export function inspectIco(buf) {
  if (buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) throw new Error('not an icon file')
  const count = buf.readUInt16LE(4)
  const entries = []
  for (let i = 0; i < count; i++) {
    const e = 6 + 16 * i
    const size = buf[e] || 256
    const len = buf.readUInt32LE(e + 8)
    const off = buf.readUInt32LE(e + 12)
    if (off + len > buf.length) throw new Error(`entry ${i} out of bounds`)
    const png = inspectPng(buf.subarray(off, off + len))
    if (png.width !== size || png.height !== (buf[e + 1] || 256)) throw new Error(`entry ${i}: header ${size} vs PNG ${png.width}`)
    entries.push({ size, bpp: buf.readUInt16LE(e + 6), bytes: len })
  }
  return entries
}
