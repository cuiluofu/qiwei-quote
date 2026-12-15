// 后台“新增规则”的默认值；算例带上老生入班年级
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { newRule } from '../src/admin/rules'
import { validate, runCase } from '../src/engine/validate'

const fresh = () => JSON.parse(JSON.stringify(raw)) as PricingConfig

describe('新增规则的默认值', () => {
  it('按年级实际有课的学期给默认值：初二有寒假、春季', () => {
    const c = fresh()
    const eb = newRule('earlyBird', c, 'g8'); expect(eb.type === 'earlyBird' && eb.terms).toEqual(['winter', 'spring'])
    const ct = newRule('crossTerm', c, 'g8'); expect(ct.type === 'crossTerm' && [ct.terms, ct.name]).toEqual([['winter', 'spring'], '同科寒春连报'])
  })
  it('年级只有暑假、秋季的课时，默认就是暑秋', () => {
    const c = fresh()
    c.courses = c.courses.filter(x => x.grade !== 'g8')
    c.courses.push({ id: 'a', grade: 'g8', term: 'summer', subject: '数学', name: '初二暑假数学', lessons: 12, unitPrice: 150, promo: true, countsForMulti: true },
      { id: 'b', grade: 'g8', term: 'autumn', subject: '数学', name: '初二秋季数学', lessons: 16, unitPrice: 150, promo: true, countsForMulti: true })
    const ct = newRule('crossTerm', c, 'g8'); expect(ct.type === 'crossTerm' && [ct.terms, ct.name]).toEqual([['summer', 'autumn'], '同科暑秋连报'])
    const ms = newRule('multiSubject', c, 'g8'); expect(ms.type === 'multiSubject' && ms.term).toBe('summer')
  })
  it('每种规则新建后 id 不重复', () => {
    const c = fresh()
    const ids = (['multiSubject', 'earlyBird', 'crossTerm', 'coursePrice', 'bundle', 'volume'] as const).map(t => newRule(t, c, 'g8').id)
    expect(new Set(ids).size).toBe(ids.length)
  })
  it('给已有多科价的年级学期再加一条，检查会拦住（不会重复打折）', () => {
    const c = fresh()
    c.rules.push(newRule('multiSubject', c, 'g7'))
    expect(validate(c).some(i => i.level === 'error' && i.msg.includes('时间重叠的多科价'))).toBe(true)
  })
})

describe('算例带老生入班年级', () => {
  it('校长班老生的算例按入班价核对', () => {
    const c = fresh()
    expect(runCase(c, { id: 'x', desc: '', payDate: '2026-12-20', courseIds: ['g9-winter-校长班数学'], entryGrade: { 'g9-winter-校长班数学': 'g7' }, expected: 2400 }).total).toBe(2400)
  })
})
