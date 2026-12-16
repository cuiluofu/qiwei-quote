// 跨年级报课（合班课）：课程挂在一个年级、对其他年级开放；优惠按学生本人年级算
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { quote } from '../src/engine/quote'
import { suggest, earlyBirdDeadline } from '../src/engine/suggest'
import { validate } from '../src/engine/validate'
import { diffConfig } from '../src/engine/diff'
import { encodeCase, parseCaseText } from '../src/lib/caseCode'

const D = '2026-12-20'
const MIX = 'g7-winter-化学' // 改成“初一初二合班化学”，每节 100
function cfg(): PricingConfig {
  const c = JSON.parse(JSON.stringify(raw)) as PricingConfig
  const mix = c.courses.find(x => x.id === MIX)!
  mix.alsoFor = ['g8']; mix.name = '初一初二合班化学'
  return c
}

describe('合班课按学生年级算优惠', () => {
  it('初二学生报初二数学 + 合班化学：算初二两科（每节减 4），用初二早报', () => {
    const q = quote(cfg(), { payDate: D, courseIds: ['g8-winter-数学', MIX], grade: 'g8' })
    // (15×106 + 15×96) × 0.92 = 2787.6 → 2787
    expect(q.total).toBe(2787)
    expect(q.lines.find(l => l.key === MIX)!.steps.map(s => s.label).join()).toContain('2 科价')
  })
  it('不传学生年级时保持旧行为：合班化学按初一单独算', () => {
    const q = quote(cfg(), { payDate: D, courseIds: ['g8-winter-数学', MIX] })
    expect(q.total).toBe(Math.floor((1650 + 1500) * 0.92))
  })
  it('初一学生报合班化学：就是初一的课', () => {
    const a = quote(cfg(), { payDate: D, courseIds: [MIX, 'g7-winter-数学'], grade: 'g7' })
    const b = quote(cfg(), { payDate: D, courseIds: [MIX, 'g7-winter-数学'] })
    expect(a.total).toBe(b.total)
  })
  it('合班化学 + 初二化学同时报：同一科目只算一科', () => {
    const q = quote(cfg(), { payDate: D, courseIds: ['g8-winter-数学', MIX, 'g8-winter-化学'], grade: 'g8' })
    const two = q.lines.filter(l => l.steps.some(s => s.label.startsWith('2 科价')))
    expect(two.length).toBe(3)
  })
  it('没对本年级开放的课不会被当成本年级', () => {
    const q = quote(cfg(), { payDate: D, courseIds: ['g8-winter-数学', 'g7-winter-物理'], grade: 'g8' })
    expect(q.lines.some(l => l.steps.some(s => s.label.startsWith('2 科价')))).toBe(false)
  })
  it('早报截止日按学生年级：初二 12-31', () => {
    expect(earlyBirdDeadline(cfg(), { payDate: D, courseIds: [MIX], grade: 'g8' })).toBe('2026-12-31')
    expect(earlyBirdDeadline(cfg(), { payDate: D, courseIds: [MIX] })).toBe('2027-01-10')
  })
  it('推荐“再加一科”优先推本年级的课，不推合班课', () => {
    const s = suggest(cfg(), { payDate: D, courseIds: ['g8-winter-数学'], grade: 'g8' })
    const add = s.find(x => x.kind === 'addSubject')!
    expect(add.input.courseIds).not.toContain(MIX)
  })
  it('后台：开放年级不存在会报错；变更对比显示年级名', () => {
    const c = cfg(); c.courses.find(x => x.id === MIX)!.alsoFor = ['gx']
    expect(validate(c).some(i => i.level === 'error' && i.msg.includes('gx'))).toBe(true)
    const diff = diffConfig(JSON.parse(JSON.stringify(raw)), cfg())
    expect(diff.some(l => l.includes('也对这些年级开放') && l.includes('初二'))).toBe(true)
  })
  it('“价格不对”的算例码带上学生年级', () => {
    const r = parseCaseText(`算例码：${encodeCase({ payDate: D, courseIds: [MIX], grade: 'g8' })}`)!
    expect(r.input.grade).toBe('g8')
  })
})

describe('合班课的显示名', async () => {
  const { stripGrade, courseSummary } = await import('../src/lib/present')
  const grades = cfg().grades
  it('本年级课去掉年级，合班课保留全名', () => {
    expect(stripGrade('初二寒假数学', '初二', grades)).toBe('寒假数学')
    expect(stripGrade('初一初二合班化学', '初二', grades)).toBe('初一初二合班化学')
    expect(stripGrade('初一初二合班化学', '初一', grades)).toBe('初一初二合班化学')
  })
  it('发给家长的文字摘要', () => {
    expect(courseSummary(cfg(), { payDate: D, courseIds: ['g8-winter-数学', MIX], grade: 'g8' })[0]).toBe('寒假：初一初二合班化学、数学（各 15 节）')
  })
})
