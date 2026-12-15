// 暑假、秋季：和寒假、春季同样能算多科价、早报、同科连报、推荐和文案
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig, ClassCourse, Rule } from '../src/engine/types'
import { quote } from '../src/engine/quote'
import { suggest } from '../src/engine/suggest'
import { validate } from '../src/engine/validate'
import { diffConfig } from '../src/engine/diff'
import { courseSummary, savingsBreakdown, noteCandidates, quoteText, type Plan } from '../src/lib/present'

const SUBJ = ['语文', '数学', '英语']
function withSummerAutumn(): PricingConfig {
  const c = JSON.parse(JSON.stringify(raw)) as PricingConfig
  const mk = (term: 'summer' | 'autumn', s: string, lessons: number): ClassCourse => ({
    id: `g8-${term}-${s}`, grade: 'g8', term, subject: s, name: `初二${term === 'summer' ? '暑假' : '秋季'}${s}`,
    lessons, unitPrice: 150, promo: true, countsForMulti: true })
  c.courses.push(...SUBJ.map(s => mk('summer', s, 12)), ...SUBJ.map(s => mk('autumn', s, 16)))
  const rules: Rule[] = [
    { id: 'ms-s', type: 'multiSubject', name: '多科价', grade: 'g8', term: 'summer', tiers: [{ minSubjects: 1, off: 0 }, { minSubjects: 2, off: 5 }, { minSubjects: 3, off: 10 }] },
    { id: 'ms-a', type: 'multiSubject', name: '多科价', grade: 'g8', term: 'autumn', tiers: [{ minSubjects: 1, off: 0 }, { minSubjects: 2, off: 5 }, { minSubjects: 3, off: 10 }] },
    { id: 'eb-sa', type: 'earlyBird', name: '早报', grades: ['g8'], terms: ['summer', 'autumn'], rate: 0.9, from: '2027-05-01', until: '2027-06-30' },
    { id: 'ct-sa', type: 'crossTerm', name: '同科暑秋连报', grades: ['g8'], terms: ['summer', 'autumn'], rate: 0.95, from: '2027-05-01', until: '2027-07-31' },
  ]
  c.rules.push(...rules)
  return c
}
const D = '2027-06-15'
const plan = (c: PricingConfig, ids: string[], date = D): Plan =>
  ({ id: 'x', name: '方案A', input: { payDate: date, courseIds: ids }, quote: quote(c, { payDate: date, courseIds: ids }), recommended: false })

describe('暑假 / 秋季', () => {
  it('配置检查不报错', () => {
    expect(validate(withSummerAutumn()).filter(i => i.level === 'error')).toEqual([])
  })

  it('暑假两科：多科价 + 早报 9 折', () => {
    const c = withSummerAutumn()
    const q = quote(c, { payDate: D, courseIds: ['g8-summer-语文', 'g8-summer-数学'] })
    expect(q.listTotal).toBe(2 * 12 * 150)
    expect(q.total).toBe(Math.floor(2 * 12 * 145 * 0.9)) // 3132
  })

  it('暑假+秋季同科连报：两期该科都打 95 折，不同科不打', () => {
    const c = withSummerAutumn()
    const ids = ['g8-summer-数学', 'g8-autumn-数学', 'g8-autumn-英语']
    const q = quote(c, { payDate: D, courseIds: ids })
    // 暑假数学 1 科：12×150；秋季 2 科：16×145 ×2；早报 0.9 全部；连报 0.95 只打数学两期
    const exp = 12 * 150 * 0.9 * 0.95 + 16 * 145 * 0.9 * 0.95 + 16 * 145 * 0.9
    expect(q.total).toBe(Math.floor(exp))
    expect(savingsBreakdown(q).map(b => b.label)).toContain('同科连报优惠')
  })

  it('过了早报截止日不再打早报折扣，连报还在', () => {
    const c = withSummerAutumn()
    const q = quote(c, { payDate: '2027-07-10', courseIds: ['g8-summer-数学', 'g8-autumn-数学'] })
    expect(q.total).toBe(Math.floor((12 * 150 + 16 * 150) * 0.95))
  })

  it('寒假、春季的老规则不会作用到暑假、秋季', () => {
    const c = withSummerAutumn()
    c.rules = c.rules.filter(r => !['eb-sa', 'ct-sa', 'ms-s', 'ms-a'].includes(r.id))
    const q = quote(c, { payDate: '2026-12-20', courseIds: ['g8-summer-语文', 'g8-summer-数学', 'g8-autumn-语文'] })
    expect(q.total).toBe(Math.floor(2 * 12 * 150 + 16 * 150))
  })

  it('推荐：标题写“暑假再加…”“同科暑秋连报”，早报截止提醒正常', () => {
    const c = withSummerAutumn()
    const s = suggest(c, { payDate: D, courseIds: ['g8-summer-语文', 'g8-summer-数学'] })
    const titles = s.map(x => x.title).join('\n')
    expect(titles).toMatch(/^暑假再加英语，升到 3 科价/m)
    expect(titles).toMatch(/同科暑秋连报：加报初二秋季语文、初二秋季数学/)
    expect(titles).toMatch(/6 月 30 日前缴费享早报价/)
  })

  it('文字摘要按学期分组，学期名不重复出现在课程名里', () => {
    const c = withSummerAutumn()
    const lines = courseSummary(c, { payDate: D, courseIds: ['g8-summer-语文', 'g8-autumn-数学', 'g8-autumn-英语'] })
    expect(lines[0]).toBe('暑假：语文（12 节）')
    expect(lines[1]).toBe('秋季：数学、英语（各 16 节）')
    const t = quoteText(c, [plan(c, ['g8-summer-语文'])], '初二')
    expect(t).toContain('暑假：语文')
  })

  it('寄语：只报暑假时建议秋季接着报；已连报时说学习不断档', () => {
    const c = withSummerAutumn()
    expect(noteCandidates([plan(c, ['g8-summer-语文'])], D, c).join()).toContain('暑假学完建议秋季接着跟上')
    expect(noteCandidates([plan(c, ['g8-summer-语文', 'g8-autumn-语文'])], D, c).join()).toContain('学习不断档')
    // 没有对应连报活动时，不乱说“还能再享优惠”
    const c2 = withSummerAutumn(); c2.rules = c2.rules.filter(r => r.id !== 'ct-sa')
    expect(noteCandidates([plan(c2, ['g8-summer-语文'])], D, c2).join()).not.toContain('连报')
  })

  it('后台变更对比里写“暑假”', () => {
    const a = JSON.parse(JSON.stringify(raw)) as PricingConfig, b = withSummerAutumn()
    expect(diffConfig(a, b).join('\n')).toMatch(/暑假 12 节/)
  })
})
