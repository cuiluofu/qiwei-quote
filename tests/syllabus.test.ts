// 课程大纲：文字拆分、图形挑选、检查与变更对比、内置数据
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { parseSyllabusText, cnNum } from '../src/syllabus/parse'
import { headerMotif, iconMotif, MOTIFS } from '../src/syllabus/motifs'
import { themeOf } from '../src/syllabus/theme'
import { layoutLines } from '../src/syllabus/pdf'
import { validate } from '../src/engine/validate'
import { diffConfig } from '../src/engine/diff'

const cfg = () => JSON.parse(JSON.stringify(raw)) as PricingConfig

describe('文字拆成课程安排', () => {
  it('中文数字', () => {
    expect([cnNum('一'), cnNum('十'), cnNum('十二'), cnNum('二十'), cnNum('二十三'), cnNum('15')]).toEqual([1, 10, 12, 20, 23, 15])
  })
  it('“第 N 次课  章节  内容”表格', () => {
    const r = parseSyllabusText(`启维学校初二数学寒假班教学大纲\n课次   上课章节   上课内容\n第 1 次课   三角形证明 1   等腰三角形的性质和判定\n第 2 次课   三角形证明 2   直角三角形\n  垂直平分线`)
    expect(r.intro).toEqual(['启维学校初二数学寒假班教学大纲'])
    expect(r.units).toEqual([
      { range: '第 1 节', title: '三角形证明 1', points: ['等腰三角形的性质和判定'] },
      { range: '第 2 节', title: '三角形证明 2', points: ['直角三角形', '垂直平分线'] },
    ])
  })
  it('“第一节 内容”、“第 10-11 讲”、“1-3”', () => {
    const r = parseSyllabusText('第一节   长度和时间的测量\n第 10-11 讲  氧化还原反应 2\n1-3   圆\n1、学习圆的基本概念（☆）；')
    expect(r.units.map(u => [u.range, u.title])).toEqual([['第 1 节', '长度和时间的测量'], ['第 10–11 节', '氧化还原反应 2'], ['第 1–3 节', '圆']])
    expect(r.units[2].points).toEqual(['学习圆的基本概念'])
  })
  it('认不出课次时全部当作开头说明，不乱拆', () => {
    expect(parseSyllabusText('教学内容：\n力学选填\n电学').units).toEqual([])
  })
  it('PDF 文字按位置排成行，隔得远的片段之间放两个空格', () => {
    const it = (s: string, x: number, y: number) => ({ str: s, transform: [1, 0, 0, 1, x, y], width: s.length * 10, height: 10 })
    expect(layoutLines([it('第一节', 50, 700), it('长度', 200, 701), it('课次', 50, 720)])).toEqual(['课次', '第一节  长度'])
  })
})

describe('配色和图形', () => {
  it('按内容挑头部图形', () => {
    const c = cfg()
    const s = (id: string) => c.syllabi!.find(x => x.id === id)!
    expect(headerMotif(s('s-g9-math-w'))?.id).toBe('circle')
    expect(headerMotif(s('s-g8-phy-w'))?.subject).toBe('物理')
    expect(headerMotif(s('s-chem-intro-w'))?.subject).toBe('化学')
    expect(iconMotif('数学', '二次函数 抛物线型')?.id).toBe('parabola')
    expect(iconMotif('数学', '什么都不沾')?.id).toBe('algebra') // 学科默认
  })
  it('所有图形都能生成 SVG', () => {
    for (const m of MOTIFS) { expect(m.header('#fff', '#f00')).toMatch(/^<svg/); expect(m.icon('#000', '#f00')).toMatch(/^<svg/) }
  })
  it('没配色的学科用默认', () => {
    expect(themeOf('科学').ink).toBe(themeOf('数学').ink)
    expect(themeOf('物理', 'g9').accent).not.toBe(themeOf('物理', 'g7').accent)
  })
})

describe('后台检查', () => {
  it('内置大纲没有错误，每门挂了大纲的课都能找到', () => {
    const c = cfg()
    expect(validate(c).filter(i => i.level === 'error')).toEqual([])
    for (const x of c.courses) if (x.syllabusId) expect(c.syllabi!.some(s => s.id === x.syllabusId)).toBe(true)
    expect(c.courses.filter(x => x.syllabusId).length).toBeGreaterThanOrEqual(15)
  })
  it('待确认的文案汇总成一条提醒', () => {
    expect(validate(cfg()).filter(i => i.where === '课程大纲').length).toBe(1)
  })
  it('删了大纲但课程还在用、原图没传图、模板没写课程安排：报错', () => {
    const c = cfg()
    c.syllabi = c.syllabi!.filter(s => s.id !== 's-g9-math-w')
    c.syllabi.find(s => s.kind === 'image')!.images = []
    c.syllabi.find(s => s.kind === 'template')!.units = []
    const errs = validate(c).filter(i => i.level === 'error').map(i => i.msg)
    expect(errs).toContain('用的大纲已经删除了')
    expect(errs).toContain('还没上传图片')
    expect(errs).toContain('课程安排是空的')
  })
  it('变更对比：课程换了大纲、改了大纲、新增大纲', () => {
    const a = cfg(), b = cfg()
    b.courses.find(x => x.id === 'g9-winter-英语')!.syllabusId = 's-g8-eng-w'
    b.syllabi!.find(s => s.id === 's-g9-math-w')!.title = '初三数学（新）'
    b.syllabi!.push({ id: 'new', kind: 'image', name: '测试', subject: '数学', images: ['x.jpg'] })
    const d = diffConfig(a, b)
    expect(d).toContain('「初三寒假英语」课程大纲：（空） → 初二英语寒假')
    expect(d).toContain('修改大纲「初三数学寒假」')
    expect(d).toContain('新增大纲「测试」')
  })
})

describe('并入内置大纲', async () => {
  const { mergeBundledSyllabi } = await import('../src/syllabus/bundled')
  it('线上旧版本没有大纲：全部并入并挂到对应课程；已有的不重复', () => {
    const old = cfg(); delete old.syllabi; old.courses.forEach(c => delete c.syllabusId)
    old.courses.find(c => c.id === 'g9-winter-数学')!.syllabusId = 'mine'
    old.syllabi = [{ id: 'mine', kind: 'image', name: '自己传的', subject: '数学', images: ['a.jpg'] }]
    const n = mergeBundledSyllabi(old, cfg())
    expect(n).toBe(cfg().syllabi!.length)
    expect(old.courses.find(c => c.id === 'g9-winter-数学')!.syllabusId).toBe('mine') // 不覆盖教务自己挂的
    expect(old.courses.find(c => c.id === 'g8-winter-数学')!.syllabusId).toBe('s-g8-math-w')
    expect(mergeBundledSyllabi(old, cfg())).toBe(0)
  })
})
