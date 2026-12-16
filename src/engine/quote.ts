import type {
  PricingConfig, QuoteInput, Quote, QuoteLine, Adjustment, ClassCourse, DateWindow,
  MultiSubjectRule, CoursePriceRule, BundleRule, EarlyBirdRule, CrossTermRule, VolumeRule,
} from './types'
import { asStudent } from './courses'

// 计价流水线（顺序固定）：原价 → 定价（多科价 / 整期特价 / 打包价）→ 折扣（早报、连报，相乘）→ 立减 → 抹零

const cents = (x: number) => Math.round(x * 100) / 100
export const active = (w: DateWindow, date: string) =>
  (!w.from || date >= w.from) && (!w.until || date <= w.until)

export function rateLabel(r: number) {
  // 0.92 → 92 折，0.9 → 9 折，0.95 → 95 折
  const n = +(r * 100).toFixed(1)
  return n % 10 === 0 ? `${n / 10} 折` : `${n} 折`
}

function applyRounding(cfg: PricingConfig, x: number) {
  if (cfg.rounding.mode === 'floor') return Math.floor(cents(x) + 1e-9)
  if (cfg.rounding.mode === 'round') return Math.round(cents(x))
  return cents(x)
}

export function quote(cfg: PricingConfig, input: QuoteInput): Quote {
  const date = input.payDate
  const byId = new Map(cfg.courses.map(c => [c.id, c]))
  const warnings: string[] = []
  const selected: ClassCourse[] = []
  const locked = new Map<string, { listUnit: number; gradeName: string }>()
  for (const id of input.courseIds) {
    const c = byId.get(id)
    if (!c) { warnings.push(`找不到课程 ${id}，未计入`); continue }
    selected.push(asStudent(lockedCourse(cfg, c, input.entryGrade?.[c.id], locked), input.grade))
  }
  const rules = cfg.rules
  const lines: QuoteLine[] = []
  const lineOf = new Map<string, QuoteLine>()

  // 1. 原价（锁价课程：先按本年级原价，再换成入班年级的价格）
  for (const c of selected) {
    const lk = locked.get(c.id)
    const listUnit = lk ? lk.listUnit : c.unitPrice
    const list = c.lessons * listUnit
    const line: QuoteLine = {
      key: c.id, name: c.name, qty: `${c.lessons} 节`, listTotal: list,
      steps: [{ label: `原价 ${c.lessons} 节 × ${listUnit} 元`, before: 0, after: list }], total: list,
    }
    if (lk) {
      const after = c.lessons * c.unitPrice
      line.steps.push({ label: `${lk.gradeName}入班老生价 ${c.lessons} 节 × ${c.unitPrice} 元`, before: list, after }); line.total = after
    }
    if (!c.promo) line.steps.push({ label: c.note ?? '不参加优惠活动', before: list, after: list })
    lines.push(line); lineOf.set(c.id, line)
  }
  const step = (l: QuoteLine, label: string, after: number) => {
    after = cents(after)
    l.steps.push({ label, before: l.total, after }); l.total = after
  }
  const promo = selected.filter(c => c.promo)

  // 2a. 多科阶梯价
  for (const r of rules.filter((r): r is MultiSubjectRule => r.type === 'multiSubject')) {
    if (!active(r, date)) continue
    const group = promo.filter(c => c.grade === r.grade && c.term === r.term && c.countsForMulti)
    const n = new Set(group.map(c => c.subject)).size
    const tier = [...r.tiers].sort((a, b) => b.minSubjects - a.minSubjects).find(t => n >= t.minSubjects)
    if (!tier) continue
    for (const c of group) {
      // 新格式：原价每节减 off；旧格式（未经 normalizeConfig）：绝对价 unitPrice
      const price = tier.off !== undefined ? Math.max(0, c.unitPrice - tier.off) : (tier.unitPrice ?? c.unitPrice)
      if (price === c.unitPrice) continue
      step(lineOf.get(c.id)!, `${n} 科价（每节减 ${cents(c.unitPrice - price)} 元）${c.lessons} 节 × ${price} 元`, c.lessons * price)
    }
  }
  // 2b. 整期特价
  for (const r of rules.filter((r): r is CoursePriceRule => r.type === 'coursePrice')) {
    const l = lineOf.get(r.courseId)
    if (!l || !active(r, date)) continue
    step(l, `${r.name} ${r.total} 元`, r.total)
  }
  // 2c. 打包价（按当前金额比例分摊）
  for (const r of rules.filter((r): r is BundleRule => r.type === 'bundle')) {
    if (!active(r, date) || !r.courseIds.every(id => lineOf.has(id))) continue
    const ls = r.courseIds.map(id => lineOf.get(id)!)
    const sum = ls.reduce((s, l) => s + l.total, 0)
    ls.forEach(l => step(l, `${r.name} 合计 ${r.total} 元，按比例分摊`, (l.total / sum) * r.total))
  }

  // 3a. 早报折扣
  for (const r of rules.filter((r): r is EarlyBirdRule => r.type === 'earlyBird')) {
    if (!active(r, date)) continue
    for (const c of promo) {
      if (!r.grades.includes(c.grade) || !r.terms.includes(c.term)) continue
      const l = lineOf.get(c.id)!
      step(l, `${r.name} ${rateLabel(r.rate)}`, l.total * r.rate)
    }
  }
  // 3b/4. 同科跨学期连报
  const adjustments: Adjustment[] = []
  for (const r of rules.filter((r): r is CrossTermRule => r.type === 'crossTerm')) {
    if (!active(r, date)) continue
    for (const g of r.grades) {
      const inTerm = (t: string) => promo.filter(c => c.grade === g && c.term === t && (!r.subjects || r.subjects.includes(c.subject)))
      const a = inTerm(r.terms[0]), b = inTerm(r.terms[1])
      const paired = [...new Set(a.map(c => c.subject))].filter(s => b.some(c => c.subject === s))
      for (const s of paired) {
        if (r.rate) for (const c of [...a, ...b].filter(c => c.subject === s)) {
          const l = lineOf.get(c.id)!
          step(l, `${r.name} ${rateLabel(r.rate)}`, l.total * r.rate)
        }
        if (r.amountOff) adjustments.push({ label: `${r.name}（${s}）`, amount: -r.amountOff })
      }
    }
  }

  // 个性化课程（一对一 ~ 小组课）
  const personal = input.personal ?? []
  const stageOf = (g: string) => cfg.grades.find(x => x.id === g)?.stage
  const vol = rules.find((r): r is VolumeRule => r.type === 'volume')
  const pLines: { line: QuoteLine; stage?: string; hours: number }[] = []
  for (const p of personal) {
    const price = cfg.personalPrices.find(x => x.grade === p.grade && x.mode === p.mode)
    if (!price) { warnings.push(`没有 ${p.grade} ${p.mode} 的价格`); continue }
    const gname = cfg.grades.find(x => x.id === p.grade)?.name ?? p.grade
    const mname = cfg.personalModes.find(x => x.id === p.mode)?.name ?? p.mode
    const list = p.hours * price.hourly
    const line: QuoteLine = {
      key: `${p.grade}-${p.mode}`, name: `${gname}${mname}`, qty: `${p.hours} 小时`, listTotal: list,
      steps: [{ label: `原价 ${p.hours} 小时 × ${price.hourly} 元`, before: 0, after: list }], total: list,
    }
    lines.push(line); pLines.push({ line, stage: stageOf(p.grade), hours: p.hours })
  }
  if (vol) {
    const groups = new Map<string, typeof pLines>()
    pLines.forEach((p, i) => {
      const k = vol.poolWithinStage ? String(p.stage) : String(i)
      groups.set(k, [...(groups.get(k) ?? []), p])
    })
    for (const g of groups.values()) {
      const hours = g.reduce((s, p) => s + p.hours, 0)
      const tier = [...vol.tiers].sort((a, b) => b.minHours - a.minHours).find(t => hours >= t.minHours)
      if (!tier) continue
      const why = vol.poolWithinStage && g.length > 1 ? `同学段合计 ${hours} 小时，` : ''
      g.forEach(p => step(p.line, `${why}${vol.name} ${rateLabel(tier.rate)}`, p.line.total * tier.rate))
    }
  }

  // 5. 汇总与抹零
  const listTotal = lines.reduce((s, l) => s + l.listTotal, 0)
  const adj = adjustments.reduce((s, a) => s + a.amount, 0)
  let beforeRounding: number, total: number
  if (cfg.rounding.at === 'line') {
    total = lines.reduce((s, l) => s + applyRounding(cfg, l.total), 0) + adj
    beforeRounding = cents(lines.reduce((s, l) => s + l.total, 0) + adj)
  } else {
    beforeRounding = cents(lines.reduce((s, l) => s + l.total, 0) + adj)
    total = applyRounding(cfg, beforeRounding)
  }
  const classLines = lines.filter(l => byId.has(l.key))
  const totalLessons = selected.reduce((s, c) => s + c.lessons, 0)
  const classSum = classLines.reduce((s, l) => s + l.total, 0) + adj
  const q: Quote = {
    lines, adjustments, listTotal, beforeRounding, total,
    savings: cents(listTotal - total), totalLessons,
    perLesson: totalLessons ? cents(classSum / totalLessons) : undefined, warnings,
  }
  if (input.manualTotal) {
    q.manual = { ...input.manualTotal, computed: total }
    q.total = input.manualTotal.amount
    q.savings = cents(listTotal - q.total)
  }
  return q
}

/** 锁价：按入班年级同科目的锁价课程定每节价（优先同学期）。找不到或就是本年级时不变。 */
function lockedCourse(cfg: PricingConfig, c: ClassCourse, entry: string | undefined,
  locked: Map<string, { listUnit: number; gradeName: string }>): ClassCourse {
  if (!c.priceLock || !entry || entry === c.grade) return c
  const cands = cfg.courses.filter(x => x.priceLock && x.grade === entry && x.subject === c.subject)
  const ref = cands.find(x => x.term === c.term) ?? cands[0]
  if (!ref || ref.unitPrice === c.unitPrice) return c
  locked.set(c.id, { listUnit: c.unitPrice, gradeName: cfg.grades.find(g => g.id === entry)?.name ?? entry })
  return { ...c, unitPrice: ref.unitPrice }
}
