// 内置（已整理好的）大纲并入一份配置：只加还没有的大纲；课程原来没挂大纲的，按内置的对应关系挂上
import type { PricingConfig } from '../engine/types'

export function mergeBundledSyllabi(cfg: PricingConfig, bundled: PricingConfig): number {
  const have = new Set((cfg.syllabi ?? []).map(s => s.id))
  const add = (bundled.syllabi ?? []).filter(s => !have.has(s.id))
  cfg.syllabi = [...(cfg.syllabi ?? []), ...JSON.parse(JSON.stringify(add))]
  for (const c of cfg.courses) {
    const b = bundled.courses.find(x => x.id === c.id)
    if (b?.syllabusId && !c.syllabusId && add.some(s => s.id === b.syllabusId)) c.syllabusId = b.syllabusId
  }
  return add.length
}
