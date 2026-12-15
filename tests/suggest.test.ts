// “可以推荐给家长”的文案与选择逻辑
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { suggest, payPhrase } from '../src/engine/suggest'

const fresh = () => JSON.parse(JSON.stringify(raw)) as PricingConfig
const course = (c: PricingConfig, id: string) => c.courses.find(x => x.id === id)!
const all = (ss: { title: string; detail: string }[]) => ss.map(s => s.title + ' ' + s.detail).join('\n')

describe('推荐文案', () => {
  it('多付/少付不出现负数', () => {
    expect(payPhrase(6770)).toBe('多付 6,770 元')
    expect(payPhrase(-6770)).toBe('反而少付 6,770 元')
    expect(payPhrase(0)).toBe('总价不变')
  })

  it('正常价格：加一科标明学期，平均每节是“降到”，金额带千分位', () => {
    const s = suggest(fresh(), { payDate: '2026-12-20', courseIds: ['g9-winter-语文', 'g9-winter-数学'] })
    const add = s.find(x => x.kind === 'addSubject')!
    expect(add.title).toMatch(/^寒假再加/)
    expect(add.detail).toContain('降到')
    expect(add.detail).not.toContain('升到')
    expect(all(s)).not.toMatch(/-\d/)
  })

  it('价格被改得很离谱时也不出现“多付 -xx”、负的每节价、或“从 A 降到 更大的 B”', () => {
    const c = fresh()
    for (const id of ['g9-winter-语文', 'g9-winter-数学', 'g9-spring-英语']) course(c, id).unitPrice = 10000
    const s = suggest(c, { payDate: '2026-12-20', courseIds: ['g9-winter-语文', 'g9-winter-数学', 'g9-spring-英语'] })
    const text = all(s)
    expect(text).not.toMatch(/多付 -/)
    expect(text).not.toMatch(/每节 -/)
    for (const m of text.matchAll(/从 ([\d,.]+) 元降到 ([\d,.]+) 元/g))
      expect(+m[2].replace(/,/g, '')).toBeLessThan(+m[1].replace(/,/g, ''))
    // 每条都标了学期或是连报/早报类
    for (const x of s.filter(x => x.kind === 'addSubject')) expect(x.title).toMatch(/^(寒假|春季)/)
  })

  it('加的是同一门课时，“再加一科”和“同科连报”合并成一条', () => {
    // 寒假语文+数学、春季数学：春季加语文既升 2 科价，又凑成语文寒春连报（截图里的情况）
    const s = suggest(fresh(), { payDate: '2026-12-20', courseIds: ['g9-winter-语文', 'g9-winter-数学', 'g9-spring-数学'] })
    expect(s.some(x => x.kind === 'addSubject' && x.title.includes('还能享同科连报'))).toBe(true)
    const keys = s.filter(x => x.kind !== 'earlyBird').map(x => [...x.input.courseIds].sort().join())
    expect(new Set(keys).size).toBe(keys.length)
  })
})
