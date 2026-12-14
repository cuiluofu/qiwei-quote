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

export function quoteText(cfg: PricingConfig, plans: Plan[], gradeName: string): string {
  const parts = [`家长您好，按${gradeName}的报名情况帮您核算了一下：`]
  for (const p of plans) {
    const q = p.quote
    const lines = [`【${p.name}${p.recommended ? '（推荐）' : ''}】`, ...courseSummary(cfg, p.input)]
    lines.push(`原价 ${yuan(q.listTotal)} 元，现在报名应付 ${yuan(q.total)} 元，节省 ${yuan(q.savings)} 元` +
      (q.perLesson && q.totalLessons ? `，平均每节 ${yuan(q.perLesson)} 元。` : '。'))
    const b = savingsBreakdown(q)
    if (b.length) lines.push('优惠明细：' + b.map(x => `${x.label} ${yuan(x.amount)} 元`).join('；'))
    if (p.deadline && p.lateTotal) lines.push(`${md(p.deadline)}前缴费享以上价格，之后需付 ${yuan(p.lateTotal)} 元。`)
    parts.push(lines.join('\n'))
  }
  parts.push('有任何问题随时问我。')
  return parts.join('\n\n')
}
