// 算钱逻辑核对：改价是否生效、各类活动边界、旧数据兼容
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { quote } from '../src/engine/quote'
import { normalizeConfig } from '../src/engine/normalize'

const fresh = () => JSON.parse(JSON.stringify(raw)) as PricingConfig
const q = (c: PricingConfig, payDate: string, courseIds: string[]) => quote(c, { payDate, courseIds })
const course = (c: PricingConfig, id: string) => c.courses.find(x => x.id === id)!

describe('改课程原价会真正影响成交价', () => {
  it('初三寒假语文单科：原价改成 130，12 月 27 日前 = 15×130×0.92 = 1794', () => {
    const c = fresh(); course(c, 'g9-winter-语文').unitPrice = 130
    const r = q(c, '2026-12-20', ['g9-winter-语文'])
    expect(r.listTotal).toBe(1950); expect(r.total).toBe(1794)
  })
  it('初三寒假语文+数学两科：原价都改成 130，两科价每节减 4 = 126', () => {
    const c = fresh(); course(c, 'g9-winter-语文').unitPrice = 130; course(c, 'g9-winter-数学').unitPrice = 130
    const r = q(c, '2026-12-20', ['g9-winter-语文', 'g9-winter-数学'])
    expect(r.total).toBe(Math.floor(2 * 15 * 126 * 0.92)) // 3477.6 → 3477
  })
  it('原价不会再出现“原价 18000、成交 1656”这种对不上的情况', () => {
    const c = fresh(); course(c, 'g9-winter-语文').unitPrice = 1200
    const r = q(c, '2026-12-20', ['g9-winter-语文'])
    expect(r.total).toBe(Math.floor(15 * 1200 * 0.92))
    expect(r.savings).toBe(r.listTotal - r.total)
  })
  it('校长班改价直接生效，且不参加任何优惠', () => {
    const c = fresh(); course(c, 'g8-winter-校长班数学').unitPrice = 190
    expect(q(c, '2026-12-20', ['g8-winter-校长班数学']).total).toBe(15 * 190)
  })
})

describe('多科价', () => {
  it('寒假、春季分开数科数', () => {
    const c = fresh()
    // 寒假 1 科 + 春季 1 科 → 都按 1 科价
    const r = q(c, '2027-01-20', ['g8-winter-数学', 'g8-spring-物理'])
    expect(r.total).toBe(Math.floor((15 * 110 + 18 * 110)))
  })
  it('4 科及以上同 3 科价（初二寒假 4 科 = 每节 102）', () => {
    const c = fresh()
    const r = q(c, '2027-01-20', ['g8-winter-语文', 'g8-winter-数学', 'g8-winter-英语', 'g8-winter-物理'])
    expect(r.total).toBe(4 * 15 * 102)
  })
  it('校长班数学不计入科数：校长班数学 + 英语 + 物理 = 2 科价', () => {
    const c = fresh()
    const r = q(c, '2027-01-20', ['g8-winter-校长班数学', 'g8-winter-英语', 'g8-winter-物理'])
    expect(r.total).toBe(15 * 180 + 2 * 15 * 106)
  })
  it('同一科的两门课（初三春季物理自招 + 等级考）只算一科', () => {
    const c = fresh()
    const r = q(c, '2027-02-20', ['g9-spring-物理', 'g9-spring-物理等级考'])
    expect(r.total).toBe((11 + 4) * 120)
  })
  it('多科价截止后恢复原价：初二寒假两科 1 月 26 日 = 2×15×110', () => {
    expect(q(fresh(), '2027-01-26', ['g8-winter-数学', 'g8-winter-物理']).total).toBe(3300)
  })
})

describe('早报与连报', () => {
  it('截止当天仍享早报，第二天不享', () => {
    const c = fresh()
    expect(q(c, '2026-12-31', ['g8-winter-数学']).total).toBe(Math.floor(1650 * 0.92))
    expect(q(c, '2027-01-01', ['g8-winter-数学']).total).toBe(1650)
  })
  it('同科寒春连报 95 折只打两期都报的科目', () => {
    const c = fresh()
    const r = q(c, '2027-01-20', ['g8-winter-数学', 'g8-spring-数学', 'g8-winter-物理'])
    // 寒假两科 106/节；数学两期都报 95 折；物理只报寒假不打
    expect(r.total).toBe(Math.floor(15 * 106 * 0.95 + 18 * 110 * 0.95 + 15 * 106))
  })
  it('高三寒春连报立减 180 在折扣之后：(1500+2800)×0.92−180 = 3776', () => {
    expect(q(fresh(), '2026-12-27', ['g12-winter-数学', 'g12-spring-数学']).total).toBe(3776)
  })
  it('高三春考班不和数学配对立减', () => {
    const r = q(fresh(), '2027-01-20', ['g12-winter-数学', 'g12-spring-数学春考'])
    expect(r.total).toBe(1500 + 2200)
  })
})

describe('特价与打包', () => {
  it('物化自招集训两科打包 1500，单科 800', () => {
    const c = fresh()
    expect(q(c, '2027-03-01', ['g9-camp-物理自招集训']).total).toBe(800)
    expect(q(c, '2027-03-01', ['g9-camp-物理自招集训', 'g9-camp-化学自招集训']).total).toBe(1500)
    expect(q(c, '2027-04-26', ['g9-camp-物理自招集训', 'g9-camp-化学自招集训']).total).toBe(1800)
  })
  it('4–6 年级春季英语整期 1380，12 月 20 日前再 92 折', () => {
    const c = fresh()
    expect(q(c, '2026-12-20', ['p5-spring-英语语法与阅读']).total).toBe(Math.floor(1380 * 0.92))
    expect(q(c, '2027-03-08', ['p5-spring-英语语法与阅读']).total).toBe(1500)
  })
})

describe('旧数据兼容', () => {
  it('旧格式（多科价写绝对价）转换后，所有算例结果不变', () => {
    const c = fresh()
    const old = JSON.parse(JSON.stringify(c)) as PricingConfig
    for (const r of old.rules) if (r.type === 'multiSubject') {
      const base = c.courses.find(x => x.grade === r.grade && x.term === r.term && x.promo)!.unitPrice
      r.tiers = r.tiers.map(t => ({ minSubjects: t.minSubjects, unitPrice: base - t.off } as any))
    }
    const n = normalizeConfig(old)
    for (const k of c.cases ?? []) {
      expect(quote(n, { payDate: k.payDate, courseIds: k.courseIds, personal: k.personal }).total).toBe(k.expected)
      expect(quote(old, { payDate: k.payDate, courseIds: k.courseIds, personal: k.personal }).total).toBe(k.expected)
    }
  })
})
