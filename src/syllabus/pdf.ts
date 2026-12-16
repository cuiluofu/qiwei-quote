// 读 PDF（只在后台用，按需加载 pdf.js）：每页转成图片（原样发用），并抽出文字（套模板时自动拆分用）
import type { TextItem } from 'pdfjs-dist/types/src/display/api'

async function lib() {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs
}

export interface PdfResult { pages: Blob[]; text: string }

/** 图片宽度按 1500 像素出，够手机看清又不会太大 */
export async function readPdf(file: File, width = 1500): Promise<PdfResult> {
  const pdfjs = await lib()
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
  const pages: Blob[] = []
  const lines: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const base = page.getViewport({ scale: 1 })
    const vp = page.getViewport({ scale: width / base.width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height)
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise
    pages.push(await new Promise<Blob>((ok, bad) => canvas.toBlob(b => b ? ok(b) : bad(new Error('转图片失败')), 'image/jpeg', 0.85)))
    const tc = await page.getTextContent()
    lines.push(...layoutLines(tc.items.filter((x): x is TextItem => 'str' in x)))
  }
  return { pages, text: lines.join('\n') }
}

/** 按纵坐标把文字片段排成行；同一行里相隔较远的片段之间放两个空格（表示表格的不同列） */
export function layoutLines(items: { str: string; transform: number[]; width: number; height?: number }[]): string[] {
  const rows: { y: number; parts: { x: number; end: number; s: string }[] }[] = []
  for (const it of items) {
    if (!it.str.trim()) continue
    const x = it.transform[4], y = it.transform[5]
    const tol = Math.max(3, (it.height ?? 10) * 0.4)
    let row = rows.find(r => Math.abs(r.y - y) <= tol)
    if (!row) { row = { y, parts: [] }; rows.push(row) }
    row.parts.push({ x, end: x + it.width, s: it.str })
  }
  rows.sort((a, b) => b.y - a.y)
  return rows.map(r => {
    r.parts.sort((a, b) => a.x - b.x)
    let out = '', end = -Infinity
    for (const p of r.parts) {
      out += end === -Infinity ? p.s : (p.x - end > 12 ? '  ' : '') + p.s
      end = p.end
    }
    return out.trim()
  })
}

/** 图片文件压一压：长边超过 2000 像素就缩小，转成 JPEG */
export async function compressImage(file: File, max = 2000): Promise<Blob> {
  const img = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(img.width, img.height))
  if (k === 1 && file.size < 800_000) return file
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((ok, bad) => canvas.toBlob(b => b ? ok(b) : bad(new Error('压缩失败')), 'image/jpeg', 0.85))
}
