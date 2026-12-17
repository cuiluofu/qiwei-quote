// 课程大纲：文字拆分、图形挑选、检查与变更对比、内置数据
import { describe, it, expect } from 'vitest'
import raw from '../src/config/2027-winter-spring.json'
import type { PricingConfig } from '../src/engine/types'
import { parseSyllabusText, cnNum } from '../src/syllabus/parse'
import { headerMotif, iconMotif, MOTIFS } from '../src/syllabus/motifs'
import { themeOf } from '../src/syllabus/theme'
import { layoutLines } from '../src/syllabus/pdf'
import { checkSyllabus } from '../src/syllabus/check'
import sylRaw from '../src/config/syllabi-2027.json'
import type { Syllabus } from '../src/engine/types'

const cfg = () => JSON.parse(JSON.stringify(raw)) as PricingConfig
const syl = () => JSON.parse(JSON.stringify(sylRaw)) as Syllabus[]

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
    const s = (id: string) => syl().find(x => x.id === id)!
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

describe('大纲检查（上线前）', () => {
  it('内置大纲都能上线，挂的课程都存在', () => {
    const c = cfg()
    for (const x of syl()) {
      expect(checkSyllabus(x).filter(i => i.level === 'error')).toEqual([])
      for (const id of x.courseIds) expect(c.courses.some(k => k.id === id)).toBe(true)
    }
    expect(syl().filter(x => x.status === 'live').flatMap(x => x.courseIds).length).toBeGreaterThanOrEqual(15)
  })
  it('原图没传图、模板没写课程安排：不能上线；没选课程只提醒', () => {
    const img = syl().find(x => x.kind === 'image')!; img.images = []; img.courseIds = []
    expect(checkSyllabus(img).map(i => i.level + i.msg)).toEqual(['error还没上传图片', 'warn还没选用于哪些课程，老师端不会发它'])
    const t = syl().find(x => x.kind === 'template')!; t.units = []
    expect(checkSyllabus(t).some(i => i.level === 'error' && i.msg === '课程安排是空的')).toBe(true)
  })
  it('价格配置里不再有大纲（大纲单独存，不进价格版本）', () => {
    expect('syllabi' in cfg()).toBe(false)
    expect(cfg().courses.some(c => 'syllabusId' in c)).toBe(false)
  })
})

describe('AI 起草', async () => {
  const { buildAiMessages, parseAiDraft } = await import('../src/syllabus/ai')
  it('提示词带上课程安排和不编造的要求；课程安排为空时才要 units', () => {
    const s = syl().find(x => x.id === 's-g9-math-w')!
    const m = buildAiMessages(s, '初三')
    expect(m[0].content).toContain('不编造')
    expect(m[1].content).toContain('第 1–3 节（专题一） 圆')
    expect(m[1].content).not.toContain('"units"')
    expect(buildAiMessages({ ...s, units: [] }, '初三', '第一节 圆')[1].content).toContain('"units"')
  })
  it('解析：容忍代码块包裹、截断超长、丢掉多余字段', () => {
    const d = parseAiDraft('好的：\n```json\n{"headline":"先学圆\\\\n再复习","stats":[{"value":"15","label":"节课"}],"whyTitle":"为什么","pains":[{"title":"痛点","text":"说明，","stress":"后果。","hack":1}],"gains":[{"title":"圆","text":"会算"}],"price":999}\n```')
    expect(d.headline).toBe('先学圆\n再复习')
    expect(d.pains).toEqual([{ title: '痛点', text: '说明，', stress: '后果。' }])
    expect(d).not.toHaveProperty('price')
  })
  it('格式不对时给出能看懂的错误', () => {
    expect(() => parseAiDraft('抱歉我做不到')).toThrow('AI 没有按格式返回')
  })
})
