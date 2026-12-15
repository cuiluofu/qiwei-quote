// 校长班老生锁价：初一入班 160，到初二、初三仍 160；初二入班 180，到初三仍 180
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { quote } from '../src/engine/quote'
import { normalizeConfig } from '../src/engine/normalize'
import { savingsBreakdown } from '../src/lib/present'
import { encodeCase, parseCaseText } from '../src/lib/caseCode'
import { diffConfig } from '../src/engine/diff'

const fresh = () => JSON.parse(JSON.stringify(raw)) as PricingConfig
const D = '2026-12-20'
const g9w = 'g9-winter-校长班数学', g9s = 'g9-spring-校长班数学', g8w = 'g8-winter-校长班数学'

describe('校长班老生锁价', () => {
  it('不选入班年级 = 本年级新生价：初三 15×200', () => {
    expect(quote(fresh(), { payDate: D, courseIds: [g9w] }).total).toBe(3000)
  })
  it('初三学生、初一入班：15×160 = 2400，原价仍显示 3000，差价算“老生沿用入班价”', () => {
    const q = quote(fresh(), { payDate: D, courseIds: [g9w], entryGrade: { [g9w]: 'g7' } })
    expect(q.total).toBe(2400); expect(q.listTotal).toBe(3000)
    expect(q.lines[0].steps[1].label).toContain('初一入班老生价')
    expect(savingsBreakdown(q)).toEqual([{ label: '老生沿用入班价', amount: 600 }])
  })
  it('初三学生、初二入班：15×180 = 2700', () => {
    expect(quote(fresh(), { payDate: D, courseIds: [g9w], entryGrade: { [g9w]: 'g8' } }).total).toBe(2700)
  })
  it('初二学生、初一入班：15×160', () => {
    expect(quote(fresh(), { payDate: D, courseIds: [g8w], entryGrade: { [g8w]: 'g7' } }).total).toBe(2400)
  })
  it('寒假+春季都报：两期都按入班价，且仍不参加任何优惠', () => {
    const c = fresh()
    const q = quote(c, { payDate: D, courseIds: [g9w, g9s, 'g9-winter-语文'], entryGrade: { [g9w]: 'g7', [g9s]: 'g7' } })
    const boss = q.lines.filter(l => l.key.includes('校长班'))
    expect(boss.map(l => l.total)).toEqual([15 * 160, 15 * 160])
    expect(boss.every(l => !l.steps.some(s => s.label.includes('早报') || s.label.includes('科价')))).toBe(true)
  })
  it('教务改了初一校长班价格，锁价跟着变（价格可改）', () => {
    const c = fresh(); c.courses.find(x => x.id === 'g7-winter-校长班数学')!.unitPrice = 150
    expect(quote(c, { payDate: D, courseIds: [g9w], entryGrade: { [g9w]: 'g7' } }).total).toBe(2250)
  })
  it('关掉“老生沿用入班价”就按本年级价', () => {
    const c = fresh(); for (const x of c.courses) if (x.name.includes('校长班')) x.priceLock = false
    expect(quote(c, { payDate: D, courseIds: [g9w], entryGrade: { [g9w]: 'g7' } }).total).toBe(3000)
  })
  it('普通课程不受入班年级影响', () => {
    const a = quote(fresh(), { payDate: D, courseIds: ['g9-winter-语文'] }).total
    expect(quote(fresh(), { payDate: D, courseIds: ['g9-winter-语文'], entryGrade: { 'g9-winter-语文': 'g7' } }).total).toBe(a)
  })
  it('线上旧数据（没有这个字段）自动给校长班打开；教务关掉后不会再被打开', () => {
    const c = fresh(); for (const x of c.courses) delete x.priceLock
    expect(normalizeConfig(c).courses.filter(x => x.priceLock).length).toBe(6)
    const off = fresh(); for (const x of off.courses) if (x.priceLock) x.priceLock = false
    expect(normalizeConfig(off).courses.some(x => x.priceLock)).toBe(false)
  })
  it('“价格不对”的算例码带上入班年级', () => {
    const inp = { payDate: D, courseIds: [g9w], entryGrade: { [g9w]: 'g7' } }
    expect(parseCaseText(`算例码：${encodeCase(inp)}\n应该是：2400`)!.input.entryGrade).toEqual({ [g9w]: 'g7' })
  })
  it('后台变更对比能看到开关变化', () => {
    const a = fresh(), b = fresh(); b.courses.find(x => x.id === g9w)!.priceLock = false
    expect(diffConfig(a, b).join()).toContain('老生沿用入班价：是 → 否')
  })
})
