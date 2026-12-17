// 让 AI 按大纲内容起草“头部一句话、数字亮点、痛点、学完能做到”（课程安排为空时顺便整理课程安排）。
// 只负责拼提示词和解析结果；真正调用模型在 lib/store.ts（CloudBase 大模型）。
import type { Syllabus, SyllabusUnit } from '../engine/types'

export interface AiMessage { role: 'system' | 'user'; content: string }
export type AiDraft = Pick<Syllabus, 'headline' | 'stats' | 'whyTitle' | 'pains' | 'gains'> & { units?: SyllabusUnit[] }

const SYSTEM = `你是青岛一家初高中培训学校的教研老师，帮招生老师把课程大纲写成发给家长看的介绍。
硬性要求：
1. 只根据给你的大纲内容写，不编造：不写具体分值、占比、提分数字、通过率、名次，不写大纲里没有的知识点。
2. 讲真实的学习难点和后果（比如“这里不会，后面哪一章会吃力”“这是中考/自招常考的地方”），说清楚、说具体，但不吓唬人，不用“再不学就晚了”“输在起跑线”这类话。
3. 用家长听得懂的话，短句。
4. 只输出一个 JSON 对象，不要任何其他文字。`

const SHAPE = `JSON 格式：
{
  "headline": "两行以内，具体说这期学什么，用 \\n 换行，每行不超过 16 个字",
  "stats": [{"value": "15", "label": "节课"}, ...最多 3 个，数字必须能从大纲里数出来],
  "whyTitle": "红色区块的标题，如“为什么是这个寒假”，不超过 10 个字",
  "pains": [{"title": "一句话痛点，不超过 18 个字", "text": "说明，不超过 30 个字，以逗号结尾", "stress": "后果，不超过 20 个字，以句号结尾"}, ...正好 3 条],
  "gains": [{"title": "2 到 6 个字", "text": "学完能做到什么，不超过 18 个字"}, ...正好 4 条]UNITS
}`
const UNITS = `,
  "units": [{"range": "第 1–3 节", "tag": "专题一（可省略）", "title": "标题", "points": ["要点", ...]}, ...按大纲顺序，相邻同主题的课合并成一行]`

export function buildAiMessages(s: Syllabus, gradeName: string, sourceText = ''): AiMessage[] {
  const needUnits = !s.units?.length
  const units = (s.units ?? []).map(u => `${u.range}${u.tag ? `（${u.tag}）` : ''} ${u.title}${u.points.length ? '：' + u.points.join('；') : ''}`).join('\n')
  const content = [
    `年级：${gradeName || '（未填）'}　学科：${s.subject}　课程：${s.title ?? ''} ${s.subtitle ?? ''}`,
    units ? `课程安排：\n${units}` : '',
    sourceText.trim() ? `大纲原文：\n${sourceText.trim().slice(0, 4000)}` : '',
    SHAPE.replace('UNITS', needUnits ? UNITS : ''),
  ].filter(Boolean).join('\n\n')
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content }]
}

const str = (x: unknown, max = 80) => typeof x === 'string' ? x.trim().slice(0, max) : ''
const arr = (x: unknown) => Array.isArray(x) ? x : []

/** 解析模型输出；格式不对就抛错。只保留需要的字段，长度截断，防止模型多写 */
export function parseAiDraft(text: string): AiDraft {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('AI 没有按格式返回，请再试一次')
  let o: Record<string, unknown>
  try { o = JSON.parse(m[0]) } catch { throw new Error('AI 返回的内容解析失败，请再试一次') }
  const draft: AiDraft = {
    headline: str(o.headline, 60).replace(/\\n/g, '\n'),
    stats: arr(o.stats).slice(0, 3).map(x => ({ value: str((x as Record<string, unknown>).value ?? '', 6) || String((x as Record<string, unknown>).value ?? ''), label: str((x as Record<string, unknown>).label, 10) })).filter(x => x.value && x.label),
    whyTitle: str(o.whyTitle, 14),
    pains: arr(o.pains).slice(0, 4).map(x => { const y = x as Record<string, unknown>; return { title: str(y.title, 30), text: str(y.text, 50), stress: str(y.stress, 40) } }).filter(x => x.title),
    gains: arr(o.gains).slice(0, 4).map(x => { const y = x as Record<string, unknown>; return { title: str(y.title, 10), text: str(y.text, 30) } }).filter(x => x.title),
  }
  const units = arr(o.units).map(x => { const y = x as Record<string, unknown>; return { range: str(y.range, 16), ...(str(y.tag, 12) ? { tag: str(y.tag, 12) } : {}), title: str(y.title, 40), points: arr(y.points).map(p => str(p, 40)).filter(Boolean) } }).filter(u => u.title)
  if (units.length) draft.units = units
  if (!draft.pains?.length && !draft.gains?.length) throw new Error('AI 没写出内容，请再试一次')
  return draft
}
