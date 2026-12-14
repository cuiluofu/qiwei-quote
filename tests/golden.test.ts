import { describe, it, expect } from 'vitest'
import cases from './golden-cases.json'
import config from '../src/config/2027-winter-spring.json'
import { quote } from '../src/engine/quote'
import type { PricingConfig } from '../src/engine/types'

// 基准算例：金额由教务确认。不得为了让测试通过而修改 expected，改动须经负责人同意。
describe('基准算例', () => {
  for (const c of cases as any[]) {
    it(`#${c.id} ${c.desc}`, () => {
      const q = quote(config as PricingConfig, { payDate: c.payDate, courseIds: c.courseIds, personal: c.personal })
      expect(q.warnings).toEqual([])
      expect(q.total).toBe(c.expected)
    })
  }
})

import { suggest } from '../src/engine/suggest'
describe('推荐', () => {
  it('初二数物两科：推荐加一科、寒春连报、早报对比', () => {
    const s = suggest(config as PricingConfig, { payDate: '2026-12-15', courseIds: ['g8-winter-数学', 'g8-winter-物理'] })
    const kinds = s.map(x => x.kind)
    expect(kinds).toContain('addSubject')
    expect(kinds).toContain('crossTerm')
    const eb = s.find(x => x.kind === 'earlyBird')!
    expect(eb.quote.total).toBe(3180)
    expect(eb.extraPay).toBe(255) // 3180 - 2925（抹零后）
  })
  it('一对一 19 小时：推荐凑满 20 小时，多付 48 元', () => {
    const s = suggest(config as PricingConfig, { payDate: '2026-12-15', courseIds: [], personal: [{ grade: 'g8', mode: '1v1', hours: 19 }] })
    const v = s.find(x => x.kind === 'volume')!
    expect(v.extraPay).toBe(48)
  })
})
