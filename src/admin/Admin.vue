<script setup lang="ts">
// 教务后台：按“活动模板”改价格 → 检查 → 发布 → 可回退。全部在手机上完成。
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { showToast, showSuccessToast, showConfirmDialog, showDialog } from 'vant'
import type { PricingConfig, Rule, Term, ClassCourse } from '../engine/types'
import { validate, runCase, ruleTitle } from '../engine/validate'
import { diffConfig } from '../engine/diff'
import { store, type VersionMeta } from '../lib/store'
import { parseCaseText } from '../lib/caseCode'
import { TERMS, TERM_PAIRS, termName, pairName, pairShort } from '../engine/terms'

const loggedIn = ref(false)
const loading = ref(true)
const login = ref({ username: '', password: '' })
const pub = ref<{ id: string | null; config: PricingConfig; meta?: VersionMeta }>()
const draft = ref<PricingConfig | null>(null)
const baseId = ref<string | null>(null)
const saveState = ref('')
const tab = ref(0)
const themeVars = { primaryColor: '#151826', switchOnBackground: '#151826', tabsBottomBarColor: '#c9993f', tabActiveTextColor: '#151826', buttonPrimaryBackground: '#151826', buttonPrimaryBorderColor: '#151826', cellGroupInsetRadius: '16px' }

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))
const CLASS_TERMS = TERMS.filter(t => t.id !== 'camp')
const gradeName = (id: string) => draft.value?.grades.find(g => g.id === id)?.name ?? id
const pct = (r?: number) => r ? `${+(r * 100).toFixed(1)}`.replace(/(\d)0$/, '$1') + ' 折' : ''

async function refresh() {
  loading.value = true
  try {
    pub.value = await store.loadPublished()
    const d = await store.loadDraft()
    draft.value = d?.config ?? null
    baseId.value = d?.baseId ?? null
  } catch (e: any) { showToast('读取失败：' + e.message) }
  loading.value = false
}
onMounted(async () => { loggedIn.value = await store.isAdmin().catch(() => false); if (loggedIn.value) await refresh(); else loading.value = false })
const loginErr = ref('')
async function doLogin() {
  loginErr.value = ''
  try { await store.login(login.value.username.trim(), login.value.password); loggedIn.value = true; await refresh() }
  catch (e: any) { loginErr.value = e.message }
}
async function doLogout() { await store.logout(); loggedIn.value = false }

function startDraft() { draft.value = clone(pub.value!.config); baseId.value = pub.value!.id; save() }
let timer: any
watch(draft, () => { if (!draft.value) return; saveState.value = '未保存'; clearTimeout(timer); timer = setTimeout(save, 1200) }, { deep: true })
async function save() {
  if (!draft.value) return
  try { await store.saveDraft({ config: draft.value, baseId: baseId.value, savedAt: new Date().toISOString() }); saveState.value = '草稿已自动保存' }
  catch (e: any) { saveState.value = '保存失败：' + e.message }
}
async function discard() {
  await showConfirmDialog({ title: '放弃草稿？', message: '草稿里的修改都会丢掉，老师端不受影响。' })
  await store.discardDraft(); draft.value = null
}

// ---------- 检查与发布 ----------
const checked = ref(false)
const issues = computed(() => draft.value ? validate(draft.value) : [])
const errors = computed(() => issues.value.filter(i => i.level === 'error'))
const changes = computed(() => draft.value && pub.value ? diffConfig(pub.value.config, draft.value) : [])
const caseResults = computed(() => (draft.value?.cases ?? []).map(c => ({ c, got: runCase(draft.value!, c).total })))
const showCheck = ref(false)
function check() { checked.value = true; showCheck.value = true }
function acceptCase(id: string, amount: number) {
  const c = draft.value!.cases!.find(x => x.id === id)!
  c.expected = amount; c.source = `教务 ${new Date().toLocaleDateString('zh-CN')} 改为按新规则`
}
const publishNote = ref('')
const publishing = ref(false)
async function doPublish() {
  if (errors.value.length) return showToast('还有红色问题没解决，不能发布')
  if (!changes.value.length && pub.value?.id) return showToast('和当前版本相比没有改动')
  if (!publishNote.value.trim()) return showToast('请先写一句发布说明')
  const cfg = clone(draft.value!); cfg.version = new Date().toISOString().slice(0, 16)
  publishing.value = true
  try {
    await store.publish(cfg, publishNote.value.trim())
    publishNote.value = ''; showCheck.value = false; showSuccessToast('已发布，老师重新打开报价页即生效')
    await refresh()
  } catch (e: any) {
    showDialog({ title: '发布失败', message: String(e?.message || e) })
  } finally { publishing.value = false }
}

// ---------- 历史与回退 ----------
const history = ref<VersionMeta[]>([])
const showHistory = ref(false)
async function openHistory() { history.value = await store.listPublished(); showHistory.value = true }
async function rollback(v: VersionMeta) {
  await showConfirmDialog({ title: '回退到这个版本？', message: `${v.publishedAt.slice(0, 16).replace('T', ' ')}「${v.note}」\n会作为一个新版本发布，之后还能再改回来。` })
  const cfg = await store.getVersion(v.id)
  await store.publish(cfg, `回退到 ${v.publishedAt.slice(0, 10)}「${v.note}」`)
  showHistory.value = false; showSuccessToast('已回退'); await refresh()
}

// ---------- 课程 ----------
const courseGrade = ref('g8')
const gradeCourses = computed(() => draft.value?.courses.filter(c => c.grade === courseGrade.value) ?? [])
const openCourse = ref<string | null>(null)
const mode = <T,>(xs: T[], d: T): T => {
  const m = new Map<T, number>(); xs.forEach(x => m.set(x, (m.get(x) ?? 0) + 1))
  return [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? d
}
// 本年级某学期“统一价格表”：参加优惠的课里最常见的每节原价
const termsOfGrade = computed(() => TERMS.filter(t => gradeCourses.value.some(c => c.term === t.id)))
const unified = reactive<Record<string, number>>({})
watch([courseGrade, () => draft.value?.courses.length], () => {
  for (const t of TERMS) unified[t.id] = mode(gradeCourses.value.filter(c => c.term === t.id && c.promo).map(c => c.unitPrice), 100)
}, { immediate: true })
async function applyUnified(term: Term) {
  const list = gradeCourses.value.filter(c => c.term === term && c.promo)
  const p = Number(unified[term])
  if (!(p > 0)) return showToast('请填写每节价格')
  await showConfirmDialog({ title: `统一${gradeName(courseGrade.value)}${termName(term)}价格`, message: `把 ${list.length} 门参加优惠的课每节原价都改成 ${p} 元？（校长班等不参加优惠的课不动）` })
  list.forEach(c => { c.unitPrice = p })
  showSuccessToast('已统一')
}
const subjectsOfGrade = computed(() => [...new Set(gradeCourses.value.map(c => c.subject).filter(Boolean))])
const nc = reactive({ show: false, term: 'winter' as Term, subject: '', name: '', nameTouched: false, lessons: 15, unitPrice: 100, promo: true, countsForMulti: true })
function addCourse() {
  const t = (termsOfGrade.value[0]?.id ?? 'winter') as Term
  Object.assign(nc, { show: true, term: t, subject: '', name: '', nameTouched: false, promo: true, countsForMulti: true })
  ncDefaults()
}
function ncDefaults() {
  const same = gradeCourses.value.filter(c => c.term === nc.term)
  nc.lessons = mode(same.map(c => c.lessons), 15)
  nc.unitPrice = unified[nc.term] ?? mode(same.map(c => c.unitPrice), 100)
  if (!nc.nameTouched) nc.name = `${gradeName(courseGrade.value)}${termName(nc.term)}${nc.subject}`
}
watch(() => [nc.term, nc.subject], ncDefaults)
function confirmCourse() {
  if (!nc.subject.trim()) return showToast('请填写科目')
  if (!(nc.lessons > 0)) return showToast('请填写节数')
  const c: ClassCourse = { id: `${courseGrade.value}-${nc.term}-${Date.now().toString(36)}`, grade: courseGrade.value, term: nc.term, subject: nc.subject.trim(), name: nc.name.trim() || `${gradeName(courseGrade.value)}${termName(nc.term)}${nc.subject}`, lessons: Number(nc.lessons), unitPrice: Number(nc.unitPrice), promo: nc.promo, countsForMulti: nc.countsForMulti }
  draft.value!.courses.push(c)
  nc.show = false; openCourse.value = c.id
  showSuccessToast('已新增，老师端选课里会出现这门课')
}
async function removeCourse(c: ClassCourse) {
  const used = draft.value!.rules.filter(r => (r.type === 'coursePrice' && r.courseId === c.id) || (r.type === 'bundle' && r.courseIds.includes(c.id)))
  await showConfirmDialog({ title: `删除「${c.name}」？`, message: used.length ? `有 ${used.length} 条特价/打包规则用到它，也会一起删除。` : '' })
  draft.value!.courses = draft.value!.courses.filter(x => x !== c)
  draft.value!.rules = draft.value!.rules.filter(r => !used.includes(r))
}

// ---------- 规则 ----------
function tierExample(r: { grade: string; term: string }, off: number) {
  const c = draft.value?.courses.find(c => c.grade === r.grade && c.term === r.term && c.promo && c.countsForMulti)
  return c ? `原价 ${c.unitPrice} 元的课 → ${c.unitPrice - (Number(off) || 0)} 元/节` : '这个年级学期还没有课'
}
const rulesOf = <T extends Rule['type']>(t: T) => (draft.value?.rules.filter(r => r.type === t) ?? []) as Extract<Rule, { type: T }>[]
const newId = () => `r${Date.now().toString(36)}`
function addRule(type: Rule['type']) {
  const d = draft.value!, g = courseGrade.value
  const base = { id: newId() }
  // 默认学期按这个年级实际有课的学期来，没有就用寒假/春季
  const have = CLASS_TERMS.filter(t => d.courses.some(c => c.grade === g && c.term === t.id && c.promo)).map(t => t.id)
  const pair = TERM_PAIRS.find(p => p.every(t => have.includes(t))) ?? ['winter', 'spring']
  const r: Rule =
    type === 'multiSubject' ? { ...base, type, name: '多科价', grade: g, term: have[0] ?? 'winter', tiers: [{ minSubjects: 1, off: 0 }, { minSubjects: 2, off: 4 }, { minSubjects: 3, off: 8 }] }
    : type === 'earlyBird' ? { ...base, type, name: '早报', grades: [g], terms: have.length ? [...have] : ['winter', 'spring'], rate: 0.92, until: '' }
    : type === 'crossTerm' ? { ...base, type, name: `同科${pairShort(pair)}连报`, grades: [g], terms: [pair[0], pair[1]], rate: 0.95, until: '' }
    : type === 'coursePrice' ? { ...base, type, name: '整期优惠价', courseId: d.courses.find(c => c.grade === g)?.id ?? '', total: 0 }
    : type === 'bundle' ? { ...base, type, name: '打包价', courseIds: [], total: 0 }
    : { ...base, type: 'volume', name: '一次缴费满额', tiers: [{ minHours: 20, rate: 0.96 }], poolWithinStage: false }
  d.rules.push(r)
}
async function removeRule(r: Rule) {
  await showConfirmDialog({ title: `删除${ruleTitle(draft.value!, r)}？` })
  draft.value!.rules = draft.value!.rules.filter(x => x !== r)
}
const toggleIn = <T,>(arr: T[], v: T) => { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v) }
const courseName = (id: string) => draft.value?.courses.find(c => c.id === id)?.name ?? `（已删除的课程 ${id}）`
const crossMode = (r: any) => r.amountOff !== undefined ? 'off' : 'rate'
function setCrossMode(r: any, m: string) {
  if (m === 'off') { delete r.rate; r.amountOff = r.amountOff ?? 100 } else { delete r.amountOff; r.rate = r.rate ?? 0.95 }
}
const samePair = (r: { terms: string[] }, p: readonly string[]) => r.terms[0] === p[0] && r.terms[1] === p[1]
function setPair(r: { terms: [Term, Term]; name: string }, p: readonly [Term, Term]) {
  const auto = /^同科.*连报$/.test(r.name)
  r.terms = [p[0], p[1]]
  if (auto) r.name = `同科${pairShort(p)}连报`
}
function subjectsText(r: any) { return (r.subjects ?? []).join('、') }
function setSubjects(r: any, v: string) { const s = v.split(/[,，、\s]+/).filter(Boolean); if (s.length) r.subjects = s; else delete r.subjects }

// ---------- 个性化课程价格 ----------
const personalPrice = (g: string, m: string) => draft.value!.personalPrices.find(p => p.grade === g && p.mode === m)

// ---------- 算例 ----------
const casesAll = ref(false)
async function removeCase(i: number) {
  const c = draft.value!.cases![i]
  await showConfirmDialog({ title: '删除这条算例？', message: c.desc })
  draft.value!.cases!.splice(i, 1)
}
const importText = ref('')
function importCase() {
  const r = parseCaseText(importText.value)
  if (!r) return showToast('没找到算例码，请把老师发来的整段文字粘贴进来')
  const cfg = draft.value!
  const names = [...cfg.courses.filter(c => r.input.courseIds.includes(c.id)).map(c => c.name), ...(r.input.personal ?? []).map(p => `${gradeName(p.grade)}${cfg.personalModes.find(m => m.id === p.mode)?.name}${p.hours}小时`)]
  const got = runCase(cfg, { id: '', desc: '', payDate: r.input.payDate, courseIds: r.input.courseIds, personal: r.input.personal, expected: 0 }).total
  cfg.cases = cfg.cases ?? []
  cfg.cases.push({ id: `c${Date.now().toString(36)}`, desc: `${names.join('+')}（${r.input.payDate} 缴费）`, payDate: r.input.payDate, courseIds: r.input.courseIds, personal: r.input.personal?.length ? r.input.personal : undefined, expected: r.expected ?? got, source: `老师反馈 ${new Date().toLocaleDateString('zh-CN')}` })
  importText.value = ''
  showToast(r.expected !== undefined && r.expected !== got ? `已加入。按现在的规则算是 ${got} 元，老师说应是 ${r.expected} 元，检查时会提示` : '已加入')
}
</script>

<template>
  <van-config-provider :theme-vars="themeVars">
  <header class="adm-top">
    <div><div class="adm-school">青岛启维文化培训学校</div><div class="adm-title">教务后台</div><div class="adm-sub">价格与活动管理</div></div>
    <button v-if="loggedIn" class="adm-out" @click="doLogout">退出</button>
  </header>
  <div v-if="loading" class="pad">加载中…</div>

  <div v-else-if="!loggedIn" class="pad">
    <p class="muted">只有负责改价的老师需要登录。{{ store.kind === 'local' ? '（当前是本机演示模式，数据只保存在这台设备上）' : '' }}</p>
    <van-field v-model="login.username" label="账号" />
    <van-field v-model="login.password" type="password" label="密码" />
    <van-button type="primary" block class="mt" @click="doLogin">登录</van-button>
    <p v-if="loginErr" class="login-err">{{ loginErr }}</p>
  </div>

  <template v-else>
    <van-notice-bar v-if="store.kind === 'local'" wrapable text="本机演示模式：改动只保存在这台设备上，别的老师看不到。正式使用请按部署说明连接云开发。" />
    <van-cell-group inset title="当前老师端使用的版本">
      <van-cell :title="pub?.meta ? pub.meta.note : '内置初始价格（还没有发布过）'" :label="pub?.meta ? `${pub.meta.publishedAt.slice(0, 16).replace('T', ' ')} 由 ${pub.meta.publishedBy} 发布` : ''" />
      <van-cell title="历史版本 / 回退" is-link @click="openHistory" />
    </van-cell-group>

    <div v-if="!draft" class="pad">
      <van-button type="primary" block @click="startDraft">修改价格或活动</van-button>
      <p class="muted">会复制一份当前版本作为草稿。草稿改好、检查通过、点了发布，老师端才会变。</p>
    </div>

    <template v-else>
      <div class="bar-top">
        <span class="muted">{{ saveState }}</span>
        <span>
          <van-button size="small" plain @click="discard">放弃草稿</van-button>
          <van-button size="small" type="primary" @click="check">检查并发布</van-button>
        </span>
      </div>

      <van-tabs v-model:active="tab" swipeable sticky>
        <!-- 课程与原价 -->
        <van-tab title="课程原价">
          <div class="chips">
            <span v-for="g in draft.grades" :key="g.id" class="chip" :class="{ on: g.id === courseGrade }" @click="courseGrade = g.id">{{ g.name }}</span>
          </div>
          <div class="card">
            <div class="sec">统一价格表：本年级参加优惠的课按这个每节原价</div>
            <van-field v-for="t in termsOfGrade.filter(t => gradeCourses.some(c => c.term === t.id && c.promo))" :key="t.id" v-model.number="unified[t.id]" type="number" :label="`${t.name}每节`">
              <template #extra><span class="muted">元&nbsp;</span><van-button size="mini" plain type="primary" @click="applyUnified(t.id)">应用到全部</van-button></template>
            </van-field>
          </div>
          <div v-for="t in termsOfGrade" :key="t.id">
            <div class="sec">{{ termName(t.id) }} · 点课程名展开修改</div>
            <div class="card">
              <div v-for="c in gradeCourses.filter(c => c.term === t.id)" :key="c.id" class="crow-wrap">
                <div class="crow">
                  <div class="cname" @click="openCourse = openCourse === c.id ? null : c.id">
                    {{ c.name }}<span v-if="!c.promo" class="tag-np">不参加优惠</span>
                    <div class="muted">{{ c.subject }} · 每节 {{ c.unitPrice }} 元 · 共 {{ c.lessons * c.unitPrice }} 元</div>
                  </div>
                  <van-stepper v-model="c.lessons" integer min="1" max="200" input-width="40px" button-size="26px" />
                  <span class="muted">节</span>
                </div>
                <div v-if="openCourse === c.id" class="cedit">
                  <van-field v-model="c.name" label="名称" />
                  <van-field v-model="c.subject" label="科目" placeholder="同科连报靠它配对" />
                  <van-field label="学期"><template #input>
                    <span v-for="x in TERMS" :key="x.id" class="chip sm" :class="{ on: c.term === x.id }" @click="c.term = x.id">{{ x.name }}</span>
                  </template></van-field>
                  <van-field v-model.number="c.unitPrice" type="number" label="每节原价"><template #extra>元</template></van-field>
                  <van-cell title="参加优惠活动"><template #right-icon><van-switch v-model="c.promo" size="20" /></template></van-cell>
                  <van-cell title="计入多科科数"><template #right-icon><van-switch v-model="c.countsForMulti" size="20" /></template></van-cell>
                  <van-cell title="老生沿用入班年级价格" label="如校长班：初一入班 160，到初三仍按 160。各年级同科目的课都要打开"><template #right-icon><van-switch :model-value="!!c.priceLock" size="20" @update:model-value="v => (c.priceLock = v)" /></template></van-cell>
                  <van-field v-model="c.note" label="备注" placeholder="如：校长班，不参加任何优惠" />
                  <div class="right"><van-button size="mini" type="danger" plain @click="removeCourse(c)">删除这门课</van-button></div>
                </div>
              </div>
            </div>
          </div>
          <div class="pad"><van-button block type="primary" plain icon="plus" @click="addCourse">给{{ gradeName(courseGrade) }}新建课程</van-button></div>
          <van-popup v-model:show="nc.show" position="bottom" round closeable teleport="body">
            <div class="pad">
              <h3>新建{{ gradeName(courseGrade) }}课程</h3>
              <van-field label="学期"><template #input>
                <span v-for="x in TERMS" :key="x.id" class="chip sm" :class="{ on: nc.term === x.id }" @click="nc.term = x.id">{{ x.name }}</span>
              </template></van-field>
              <van-field v-model="nc.subject" label="科目" placeholder="如：物理" />
              <div class="chips"><span v-for="sj in subjectsOfGrade" :key="sj" class="chip sm" :class="{ on: nc.subject === sj }" @click="nc.subject = sj">{{ sj }}</span></div>
              <van-field v-model="nc.name" label="名称" @update:model-value="nc.nameTouched = true" />
              <van-field label="节数"><template #input><van-stepper v-model="nc.lessons" integer min="1" max="200" /></template></van-field>
              <van-field v-model.number="nc.unitPrice" type="number" label="每节原价"><template #extra>元</template></van-field>
              <van-cell title="参加优惠活动"><template #right-icon><van-switch v-model="nc.promo" size="20" /></template></van-cell>
              <van-cell title="计入多科科数"><template #right-icon><van-switch v-model="nc.countsForMulti" size="20" /></template></van-cell>
              <div class="muted pad-s">节数和价格默认取本年级同学期最常见的值；多科价、早报等活动会自动套用到新课程。</div>
              <van-button block type="primary" class="mt" @click="confirmCourse">新建</van-button>
            </div>
          </van-popup>
        </van-tab>

        <!-- 多科价 -->
        <van-tab title="多科价">
          <p class="muted pad">同一年级、同一学期，按报的科目数决定每节单价。</p>
          <div v-for="r in rulesOf('multiSubject')" :key="r.id" class="card">
            <div class="title">{{ gradeName(r.grade) }} · {{ termName(r.term) }}</div>
            <van-field label="年级"><template #input>
              <select v-model="r.grade" class="sel"><option v-for="g in draft.grades" :key="g.id" :value="g.id">{{ g.name }}</option></select>
            </template></van-field>
            <van-field label="学期"><template #input>
              <span v-for="x in TERMS" :key="x.id" class="chip sm" :class="{ on: r.term === x.id }" @click="r.term = x.id">{{ x.name }}</span>
            </template></van-field>
            <div class="muted pad-s">在每门课的「每节原价」基础上减。改了课程原价，多科价会跟着变。</div>
            <div v-for="(t, i) in r.tiers" :key="i" class="tier">
              报 <input v-model.number="t.minSubjects" type="number" class="num" /> 科及以上，每节减
              <input v-model.number="t.off" type="number" class="num" /> 元
              <span class="muted">（{{ tierExample(r, t.off) }}）</span>
              <van-icon name="cross" @click="r.tiers.splice(i, 1)" />
            </div>
            <div class="pad-s"><van-button size="mini" plain icon="plus" @click="r.tiers.push({ minSubjects: (r.tiers.at(-1)?.minSubjects ?? 0) + 1, off: (r.tiers.at(-1)?.off ?? 0) + 4 })">加一档</van-button></div>
            <van-field label="截止日期"><template #input><input v-model="r.until" type="date" class="sel" /></template></van-field>
            <div class="right"><van-button size="mini" type="danger" plain @click="removeRule(r)">删除</van-button></div>
          </div>
          <div class="pad"><van-button block plain icon="plus" @click="addRule('multiSubject')">新增多科价</van-button></div>
        </van-tab>

        <!-- 早报 -->
        <van-tab title="早报">
          <p class="muted pad">在截止日期当天及之前缴费，班课再打折。</p>
          <div v-for="r in rulesOf('earlyBird')" :key="r.id" class="card">
            <div class="title">{{ r.grades.map(gradeName).join('、') }} · {{ pct(r.rate) }} · 截止 {{ r.until }}</div>
            <van-field label="适用年级"><template #input><div>
              <span v-for="g in draft.grades" :key="g.id" class="chip sm" :class="{ on: r.grades.includes(g.id) }" @click="toggleIn(r.grades, g.id)">{{ g.name }}</span>
            </div></template></van-field>
            <van-field label="适用学期"><template #input>
              <div><span v-for="x in CLASS_TERMS" :key="x.id" class="chip sm" :class="{ on: r.terms.includes(x.id) }" @click="toggleIn(r.terms, x.id)">{{ x.name }}</span></div>
            </template></van-field>
            <van-field v-model.number="r.rate" type="number" label="折扣" placeholder="92 折填 0.92" />
            <van-field label="截止日期"><template #input><input v-model="r.until" type="date" class="sel" /></template></van-field>
            <div class="right"><van-button size="mini" type="danger" plain @click="removeRule(r)">删除</van-button></div>
          </div>
          <div class="pad"><van-button block plain icon="plus" @click="addRule('earlyBird')">新增早报</van-button></div>
        </van-tab>

        <!-- 同科连报 -->
        <van-tab title="同科连报">
          <p class="muted pad">同一科目前后两期都报（如寒假+春季、暑假+秋季），这一科两期都打折，或者每科立减一笔。</p>
          <div v-for="r in rulesOf('crossTerm')" :key="r.id" class="card">
            <div class="title">{{ pairName(r.terms) }} · {{ r.grades.map(gradeName).join('、') }} · {{ r.rate ? pct(r.rate) : `立减 ${r.amountOff} 元` }}</div>
            <van-field label="哪两期"><template #input><div>
              <span v-for="p in TERM_PAIRS" :key="p.join()" class="chip sm" :class="{ on: samePair(r, p) }" @click="setPair(r, p)">{{ pairName(p) }}</span>
            </div></template></van-field>
            <van-field label="适用年级"><template #input><div>
              <span v-for="g in draft.grades" :key="g.id" class="chip sm" :class="{ on: r.grades.includes(g.id) }" @click="toggleIn(r.grades, g.id)">{{ g.name }}</span>
            </div></template></van-field>
            <van-field label="优惠方式"><template #input>
              <span class="chip sm" :class="{ on: crossMode(r) === 'rate' }" @click="setCrossMode(r, 'rate')">打折</span>
              <span class="chip sm" :class="{ on: crossMode(r) === 'off' }" @click="setCrossMode(r, 'off')">立减</span>
            </template></van-field>
            <van-field v-if="crossMode(r) === 'rate'" v-model.number="r.rate" type="number" label="折扣" placeholder="95 折填 0.95" />
            <van-field v-else v-model.number="r.amountOff" type="number" label="每科立减"><template #extra>元</template></van-field>
            <van-field :model-value="subjectsText(r)" label="限定科目" placeholder="不填 = 所有科目；如：数学" @update:model-value="v => setSubjects(r, v)" />
            <van-field label="截止日期"><template #input><input v-model="r.until" type="date" class="sel" /></template></van-field>
            <div class="right"><van-button size="mini" type="danger" plain @click="removeRule(r)">删除</van-button></div>
          </div>
          <div class="pad"><van-button block plain icon="plus" @click="addRule('crossTerm')">新增同科连报</van-button></div>
        </van-tab>

        <!-- 特价 / 打包 -->
        <van-tab title="特价打包">
          <div class="sec">整期特价（某门课整期按固定金额收）</div>
          <div v-for="r in rulesOf('coursePrice')" :key="r.id" class="card">
            <van-field v-model="r.name" label="名称" />
            <van-field label="课程"><template #input>
              <select v-model="r.courseId" class="sel wide"><option v-for="c in draft.courses" :key="c.id" :value="c.id">{{ c.name }}</option></select>
            </template></van-field>
            <van-field v-model.number="r.total" type="number" label="整期金额"><template #extra>元</template></van-field>
            <van-field label="截止日期"><template #input><input v-model="r.until" type="date" class="sel" /></template></van-field>
            <div class="right"><van-button size="mini" type="danger" plain @click="removeRule(r)">删除</van-button></div>
          </div>
          <div class="pad"><van-button block plain icon="plus" @click="addRule('coursePrice')">新增整期特价</van-button></div>
          <div class="sec">打包价（几门课一起报，合计固定金额）</div>
          <div v-for="r in rulesOf('bundle')" :key="r.id" class="card">
            <van-field v-model="r.name" label="名称" />
            <div class="pad-s">
              <div v-for="id in r.courseIds" :key="id" class="muted">· {{ courseName(id) }} <van-icon name="cross" @click="toggleIn(r.courseIds, id)" /></div>
              <select class="sel wide" @change="e => { const v = (e.target as HTMLSelectElement).value; if (v) toggleIn(r.courseIds, v); (e.target as HTMLSelectElement).value = '' }">
                <option value="">+ 添加课程</option>
                <option v-for="c in draft.courses.filter(c => !r.courseIds.includes(c.id))" :key="c.id" :value="c.id">{{ c.name }}</option>
              </select>
            </div>
            <van-field v-model.number="r.total" type="number" label="合计金额"><template #extra>元</template></van-field>
            <van-field label="截止日期"><template #input><input v-model="r.until" type="date" class="sel" /></template></van-field>
            <div class="right"><van-button size="mini" type="danger" plain @click="removeRule(r)">删除</van-button></div>
          </div>
          <div class="pad"><van-button block plain icon="plus" @click="addRule('bundle')">新增打包价</van-button></div>
        </van-tab>

        <!-- 一对一 -->
        <van-tab title="一对一">
          <div class="chips">
            <span v-for="g in draft.grades" :key="g.id" class="chip" :class="{ on: g.id === courseGrade }" @click="courseGrade = g.id">{{ g.name }}</span>
          </div>
          <div class="card">
            <template v-for="m in draft.personalModes" :key="m.id">
              <van-field v-if="personalPrice(courseGrade, m.id)" v-model.number="personalPrice(courseGrade, m.id)!.hourly" type="number" :label="m.name"><template #extra>元/小时</template></van-field>
            </template>
          </div>
          <div v-for="r in rulesOf('volume')" :key="r.id" class="card">
            <div class="title">一次缴费满额折扣</div>
            <div v-for="(t, i) in r.tiers" :key="i" class="tier">
              满 <input v-model.number="t.minHours" type="number" class="num" /> 小时，打
              <input v-model.number="t.rate" type="number" class="num" step="0.01" /> 折
              <van-icon name="cross" @click="r.tiers.splice(i, 1)" />
            </div>
            <div class="pad-s"><van-button size="mini" plain icon="plus" @click="r.tiers.push({ minHours: 60, rate: 0.92 })">加一档</van-button></div>
            <van-cell title="一对一和一对多的小时数合并计算" label="关闭 = 各算各的"><template #right-icon><van-switch v-model="r.poolWithinStage" size="20" /></template></van-cell>
          </div>
        </van-tab>

        <!-- 通用 -->
        <van-tab title="通用和算例">
          <div class="card">
            <van-field v-model="draft.title" label="海报标题" />
            <van-field label="抹零"><template #input>
              <span class="chip sm" :class="{ on: draft.rounding.mode === 'floor' }" @click="draft.rounding.mode = 'floor'">去掉角分</span>
              <span class="chip sm" :class="{ on: draft.rounding.mode === 'round' }" @click="draft.rounding.mode = 'round'">四舍五入到元</span>
              <span class="chip sm" :class="{ on: draft.rounding.mode === 'none' }" @click="draft.rounding.mode = 'none'">保留角分</span>
            </template></van-field>
            <van-field label="在哪一步"><template #input>
              <span class="chip sm" :class="{ on: draft.rounding.at === 'end' }" @click="draft.rounding.at = 'end'">只在最后</span>
              <span class="chip sm" :class="{ on: draft.rounding.at === 'line' }" @click="draft.rounding.at = 'line'">每门课各自</span>
            </template></van-field>
          </div>
          <div class="sec">算例（每次发布前都会自动核对）</div>
          <div v-if="draft.cases?.length" class="card case-list">
            <div v-for="(c, i) in casesAll ? draft.cases : draft.cases.slice(0, 3)" :key="c.id" class="case-row">
              <div class="case-main">
                <div class="case-desc">{{ c.desc }}</div>
                <div class="muted case-sub">应收 <b>{{ c.expected }}</b> 元<template v-if="c.source"> · {{ c.source }}</template></div>
              </div>
              <van-icon name="delete-o" class="case-del" @click="removeCase(i)" />
            </div>
            <div v-if="draft.cases.length > 3" class="case-more" @click="casesAll = !casesAll">{{ casesAll ? '收起' : `展开全部 ${draft.cases.length} 条` }}</div>
          </div>
          <div class="card">
            <van-field v-model="importText" type="textarea" rows="3" label="导入算例" placeholder="把老师点“这个价格不对”后发来的整段文字粘贴到这里" />
            <div class="right"><van-button size="small" type="primary" plain @click="importCase">加入算例</van-button></div>
          </div>
        </van-tab>
      </van-tabs>
    </template>
  </template>

  <!-- 检查结果 -->
  <van-popup v-model:show="showCheck" position="bottom" round closeable style="height: 85%">
    <div class="pad" v-if="draft">
      <h3>{{ errors.length ? `有 ${errors.length} 个问题需要先解决` : '检查通过' }}</h3>
      <div v-for="(i, k) in issues" :key="k" :class="i.level === 'error' ? 'err' : 'warn'">{{ i.level === 'error' ? '✗' : '!' }} {{ i.where }}：{{ i.msg }}</div>
      <h4>算例核对</h4>
      <div v-for="r in caseResults" :key="r.c.id" class="case">
        <span :class="r.got === r.c.expected ? 'ok' : 'err'">{{ r.got === r.c.expected ? '✓' : '✗' }}</span>
        {{ r.c.desc }}：应收 {{ r.c.expected }}，算出 {{ r.got }}
        <van-button v-if="r.got !== r.c.expected" size="mini" @click="acceptCase(r.c.id, r.got)">改为新规则就是 {{ r.got }} 元</van-button>
      </div>
      <h4>这次改了什么（{{ changes.length }} 处）</h4>
      <div v-for="c in changes" :key="c" class="chg">· {{ c }}</div>
      <div v-if="!changes.length" class="muted">{{ pub?.id ? '和当前版本相比没有改动' : '第一次发布：把内置初始价格发布到数据库' }}</div>
      <van-field v-model="publishNote" label="发布说明" placeholder="一句话，如：初二早报延到 1 月 5 日" class="mt" />
      <van-button type="primary" block class="mt" :disabled="!!errors.length || (!changes.length && !!pub?.id)" :loading="publishing" @click="doPublish">发布到老师端</van-button>
    </div>
  </van-popup>

  <van-popup v-model:show="showHistory" position="bottom" round closeable style="max-height: 80%">
    <div class="pad">
      <h3>历史版本</h3>
      <div v-if="!history.length" class="muted">还没有发布过。老师端现在用的是内置初始价格。</div>
      <div v-for="(v, i) in history" :key="v.id" class="case">
        <div>{{ v.publishedAt.slice(0, 16).replace('T', ' ') }} · {{ v.publishedBy }}{{ i === 0 ? '（当前）' : '' }}</div>
        <div class="muted">{{ v.note }}</div>
        <van-button v-if="i > 0" size="mini" @click="rollback(v)">回退到这一版</van-button>
      </div>
    </div>
  </van-popup>
</van-config-provider>
</template>

<style scoped>
.adm-top { background: radial-gradient(130% 160% at 0% 0%, #2c3350, #151826 62%); color: #fff; padding: 20px 20px 22px; display: flex; justify-content: space-between; align-items: flex-start; }
.adm-school { color: #d4af6a; font-size: 12px; letter-spacing: 3px; }
.adm-title { font-size: 24px; font-weight: 800; margin-top: 4px; }
.adm-sub { font-size: 12px; color: rgba(255,255,255,.55); margin-top: 4px; }
.adm-out { background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); color: #fff; border-radius: 999px; padding: 6px 14px; font-size: 13px; }
.card { box-shadow: 0 1px 2px rgba(20,24,38,.04), 0 6px 18px rgba(20,24,38,.05); }
.chip.on { background: #151826 !important; color: #d4af6a !important; }
.pad { padding: 16px; } .pad-s { padding: 4px 16px; } .mt { margin-top: 12px; }
.muted { color: #888; font-size: 13px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 16px; }
.chip { white-space: nowrap; padding: 5px 12px; border-radius: 14px; background: #f2f3f5; font-size: 14px; margin-right: 6px; display: inline-block; margin-bottom: 4px; }
.chip.sm { font-size: 13px; padding: 3px 10px; }
.chip.on { background: #151826; color: #d4af6a; }
.crow-wrap { border-bottom: 1px solid #f2f3f5; }
.crow { display: flex; align-items: center; gap: 6px; padding: 10px 12px; }
.cname { flex: 1; font-size: 15px; cursor: pointer; }
.cedit { background: #fafafa; padding-bottom: 6px; }
.tag-np { margin-left: 6px; font-size: 11px; color: #ee0a24; border: 1px solid #ee0a24; border-radius: 4px; padding: 0 4px; }
.sec { padding: 12px 16px 4px; color: #666; font-size: 13px; }
.card { background: #fff; margin: 8px 12px; border-radius: 10px; padding: 6px 0; }
.title { padding: 6px 16px; font-weight: 600; }
.right { text-align: right; padding: 4px 16px; }
.case-list { padding: 0; }
.case-row { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-bottom: 1px solid #f0f1f4; }
.case-row:last-of-type { border-bottom: none; }
.case-main { flex: 1; min-width: 0; }
.case-desc { font-size: 14px; line-height: 1.45; }
.case-sub { font-size: 12px; margin-top: 2px; }
.case-sub b { color: #151826; font-weight: 600; }
.case-del { font-size: 18px; color: #b0b4be; padding: 6px; }
.case-more { text-align: center; padding: 10px; font-size: 13px; color: #c9993f; border-top: 1px solid #f0f1f4; }
.tier { padding: 6px 16px; font-size: 14px; }
.num { width: 64px; padding: 3px; border: 1px solid #ddd; border-radius: 4px; font-size: 14px; }
.sel { font-size: 14px; padding: 3px; border: 1px solid #ddd; border-radius: 4px; background: #fff; }
.sel.wide { width: 100%; }
.bar-top { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: #fff; }
.err { color: #e2231a; font-size: 14px; margin: 4px 0; } .warn { color: #ed6a0c; font-size: 14px; margin: 4px 0; } .ok { color: #07c160; }
.case { padding: 6px 0; border-bottom: 1px solid #f2f3f5; font-size: 14px; }
.chg { font-size: 14px; margin: 3px 0; }
.login-err { color: #c00; font-size: 13px; word-break: break-all; user-select: text; margin: 10px 4px; }
</style>
