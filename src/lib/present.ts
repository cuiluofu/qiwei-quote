// 把计价结果整理成给家长看的内容：优惠分类汇总、课程摘要、文字报价。海报和文字共用这一份。
import type { PricingConfig, Quote, QuoteInput } from '../engine/types'

export const yuan = (n: number) => n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const md = (d: string) => `${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日`

export interface Plan {
  id: string
  name: string
  input: QuoteInput
  quote: Quote
  recommended: boolean
  lateTotal?: number   // 早报截止后的价格
  deadline?: string
}

function category(label: string) {
  if (label.startsWith('早报')) return '早报优惠'
  if (label.includes('科价')) return '多科连报优惠'
  if (label.includes('连报')) return '寒春连报优惠'
  if (label.includes('满额')) return '课时满额优惠'
  if (label.includes('优惠价') || label.includes('打包')) return '整期特价'
  return '其他优惠'
}

/** 各类优惠各省了多少（正数），按省得多少排序 */
export function savingsBreakdown(q: Quote): { label: string; amount: number }[] {
  const m = new Map<string, number>()
  for (const l of q.lines) for (const s of l.steps.slice(1)) {
    const d = s.before - s.after
    if (d > 0.004) m.set(category(s.label), (m.get(category(s.label)) ?? 0) + d)
  }
  for (const a of q.adjustments) m.set(a.label, (m.get(a.label) ?? 0) - a.amount)
  const r = q.beforeRounding - (q.manual ? q.manual.computed : q.total)
  if (r > 0.004) m.set('抹零', r)
  if (q.manual) {
    const d = q.manual.computed - q.total
    if (d) m.set(`老师调整（${q.manual.reason}）`, d)
  }
  return [...m].map(([label, amount]) => ({ label, amount: Math.round(amount * 100) / 100 }))
    .filter(x => x.amount !== 0).sort((a, b) => b.amount - a.amount)
}

const TERM: Record<string, string> = { winter: '寒假', spring: '春季', camp: '集训' }

/** “寒假：数学、物理（各 15 节）” 这样的摘要 */
export function courseSummary(cfg: PricingConfig, input: QuoteInput): string[] {
  const cs = cfg.courses.filter(c => input.courseIds.includes(c.id))
  const out: string[] = []
  for (const t of ['winter', 'spring', 'camp']) {
    const g = cs.filter(c => c.term === t)
    if (!g.length) continue
    const same = g.every(c => c.lessons === g[0].lessons)
    const names = g.map(c => c.name.replace(/^(初|高|[一二三四五六]年级)?[一二三]?(寒假|春季)?/, '') || c.subject)
    out.push(same
      ? `${TERM[t]}：${names.join('、')}（${g.length > 1 ? '各' : ''}${g[0].lessons} 节）`
      : `${TERM[t]}：${g.map((c, i) => `${names[i]} ${c.lessons} 节`).join('、')}`)
  }
  for (const p of input.personal ?? []) {
    const mode = cfg.personalModes.find(m => m.id === p.mode)?.name ?? p.mode
    out.push(`${mode}：${p.hours} 小时`)
  }
  return out
}

export interface Personalize { student?: string; school?: string; note?: string; today?: string }

/** 距截止还剩几天（含截止当天；当天 = 0） */
export function daysLeft(today: string, deadline: string) {
  return Math.round((Date.parse(deadline + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400e3)
}
/** 成交价相当于原价的几折，如 0.886 → “约 8.9 折”；不足 1% 的不显示 */
export function foldLabel(total: number, list: number) {
  if (!list || total >= list * 0.995) return ''
  const z = Math.round((total / list) * 100) / 10
  return `约 ${z % 1 === 0 ? z.toFixed(0) : z.toFixed(1)} 折`
}

export function quoteText(cfg: PricingConfig, plans: Plan[], gradeName: string, opt: Personalize = {}): string {
  const who = opt.student ? `${opt.student}家长您好，` : '家长您好，'
  const parts = [`${who}按${opt.student ? opt.student + '的' : ''}${gradeName}报名情况，专门帮您核算了一下：`]
  for (const p of plans) {
    const q = p.quote
    const lines = [`【${p.name}${p.recommended ? '（推荐）' : ''}】`, ...courseSummary(cfg, p.input)]
    lines.push(`原价 ${yuan(q.listTotal)} 元，现在报名应付 ${yuan(q.total)} 元，节省 ${yuan(q.savings)} 元` +
      (q.perLesson && q.totalLessons ? `，平均每节 ${yuan(q.perLesson)} 元。` : '。'))
    const b = savingsBreakdown(q)
    if (b.length) lines.push('优惠明细：' + b.map(x => `${x.label} ${yuan(x.amount)} 元`).join('；'))
    if (p.deadline && p.lateTotal) {
      const d = opt.today ? daysLeft(opt.today, p.deadline) : -1
      const left = d > 0 ? `（还剩 ${d} 天）` : d === 0 ? '（今天截止）' : ''
      lines.push(`${md(p.deadline)}前缴费享以上价格${left}，之后需付 ${yuan(p.lateTotal)} 元，多付 ${yuan(p.lateTotal - q.total)} 元。`)
    }
    parts.push(lines.join('\n'))
  }
  parts.push(opt.note?.trim() || '有任何问题随时问我。')
  return parts.join('\n\n')
}
