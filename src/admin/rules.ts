// 新建规则时的默认值（纯函数，方便测试）。默认学期按这个年级实际有课的学期来。
import type { PricingConfig, Rule, Term } from '../engine/types'
import { TERMS, TERM_PAIRS, pairShort } from '../engine/terms'

export const CLASS_TERMS = TERMS.filter(t => t.id !== 'camp')
const newId = () => `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`

export function newRule(type: Rule['type'], cfg: PricingConfig, grade: string): Rule {
  const id = newId()
  const have = CLASS_TERMS.filter(t => cfg.courses.some(c => c.grade === grade && c.term === t.id && c.promo)).map(t => t.id)
  const pair: [Term, Term] = TERM_PAIRS.find(p => p.every(t => have.includes(t))) ?? ['winter', 'spring']
  switch (type) {
    case 'multiSubject': return { id, type, name: '多科价', grade, term: have[0] ?? 'winter', tiers: [{ minSubjects: 1, off: 0 }, { minSubjects: 2, off: 4 }, { minSubjects: 3, off: 8 }] }
    case 'earlyBird': return { id, type, name: '早报', grades: [grade], terms: have.length ? [...have] : ['winter', 'spring'], rate: 0.92, until: '' }
    case 'crossTerm': return { id, type, name: `同科${pairShort(pair)}连报`, grades: [grade], terms: [pair[0], pair[1]], rate: 0.95, until: '' }
    case 'coursePrice': return { id, type, name: '整期优惠价', courseId: cfg.courses.find(c => c.grade === grade)?.id ?? '', total: 0 }
    case 'bundle': return { id, type, name: '打包价', courseIds: [], total: 0 }
    case 'volume': return { id, type, name: '一次缴费满额', tiers: [{ minHours: 20, rate: 0.96 }], poolWithinStage: false }
  }
}
