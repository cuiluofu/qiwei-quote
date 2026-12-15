<script setup lang="ts">
import { computed, reactive, ref, watch, nextTick, shallowRef, onMounted } from 'vue'
import { showToast, showSuccessToast } from 'vant'
import { domToPng } from 'modern-screenshot'
import { store, bundledConfig } from './lib/store'
import { encodeCase } from './lib/caseCode'
import type { PricingConfig, QuoteInput, Term } from './engine/types'
import { quote } from './engine/quote'
import { suggest, earlyBirdDeadline } from './engine/suggest'
import { type Plan, yuan, quoteText, savingsBreakdown, daysLeft, foldLabel, md, noteCandidates, defaultNote } from './lib/present'
import Poster from './components/Poster.vue'
import { TERMS, TERM_NAME_RE } from './engine/terms'

const cfg = shallowRef<PricingConfig>(bundledConfig())
const cfgNote = ref('')
onMounted(async () => {
  try {
    const p = await store.loadPublished()
    cfg.value = p.config
    cfgNote.value = p.meta ? `价格版本：${p.meta.publishedAt.slice(0, 10)} ${p.meta.note}` : '价格版本：内置初始价格'
  } catch { cfgNote.value = '没连上服务器，正在用内置价格，金额可能不是最新的' }
})
const SCHOOL = '青岛启维文化培训学校'
const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) // 北京时间

// ---------- 访问码 ----------
const CODE = import.meta.env.VITE_ACCESS_CODE as string | undefined
const unlocked = ref(!CODE || localStorage.getItem('qw-code') === CODE)
const codeInput = ref('')
function unlock() {
  if (codeInput.value.trim() === CODE) { localStorage.setItem('qw-code', CODE!); unlocked.value = true }
  else showToast('访问码不对')
}

// ---------- 老师信息（存在本机） ----------
const me = reactive({ teacher: localStorage.getItem('qw-teacher') ?? '', phone: localStorage.getItem('qw-phone') ?? '' })
watch(me, v => { localStorage.setItem('qw-teacher', v.teacher); localStorage.setItem('qw-phone', v.phone) })

// ---------- 当前选择 ----------
const grade = ref('g8')
const payDate = ref(today)
const selected = ref<string[]>([])
const personal = ref<{ mode: string; hours: number }[]>([])
const manual = ref<{ amount: number; reason: string } | undefined>()
const lockEntry = reactive<Record<string, string>>({}) // 锁价课程的入班年级，按科目
watch(grade, () => { selected.value = []; personal.value = []; manual.value = undefined; for (const k in lockEntry) delete lockEntry[k] })

const gradeName = computed(() => cfg.value.grades.find(g => g.id === grade.value)?.name ?? '')
const coursesOf = (t: Term) => cfg.value.courses.filter(c => c.grade === grade.value && c.term === t)
const chipName = (n: string) => n.replace(gradeName.value, '').replace(TERM_NAME_RE, '')

// 老生锁价（如校长班）：选了锁价课程时，问“从哪个年级开始上的”
const gradeIdx = (id: string) => cfg.value.grades.findIndex(g => g.id === id)
const lockOpts = computed(() => {
  const subs = [...new Set(cfg.value.courses.filter(c => selected.value.includes(c.id) && c.priceLock).map(c => c.subject))]
  return subs.map(subject => {
    const mine = cfg.value.courses.find(c => selected.value.includes(c.id) && c.priceLock && c.subject === subject)!
    const stage = cfg.value.grades.find(g => g.id === grade.value)?.stage
    const earlier = cfg.value.grades.filter(g => g.stage === stage && gradeIdx(g.id) < gradeIdx(grade.value))
      .map(g => ({ g, c: cfg.value.courses.find(c => c.priceLock && c.grade === g.id && c.subject === subject && c.term === mine.term)
        ?? cfg.value.courses.find(c => c.priceLock && c.grade === g.id && c.subject === subject) }))
      .filter(x => x.c).reverse()
    return { subject, label: chipName(mine.name), price: mine.unitPrice, options: earlier.map(x => ({ id: x.g.id, name: x.g.name, price: x.c!.unitPrice })) }
  }).filter(o => o.options.length)
})
const entryGrade = computed(() => {
  const out: Record<string, string> = {}
  for (const c of cfg.value.courses) if (selected.value.includes(c.id) && c.priceLock && lockEntry[c.subject]) out[c.id] = lockEntry[c.subject]
  return Object.keys(out).length ? out : undefined
})
const input = computed<QuoteInput>(() => ({
  payDate: payDate.value, courseIds: selected.value,
  personal: personal.value.filter(p => p.hours > 0).map(p => ({ grade: grade.value, mode: p.mode, hours: p.hours })),
  manualTotal: manual.value,
  entryGrade: entryGrade.value,
}))
const q = computed(() => quote(cfg.value, input.value))
const empty = computed(() => !selected.value.length && !input.value.personal!.length)
const suggestions = computed(() => empty.value ? [] : suggest(cfg.value, { ...input.value, manualTotal: undefined }))
const showDetail = ref(false)

// ---------- 学员信息（选填，海报和文案里称呼用，不保存到服务器） ----------
const stu = reactive({ name: '', school: '' })
// 寄语：默认按方案自动生成；老师改过就保留老师的，点「恢复推荐文案」重新生成
const note = ref('')
const noteEdited = ref(false)
const noteOptions = computed(() => noteCandidates(toShow.value, today, cfg.value))
function openPosterSet() {
  if (!noteEdited.value) note.value = defaultNote(toShow.value, today, cfg.value)
  showPosterSet.value = true
}
function resetNote() { note.value = defaultNote(toShow.value, today, cfg.value); noteEdited.value = false }
function addNote(x: string) { note.value = note.value.includes(x) ? note.value : (note.value + x); noteEdited.value = true }
// 早报倒计时（选课后显示在日期旁）
const ebDeadline = computed(() => empty.value ? undefined : earlyBirdDeadline(cfg.value, input.value))
const ebLeft = computed(() => ebDeadline.value ? daysLeft(payDate.value, ebDeadline.value) : -1)
const GROUPS = computed(() => {
  const st: Record<string, string> = { primary: '小学', junior: '初中', senior: '高中' }
  const m = new Map<string, { id: string; name: string }[]>()
  for (const g of cfg.value.grades) { const k = st[g.stage] ?? '其他'; m.set(k, [...(m.get(k) ?? []), g]) }
  return [...m]
})
const showPosterSet = ref(false)
const themeVars = { primaryColor: '#151826', switchOnBackground: '#151826', dialogRadius: '18px' }

function toggle(id: string) {
  const i = selected.value.indexOf(id)
  selected.value = i >= 0 ? selected.value.filter(x => x !== id) : [...selected.value, id]
}
function addPersonal() { personal.value.push({ mode: '1v1', hours: 20 }) }

// ---------- 方案对比 ----------
const plans = ref<Plan[]>([])
const LETTERS = 'ABC'
function makePlan(inp: QuoteInput): Plan {
  const qq = quote(cfg.value, inp)
  const dl = earlyBirdDeadline(cfg.value, inp)
  let lateTotal: number | undefined
  if (dl && !inp.manualTotal) {
    const t = new Date(dl + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 1)
    const late = quote(cfg.value, { ...inp, payDate: t.toISOString().slice(0, 10) }).total
    if (late > qq.total) lateTotal = late
  }
  return { id: Math.random().toString(36).slice(2), name: '', input: JSON.parse(JSON.stringify(inp)), quote: qq, recommended: false, deadline: lateTotal ? dl : undefined, lateTotal }
}
function addPlan(inp: QuoteInput = input.value) {
  const key = (x: QuoteInput) => JSON.stringify([[...x.courseIds].sort(), x.personal ?? [], x.payDate, x.manualTotal ?? null])
  if (plans.value.some(p => key(p.input) === key(inp))) return showToast('这个方案已经在对比里了')
  if (plans.value.length >= 3) return showToast('最多对比 3 个方案')
  const p = makePlan(inp); p.name = `方案${LETTERS[plans.value.length]}`
  plans.value.push(p); showSuccessToast(`已加入${p.name}`)
}
function adopt(inp: QuoteInput) {
  selected.value = [...inp.courseIds]
  personal.value = (inp.personal ?? []).map(p => ({ mode: p.mode, hours: p.hours }))
  payDate.value = inp.payDate
}
function setRecommended(p: Plan) { plans.value.forEach(x => (x.recommended = x === p ? !x.recommended : false)) }
function removePlan(p: Plan) { plans.value = plans.value.filter(x => x !== p) }
const showPlans = ref(false)
const meShow = ref(false)
const toShow = computed(() => plans.value.length ? plans.value : (empty.value ? [] : [Object.assign(makePlan(input.value), { name: '报名方案' })]))

// ---------- 复制文字 ----------
async function copyText() {
  if (!toShow.value.length) return showToast('请先选课')
  const text = quoteText(cfg.value, toShow.value, gradeName.value, { student: stu.name.trim(), note: posterNote.value ? note.value : '', today })
  try { await navigator.clipboard.writeText(text); showSuccessToast('已复制，可直接粘贴发给家长') }
  catch { textToCopy.value = text }
}
const textToCopy = ref('')
const showTextPreview = ref(false)
const previewText = computed(() => toShow.value.length ? quoteText(cfg.value, toShow.value, gradeName.value, { student: stu.name.trim(), note: posterNote.value ? note.value : '', today }) : '')

// ---------- 海报 ----------
const posterEl = ref<HTMLElement>()
const posterImg = ref('')
const posterBusy = ref(false)
// 寄语默认不带（学校反馈）；老师打开后记住选择
const posterNote = ref(localStorage.getItem('qw-poster-note') === '1')
watch(posterNote, v => localStorage.setItem('qw-poster-note', v ? '1' : '0'))
const posterDetail = ref(localStorage.getItem('qw-poster-detail') !== '0')
watch(posterDetail, v => localStorage.setItem('qw-poster-detail', v ? '1' : '0'))
async function makePoster() {
  if (!toShow.value.length) return showToast('请先选课')
  showPosterSet.value = false
  posterBusy.value = true; posterImg.value = ''
  await nextTick()
  try {
    posterImg.value = await domToPng(posterEl.value!.firstElementChild as HTMLElement, {
      scale: 2,
      // 截图库会把页面上算好的高度写死到每个元素上；手机截图时字体略宽一折行，文字就会叠到下一行上。
      // 有内容的元素一律改回自动高度，多出的行往下顶，而不是叠在一起。
      onCloneEachNode: (n: Node) => {
        if (n instanceof HTMLElement && n.childNodes.length && !n.classList.contains('poster')) { n.style.height = 'auto'; n.style.blockSize = 'auto' }
      },
    })
  }
  catch (e) { showToast('生成失败，请重试'); console.error(e) }
  finally { posterBusy.value = false }
}

// ---------- 手动改价 / 价格不对 ----------
const manualDlg = reactive({ show: false, amount: '', reason: '' })
function saveManual() {
  const a = Number(manualDlg.amount)
  if (!a || !manualDlg.reason.trim()) return showToast('请填写金额和原因')
  manual.value = { amount: a, reason: manualDlg.reason.trim() }; manualDlg.show = false
}
const wrongDlg = reactive({ show: false, amount: '' })
async function reportWrong() {
  const lines = [`【报价核对】${gradeName.value}，缴费日 ${payDate.value}`,
    ...cfg.value.courses.filter(c => selected.value.includes(c.id)).map(c => `- ${c.name} ${c.lessons} 节`),
    ...input.value.personal!.map(p => `- ${cfg.value.personalModes.find(m => m.id === p.mode)?.name} ${p.hours} 小时`),
    `系统算的：${q.value.total} 元；应该是：${wrongDlg.amount} 元`,
    `算例码：${encodeCase({ ...input.value, manualTotal: undefined })}`]
  const text = lines.join('\n')
  try { await navigator.clipboard.writeText(text); showSuccessToast('已复制，请发给教务负责人') } catch { textToCopy.value = text }
  wrongDlg.show = false
}
// 方案变了（换课、换方案），寄语回到自动生成
watch(() => toShow.value.map(p => `${p.name}:${p.quote.total}:${p.recommended}`).join('|'), () => { noteEdited.value = false })
</script>

<template>
  <van-config-provider :theme-vars="themeVars">
  <!-- 访问码 -->
  <div v-if="!unlocked" class="gate">
    <div class="gate-card">
      <div class="brand-mark">启</div>
      <div class="gate-title">启维报价</div>
      <div class="gate-sub">招生老师专用 · 请输入学校给的访问码</div>
      <input v-model="codeInput" class="gate-input" placeholder="访问码" @keyup.enter="unlock" />
      <button class="btn-primary block" @click="unlock">进入</button>
    </div>
  </div>

  <div v-else class="app">
    <!-- 顶部 -->
    <header class="top">
      <div>
        <div class="top-school">{{ SCHOOL }}</div>
        <div class="top-title">报价助手</div>
        <div class="top-ver">{{ cfgNote }}</div>
      </div>
      <button class="me-btn" @click="meShow = true">
        <span class="avatar">{{ (me.teacher || '我').slice(0, 1) }}</span>
        <span>{{ me.teacher || '我的信息' }}</span>
      </button>
    </header>

    <!-- 学员 -->
    <section class="panel">
      <div class="panel-h"><span class="step">1</span>学员<span class="hint">选填，印在海报上，让家长看到是专属方案</span></div>
      <div class="two">
        <input v-model="stu.name" class="inp" placeholder="学生姓名，如 张小明" />
        <input v-model="stu.school" class="inp" placeholder="就读学校" />
      </div>
    </section>

    <!-- 年级与日期 -->
    <section class="panel">
      <div class="panel-h"><span class="step">2</span>年级与缴费日</div>
      <div v-for="[k, gs] in GROUPS" :key="k" class="grade-row">
        <span class="grade-k">{{ k }}</span>
        <div class="seg">
          <button v-for="g in gs" :key="g.id" class="seg-i" :class="{ on: g.id === grade }" @click="grade = g.id">{{ g.name }}</button>
        </div>
      </div>
      <div class="date-row">
        <span>预计缴费</span>
        <input v-model="payDate" type="date" class="inp date" />
        <span v-if="ebDeadline && ebLeft >= 0" class="eb-pill">早报截止 {{ md(ebDeadline) }} · {{ ebLeft ? `剩 ${ebLeft} 天` : '今天截止' }}</span>
      </div>
    </section>

    <!-- 选课 -->
    <section class="panel">
      <div class="panel-h"><span class="step">3</span>选课程<span class="hint">点选，可多选</span></div>
      <template v-for="t in TERMS" :key="t.id">
        <div v-if="coursesOf(t.id).length" class="term">
          <div class="term-name">{{ t.name }}</div>
          <div class="tiles">
            <button v-for="c in coursesOf(t.id)" :key="c.id" class="tile" :class="{ on: selected.includes(c.id) }" @click="toggle(c.id)">
              <span class="tick">✓</span>
              <span class="tile-name">{{ chipName(c.name) }}</span>
              <span class="tile-sub">{{ c.lessons }} 节 · ¥{{ c.unitPrice }}/节</span>
              <span v-if="!c.promo" class="tile-flag">不参加优惠</span>
            </button>
          </div>
        </div>
      </template>
      <div class="term">
        <div class="term-name">一对一 / 一对多 / 小组课</div>
        <div v-for="(p, i) in personal" :key="i" class="personal">
          <select v-model="p.mode" class="inp sel"><option v-for="m in cfg.personalModes" :key="m.id" :value="m.id">{{ m.name }}</option></select>
          <van-stepper v-model="p.hours" min="1" max="200" integer />
          <span class="muted">小时</span>
          <van-icon name="cross" class="x" @click="personal.splice(i, 1)" />
        </div>
        <button class="btn-ghost sm" @click="addPersonal">＋ 添加个性化课程</button>
      </div>
      <div v-for="o in lockOpts" :key="o.subject" class="lock">
        <div class="lock-q">{{ o.label }}：孩子从哪个年级开始上的？<small>老生一直按入班那年的价格</small></div>
        <div class="lock-opts">
          <button class="lock-o" :class="{ on: !lockEntry[o.subject] }" @click="delete lockEntry[o.subject]">今年新入班<b>¥{{ o.price }}/节</b></button>
          <button v-for="x in o.options" :key="x.id" class="lock-o" :class="{ on: lockEntry[o.subject] === x.id }" @click="lockEntry[o.subject] = x.id">{{ x.name }}就开始上<b>¥{{ x.price }}/节</b></button>
        </div>
      </div>
    </section>

    <!-- 报价 -->
    <section v-if="!empty" class="quote">
      <div class="q-label">{{ stu.name ? `${stu.name}的应付金额` : '应付金额' }}</div>
      <div class="q-pay"><span class="cur">¥</span>{{ yuan(q.total) }}</div>
      <div class="q-anchor">
        <span>原价 <s>¥{{ yuan(q.listTotal) }}</s></span>
        <span v-if="q.savings > 0" class="q-save">立省 ¥{{ yuan(q.savings) }}</span>
        <span v-if="foldLabel(q.total, q.listTotal)" class="q-fold">{{ foldLabel(q.total, q.listTotal) }}</span>
      </div>
      <div v-if="q.perLesson && q.totalLessons" class="q-per">班课共 {{ q.totalLessons }} 节 · 平均每节 ¥{{ yuan(q.perLesson) }}</div>
      <div v-if="q.manual" class="q-manual">已手动改价：系统价 ¥{{ yuan(q.manual.computed) }}（{{ q.manual.reason }}） <a @click="manual = undefined">撤销</a></div>
      <div class="q-rows">
        <div v-for="b in savingsBreakdown(q)" :key="b.label" class="q-row"><span>{{ b.label }}</span><span>−¥{{ yuan(b.amount) }}</span></div>
      </div>
      <button class="q-toggle" @click="showDetail = !showDetail">{{ showDetail ? '收起计算明细' : '查看计算明细' }}</button>
      <div v-if="showDetail" class="q-detail">
        <div v-for="l in q.lines" :key="l.key" class="dline">
          <div class="dname">{{ l.name }}<small>{{ l.qty }}</small></div>
          <div v-for="(s, i) in l.steps" :key="i" class="dstep"><span>{{ i ? '→ ' : '' }}{{ s.label }}</span><span>{{ yuan(s.after) }}</span></div>
        </div>
        <div v-for="a in q.adjustments" :key="a.label" class="dstep"><span>{{ a.label }}</span><span>{{ yuan(a.amount) }}</span></div>
        <div class="dstep total"><span>合计 {{ yuan(q.beforeRounding) }}，{{ cfg.rounding.mode === 'floor' ? '抹零' : '取整' }}后</span><b>{{ yuan(q.manual ? q.manual.computed : q.total) }}</b></div>
      </div>
      <div v-for="w in q.warnings" :key="w" class="q-warn">{{ w }}</div>
      <div class="q-links"><a @click="manualDlg.show = true">手动改价</a><i>·</i><a @click="wrongDlg.show = true">价格不对？</a></div>
    </section>

    <!-- 推荐 -->
    <section v-if="suggestions.length" class="panel">
      <div class="panel-h"><span class="step gold">✦</span>可以推荐给家长</div>
      <div v-for="s in suggestions" :key="s.title" class="sug">
        <div class="sug-title">{{ s.title }}</div>
        <div class="muted">{{ s.detail }}</div>
        <div v-if="s.kind !== 'earlyBird'" class="sug-btns">
          <button class="btn-ghost sm" @click="adopt(s.input)">改成这样</button>
          <button class="btn-ghost sm accent" @click="addPlan(s.input)">加入对比</button>
        </div>
      </div>
    </section>

    <!-- 底部操作条 -->
    <div v-if="plans.length" class="cmp-bar" @click="showPlans = true">
      <span>对比中：{{ plans.map(p => p.name).join('、') }}</span><b>查看对比 ›</b>
    </div>
    <div class="dock">
      <div class="dock-sum">
        <template v-if="!empty"><b>¥{{ yuan(q.total) }}</b><span v-if="q.savings > 0">省 ¥{{ yuan(q.savings) }}</span></template>
        <span v-else class="muted">先选课程</span>
      </div>
      <button class="dock-btn" :disabled="empty" @click="addPlan()">＋ 加入对比</button>
      <button class="btn-primary" :disabled="empty && !plans.length" @click="openPosterSet">发给家长</button>
    </div>

    <!-- 方案对比 -->
    <van-popup v-model:show="showPlans" position="bottom" round closeable style="max-height: 82%">
      <div class="sheet">
        <h3>方案对比 <small>最多 3 个，海报会并排展示</small></h3>
        <div v-if="!plans.length" class="muted">还没有方案。选好课后点底部「＋ 加入对比」，或在推荐里点「加入对比」。</div>
        <div v-for="p in plans" :key="p.id" class="plan" :class="{ rec: p.recommended }">
          <div class="plan-top">
            <input v-model="p.name" class="inp plan-name" />
            <b>¥{{ yuan(p.quote.total) }}</b>
          </div>
          <div class="muted">省 ¥{{ yuan(p.quote.savings) }}<template v-if="p.quote.perLesson"> · 每节 ¥{{ yuan(p.quote.perLesson) }}</template></div>
          <div class="plan-btns">
            <button class="btn-ghost sm" :class="{ accent: p.recommended }" @click="setRecommended(p)">{{ p.recommended ? '★ 已推荐' : '设为推荐' }}</button>
            <button class="btn-ghost sm" @click="adopt(p.input); showPlans = false">查看</button>
            <button class="btn-ghost sm" @click="removePlan(p)">删除</button>
          </div>
        </div>
        <button v-if="plans.length" class="btn-primary block" @click="showPlans = false; openPosterSet()">用这些方案生成对比海报</button>
      </div>
    </van-popup>

    <!-- 海报设置 -->
    <van-popup v-model:show="showPosterSet" position="bottom" round closeable>
      <div class="sheet">
        <h3>发给家长 <small>{{ plans.length ? `发送 ${plans.length} 个方案的对比` : '发送当前方案' }}</small></h3>
        <div class="two">
          <input v-model="stu.name" class="inp" placeholder="学生姓名（选填）" />
          <input v-model="stu.school" class="inp" placeholder="就读学校（选填）" />
        </div>
        <label class="switch-row"><span>附带寄语<small>海报底部一段老师的话，按方案自动生成，可改</small></span><van-switch v-model="posterNote" size="20" /></label>
        <template v-if="posterNote">
          <div class="note-h"><span>寄语<small>可直接改；清空则不印</small></span><a @click="resetNote">恢复推荐文案</a></div>
          <textarea v-model="note" class="inp note" rows="3" placeholder="寄语，会以引语形式印在海报上" @input="noteEdited = true"></textarea>
          <div class="presets"><button v-for="n in noteOptions" :key="n" class="preset" @click="addNote(n)">＋ {{ n }}</button></div>
        </template>
        <label class="switch-row"><span>附带计算明细<small>家长能看到每门课怎么算的</small></span><van-switch v-model="posterDetail" size="20" /></label>
        <button class="btn-primary block" @click="makePoster">生成海报图片</button>
        <button class="btn-ghost block" @click="showTextPreview = !showTextPreview">{{ showTextPreview ? '收起文字版' : '不发图？用文字版' }}</button>
        <div v-if="showTextPreview" class="txt-prev">
          <div class="muted">下面就是会复制的内容，可以直接粘贴到微信：</div>
          <pre>{{ previewText }}</pre>
          <button class="btn-ghost accent block" @click="copyText">复制这段文字</button>
        </div>
      </div>
    </van-popup>

    <van-popup v-model:show="posterBusy" :close-on-click-overlay="false" class="busy">正在生成海报…</van-popup>
    <van-popup :show="!!posterImg" closeable round style="width: 92%; max-height: 92%" @update:show="v => { if (!v) posterImg = '' }">
      <div style="padding: 40px 12px 14px; text-align: center">
        <img :src="posterImg" style="width: 100%; border-radius: 8px" />
        <div class="muted">长按图片保存，或直接发给家长</div>
      </div>
    </van-popup>
    <div ref="posterEl" class="offscreen">
      <Poster v-if="posterBusy || posterImg" :cfg="cfg" :plans="toShow" :school="SCHOOL" :grade-name="gradeName"
        :teacher="me.teacher" :phone="me.phone" :today="today" :valid-days="7" :detail="posterDetail"
        :student="stu.name.trim()" :student-school="stu.school.trim()" :note="posterNote ? note.trim() : ''" />
    </div>

    <van-dialog v-model:show="manualDlg.show" title="手动改价" show-cancel-button @confirm="saveManual">
      <van-field v-model="manualDlg.amount" type="number" label="应收金额" placeholder="元" />
      <van-field v-model="manualDlg.reason" label="原因" placeholder="如：主管特批、老生优惠" />
    </van-dialog>
    <van-dialog v-model:show="wrongDlg.show" title="这个价格不对" show-cancel-button confirm-button-text="复制给教务" @confirm="reportWrong">
      <div class="muted" style="padding: 0 20px">填上您认为正确的金额，会复制一段核对信息，发给教务负责人即可。</div>
      <van-field v-model="wrongDlg.amount" type="number" label="应该是" placeholder="元" />
    </van-dialog>
    <van-dialog v-model:show="meShow" title="我的信息（印在海报上）">
      <van-field v-model="me.teacher" label="姓名" placeholder="如：王老师" />
      <van-field v-model="me.phone" label="电话/微信" />
    </van-dialog>
    <van-dialog :show="!!textToCopy" title="长按全选复制" @confirm="textToCopy = ''">
      <textarea readonly :value="textToCopy" style="width: 90%; height: 240px; margin: 0 5%"></textarea>
    </van-dialog>
  </div>
  </van-config-provider>
</template>

<style scoped>
.app { --ink: #151826; --ink2: #2c3350; --gold: #d4af6a; --gold-soft: #f3e7cc; --red: #d6262c; --line: #eceef3; --bg: #f4f5f8; --muted: #8a8f9c; padding-bottom: 136px; font-variant-numeric: tabular-nums; }
.muted { color: var(--muted); font-size: 13px; }

/* 访问码 */
.gate { min-height: 100vh; display: grid; place-items: center; background: radial-gradient(120% 90% at 0% 0%, #2c3350, #151826 65%); padding: 24px; }
.gate-card { width: 100%; max-width: 360px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12); border-radius: 24px; padding: 32px 24px; color: #fff; backdrop-filter: blur(12px); text-align: center; }
.brand-mark { width: 56px; height: 56px; margin: 0 auto 14px; border-radius: 16px; background: linear-gradient(135deg, #e8c987, #b98a35); color: #151826; font-weight: 900; font-size: 26px; display: grid; place-items: center; }
.gate-title { font-size: 24px; font-weight: 800; letter-spacing: 2px; }
.gate-sub { font-size: 13px; color: rgba(255,255,255,.6); margin: 6px 0 22px; }
.gate-input { width: 100%; box-sizing: border-box; height: 48px; border-radius: 14px; border: 1px solid rgba(255,255,255,.2); background: rgba(255,255,255,.08); color: #fff; font-size: 18px; text-align: center; letter-spacing: 4px; outline: none; margin-bottom: 14px; }

/* 顶部 */
.top { background: radial-gradient(130% 160% at 0% 0%, var(--ink2), var(--ink) 62%); color: #fff; padding: 22px 20px 56px; display: flex; justify-content: space-between; align-items: flex-start; }
.top-school { color: var(--gold); font-size: 12px; letter-spacing: 3px; }
.top-title { font-size: 26px; font-weight: 800; margin-top: 4px; letter-spacing: 1px; }
.top-ver { font-size: 11px; color: rgba(255,255,255,.5); margin-top: 6px; }
.me-btn { display: flex; align-items: center; gap: 8px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.14); color: #fff; border-radius: 999px; padding: 5px 12px 5px 5px; font-size: 13px; }
.avatar { width: 26px; height: 26px; border-radius: 50%; background: linear-gradient(135deg, #e8c987, #b98a35); color: var(--ink); font-weight: 800; display: grid; place-items: center; }

/* 面板 */
.panel { background: #fff; margin: 12px 12px 0; border-radius: 18px; padding: 16px; box-shadow: 0 1px 2px rgba(20,24,38,.04), 0 8px 24px rgba(20,24,38,.05); }
.top + .panel { margin-top: -40px; position: relative; }
.panel-h { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 16px; margin-bottom: 12px; flex-wrap: wrap; }
.step { width: 22px; height: 22px; border-radius: 7px; background: var(--ink); color: var(--gold); font-size: 12px; display: grid; place-items: center; }
.step.gold { background: var(--gold-soft); color: #9a6f1f; }
.hint { font-weight: 400; font-size: 12px; color: var(--muted); }
.two { display: flex; gap: 8px; }
.two .inp { flex: 1; min-width: 0; }
.inp { height: 40px; box-sizing: border-box; border: 1px solid var(--line); border-radius: 12px; padding: 0 12px; font-size: 15px; background: #fafbfc; outline: none; color: #151826; }
.inp:focus { border-color: var(--ink2); background: #fff; }
.inp.date { height: 36px; }
.inp.sel { height: 36px; }

.grade-row { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.grade-k { font-size: 12px; color: var(--muted); width: 28px; flex: none; }
.seg { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
.seg::-webkit-scrollbar { display: none; }
.seg-i { flex: none; border: 1px solid var(--line); background: #fff; border-radius: 10px; padding: 7px 12px; font-size: 14px; color: #333; }
.seg-i.on { background: var(--ink); border-color: var(--ink); color: #fff; box-shadow: 0 4px 12px rgba(21,24,38,.25); }
.date-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; font-size: 14px; color: #444; }
.eb-pill { background: #fff1f0; color: var(--red); border-radius: 999px; padding: 4px 10px; font-size: 12px; font-weight: 600; }

/* 选课 */
.term { padding-top: 6px; }
.term + .term { border-top: 1px solid var(--line); margin-top: 10px; padding-top: 12px; }
.term-name { font-size: 12px; color: var(--muted); letter-spacing: 1px; margin-bottom: 8px; }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.tile { position: relative; text-align: left; border: 1px solid var(--line); background: #fff; border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 3px; transition: all .15s; }
.tile-name { font-size: 15px; font-weight: 600; color: #151826; padding-right: 18px; }
.tile-sub { font-size: 12px; color: var(--muted); }
.tile-flag { font-size: 11px; color: var(--red); }
.tick { position: absolute; right: 8px; top: 8px; width: 18px; height: 18px; border-radius: 50%; border: 1.5px solid #d8dbe3; color: transparent; font-size: 11px; display: grid; place-items: center; }
.tile.on { background: var(--ink); border-color: var(--ink); box-shadow: 0 6px 16px rgba(21,24,38,.22); }
.tile.on .tile-name { color: #fff; }
.tile.on .tile-sub { color: rgba(255,255,255,.6); }
.tile.on .tick { background: var(--gold); border-color: var(--gold); color: var(--ink); }
.personal { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.x { color: var(--muted); }

/* 报价卡 */
.quote { margin: 12px 12px 0; border-radius: 20px; padding: 20px; color: #fff; text-align: center; background: radial-gradient(120% 120% at 100% 0%, #3a4266 0%, #151826 60%); box-shadow: 0 12px 30px rgba(21,24,38,.3); }
.q-label { font-size: 12px; color: rgba(255,255,255,.6); letter-spacing: 2px; }
.q-pay { font-size: 48px; font-weight: 800; color: #ffd27a; letter-spacing: -1px; line-height: 1.15; }
.q-pay .cur { font-size: 22px; margin-right: 2px; }
.q-anchor { display: flex; justify-content: center; gap: 8px; align-items: center; font-size: 13px; color: rgba(255,255,255,.55); flex-wrap: wrap; }
.q-save { background: var(--red); color: #fff; border-radius: 999px; padding: 2px 10px; font-weight: 700; }
.q-fold { border: 1px solid rgba(212,175,106,.6); color: var(--gold); border-radius: 999px; padding: 1px 8px; }
.q-per { font-size: 13px; color: rgba(255,255,255,.7); margin-top: 8px; }
.q-manual { font-size: 12px; color: #ffd27a; margin-top: 6px; }
.q-manual a { color: #fff; text-decoration: underline; }
.q-rows { margin-top: 14px; background: rgba(255,255,255,.06); border-radius: 12px; padding: 6px 12px; }
.q-row { display: flex; justify-content: space-between; font-size: 14px; line-height: 2; color: rgba(255,255,255,.85); }
.q-row span:last-child { color: #ff9d9d; }
.q-toggle { margin-top: 10px; background: none; border: none; color: var(--gold); font-size: 13px; }
.q-detail { text-align: left; background: rgba(255,255,255,.06); border-radius: 12px; padding: 10px 12px; margin-top: 6px; font-size: 12.5px; }
.dline { margin-bottom: 8px; }
.dname { font-weight: 700; color: #fff; }
.dname small { color: rgba(255,255,255,.5); margin-left: 6px; font-weight: 400; }
.dstep { display: flex; justify-content: space-between; gap: 8px; color: rgba(255,255,255,.7); line-height: 1.6; }
.dstep.total { color: #fff; border-top: 1px dashed rgba(255,255,255,.2); padding-top: 6px; margin-top: 4px; }
.q-warn { color: #ff9d9d; font-size: 13px; margin-top: 6px; }

/* 推荐 */
.lock { margin-top: 14px; padding: 12px; border-radius: 14px; background: #fcfaf5; border: 1px solid var(--gold-soft); }
.lock-q { font-size: 14px; font-weight: 600; }
.lock-q small { display: block; font-weight: 400; font-size: 12px; color: var(--muted); margin-top: 2px; }
.lock-opts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.lock-o { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; border: 1px solid var(--line); background: #fff; border-radius: 12px; padding: 8px 12px; font-size: 13px; color: #333; }
.lock-o b { font-size: 12px; color: var(--muted); font-weight: 500; }
.lock-o.on { border-color: var(--ink); background: var(--ink); color: #fff; }
.lock-o.on b { color: var(--gold); }
.sug { border-left: 3px solid var(--gold); background: #fcfaf5; border-radius: 0 12px 12px 0; padding: 10px 12px; margin-bottom: 8px; }
.sug-title { font-weight: 700; font-size: 14px; }
.sug-btns { display: flex; gap: 8px; margin-top: 8px; }

/* 按钮 */
.btn-primary { border: none; height: 44px; padding: 0 20px; border-radius: 14px; font-size: 15px; font-weight: 700; color: #151826; background: linear-gradient(135deg, #f0d596, #c9993f); box-shadow: 0 6px 16px rgba(201,153,63,.35); }
.btn-primary:disabled { opacity: .45; box-shadow: none; }
.btn-primary.block { width: 100%; margin-top: 14px; }
.btn-ghost { border: 1px solid var(--line); background: #fff; border-radius: 10px; padding: 0 12px; height: 34px; font-size: 13px; color: #333; }
.btn-ghost.sm { height: 30px; }
.btn-ghost.block { width: 100%; height: 42px; margin-top: 10px; }
.txt-prev { margin-top: 12px; }
.txt-prev pre { white-space: pre-wrap; word-break: break-all; font-family: inherit; font-size: 13px; line-height: 1.6; background: #f7f7f9; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; max-height: 38vh; overflow: auto; margin: 6px 0 0; }
.q-links { margin-top: 12px; text-align: center; font-size: 12px; color: rgba(255,255,255,.45); }
.q-links a { color: rgba(255,255,255,.6); text-decoration: underline; text-underline-offset: 3px; }
.q-links i { font-style: normal; margin: 0 10px; }
.cmp-bar { position: fixed; left: 0; right: 0; bottom: calc(64px + env(safe-area-inset-bottom)); max-width: 560px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 14px; background: var(--ink); color: rgba(255,255,255,.8); font-size: 13px; z-index: 10; }
.cmp-bar span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cmp-bar b { color: var(--gold); white-space: nowrap; }
.btn-ghost.accent { border-color: var(--ink); background: var(--ink); color: var(--gold); }

/* 底部条 */
.dock { position: fixed; left: 0; right: 0; bottom: 0; max-width: 560px; margin: 0 auto; display: flex; align-items: center; gap: 8px; padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); background: rgba(255,255,255,.92); backdrop-filter: blur(14px); border-top: 1px solid var(--line); z-index: 10; }
.dock-sum { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
.dock-sum b { font-size: 18px; color: var(--red); }
.dock-sum span { font-size: 11px; color: var(--muted); }
.dock-btn { position: relative; border: 1px solid var(--line); background: #fff; border-radius: 12px; height: 44px; padding: 0 12px; font-size: 14px; color: #333; }
.dock-btn:disabled { opacity: .45; }
.dock-btn i { position: absolute; top: -6px; right: -6px; font-style: normal; background: var(--red); color: #fff; font-size: 11px; min-width: 18px; height: 18px; border-radius: 9px; display: grid; place-items: center; }

/* 弹层 */
.sheet { padding: 22px 16px 20px; }
.sheet h3 { margin: 0 0 14px; font-size: 18px; }
.sheet h3 small { font-size: 12px; color: var(--muted); font-weight: 400; margin-left: 6px; }
.plan { border: 1px solid var(--line); border-radius: 14px; padding: 12px; margin-bottom: 10px; }
.plan.rec { border-color: var(--gold); background: #fffaf0; }
.plan-top { display: flex; align-items: center; gap: 8px; }
.plan-top b { font-size: 18px; color: var(--red); }
.plan-name { flex: 1; height: 34px; font-weight: 700; }
.plan-btns { display: flex; gap: 8px; margin-top: 8px; }
.note { width: 100%; height: auto; padding: 10px 12px; margin-top: 8px; resize: none; font-family: inherit; }
.note-h { display: flex; justify-content: space-between; align-items: baseline; margin-top: 12px; font-size: 14px; font-weight: 600; }
.note-h small { font-weight: 400; font-size: 12px; color: var(--muted); margin-left: 6px; }
.note-h a { font-size: 12px; color: #9a6f1f; font-weight: 400; }
.presets { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
.preset { text-align: left; border: 1px dashed #e2c588; background: #fffaf0; color: #6b5420; border-radius: 10px; padding: 7px 10px; font-size: 12.5px; }
.switch-row { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; font-size: 15px; }
.switch-row small { display: block; font-size: 12px; color: var(--muted); }
.busy { padding: 20px 28px; border-radius: 14px; }
.offscreen { position: fixed; left: -10000px; top: 0; }
button { font-family: inherit; cursor: pointer; }
</style>
