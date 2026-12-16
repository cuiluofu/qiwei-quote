// 大纲上的学科图形：按大纲内容里的关键词自动挑选。头部大图 420×300，小图标 52×52。
// 新增图形：往 MOTIFS 里加一项（subject、keywords、header、icon），不用改别处。
import type { Syllabus } from '../engine/types'

export interface Motif {
  id: string
  subject: string
  keywords: string[]
  /** 头部大图（线条色 l、强调色 a） */
  header: (l: string, a: string) => string
  /** 小图标（主色 c、强调色 a） */
  icon: (c: string, a: string) => string
}

const svgH = (body: string) => `<svg viewBox="0 0 420 300" fill="none" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const svgI = (body: string) => `<svg viewBox="0 0 52 52" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
const T = (x: number, y: number, s: string, c: string, size = 26, italic = true) =>
  `<text x="${x}" y="${y}" fill="${c}" stroke="none" font-size="${size}" ${italic ? 'font-style="italic"' : ''} font-family="Georgia,'Times New Roman',serif">${s}</text>`

export const MOTIFS: Motif[] = [
  // ---------- 数学 ----------
  { id: 'circle', subject: '数学', keywords: ['圆', '垂径', '圆周角', '扇形', '弧长'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><circle cx="230" cy="160" r="118"/><path d="M128 220 L230 42 L332 220"/><line x1="128" y1="220" x2="332" y2="220"/><line x1="230" y1="42" x2="230" y2="278" stroke-dasharray="8 8"/><rect x="222" y="212" width="8" height="8"/></g><g fill="${a}"><circle cx="230" cy="42" r="6"/><circle cx="128" cy="220" r="6"/><circle cx="332" cy="220" r="6"/></g>${T(244, 36, 'A', l)}${T(238, 156, 'O', l)}<circle cx="230" cy="160" r="4" fill="${l}"/>`),
    icon: (c, a) => svgI(`<circle cx="26" cy="27" r="20" stroke="${c}"/><path d="M10 35 L26 7 L42 35" stroke="${c}"/><circle cx="26" cy="7" r="3" fill="${a}"/><circle cx="26" cy="27" r="2" fill="${c}"/>`) },
  { id: 'parabola', subject: '数学', keywords: ['二次函数', '抛物线', '函数', '图象', '变量'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="2.5"><line x1="40" y1="230" x2="400" y2="230"/><line x1="220" y1="290" x2="220" y2="20"/><path d="M392 230 l-10 -6 M392 230 l-10 6 M220 24 l-6 10 M220 24 l6 10"/></g><path d="M100 290 Q220 -40 340 290" stroke="${a}" stroke-width="3.5"/><circle cx="220" cy="125" r="6" fill="${a}"/>${T(300, 70, 'y=ax²+bx+c', l, 24)}`),
    icon: (c, a) => svgI(`<path d="M4 44h44M26 4v44" stroke="${c}" opacity=".45"/><path d="M8 8 Q26 72 44 8" stroke="${a}"/>`) },
  { id: 'triangle', subject: '数学', keywords: ['三角形', '全等', '相似', '证明', '等腰', '动点', '压轴', '几何', '平行四边形', '四边形'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><path d="M70 260 L230 40 L390 260 Z"/><path d="M150 260 L230 150 L310 260" stroke="${a}"/><line x1="230" y1="40" x2="230" y2="260" stroke-dasharray="8 8"/></g><circle cx="230" cy="150" r="6" fill="${a}"/>${T(236, 34, 'A', l)}${T(48, 286, 'B', l)}${T(392, 286, 'C', l)}${T(240, 146, 'P', l)}`),
    icon: (c, a) => svgI(`<path d="M4 46 L22 8 L48 46Z" stroke="${c}"/><path d="M14 46 L22 30 L33 46" stroke="${a}"/><circle cx="22" cy="30" r="3" fill="${a}"/>`) },
  { id: 'parallel', subject: '数学', keywords: ['平行线', '相交线', '对顶角', '三线八角', '垂直'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><line x1="40" y1="100" x2="400" y2="100"/><line x1="40" y1="220" x2="400" y2="220"/><line x1="120" y1="290" x2="320" y2="20"/></g><path d="M268 100 a26 26 0 0 0 -15 -21" stroke="${a}" stroke-width="3"/><path d="M180 220 a26 26 0 0 0 -15 -21" stroke="${a}" stroke-width="3"/>${T(360, 90, 'a', l)}${T(360, 210, 'b', l)}${T(150, 66, 'a ∥ b', l, 28)}`),
    icon: (c, a) => svgI(`<path d="M4 18h44M4 34h44" stroke="${c}"/><path d="M14 48 L38 4" stroke="${a}"/>`) },
  { id: 'algebra', subject: '数学', keywords: ['整式', '幂', '因式分解', '分式', '方程', '不等式', '计算', '乘法公式', '根式'],
    header: (l, a) => svgH(`${T(70, 90, '(a+b)² = a²+2ab+b²', l, 30)}${T(110, 170, 'x² − y² = (x+y)(x−y)', a, 30)}${T(150, 250, 'aᵐ · aⁿ = aᵐ⁺ⁿ', l, 30)}`),
    icon: (c, a) => svgI(`<path d="M8 18h14M15 11v14M30 18h14M8 36h14M30 32h14M30 40h14" stroke="${c}"/><circle cx="37" cy="12" r="0" stroke="${a}"/>`) },
  { id: 'probability', subject: '数学', keywords: ['概率', '统计', '数据分析', '树状图'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><rect x="90" y="80" width="110" height="110" rx="18"/><rect x="240" y="130" width="110" height="110" rx="18" transform="rotate(12 295 185)"/></g><g fill="${a}"><circle cx="120" cy="110" r="9"/><circle cx="145" cy="135" r="9"/><circle cx="170" cy="160" r="9"/><circle cx="275" cy="160" r="9"/><circle cx="315" cy="210" r="9"/></g>${T(120, 270, 'P(A) = m/n', l, 28)}`),
    icon: (c, a) => svgI(`<rect x="8" y="8" width="36" height="36" rx="8" stroke="${c}"/><circle cx="18" cy="18" r="3" fill="${a}"/><circle cx="26" cy="26" r="3" fill="${a}"/><circle cx="34" cy="34" r="3" fill="${a}"/>`) },
  // ---------- 物理 ----------
  { id: 'lever', subject: '物理', keywords: ['杠杆', '滑轮', '机械', '机械效率', '斜面', '功'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><line x1="40" y1="160" x2="400" y2="160"/><path d="M200 160 L175 215 L225 215 Z"/><line x1="60" y1="160" x2="60" y2="230"/><rect x="40" y="230" width="40" height="40"/><line x1="360" y1="160" x2="360" y2="220"/></g><path d="M360 220 l-10 -14 M360 220 l10 -14" stroke="${a}" stroke-width="3"/><circle cx="300" cy="70" r="34" stroke="${l}" stroke-width="3"/><circle cx="300" cy="70" r="5" fill="${a}"/>${T(352, 250, 'F', a)}${T(100, 110, 'F₁L₁ = F₂L₂', l, 26)}`),
    icon: (c, a) => svgI(`<path d="M4 24h44" stroke="${c}"/><path d="M24 24 L18 38 H30 Z" stroke="${c}"/><rect x="6" y="28" width="10" height="10" stroke="${a}"/><path d="M42 24v14 M38 34l4 4 4-4" stroke="${a}"/>`) },
  { id: 'buoyancy', subject: '物理', keywords: ['浮力', '压强', '液体', '大气压', '阿基米德', '密度', '浮沉'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><path d="M90 60 V270 H330 V60"/><path d="M90 140 q30 -14 60 0 t60 0 t60 0 t60 0"/></g><rect x="175" y="150" width="70" height="70" stroke="${a}" stroke-width="3"/><path d="M210 150 V90 M200 104 l10 -14 l10 14" stroke="${a}" stroke-width="3"/><path d="M210 220 V262 M200 248 l10 14 l10 -14" stroke="${l}" stroke-width="3"/>${T(226, 92, 'F浮', a, 24, false)}${T(240, 40, 'F浮 = ρ液 g V排', l, 24, false)}`),
    icon: (c, a) => svgI(`<path d="M8 10 V46 H44 V10" stroke="${c}"/><path d="M8 22 q6 -4 12 0 t12 0 t12 0" stroke="${c}"/><rect x="19" y="24" width="14" height="14" stroke="${a}"/>`) },
  { id: 'motion', subject: '物理', keywords: ['力', '运动', '速度', '牛顿', '惯性', '摩擦', '二力平衡', '重力', '弹力'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><line x1="30" y1="230" x2="400" y2="230"/><rect x="150" y="150" width="100" height="80"/></g><path d="M250 190 H360 M346 180 l14 10 l-14 10" stroke="${a}" stroke-width="3.5"/><path d="M150 210 H70 M84 200 l-14 10 l14 10" stroke="${l}" stroke-width="3"/><path d="M200 230 V290" stroke="${l}" stroke-width="3" stroke-dasharray="6 6"/>${T(340, 172, 'F', a)}${T(60, 200, 'f', l)}${T(150, 80, 'v = s / t', l, 30)}`),
    icon: (c, a) => svgI(`<path d="M4 40h44" stroke="${c}"/><rect x="12" y="22" width="18" height="18" stroke="${c}"/><path d="M30 31h16 M42 27l4 4-4 4" stroke="${a}"/>`) },
  { id: 'circuit', subject: '物理', keywords: ['电路', '电流', '电荷', '电学', '电压', '电阻', '电磁', '电动机', '发电机'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><path d="M80 70 H340 V250 H80 Z"/><line x1="150" y1="250" x2="150" y2="230"/></g><g stroke="${a}" stroke-width="3.5"><line x1="190" y1="50" x2="190" y2="90"/><line x1="206" y1="58" x2="206" y2="82"/></g><rect x="186" y="62" width="24" height="16" fill="#0000" stroke="none"/><circle cx="340" cy="160" r="26" stroke="${l}" stroke-width="3"/><path d="M322 142 L358 178 M358 142 L322 178" stroke="${a}" stroke-width="3"/><rect x="170" y="236" width="70" height="28" stroke="${l}" stroke-width="3"/>${T(110, 160, 'I = U / R', l, 30)}`),
    icon: (c, a) => svgI(`<path d="M6 10 H46 V42 H6 Z" stroke="${c}"/><path d="M22 4 V16 M28 7 V13" stroke="${a}"/><circle cx="46" cy="26" r="6" stroke="${a}"/>`) },
  { id: 'light', subject: '物理', keywords: ['光', '反射', '折射', '平面镜', '透镜'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><line x1="40" y1="220" x2="400" y2="220"/><line x1="220" y1="60" x2="220" y2="290" stroke-dasharray="8 8"/><path d="M90 80 L220 220"/></g><path d="M220 220 L350 80" stroke="${a}" stroke-width="3.5"/><path d="M220 220 L280 290" stroke="${l}" stroke-width="3" opacity=".7"/>${T(110, 150, 'i', l)}${T(310, 150, 'r', a)}${T(250, 50, '∠i = ∠r', l, 26)}`),
    icon: (c, a) => svgI(`<path d="M4 40h44" stroke="${c}"/><path d="M8 10 L26 40 L44 10" stroke="${a}"/>`) },
  { id: 'sound', subject: '物理', keywords: ['声', '回声', '噪声', '音调', '响度'],
    header: (l, a) => svgH(`<path d="M30 150 q25 -80 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0" stroke="${l}" stroke-width="3"/><path d="M30 150 q25 -40 50 0 t50 0 t50 0 t50 0 t50 0 t50 0 t50 0" stroke="${a}" stroke-width="3"/>${T(120, 270, 'v声 = 340 m/s', l, 26, false)}`),
    icon: (c, a) => svgI(`<path d="M4 26 q5 -14 10 0 t10 0 t10 0 t10 0" stroke="${c}"/><path d="M4 26 q5 -7 10 0 t10 0 t10 0 t10 0" stroke="${a}"/>`) },
  { id: 'thermo', subject: '物理', keywords: ['温度', '熔化', '凝固', '汽化', '液化', '升华', '物态', '内能', '比热容', '热'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><path d="M200 40 V210 a30 30 0 1 0 24 0 V40 a12 12 0 0 0 -24 0"/><line x1="236" y1="80" x2="256" y2="80"/><line x1="236" y1="120" x2="256" y2="120"/><line x1="236" y1="160" x2="256" y2="160"/></g><path d="M212 120 V230" stroke="${a}" stroke-width="10"/><circle cx="212" cy="236" r="18" fill="${a}"/>${T(280, 130, 'Q = cmΔt', l, 28)}`),
    icon: (c, a) => svgI(`<path d="M22 6 V32 a7 7 0 1 0 8 0 V6 a4 4 0 0 0 -8 0" stroke="${c}"/><circle cx="26" cy="38" r="4" fill="${a}"/><path d="M26 16 V34" stroke="${a}"/>`) },
  // ---------- 化学 ----------
  { id: 'flask', subject: '化学', keywords: ['实验', '仪器', '溶液', '制备', '蒸馏', '净化', '检验'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><path d="M180 40 H240 M190 40 V120 L120 260 H300 L230 120 V40"/></g><path d="M150 200 H270 L294 252 H126 Z" fill="${a}" opacity=".55" stroke="none"/><g fill="${l}"><circle cx="200" cy="225" r="6"/><circle cx="225" cy="180" r="5"/><circle cx="212" cy="150" r="4"/></g>${T(170, 292, '2H₂O₂ → 2H₂O + O₂↑', l, 22, false)}`),
    icon: (c, a) => svgI(`<path d="M20 6 H32 M22 6 V20 L10 44 H42 L30 20 V6" stroke="${c}"/><path d="M15 34 H37 L41 42 H11 Z" fill="${a}" stroke="none"/>`) },
  { id: 'molecule', subject: '化学', keywords: ['分子', '原子', '元素', '物质', '反应', '氧化还原', '离子', '化学式', '方程式', '物质的量'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><line x1="210" y1="150" x2="120" y2="90"/><line x1="210" y1="150" x2="320" y2="100"/><line x1="210" y1="150" x2="230" y2="260"/></g><circle cx="210" cy="150" r="36" fill="${a}" opacity=".85"/><g stroke="${l}" stroke-width="3"><circle cx="120" cy="90" r="22"/><circle cx="320" cy="100" r="22"/><circle cx="230" cy="260" r="22"/></g>${T(60, 270, 'Fe + CuSO₄', l, 24, false)}`),
    icon: (c, a) => svgI(`<line x1="26" y1="26" x2="10" y2="12" stroke="${c}"/><line x1="26" y1="26" x2="44" y2="16" stroke="${c}"/><line x1="26" y1="26" x2="28" y2="46" stroke="${c}"/><circle cx="26" cy="26" r="8" fill="${a}"/><circle cx="10" cy="12" r="5" stroke="${c}"/><circle cx="44" cy="16" r="5" stroke="${c}"/>`) },
  { id: 'metal', subject: '化学', keywords: ['金属', '合金', '酸', '碱', '盐'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><rect x="70" y="70" width="80" height="80" rx="8"/><rect x="170" y="70" width="80" height="80" rx="8"/><rect x="270" y="70" width="80" height="80" rx="8"/></g>${T(90, 125, 'K', l, 40, false)}${T(188, 125, 'Fe', a, 40, false)}${T(286, 125, 'Cu', l, 40, false)}${T(70, 230, 'K Ca Na Mg Al Zn Fe…', l, 26, false)}`),
    icon: (c, a) => svgI(`<rect x="6" y="14" width="18" height="24" rx="3" stroke="${c}"/><rect x="28" y="14" width="18" height="24" rx="3" stroke="${a}"/>`) },
  // ---------- 英语 ----------
  { id: 'tense', subject: '英语', keywords: ['时', '过去', '现在', '完成', '进行'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><line x1="30" y1="170" x2="400" y2="170"/><path d="M392 170 l-12 -8 M392 170 l-12 8"/></g><circle cx="120" cy="170" r="9" fill="${l}"/><circle cx="240" cy="170" r="11" fill="${a}"/><circle cx="350" cy="170" r="9" fill="${l}"/>${T(80, 225, 'did', l, 28)}${T(200, 225, 'have done', a, 28)}${T(320, 225, 'will', l, 28)}${T(130, 110, 'past · now · future', l, 26)}`),
    icon: (c, a) => svgI(`<path d="M4 26h44 M42 22l4 4-4 4" stroke="${c}"/><circle cx="16" cy="26" r="3" fill="${c}"/><circle cx="30" cy="26" r="4" fill="${a}"/>`) },
  { id: 'words', subject: '英语', keywords: ['Unit', '单词', '词汇', '课文', '句型', '连词', '代词', '情态', '名词', '形容词'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><path d="M90 60 H320 a20 20 0 0 1 20 20 V170 a20 20 0 0 1 -20 20 H170 L120 230 V190 H90 a20 20 0 0 1 -20 -20 V80 a20 20 0 0 1 20 -20 Z"/></g>${T(110, 145, 'Hello!', a, 54)}${T(230, 270, 'A b C', l, 40)}`),
    icon: (c, a) => svgI(`<path d="M8 8 H44 V34 H20 L12 42 V34 H8 Z" stroke="${c}"/><text x="13" y="28" font-size="16" fill="${a}" stroke="none" font-family="Georgia,serif" font-style="italic">Abc</text>`) },
  // ---------- 语文 ----------
  { id: 'scroll', subject: '语文', keywords: ['文言', '古诗', '诗', '阅读', '作文', '写作', '名著'],
    header: (l, a) => svgH(`<g stroke="${l}" stroke-width="3"><rect x="90" y="40" width="240" height="230" rx="6"/><line x1="90" y1="60" x2="330" y2="60"/><line x1="90" y1="250" x2="330" y2="250"/></g><g fill="${l}" stroke="none" font-size="30" font-family="'Songti SC','Noto Serif CJK SC',serif">${['学', '而', '时', '习'].map((ch, i) => `<text x="${270 - i * 50}" y="${120 + i * 30}">${ch}</text>`).join('')}</g><rect x="280" y="190" width="38" height="38" fill="${a}" stroke="none"/>`),
    icon: (c, a) => svgI(`<rect x="8" y="6" width="36" height="40" rx="3" stroke="${c}"/><path d="M34 14 V34 M24 14 V30 M14 14 V26" stroke="${c}"/><rect x="32" y="36" width="8" height="8" fill="${a}"/>`) },
]

/** 某学科的默认图形（没有关键词命中时用） */
const DEFAULT: Record<string, string> = { 数学: 'algebra', 物理: 'motion', 化学: 'molecule', 英语: 'words', 语文: 'scroll' }

const subjectOf = (s: string) => Object.keys(DEFAULT).find(k => s.includes(k))
const motifsOf = (subject: string) => { const k = subjectOf(subject); return MOTIFS.filter(m => m.subject === k) }
const hits = (m: Motif, text: string) => m.keywords.reduce((n, k) => n + (text.split(k).length - 1), 0)

/** 按大纲内容选头部图形：关键词出现最多的那个；都没有就用学科默认 */
export function headerMotif(s: Syllabus): Motif | undefined {
  const text = [s.headline, ...(s.units ?? []).flatMap(u => [u.title, ...u.points]), ...(s.gains ?? []).map(g => g.title + g.text)].join(' ')
  const list = motifsOf(s.subject)
  const best = list.map(m => ({ m, n: hits(m, text) })).sort((a, b) => b.n - a.n)[0]
  return best && best.n > 0 ? best.m : MOTIFS.find(m => m.id === DEFAULT[subjectOf(s.subject) ?? ''])
}

/** “学完能做到”每一格的小图标 */
export function iconMotif(subject: string, text: string): Motif | undefined {
  const list = motifsOf(subject)
  const best = list.map(m => ({ m, n: hits(m, text) })).sort((a, b) => b.n - a.n)[0]
  return best && best.n > 0 ? best.m : MOTIFS.find(m => m.id === DEFAULT[subjectOf(subject) ?? ''])
}
