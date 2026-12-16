// 草稿与已发布版本的差异，用教务看得懂的话列出来
import type { PricingConfig, Rule } from './types'
import { ruleTitle } from './validate'

import { termName } from './terms'
const TERM = new Proxy({} as Record<string, string>, { get: (_t, k: string) => termName(k) })
const show = (v: unknown) => v === undefined || v === '' ? '（空）' : typeof v === 'boolean' ? (v ? '是' : '否') : Array.isArray(v) ? v.join('、') : typeof v === 'object' ? JSON.stringify(v) : String(v)

const COURSE_FIELDS: Record<string, string> = { name: '名称', subject: '科目', term: '学期', lessons: '节数', unitPrice: '每节原价', promo: '参加优惠', countsForMulti: '计入科数', priceLock: '老生沿用入班价', alsoFor: '也对这些年级开放', syllabusId: '课程大纲', note: '备注' }
const RULE_FIELDS: Record<string, string> = { name: '名称', from: '开始日期', until: '截止日期', rate: '折扣', amountOff: '立减', total: '金额', tiers: '档位', grades: '年级', terms: '学期', subjects: '限定科目', courseIds: '课程', poolWithinStage: '同学段合并' }

export function diffConfig(a: PricingConfig, b: PricingConfig): string[] {
  const out: string[] = []
  if (a.rounding.mode !== b.rounding.mode || a.rounding.at !== b.rounding.at) out.push(`抹零方式：${show(a.rounding)} → ${show(b.rounding)}`)
  if (a.title !== b.title) out.push(`标题：${a.title} → ${b.title}`)
  const gname = (id: string) => b.grades.find(g => g.id === id)?.name ?? id
  const sylName = (id: unknown) => id ? (b.syllabi ?? []).concat(a.syllabi ?? []).find(s => s.id === id)?.name ?? String(id) : undefined
  const ac = new Map(a.courses.map(c => [c.id, c])), bc = new Map(b.courses.map(c => [c.id, c]))
  for (const [id, c] of bc) {
    const o = ac.get(id)
    if (!o) { out.push(`新增课程「${c.name}」${TERM[c.term]} ${c.lessons} 节 × ${c.unitPrice} 元`); continue }
    for (const [k, label] of Object.entries(COURSE_FIELDS)) {
      const get = (v: object) => (v as Record<string, unknown>)[k]
      const norm = (v: unknown) => k === 'syllabusId' ? sylName(v) : k === 'priceLock' ? !!v : k === 'alsoFor' ? ((v as string[] | undefined) ?? []).map(gname).join('、') || undefined : v
      const x = norm(get(o)), y = norm(get(c))
      if (show(x) !== show(y)) out.push(`「${c.name}」${label}：${show(x)} → ${show(y)}`)
    }
  }
  for (const [id, c] of ac) if (!bc.has(id)) out.push(`删除课程「${c.name}」`)
  const key = (r: Rule, i: number) => r.id ?? `${i}`
  const ar = new Map(a.rules.map((r, i) => [key(r, i), r])), br = new Map(b.rules.map((r, i) => [key(r, i), r]))
  for (const [k, r] of br) {
    const o = ar.get(k)
    if (!o || o.type !== r.type) { out.push(`新增${ruleTitle(b, r)}`); continue }
    for (const [f, label] of Object.entries(RULE_FIELDS)) {
      const x = (o as unknown as Record<string, unknown>)[f], y = (r as unknown as Record<string, unknown>)[f]
      if (JSON.stringify(x) !== JSON.stringify(y)) out.push(`${ruleTitle(b, r)} ${label}：${show(x)} → ${show(y)}`)
    }
  }
  for (const [k, r] of ar) if (!br.has(k) || br.get(k)!.type !== r.type) out.push(`删除${ruleTitle(a, r)}`)
  const ap = new Map(a.personalPrices.map(p => [`${p.grade}|${p.mode}`, p.hourly]))
  for (const p of b.personalPrices) {
    const o = ap.get(`${p.grade}|${p.mode}`)
    if (o !== p.hourly) out.push(`个性化课程 ${b.grades.find(g => g.id === p.grade)?.name}${b.personalModes.find(m => m.id === p.mode)?.name}：${o ?? '（无）'} → ${p.hourly} 元/小时`)
  }
  const as_ = new Map((a.syllabi ?? []).map(s => [s.id, s])), bs = new Map((b.syllabi ?? []).map(s => [s.id, s]))
  for (const [id, s] of bs) {
    const o = as_.get(id)
    if (!o) out.push(`新增大纲「${s.name}」`)
    else if (JSON.stringify(o) !== JSON.stringify(s)) out.push(`修改大纲「${s.name}」`)
  }
  for (const [id, s] of as_) if (!bs.has(id)) out.push(`删除大纲「${s.name}」`)
  const acs = new Map((a.cases ?? []).map(c => [c.id, c])), bcs = new Map((b.cases ?? []).map(c => [c.id, c]))
  for (const [id, c] of bcs) {
    const o = acs.get(id)
    if (!o) out.push(`新增算例「${c.desc}」应收 ${c.expected} 元`)
    else if (o.expected !== c.expected) out.push(`算例「${c.desc}」应收：${o.expected} → ${c.expected} 元`)
  }
  for (const [id, c] of acs) if (!bcs.has(id)) out.push(`删除算例「${c.desc}」`)
  return out
}
