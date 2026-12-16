// 把粘贴进来的大纲文字（或 PDF 抽出的文字）拆成“课程安排”。规则尽量宽松，拆错了老师在表单里改。
import type { SyllabusUnit } from '../engine/types'

const CN: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
/** “十二”“12”→ 12 */
export function cnNum(s: string): number | undefined {
  if (/^\d+$/.test(s)) return Number(s)
  if (!/^[一二三四五六七八九十]+$/.test(s)) return undefined
  if (s === '十') return 10
  if (s.startsWith('十')) return 10 + CN[s[1]]
  if (s.endsWith('十')) return CN[s[0]] * 10
  if (s.length === 3) return CN[s[0]] * 10 + CN[s[2]]
  return CN[s[0]]
}

// 行首的课次标记：第1次课 / 第一节 / 第 10-11 讲 / 第三课时 / 1-3 / 十二
const MARK = /^\s*(?:第\s*([0-9一二三四五六七八九十]+)\s*(?:[-–~～至到]\s*([0-9一二三四五六七八九十]+))?\s*(?:次课|课时|节课?|讲|课|次)|([0-9]{1,2})\s*[-–~～]\s*([0-9]{1,2})(?=\s)|([一二三四五六七八九十]{1,3})(?=\s))\s*/
const HEADER = /^(课次|上课章节|上课内容|核心内容|内容|知识点|核心知识点|课时|所属章节|章节|中考题型及占比)$/
/** 表头行（“课次 上课章节 上课内容”）和页码，跳过 */
const skip = (l: string) => /^(-\s*\d+\s*-|\d+)$/.test(l) || l.split(' ').every(w => HEADER.test(w))

export interface ParseResult { units: SyllabusUnit[]; intro: string[] }

/** 文字 → 课程安排。每遇到一个课次标记开新的一行；标记后面的文字当标题，后续行当要点 */
export function parseSyllabusText(text: string): ParseResult {
  const one = (x: string) => x.replace(/\s+/g, ' ').trim()
  const lines = text.split(/\r?\n/).map(l => l.replace(/\t/g, '  ').trim()).filter(l => l && !skip(one(l)))
  const units: SyllabusUnit[] = []
  const intro: string[] = []
  let cur: SyllabusUnit | undefined
  for (const line of lines) {
    const m = line.match(MARK)
    const flat = one(line)
    if (m) {
      const a = cnNum(m[1] ?? m[3] ?? m[5]), b = cnNum(m[2] ?? m[4] ?? '')
      const range = a === undefined ? line.slice(0, m[0].length).trim() : b && b !== a ? `第 ${a}–${b} 节` : `第 ${a} 节`
      const rest = line.slice(m[0].length).trim()
      // 标题和内容之间通常隔着好几个空格（表格的两列）；单个空格是标题自己的，如“Unit 1”
      const [title, ...more] = rest.split(/\s{2,}|[；;]/).map(one).filter(Boolean)
      cur = { range, title: title ?? '', points: more.length ? [more.join(' ')] : [] }
      units.push(cur)
    } else if (cur) {
      if (!cur.title) cur.title = flat
      else cur.points.push(...flat.split(/[；;]/).map(one).filter(Boolean))
    } else intro.push(flat)
  }
  for (const u of units) u.points = u.points.map(p => p.replace(/^[0-9]+[.、)）]\s*/, '').replace(/[（(]☆+[)）]|[。.；;]$/g, '').trim()).filter(Boolean)
  return { units, intro }
}
