// 老师报价页的全部状态和操作。各个界面组件通过 useQuote() 取用，组件本身只管展示。
import { computed, inject, provide, reactive, ref, shallowRef, watch, type InjectionKey } from 'vue'
import { showToast, showSuccessToast } from 'vant'
import type { PricingConfig, QuoteInput, Syllabus } from '../engine/types'
import { quote } from '../engine/quote'
import { suggest, earlyBirdDeadline, lateQuote } from '../engine/suggest'
import { TERM_NAME_RE } from '../engine/terms'
import { type Plan, daysLeft, noteCandidates, defaultNote, stripGrade } from '../lib/present'
import { store, bundledConfig } from '../lib/store'
import { useLocalRef, useLocalFlag } from './local'

export const SCHOOL = '青岛启维文化培训学校'
const LETTERS = 'ABC'
const MAX_PLANS = 3
/** 北京时间的今天 */
export const todayCN = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)
const inputKey = (x: QuoteInput) => JSON.stringify([[...x.courseIds].sort(), x.personal ?? [], x.payDate, x.manualTotal ?? null, x.entryGrade ?? null, x.grade ?? null])

export function createQuoteState() {
  const today = todayCN()

  // ---------- 价格配置 ----------
  const cfg = shallowRef<PricingConfig>(bundledConfig())
  const cfgNote = ref('')
  async function loadConfig() {
    try {
      const p = await store.loadPublished()
      cfg.value = p.config
      cfgNote.value = p.meta ? `价格版本：${p.meta.publishedAt.slice(0, 10)} ${p.meta.note}` : '价格版本：内置初始价格'
    } catch { cfgNote.value = '没连上服务器，正在用内置价格，金额可能不是最新的' }
    // 大纲单独加载，失败不影响报价
    try { syllabi.value = (await store.loadSyllabi()).filter(x => x.status === 'live') } catch { syllabi.value = [] }
  }
  const syllabi = shallowRef<Syllabus[]>([])

  // ---------- 老师信息、学员信息 ----------
  const me = reactive({ teacher: useLocalRef('qw-teacher', ''), phone: useLocalRef('qw-phone', '') }) // 存本机，印在海报上
  const stu = reactive({ name: '', school: '' }) // 只在本次使用，不保存

  // ---------- 当前选择 ----------
  const grade = ref('g8')
  const payDate = ref(today)
  const selected = ref<string[]>([])
  const personal = ref<{ mode: string; hours: number }[]>([])
  const manual = ref<{ amount: number; reason: string } | undefined>()
  const lockEntry = reactive<Record<string, string>>({}) // 锁价课程（校长班）的入班年级，按科目
  watch(grade, () => { selected.value = []; personal.value = []; manual.value = undefined; for (const k in lockEntry) delete lockEntry[k] })

  const gradeName = computed(() => cfg.value.grades.find(g => g.id === grade.value)?.name ?? '')
  /** 课程名去掉本年级、学期，用在选课块上（合班课保留它自己的年级名，如“初一初二合班化学”） */
  const shortName = (n: string) => stripGrade(n, gradeName.value, cfg.value.grades).replace(TERM_NAME_RE, '')
  const isSelected = (id: string) => selected.value.includes(id)
  function toggle(id: string) {
    selected.value = isSelected(id) ? selected.value.filter(x => x !== id) : [...selected.value, id]
  }

  // 老生锁价：选了锁价课程时，列出“从哪个年级开始上的”选项
  const gradeIdx = (id: string) => cfg.value.grades.findIndex(g => g.id === id)
  const lockOpts = computed(() => {
    const c = cfg.value
    const mine = c.courses.filter(x => isSelected(x.id) && x.priceLock)
    const stage = c.grades.find(g => g.id === grade.value)?.stage
    return [...new Set(mine.map(x => x.subject))].map(subject => {
      const cur = mine.find(x => x.subject === subject)!
      const options = c.grades
        .filter(g => g.stage === stage && gradeIdx(g.id) < gradeIdx(grade.value))
        .map(g => ({ g, ref: c.courses.find(x => x.priceLock && x.grade === g.id && x.subject === subject && x.term === cur.term)
          ?? c.courses.find(x => x.priceLock && x.grade === g.id && x.subject === subject) }))
        .filter(x => x.ref).reverse()
        .map(x => ({ id: x.g.id, name: x.g.name, price: x.ref!.unitPrice }))
      return { subject, label: shortName(cur.name), price: cur.unitPrice, options }
    }).filter(o => o.options.length)
  })
  const entryGrade = computed(() => {
    const out: Record<string, string> = {}
    for (const c of cfg.value.courses) if (isSelected(c.id) && c.priceLock && lockEntry[c.subject]) out[c.id] = lockEntry[c.subject]
    return Object.keys(out).length ? out : undefined
  })

  // ---------- 报价 ----------
  const input = computed<QuoteInput>(() => ({
    payDate: payDate.value, courseIds: selected.value,
    personal: personal.value.filter(p => p.hours > 0).map(p => ({ grade: grade.value, mode: p.mode, hours: p.hours })),
    manualTotal: manual.value,
    entryGrade: entryGrade.value,
    grade: grade.value,
  }))
  const q = computed(() => quote(cfg.value, input.value))
  const empty = computed(() => !selected.value.length && !input.value.personal!.length)
  const suggestions = computed(() => empty.value ? [] : suggest(cfg.value, { ...input.value, manualTotal: undefined }))
  const ebDeadline = computed(() => empty.value ? undefined : earlyBirdDeadline(cfg.value, input.value))
  const ebLeft = computed(() => ebDeadline.value ? daysLeft(payDate.value, ebDeadline.value) : -1)

  /** 采纳一个报名方案（推荐或对比里的） */
  function adopt(inp: QuoteInput) {
    selected.value = [...inp.courseIds]
    personal.value = (inp.personal ?? []).map(p => ({ mode: p.mode, hours: p.hours }))
    payDate.value = inp.payDate
    for (const k in lockEntry) delete lockEntry[k]
    for (const [id, g] of Object.entries(inp.entryGrade ?? {})) {
      const c = cfg.value.courses.find(x => x.id === id); if (c) lockEntry[c.subject] = g
    }
  }

  // ---------- 方案对比 ----------
  const plans = ref<Plan[]>([])
  function makePlan(inp: QuoteInput, name = ''): Plan {
    const qq = quote(cfg.value, inp)
    const lt = inp.manualTotal ? undefined : lateQuote(cfg.value, inp)
    const lateTotal = lt && lt.quote.total > qq.total ? lt.quote.total : undefined
    return { id: Math.random().toString(36).slice(2), name, input: JSON.parse(JSON.stringify(inp)), quote: qq,
      recommended: false, deadline: lateTotal ? lt!.deadline : undefined, lateTotal }
  }
  function addPlan(inp: QuoteInput = input.value) {
    if (plans.value.some(p => inputKey(p.input) === inputKey(inp))) return showToast('这个方案已经在对比里了')
    if (plans.value.length >= MAX_PLANS) return showToast(`最多对比 ${MAX_PLANS} 个方案`)
    const p = makePlan(inp, `方案${LETTERS[plans.value.length]}`)
    plans.value.push(p); showSuccessToast(`已加入${p.name}`)
  }
  function setRecommended(p: Plan) { plans.value.forEach(x => (x.recommended = x === p ? !x.recommended : false)) }
  function removePlan(p: Plan) { plans.value = plans.value.filter(x => x !== p) }
  /** 发给家长的方案：有对比就发对比，否则发当前选择 */
  const toSend = computed(() => plans.value.length ? plans.value : (empty.value ? [] : [makePlan(input.value, '报名方案')]))

  // ---------- 发给家长：寄语、明细 ----------
  const withNote = useLocalFlag('qw-poster-note', false)     // 寄语默认不带（学校反馈）
  const withDetail = useLocalFlag('qw-poster-detail', true)
  const note = ref('')
  const noteEdited = ref(false)  // 老师改过就保留老师的；方案变了恢复自动生成
  const noteOptions = computed(() => noteCandidates(toSend.value, today, cfg.value))
  const autoNote = () => defaultNote(toSend.value, today, cfg.value)
  function refreshNote() { if (!noteEdited.value) note.value = autoNote() }
  function resetNote() { note.value = autoNote(); noteEdited.value = false }
  function addNote(x: string) { if (!note.value.includes(x)) note.value += x; noteEdited.value = true }
  watch(() => toSend.value.map(p => `${p.name}:${p.quote.total}:${p.recommended}`).join('|'), () => { noteEdited.value = false })
  const sendNote = computed(() => withNote.value ? note.value.trim() : '')

  // ---------- 课程大纲 ----------
  const withSyllabus = useLocalFlag('qw-send-syllabus', true)
  /** 这门课已上线的大纲（可以有多份） */
  const syllabiOf = (courseId: string) => syllabi.value.filter(x => x.courseIds.includes(courseId))
  /** 要发的方案里涉及的每份大纲（同一份只列一次，带上用它的课程名），以及没有大纲的课 */
  const sylSkip = reactive<Record<string, boolean>>({}) // 老师取消勾选的大纲
  const sendSyllabi = computed(() => {
    const ids = [...new Set(toSend.value.flatMap(p => p.input.courseIds))]
    const courses = cfg.value.courses.filter(c => ids.includes(c.id))
    const items: { s: Syllabus; label: string }[] = []
    for (const s of syllabi.value) {
      const used = courses.filter(c => s.courseIds.includes(c.id))
      if (!used.length) continue
      const many = used.some(c => syllabiOf(c.id).length > 1) // 一门课有几份大纲时，带上大纲名区分
      items.push({ s, label: used.map(c => shortName(c.name)).join('、') + (many ? `（${s.name}）` : '') })
    }
    return { items, missing: courses.filter(c => !syllabiOf(c.id).length).map(c => shortName(c.name)) }
  })
  /** 真正要发的大纲：总开关打开、且没被取消勾选的 */
  const pickedSyllabi = computed(() => withSyllabus.value ? sendSyllabi.value.items.filter(x => !sylSkip[x.s.id]).map(x => x.s) : [])

  return {
    today, cfg, cfgNote, loadConfig, me, stu,
    grade, payDate, selected, personal, manual, lockEntry, gradeName, shortName, isSelected, toggle, lockOpts,
    input, q, empty, suggestions, ebDeadline, ebLeft, adopt,
    plans, addPlan, setRecommended, removePlan, toSend,
    withNote, withDetail, note, noteEdited, noteOptions, refreshNote, resetNote, addNote, sendNote,
    withSyllabus, syllabi, syllabiOf, sendSyllabi, sylSkip, pickedSyllabi,
  }
}

export type QuoteState = ReturnType<typeof createQuoteState>
const KEY: InjectionKey<QuoteState> = Symbol('quote')
export function provideQuote() { const s = createQuoteState(); provide(KEY, s); return s }
export function useQuote() {
  const s = inject(KEY)
  if (!s) throw new Error('useQuote() 只能在报价页里用')
  return s
}
