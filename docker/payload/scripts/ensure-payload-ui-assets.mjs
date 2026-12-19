import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { deflateSync } from 'node:zlib'

// Payload UI 3.94.2 references metadata and stylesheet files omitted from its
// published dist. Supply fallbacks only when those files are missing.
const uiDistDir = path.resolve('node_modules/@payloadcms/ui/dist')
const assetsDir = path.join(uiDistDir, 'assets')
mkdirSync(assetsDir, { recursive: true })

const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#17202d"/><path d="M17 50V14h20c10 0 16 5 16 14S47 42 37 42H27v8H17zm10-17h10c4 0 6-2 6-5s-2-5-6-5H27v10z" fill="#fff"/></svg>`

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const typeAndData = Buffer.concat([Buffer.from(type), data])
  const header = Buffer.alloc(4)
  header.writeUInt32BE(data.length)
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(typeAndData))
  return Buffer.concat([header, typeAndData, checksum])
}

function png(color) {
  const width = 64
  const height = 64
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6

  const pixels = Buffer.alloc(height * (width * 4 + 1))
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = y * (width * 4 + 1) + 1 + x * 4
      pixels.set(color, offset)
    }
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

const assets = new Map([
  ['payload-favicon.svg', Buffer.from(svgIcon)],
  ['payload-favicon-dark.png', png([23, 32, 45, 255])],
  ['payload-favicon-light.png', png([255, 255, 255, 255])],
  ['static-og-image.png', png([23, 32, 45, 255])],
])

for (const [filename, contents] of assets) {
  const target = path.join(assetsDir, filename)
  if (!existsSync(target)) writeFileSync(target, contents)
}

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name)
    return entry.isDirectory() ? walk(entryPath) : entryPath.endsWith('.js') ? [entryPath] : []
  })
}

for (const modulePath of walk(uiDistDir)) {
  const source = readFileSync(modulePath, 'utf8')
  const imports = source.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+\.(?:scss|css))['"]/g)
  for (const [, specifier] of imports) {
    const stylePath = path.resolve(path.dirname(modulePath), specifier)
    if (!existsSync(stylePath)) {
      mkdirSync(path.dirname(stylePath), { recursive: true })
      writeFileSync(stylePath, '/* Payload UI package omitted this optional component stylesheet. */\n')
    }
  }
}
