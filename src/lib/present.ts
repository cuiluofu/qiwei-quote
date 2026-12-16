// 把计价结果整理成给家长看的内容：优惠分类汇总、课程摘要、文字报价。海报和文字共用这一份。
import type { PricingConfig, Quote, QuoteInput } from '../engine/types'
import { TERMS, termName, TERM_NAME_RE, nextTerm } from '../engine/terms'
import { active } from '../engine/quote'

import { yuan, md } from '../engine/format'
export { yuan, md }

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
  if (label.includes('入班老生价')) return '老生沿用入班价'
  if (label.startsWith('早报')) return '早报优惠'
  if (label.includes('科价')) return '多科连报优惠'
  if (label.includes('连报')) return '同科连报优惠'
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


/** “寒假：数学、物理（各 15 节）” 这样的摘要 */
export function courseSummary(cfg: PricingConfig, input: QuoteInput): string[] {
  const cs = cfg.courses.filter(c => input.courseIds.includes(c.id))
  const out: string[] = []
  for (const t of TERMS.map(x => x.id)) {
    const g = cs.filter(c => c.term === t)
    if (!g.length) continue
    const same = g.every(c => c.lessons === g[0].lessons)
    const gname = (id: string) => cfg.grades.find(x => x.id === id)?.name ?? ''
    const names = g.map(c => stripGrade(c.name, gname(input.grade ?? c.grade), cfg.grades).replace(TERM_NAME_RE, '') || c.subject)
    out.push(same
      ? `${termName(t)}：${names.join('、')}（${g.length > 1 ? '各 ' : ''}${g[0].lessons} 节）`
      : `${termName(t)}：${g.map((c, i) => `${names[i]} ${c.lessons} 节`).join('、')}`)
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

/** 按方案自动生成的“老师寄语”候选句（都来自真实计算结果）。第 1–2 句拼起来作默认寄语。 */
export function noteCandidates(plans: Plan[], today: string, cfg?: PricingConfig): string[] {
  if (!plans.length) return []
  const out: string[] = []
  const rec = plans.find(p => p.recommended)
  if (plans.length > 1) {
    const withPer = plans.filter(p => p.quote.perLesson && p.quote.totalLessons)
    const best = rec ?? [...withPer].sort((a, b) => a.quote.perLesson! - b.quote.perLesson!)[0]
    if (best) {
      const others = withPer.filter(p => p !== best && p.quote.perLesson! > best.quote.perLesson! + 0.5)
      const worst = others.sort((a, b) => b.quote.perLesson! - a.quote.perLesson!)[0]
      out.push(worst
        ? `推荐${best.name}：平均每节 ${yuan(best.quote.perLesson!)} 元，比${worst.name}每节少 ${yuan(worst.quote.perLesson! - best.quote.perLesson!)} 元。`
        : `推荐${best.name}，结合孩子目前的情况最合适。`)
    }
  }
  const p = rec ?? plans[0]
  if (p.deadline && p.lateTotal) {
    const d = daysLeft(today, p.deadline)
    out.push(`${md(p.deadline)}前确认可以少付 ${yuan(p.lateTotal - p.quote.total)} 元${d > 0 ? `，还有 ${d} 天` : d === 0 ? '，今天是最后一天' : ''}，建议尽早定下来。`)
  }
  const cats = savingsBreakdown(p.quote).map(b => b.label)
  if (cats.includes('同科连报优惠')) out.push('前一期打基础、后一期接着跟，学习不断档，同科连报还多享一重优惠。')
  else if (cfg) {
    // 只报了前一期、且确实有对应的同科连报活动时，才建议接着报下一期
    const sel = cfg.courses.filter(c => p.input.courseIds.includes(c.id) && c.promo)
    for (const r of cfg.rules) {
      if (r.type !== 'crossTerm' || !active(r, p.input.payDate)) continue
      const [a, b] = r.terms
      if (sel.some(c => c.term === a && r.grades.includes(c.grade)) && !sel.some(c => c.term === b) && nextTerm(a) === b) {
        out.push(`${termName(a)}学完建议${termName(b)}接着跟上，同科连报还能再享优惠，可以一起考虑。`); break
      }
    }
  }
  if (cats.includes('多科连报优惠')) out.push('几科一起报，每节都更便宜，时间也好统一安排。')
  out.push('孩子的学习情况我会持续跟进，有任何问题随时找我。')
  return out
}
export const defaultNote = (plans: Plan[], today: string, cfg?: PricingConfig) => noteCandidates(plans, today, cfg).slice(0, 2).join('')

/** 课程名去掉开头的学生年级（“初二寒假数学”→“寒假数学”）。合班课“初一初二合班化学”去掉后还是年级开头，就保留原名 */
export function stripGrade(name: string, gradeName: string, grades: { name: string }[]): string {
  if (!gradeName || !name.startsWith(gradeName)) return name
  const rest = name.slice(gradeName.length)
  return grades.some(g => rest.startsWith(g.name)) ? name : rest
}
