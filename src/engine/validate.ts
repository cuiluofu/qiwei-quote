// 发布前的检查：格式、数值合理性、规则冲突、基准算例。error 会阻止发布，warn 只提示。
import type { PricingConfig, Rule, DateWindow, GoldenCase } from './types'
import { quote } from './quote'
import { openTo } from './courses'
import { termName, pairShort } from './terms'

export interface Issue { level: 'error' | 'warn'; where: string; msg: string }

const isDate = (d?: string) => !d || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)))
const overlap = (a: DateWindow, b: DateWindow) =>
  (a.from ?? '0000') <= (b.until ?? '9999') && (b.from ?? '0000') <= (a.until ?? '9999')

export function ruleTitle(cfg: PricingConfig, r: Rule): string {
  const g = (id: string) => cfg.grades.find(x => x.id === id)?.name ?? id
  switch (r.type) {
    case 'multiSubject': return `多科价「${g(r.grade)}${termName(r.term)}」`
    case 'earlyBird': return `早报「${r.grades.map(g).join('、')}」`
    case 'crossTerm': return `${pairShort(r.terms)}连报「${r.grades.map(g).join('、')}」`
    case 'coursePrice': return `特价「${cfg.courses.find(c => c.id === r.courseId)?.name ?? r.courseId}」`
    case 'bundle': return `打包价「${r.name}」`
    case 'volume': return `个性化课程满额折扣`
  }
}

export function runCase(cfg: PricingConfig, c: GoldenCase) {
  return quote(cfg, { payDate: c.payDate, courseIds: c.courseIds, personal: c.personal, entryGrade: c.entryGrade, grade: c.grade })
}

export function validate(cfg: PricingConfig): Issue[] {
  const out: Issue[] = []
  const err = (where: string, msg: string) => out.push({ level: 'error', where, msg })
  const warn = (where: string, msg: string) => out.push({ level: 'warn', where, msg })
  const gradeIds = new Set(cfg.grades.map(g => g.id))
  const courseIds = new Set<string>()

  for (const c of cfg.courses) {
    const w = `课程「${c.name || c.id}」`
    if (courseIds.has(c.id)) err(w, '课程编号重复')
    courseIds.add(c.id)
    if (!gradeIds.has(c.grade)) err(w, '年级不存在')
    for (const g of c.alsoFor ?? []) if (!gradeIds.has(g)) err(w, `开放给的年级 ${g} 不存在`)
    if (!c.name?.trim()) err(w, '缺少名称')
    if (!c.subject?.trim()) err(w, '缺少科目')
    if (!(c.lessons > 0) || !Number.isInteger(c.lessons)) err(w, `节数必须是正整数（现在是 ${c.lessons}）`)
    if (!(c.unitPrice > 0)) err(w, `每节原价必须大于 0（现在是 ${c.unitPrice}）`)
    if (c.unitPrice > 2000 && c.lessons > 1) warn(w, `每节原价 ${c.unitPrice} 元，是否多输了一位？`)
  }
  // 课程大纲
  const sylIds = new Set<string>()
  for (const s of cfg.syllabi ?? []) {
    const w = `大纲「${s.name || s.id}」`
    if (sylIds.has(s.id)) err(w, '大纲编号重复')
    sylIds.add(s.id)
    if (s.kind === 'image' && !s.images?.length) err(w, '还没上传图片')
    if (s.kind === 'template') {
      if (!s.title?.trim()) err(w, '缺少大标题')
      if (!s.units?.length) err(w, '课程安排是空的')
      ;(s.units ?? []).forEach((u, i) => { if (!u.title?.trim()) err(w, `课程安排第 ${i + 1} 行缺少标题`) })
    }
    if (!cfg.courses.some(c => c.syllabusId === s.id)) warn(w, '还没有课程用它')
  }
  const unconfirmed = (cfg.syllabi ?? []).filter(s => s.kind === 'template' && s.unconfirmed)
  if (unconfirmed.length) warn('课程大纲', `${unconfirmed.length} 份大纲的文案还没请任课老师确认：${unconfirmed.map(s => s.name).join('、')}（确认后在大纲里打开“文案已确认”）`)
  for (const c of cfg.courses) if (c.syllabusId && !sylIds.has(c.syllabusId)) err(`课程「${c.name}」`, '用的大纲已经删除了')
  for (const p of cfg.personalPrices) {
    if (!(p.hourly > 0)) err(`个性化课程价格`, `${p.grade} ${p.mode} 每小时价格必须大于 0`)
  }

  cfg.rules.forEach(r => {
    const w = ruleTitle(cfg, r)
    const win = r as DateWindow
    if (!isDate(win.from) || !isDate(win.until)) err(w, '日期格式不对')
    if (win.from && win.until && win.from > win.until) err(w, '开始日期晚于截止日期')
    const rate = (x: number | undefined, label: string) => {
      if (x === undefined) return
      if (!(x > 0 && x < 1)) err(w, `${label}必须在 0 到 1 之间，例如 92 折填 0.92（现在是 ${x}）`)
      else if (x < 0.5) warn(w, `${label} ${x} 低于 5 折，请确认`)
    }
    switch (r.type) {
      case 'multiSubject': {
        if (!gradeIds.has(r.grade)) err(w, '年级不存在')
        const t = [...r.tiers].sort((a, b) => a.minSubjects - b.minSubjects)
        if (!t.length) err(w, '至少要有一个档位')
        const offOf = (x: { off?: number; unitPrice?: number }) => x.off ?? ((t[0]?.unitPrice ?? 0) - (x.unitPrice ?? 0))
        t.forEach((x, i) => {
          const o = offOf(x)
          if (!(o >= 0)) err(w, `${x.minSubjects} 科每节减的钱不能是负数`)
          if (i && x.minSubjects === t[i - 1].minSubjects) err(w, `有两个“${x.minSubjects} 科”档位`)
          if (i && o < offOf(t[i - 1])) err(w, `${x.minSubjects} 科每节只减 ${o} 元，比 ${t[i - 1].minSubjects} 科的 ${offOf(t[i - 1])} 元还少，报得越多反而越贵`)
        })
        const list = cfg.courses.filter(c => openTo(c, r.grade) && c.term === r.term && c.promo && c.countsForMulti)
        if (!list.length) warn(w, '这个年级这个学期没有参加多科价的课程')
        const maxOff = Math.max(0, ...t.map(offOf))
        for (const c of list) if (maxOff >= c.unitPrice) err(w, `每节减 ${maxOff} 元，已经不低于「${c.name}」原价 ${c.unitPrice} 元`)
        break
      }
      case 'earlyBird': rate(r.rate, '折扣'); if (!r.until) err(w, '缺少截止日期'); break
      case 'crossTerm':
        rate(r.rate, '折扣')
        if (!r.rate && !r.amountOff) err(w, '折扣和立减至少填一个')
        if (r.amountOff !== undefined && !(r.amountOff > 0)) err(w, '立减金额必须大于 0')
        if (r.terms[0] === r.terms[1]) err(w, '两个学期不能相同')
        break
      case 'coursePrice':
        if (!courseIds.has(r.courseId)) err(w, '对应的课程不存在')
        else {
          const c = cfg.courses.find(c => c.id === r.courseId)!
          if (!(r.total > 0)) err(w, '特价必须大于 0')
          else if (r.total > c.lessons * c.unitPrice) warn(w, `特价 ${r.total} 元高于原价 ${c.lessons * c.unitPrice} 元`)
        }
        break
      case 'bundle':
        if (r.courseIds.length < 2) err(w, '打包至少要两门课')
        r.courseIds.filter(id => !courseIds.has(id)).forEach(id => err(w, `课程 ${id} 不存在`))
        if (!(r.total > 0)) err(w, '打包价必须大于 0')
        break
      case 'volume':
        r.tiers.forEach(t => { rate(t.rate, `满 ${t.minHours} 小时的折扣`); if (!(t.minHours > 0)) err(w, '小时数门槛必须大于 0') })
        break
    }
  })

  // 冲突：同一年级同一学期有两条时间重叠的多科价 / 早报
  const ms = cfg.rules.filter(r => r.type === 'multiSubject')
  ms.forEach((a, i) => ms.slice(i + 1).forEach(b => {
    if (a.type === 'multiSubject' && b.type === 'multiSubject' && a.grade === b.grade && a.term === b.term && overlap(a, b))
      err(ruleTitle(cfg, a), '同一年级同一学期有两条时间重叠的多科价，系统不知道用哪条')
  }))
  const eb = cfg.rules.filter(r => r.type === 'earlyBird')
  eb.forEach((a, i) => eb.slice(i + 1).forEach(b => {
    if (a.type !== 'earlyBird' || b.type !== 'earlyBird') return
    const g = a.grades.filter(x => b.grades.includes(x)), t = a.terms.filter(x => b.terms.includes(x))
    if (g.length && t.length && overlap(a, b)) err(ruleTitle(cfg, a), `与另一条早报在 ${g.join('、')} 上时间重叠，会重复打折`)
  }))

  // 基准算例
  for (const c of cfg.cases ?? []) {
    const q = runCase(cfg, c)
    q.warnings.forEach(m => err(`算例「${c.desc}」`, m))
    if (q.total !== c.expected) err(`算例「${c.desc}」`, `应收 ${c.expected} 元，按现在的配置算出 ${q.total} 元`)
  }
  return out
}
