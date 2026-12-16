// “价格不对”生成的算例码：把报名内容编码成一段文字，教务在后台粘贴即可变成算例
import type { QuoteInput } from '../engine/types'
export function encodeCase(i: QuoteInput) {
  const s = JSON.stringify({ d: i.payDate, c: i.courseIds, p: i.personal ?? [], ...(i.entryGrade && Object.keys(i.entryGrade).length ? { e: i.entryGrade } : {}), ...(i.grade ? { g: i.grade } : {}) })
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)))
}
export function parseCaseText(text: string): { input: QuoteInput; expected?: number } | null {
  const m = text.match(/算例码[:：]\s*([A-Za-z0-9+/=]+)/)
  if (!m) return null
  try {
    const bytes = Uint8Array.from(atob(m[1]), ch => ch.charCodeAt(0))
    const o = JSON.parse(new TextDecoder().decode(bytes))
    const e = text.match(/应该是[:：]\s*([\d.]+)/)
    return { input: { payDate: o.d, courseIds: o.c, personal: o.p, ...(o.e ? { entryGrade: o.e } : {}), ...(o.g ? { grade: o.g } : {}) }, expected: e ? Number(e[1]) : undefined }
  } catch { return null }
}
