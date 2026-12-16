import type { PricingConfig, QuoteInput, Quote, EarlyBirdRule, CrossTermRule, VolumeRule, MultiSubjectRule } from './types'
import { quote, active } from './quote'
import { asStudent, openTo } from './courses'

export interface Suggestion {
  kind: 'addSubject' | 'crossTerm' | 'volume' | 'earlyBird'
  title: string        // 给老师看的一句话
  detail: string
  input: QuoteInput    // 采纳后的报名内容
  quote: Quote
  extraPay: number     // 比当前多付（早报类为“晚报多付”）
}

import { yuan, md, addDays } from './format'
import { termName, pairShort } from './terms'
/** 金额格式：千分位，最多两位小数 */
export const money = yuan
/** 多付/少付的说法，避免出现“多付 -6770 元” */
export const payPhrase = (d: number) => d > 0 ? `多付 ${money(d)} 元` : d < 0 ? `反而少付 ${money(-d)} 元` : '总价不变'
/** 平均每节的变化，按方向说“降到/升到” */
const perLessonPhrase = (from: number, to: number) =>
  from === to ? '' : `全部课程平均每节从 ${money(from)} 元${to < from ? '降到' : '升到'} ${money(to)} 元`

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x))

/** 早报截止后第二天缴费的报价；没有早报截止日时为 undefined。海报“截止后多付”和推荐共用 */
export function lateQuote(cfg: PricingConfig, input: QuoteInput): { deadline: string; quote: Quote } | undefined {
  const dl = earlyBirdDeadline(cfg, input)
  return dl ? { deadline: dl, quote: quote(cfg, { ...input, payDate: addDays(dl, 1) }) } : undefined
}

/** 当前报名适用的最早早报截止日 */
export function earlyBirdDeadline(cfg: PricingConfig, input: QuoteInput): string | undefined {
  const courses = cfg.courses.filter(c => input.courseIds.includes(c.id) && c.promo).map(c => asStudent(c, input.grade))
  const ds = cfg.rules.filter((r): r is EarlyBirdRule => r.type === 'earlyBird')
    .filter(r => active(r, input.payDate) && r.until && courses.some(c => r.grades.includes(c.grade) && r.terms.includes(c.term)))
    .map(r => r.until!)
  return ds.sort()[0]
}

export function suggest(cfg: PricingConfig, input: QuoteInput): Suggestion[] {
  const base = quote(cfg, input)
  const out: Suggestion[] = []
  const sel = cfg.courses.filter(c => input.courseIds.includes(c.id)).map(c => asStudent(c, input.grade))
  const promoSel = sel.filter(c => c.promo)
  const mk = (kind: Suggestion['kind'], title: string, detail: (q: Quote, d: number) => string, next: QuoteInput) => {
    const q = quote(cfg, next)
    const d = q.total - base.total
    out.push({ kind, title, detail: detail(q, d), input: next, quote: q, extraPay: d })
  }

  // 1. 再加一科：能升到下一档多科价时
  const groups = new Set(promoSel.filter(c => c.countsForMulti).map(c => `${c.grade}|${c.term}`))
  for (const g of groups) {
    const [grade, term] = g.split('|')
    const rule = cfg.rules.find((r): r is MultiSubjectRule => r.type === 'multiSubject' && r.grade === grade && r.term === term && active(r, input.payDate))
    if (!rule) continue
    const have = new Set(promoSel.filter(c => c.grade === grade && c.term === term && c.countsForMulti).map(c => c.subject))
    const better = rule.tiers.some(t => t.minSubjects === have.size + 1)
    if (!better) continue
    // 候选：同年级同学期还没报的科目，每科取一门；挑“新增部分每节最便宜”的那门（节数不同的科目也公平比较）
    const seen = new Set<string>()
    // 本年级的课优先，合班课其次
    const pool = [...cfg.courses].sort((a, b) => Number(a.grade !== grade) - Number(b.grade !== grade))
    const cands = pool.filter(c => openTo(c, grade) && c.term === term && c.promo && c.countsForMulti && !have.has(c.subject)
      && !input.courseIds.includes(c.id) && !seen.has(c.subject) && seen.add(c.subject))
    if (!cands.length) continue
    const scored = cands.map(c => ({ c, q: quote(cfg, { ...input, courseIds: [...input.courseIds, c.id] }) }))
    const marginal = (x: { c: { lessons: number }; q: Quote }) => (x.q.total - base.total) / Math.max(1, x.c.lessons)
    scored.sort((a, b) => marginal(a) - marginal(b))
    const cand = scored[0].c
    mk('addSubject', `${termName(term)}再加${cand.subject}，升到 ${have.size + 1} 科价`,
      (q, d) => [
        `${payPhrase(d)}，多上 ${cand.lessons} 节`,
        d > 0 ? `新增部分平均每节 ${money(+(d / cand.lessons).toFixed(2))} 元` : '',
        base.perLesson != null && q.perLesson != null ? perLessonPhrase(base.perLesson, q.perLesson) : '',
      ].filter(Boolean).join('；'),
      { ...input, courseIds: [...input.courseIds, cand.id] })
  }

  // 2. 同科连报（寒+春、暑+秋……按规则里配的两期）
  for (const r of cfg.rules.filter((r): r is CrossTermRule => r.type === 'crossTerm' && active(r, input.payDate))) {
    const [t1, t2] = r.terms
    const add: string[] = []
    for (const c of promoSel) {
      if (!r.grades.includes(c.grade) || (r.subjects && !r.subjects.includes(c.subject))) continue
      const other = c.term === t1 ? t2 : c.term === t2 ? t1 : undefined
      if (!other) continue
      if (promoSel.some(x => x.grade === c.grade && x.term === other && x.subject === c.subject)) continue
      const same = (x: typeof c) => x.term === other && x.subject === c.subject && x.promo
      const o = cfg.courses.find(x => x.grade === c.grade && same(x)) ?? cfg.courses.find(x => openTo(x, c.grade) && same(x))
      if (o && !add.includes(o.id) && !input.courseIds.includes(o.id)) add.push(o.id)
    }
    if (!add.length) continue
    const names = cfg.courses.filter(c => add.includes(c.id)).map(c => c.name).join('、')
    const perk = `${r.rate ? ` ${+(r.rate * 100).toFixed(1)} 折` : ''}${r.amountOff ? ` 立减 ${money(r.amountOff)} 元` : ''}${r.until ? `，优惠截止 ${md(r.until)}` : ''}`
    const nextIds = [...input.courseIds, ...add]
    // 和“再加一科”加的是同一门课时，合并成一条，不重复推荐
    const dup = out.find(o => o.kind === 'addSubject' && sameSet(o.input.courseIds, nextIds))
    if (dup) {
      dup.title += '，还能享同科连报'
      dup.detail += `；${pairShort(r.terms)}同科连报享${perk}`
      continue
    }
    mk('crossTerm', `同科${pairShort(r.terms)}连报：加报${names}`, (_q, d) => `${payPhrase(d)}，连报科目享${perk}`,
      { ...input, courseIds: nextIds })
  }

  // 3. 个性化课程凑门槛（差 3 小时以内）
  const vol = cfg.rules.find((r): r is VolumeRule => r.type === 'volume')
  if (vol && input.personal?.length) {
    const hours = input.personal.reduce((s, p) => s + p.hours, 0)
    const next = [...vol.tiers].sort((a, b) => a.minHours - b.minHours).find(t => t.minHours > hours)
    if (next && next.minHours - hours <= 3) {
      const gap = next.minHours - hours
      const personal = input.personal.map((p, i) => i === 0 ? { ...p, hours: p.hours + gap } : p)
      mk('volume', `再加 ${gap} 小时，满 ${next.minHours} 小时享 ${+(next.rate * 100).toFixed(1)} 折`,
        (_q, d) => d > 0 ? `只需多付 ${money(d)} 元，就能多上 ${gap} 小时` : `${payPhrase(d)}，还能多上 ${gap} 小时`, { ...input, personal })
    }
  }

  // 4. 早报截止前后对比
  const lt = lateQuote(cfg, input)
  if (lt) {
    const { deadline: dl, quote: late } = lt
    const d = late.total - base.total
    if (d > 0) out.push({ kind: 'earlyBird', title: `${md(dl)}前缴费享早报价`, detail: `${md(dl)}之后缴费需付 ${money(late.total)} 元，多付 ${money(d)} 元`,
      input: { ...input, payDate: addDays(dl, 1) }, quote: late, extraPay: d })
  }
  return out
}
