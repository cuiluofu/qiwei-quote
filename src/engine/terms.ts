// 学期统一定义：新增学期只改这里
import type { Term } from './types'

export const TERMS: { id: Term; name: string; short: string }[] = [
  { id: 'winter', name: '寒假', short: '寒' },
  { id: 'spring', name: '春季', short: '春' },
  { id: 'summer', name: '暑假', short: '暑' },
  { id: 'autumn', name: '秋季', short: '秋' },
  { id: 'camp', name: '集训', short: '集训' },
]
export const termName = (t: string) => TERMS.find(x => x.id === t)?.name ?? t
/** 课程名前面的学期字样，用于从课程名里去掉 */
export const TERM_NAME_RE = new RegExp(`^(${TERMS.map(t => t.name).join('|')})`)

/** 同科连报可选的前后两期（按时间顺序衔接） */
export const TERM_PAIRS: [Term, Term][] = [['winter', 'spring'], ['spring', 'summer'], ['summer', 'autumn'], ['autumn', 'winter']]
export const pairName = (p: readonly [string, string]) => `${termName(p[0])}+${termName(p[1])}`
export const pairShort = (p: readonly [string, string]) => p.map(t => TERMS.find(x => x.id === t)?.short ?? t).join('')
/** 某学期之后接着的学期 */
export const nextTerm = (t: string) => TERM_PAIRS.find(p => p[0] === t)?.[1]
