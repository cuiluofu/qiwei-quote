import type { PricingConfig, MultiSubjectRule } from './types'

/** 把旧格式（多科价写成每节绝对价 unitPrice）转成新格式（每节减 off 元）。
 *  以最低档（通常 1 科）的价格为基准；不修改传入对象。 */
export function normalizeConfig(cfg: PricingConfig): PricingConfig {
  if (!cfg.rules.some(r => r.type === 'multiSubject' && r.tiers.some(t => t.off === undefined))) return cfg
  const out: PricingConfig = JSON.parse(JSON.stringify(cfg))
  for (const r of out.rules) {
    if (r.type !== 'multiSubject') continue
    const m = r as MultiSubjectRule
    const sorted = [...m.tiers].sort((a, b) => a.minSubjects - b.minSubjects)
    const base = sorted[0]?.unitPrice ?? 0
    m.tiers = m.tiers.map(t => t.off !== undefined ? { minSubjects: t.minSubjects, off: t.off }
      : { minSubjects: t.minSubjects, off: Math.max(0, base - (t.unitPrice ?? base)) })
  }
  return out
}
