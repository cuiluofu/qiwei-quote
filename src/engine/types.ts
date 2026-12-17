// 计价配置与结果的数据结构。配置是纯数据，将来由教务后台编辑；引擎只读配置，不写死任何活动。

export type Term = 'winter' | 'spring' | 'summer' | 'autumn' | 'camp'
export type Stage = 'primary' | 'junior' | 'senior'

/** 班课：按“节”计价（一节 = 2 课时） */
export interface ClassCourse {
  id: string
  grade: string            // 年级 id，如 g8 = 初二
  term: Term
  subject: string          // 科目名，用于数科数和同科连报配对
  name: string             // 展示名
  lessons: number          // 节数
  unitPrice: number        // 每节原价（元）
  /** 是否参加多科价、早报、连报等优惠；校长班、集训为 false */
  promo: boolean
  /** 是否计入多科连报的科目数 */
  countsForMulti: boolean
  /** 老生沿用入班年级的价格（如校长班：初一入班 160，到初二、初三仍按 160） */
  priceLock?: boolean
  /** 也对这些年级开放（合班课，如初一初二合班化学挂在初一，这里填 ['g8']）。学生报课时按学生本人年级算优惠 */
  alsoFor?: string[]
  note?: string
}

// ---------- 课程大纲 ----------
/** 课程安排里的一行：第几节、讲什么 */
export interface SyllabusUnit {
  range: string        // “第 1–3 节”“附录”
  tag?: string         // “专题一”
  title: string
  level?: 1 | 2 | 3    // 难度：基础 / 提高 / 拔高
  points: string[]
}
/** 一份大纲。template = 按统一模板生成图片；image = 学校做好的图，原样发。
 *  大纲和价格版本分开存：每份单独保存、单独上线，不进价格配置。 */
export interface Syllabus {
  id: string
  kind: 'template' | 'image'
  /** 用于哪些课程（课程 id）。一门课可以有多份大纲 */
  courseIds: string[]
  /** draft = 还在整理，老师端看不到；live = 已上线 */
  status: 'draft' | 'live'
  updatedAt?: string
  updatedBy?: string
  name: string          // 后台里看的名字，如“初三数学寒假”
  subject: string       // 决定配色和图形
  grade?: string        // 决定强调色
  // ---- template ----
  title?: string        // 海报大标题：“初三数学”
  subtitle?: string     // “寒假班 · 2027”
  headline?: string     // 一两句话说清这期学什么，换行用 \n
  stats?: { value: string; label: string }[]
  whyTitle?: string     // “为什么是这个寒假”
  pains?: { title: string; text: string; stress?: string }[]  // stress = 红字强调的后果
  gains?: { title: string; text: string }[]
  units?: SyllabusUnit[]
  footer?: string
  /** 文案是整理时代写的，还没让任课老师确认 */
  unconfirmed?: boolean
  // ---- image ----
  images?: string[]     // 图片地址：内置图片路径、云存储 fileID 或 data URL
}

/** 个性化课程（一对一 ~ 一对五、小组课）：按小时计价 */
export interface PersonalPrice {
  grade: string
  mode: string   // 1v1, 1v2 ... group
  hourly: number // 元/小时
}

export interface GradeDef { id: string; name: string; stage: Stage }

export interface DateWindow { from?: string; until?: string } // 含当天，YYYY-MM-DD

/** 多科阶梯单价：同年级同学期，按参加优惠的不同科目数取单价 */
export interface MultiSubjectRule extends DateWindow {
  type: 'multiSubject'
  id: string
  name: string
  grade: string
  term: Term
  /** 报 N 科及以上时，每节在课程原价基础上减 off 元（1 科通常 off=0）。
   *  改课程原价会自动带动多科价。旧数据里的 unitPrice（绝对价）由 normalizeConfig 转换。 */
  tiers: { minSubjects: number; off: number; unitPrice?: number }[]
}

/** 某门课的整期特价（替代 节数×单价） */
export interface CoursePriceRule extends DateWindow {
  type: 'coursePrice'
  id: string
  name: string
  courseId: string
  total: number
}

/** 打包价：同时选中这几门课时，合计按 total 收（按原价比例分摊到每门课） */
export interface BundleRule extends DateWindow {
  type: 'bundle'
  id: string
  name: string
  courseIds: string[]
  total: number
}

/** 按缴费日期的折扣（早报） */
export interface EarlyBirdRule extends DateWindow {
  type: 'earlyBird'
  id: string
  name: string
  grades: string[]
  terms: Term[]
  rate: number
}

/** 同科跨学期连报：两期都报的科目打折，或整组立减一次 */
export interface CrossTermRule extends DateWindow {
  type: 'crossTerm'
  id: string
  name: string
  grades: string[]
  terms: [Term, Term]
  /** 只限这些科目；不填 = 所有参加优惠的科目 */
  subjects?: string[]
  rate?: number      // 例如 0.95，作用于两期该科目
  amountOff?: number // 例如 180，每个连报科目减一次
}

/** 个性化课程按总小时数打折 */
export interface VolumeRule {
  type: 'volume'
  id: string
  name: string
  tiers: { minHours: number; rate: number }[]
  /** true = 同一学段所有个性化课程小时数合并计算门槛 */
  poolWithinStage: boolean
}

export type Rule = MultiSubjectRule | CoursePriceRule | BundleRule | EarlyBirdRule | CrossTermRule | VolumeRule

export interface PricingConfig {
  version: string
  title: string
  rounding: {
    mode: 'floor' | 'round' | 'none' // floor = 抹掉角分
    at: 'end' | 'line'               // 只在最后一步，或每门课各自
  }
  grades: GradeDef[]
  personalModes: { id: string; name: string }[]
  courses: ClassCourse[]
  personalPrices: PersonalPrice[]
  rules: Rule[]
  /** 教务确认过的基准算例：发布前必须全部算对 */
  cases?: GoldenCase[]
}

export interface GoldenCase {
  id: string
  desc: string
  payDate: string
  courseIds: string[]
  personal?: { grade: string; mode: string; hours: number }[]
  entryGrade?: Record<string, string>
  /** 学生年级（报跨年级课程时用） */
  grade?: string
  expected: number
  source?: string
}

// ---------- 输入 ----------
export interface QuoteInput {
  payDate: string // YYYY-MM-DD
  courseIds: string[]
  personal?: { grade: string; mode: string; hours: number }[]
  /** 老师手动改价（可选）：直接给出最终应收和原因 */
  manualTotal?: { amount: number; reason: string }
  /** 锁价课程的入班年级：课程 id → 年级 id。不填 = 按当前年级新生价 */
  entryGrade?: Record<string, string>
  /** 学生本人年级。报对本年级开放的跨年级课程时，优惠按这个年级算；不填 = 按课程所属年级 */
  grade?: string
}

// ---------- 输出 ----------
export interface Step {
  label: string       // 如 “两科价 106 元/节”“早报 92 折”
  before: number
  after: number
}

export interface QuoteLine {
  key: string
  name: string
  qty: string          // “15 节”“12 小时”
  listTotal: number    // 原价
  steps: Step[]
  total: number        // 本行优惠后（未取整）
}

export interface Adjustment { label: string; amount: number } // 负数 = 减免

export interface Quote {
  lines: QuoteLine[]
  adjustments: Adjustment[]
  listTotal: number
  beforeRounding: number
  total: number        // 应收
  savings: number      // 原价 - 应收
  totalLessons: number
  perLesson?: number   // 班课平均每节
  warnings: string[]
  manual?: { amount: number; reason: string; computed: number }
}
