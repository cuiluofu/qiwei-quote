import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { validate } from '../src/engine/validate'
import { diffConfig } from '../src/engine/diff'

const fresh = () => JSON.parse(JSON.stringify(raw)) as PricingConfig
const errors = (c: PricingConfig) => validate(c).filter(i => i.level === 'error')

describe('发布前检查', () => {
  it('当前配置没有错误，所有算例都算对', () => {
    expect(errors(fresh())).toEqual([])
  })
  it('把 92 折写成 92 会被拦下', () => {
    const c = fresh()
    const r = c.rules.find(r => r.type === 'earlyBird')! as any
    r.rate = 92
    expect(errors(c).some(e => e.msg.includes('0.92'))).toBe(true)
  })
  it('三科价高于两科价会被拦下', () => {
    const c = fresh()
    const r = c.rules.find(r => r.type === 'multiSubject' && r.grade === 'g8')! as any
    r.tiers[2].off = 2  // 3 科每节只减 2 元，比 2 科的 4 元还少
    expect(errors(c).some(e => e.msg.includes('越贵'))).toBe(true)
  })
  it('改了价格导致算例对不上，会列出哪一笔变了', () => {
    const c = fresh()
    c.courses.find(x => x.id === 'g11-spring-数学')!.unitPrice = 170
    expect(errors(c).some(e => e.where.includes('高二春季数学') && e.msg.includes('2796'))).toBe(true)
  })
  it('同年级两条重叠的早报会被拦下', () => {
    const c = fresh()
    const r = c.rules.find(r => r.type === 'earlyBird')!
    c.rules.push({ ...JSON.parse(JSON.stringify(r)), id: 'dup' })
    expect(errors(c).some(e => e.msg.includes('重复打折'))).toBe(true)
  })
})

describe('差异对比', () => {
  it('列出改动的价格和日期', () => {
    const a = fresh(), b = fresh()
    b.courses.find(x => x.id === 'g8-winter-数学')!.unitPrice = 115
    ;(b.rules.find(r => r.type === 'earlyBird' && r.grades.includes('g8')) as any).until = '2027-01-05'
    const d = diffConfig(a, b)
    expect(d).toContain('「初二寒假数学」每节原价：110 → 115')
    expect(d.some(x => x.includes('截止日期：2026-12-31 → 2027-01-05'))).toBe(true)
  })
  it('没有改动时为空', () => { expect(diffConfig(fresh(), fresh())).toEqual([]) })
})

import { encodeCase, parseCaseText } from '../src/lib/caseCode'
describe('算例码', () => {
  it('编码后能还原，并读出“应该是”的金额', () => {
    const input = { payDate: '2026-12-15', courseIds: ['g8-winter-数学'], personal: [] }
    const text = `【报价核对】初二\n系统算的：1518 元；应该是：1500 元\n算例码：${encodeCase(input)}`
    const r = parseCaseText(text)!
    expect(r.input).toEqual(input)
    expect(r.expected).toBe(1500)
  })
})
