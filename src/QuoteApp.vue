<script setup lang="ts">
import { computed, reactive, ref, watch, nextTick, shallowRef, onMounted } from 'vue'
import { showToast, showSuccessToast } from 'vant'
import { domToPng } from 'modern-screenshot'
import { store, bundledConfig } from './lib/store'
import { encodeCase } from './lib/caseCode'
import type { PricingConfig, QuoteInput, Term } from './engine/types'
import { quote } from './engine/quote'
import { suggest, earlyBirdDeadline } from './engine/suggest'
import { type Plan, yuan, quoteText, savingsBreakdown } from './lib/present'
import Poster from './components/Poster.vue'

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
watch(grade, () => { selected.value = []; personal.value = []; manual.value = undefined })

const gradeName = computed(() => cfg.value.grades.find(g => g.id === grade.value)?.name ?? '')
const TERMS: { id: Term; name: string }[] = [{ id: 'winter', name: '寒假' }, { id: 'spring', name: '春季' }, { id: 'camp', name: '集训' }]
const coursesOf = (t: Term) => cfg.value.courses.filter(c => c.grade === grade.value && c.term === t)
const chipName = (n: string) => n.replace(gradeName.value, '').replace(/^(寒假|春季)/, '')

const input = computed<QuoteInput>(() => ({
  payDate: payDate.value, courseIds: selected.value,
  personal: personal.value.filter(p => p.hours > 0).map(p => ({ grade: grade.value, mode: p.mode, hours: p.hours })),
  manualTotal: manual.value,
}))
const q = computed(() => quote(cfg.value, input.value))
const empty = computed(() => !selected.value.length && !input.value.personal!.length)
const suggestions = computed(() => empty.value ? [] : suggest(cfg.value, { ...input.value, manualTotal: undefined }))
const showDetail = ref(false)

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
  const text = quoteText(cfg.value, toShow.value, gradeName.value)
  try { await navigator.clipboard.writeText(text); showSuccessToast('已复制，可直接粘贴发给家长') }
  catch { textToCopy.value = text }
}
const textToCopy = ref('')

// ---------- 海报 ----------
const posterEl = ref<HTMLElement>()
const posterImg = ref('')
const posterBusy = ref(false)
const posterDetail = ref(localStorage.getItem('qw-poster-detail') !== '0')
watch(posterDetail, v => localStorage.setItem('qw-poster-detail', v ? '1' : '0'))
async function makePoster() {
  if (!toShow.value.length) return showToast('请先选课')
  posterBusy.value = true; posterImg.value = ''
  await nextTick()
  try { posterImg.value = await domToPng(posterEl.value!.firstElementChild as HTMLElement, { scale: 2 }) }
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
</script>

<template>
  <div v-if="!unlocked" style="padding: 80px 24px">
    <h2 style="text-align:center">启维报价</h2>
    <van-field v-model="codeInput" label="访问码" placeholder="请输入学校给的访问码" />
    <van-button type="primary" block style="margin-top:16px" @click="unlock">进入</van-button>
  </div>

  <template v-else>
    <van-nav-bar title="启维报价" right-text="我的信息" @click-right="showPlans = false; meShow = true" />
    <div class="ver">{{ cfgNote }}</div>

    <van-cell-group inset title="1. 年级和缴费日期">
      <div class="chips">
        <span v-for="g in cfg.grades" :key="g.id" class="chip" :class="{ on: g.id === grade }" @click="grade = g.id">{{ g.name }}</span>
      </div>
      <van-cell title="预计缴费日期">
        <template #value><input v-model="payDate" type="date" class="date" /></template>
      </van-cell>
    </van-cell-group>

    <van-cell-group inset title="2. 选课程（点一下选中）">
      <template v-for="t in TERMS" :key="t.id">
        <div v-if="coursesOf(t.id).length" class="term">
          <div class="term-name">{{ t.name }}</div>
          <div class="chips">
            <span v-for="c in coursesOf(t.id)" :key="c.id" class="chip" :class="{ on: selected.includes(c.id) }" @click="toggle(c.id)">
              {{ chipName(c.name) }}<small> {{ c.lessons }}节</small>
            </span>
          </div>
        </div>
      </template>
      <div class="term">
        <div class="term-name">一对一 / 一对多 / 小组课</div>
        <div v-for="(p, i) in personal" :key="i" class="personal">
          <select v-model="p.mode" class="sel"><option v-for="m in cfg.personalModes" :key="m.id" :value="m.id">{{ m.name }}</option></select>
          <van-stepper v-model="p.hours" min="1" max="200" integer />
          <span>小时</span>
          <van-icon name="cross" @click="personal.splice(i, 1)" />
        </div>
        <van-button size="small" plain icon="plus" @click="addPersonal">添加个性化课程</van-button>
      </div>
    </van-cell-group>

    <van-cell-group v-if="!empty" inset title="3. 报价">
      <div class="price">
        <div class="orig">原价 <s>¥{{ yuan(q.listTotal) }}</s></div>
        <div class="pay">¥{{ yuan(q.total) }}</div>
        <div><span class="save">已省 ¥{{ yuan(q.savings) }}</span></div>
        <div v-if="q.perLesson && q.totalLessons" class="muted">班课共 {{ q.totalLessons }} 节，平均每节 ¥{{ yuan(q.perLesson) }}</div>
        <div v-if="q.manual" class="muted">已手动改价：系统价 ¥{{ yuan(q.manual.computed) }}，原因：{{ q.manual.reason }} <a @click="manual = undefined">撤销</a></div>
      </div>
      <van-cell v-for="b in savingsBreakdown(q)" :key="b.label" :title="b.label" :value="`−¥${yuan(b.amount)}`" />
      <van-cell title="计算明细" is-link :arrow-direction="showDetail ? 'up' : 'down'" @click="showDetail = !showDetail" />
      <div v-if="showDetail" class="detail">
        <div v-for="l in q.lines" :key="l.key" class="dline">
          <div class="dname">{{ l.name }}（{{ l.qty }}）</div>
          <div v-for="(s, i) in l.steps" :key="i" class="dstep">
            <span>{{ i ? '→ ' : '' }}{{ s.label }}</span><span>{{ yuan(s.after) }}</span>
          </div>
        </div>
        <div v-for="a in q.adjustments" :key="a.label" class="dstep"><span>{{ a.label }}</span><span>{{ yuan(a.amount) }}</span></div>
        <div class="dstep"><span>合计 {{ yuan(q.beforeRounding) }}，{{ cfg.rounding.mode === 'floor' ? '抹零' : '取整' }}后</span><b>{{ yuan(q.manual ? q.manual.computed : q.total) }}</b></div>
      </div>
      <div v-for="w in q.warnings" :key="w" class="warn">{{ w }}</div>
      <div class="links">
        <a @click="manualDlg.show = true">手动改价</a>
        <a @click="wrongDlg.show = true">这个价格不对</a>
      </div>
    </van-cell-group>

    <van-cell-group v-if="suggestions.length" inset title="4. 可以推荐给家长">
      <div v-for="s in suggestions" :key="s.title" class="sug">
        <div class="sug-title">{{ s.title }}</div>
        <div class="muted">{{ s.detail }}</div>
        <div class="sug-btns" v-if="s.kind !== 'earlyBird'">
          <van-button size="mini" @click="adopt(s.input)">改成这样</van-button>
          <van-button size="mini" type="primary" plain @click="addPlan(s.input)">加入对比</van-button>
        </div>
      </div>
    </van-cell-group>

    <div class="bar">
      <van-button size="small" :disabled="empty" @click="addPlan()">加入对比</van-button>
      <van-button size="small" @click="showPlans = true">方案 {{ plans.length }}/3</van-button>
      <van-button size="small" @click="copyText">复制文字</van-button>
      <van-button size="small" type="danger" @click="makePoster">生成海报</van-button>
    </div>
    <div class="poster-opt"><span>海报带计算明细</span><van-switch v-model="posterDetail" size="18" /></div>

    <van-popup v-model:show="showPlans" position="bottom" round closeable style="max-height: 80%">
      <div style="padding: 20px 16px">
        <h3>方案对比</h3>
        <div v-if="!plans.length" class="muted">还没有方案。选好课后点“加入对比”，或在推荐里点“加入对比”。</div>
        <div v-for="p in plans" :key="p.id" class="plan">
          <van-field v-model="p.name" label="名称" />
          <div class="muted">¥{{ yuan(p.quote.total) }}，省 ¥{{ yuan(p.quote.savings) }}</div>
          <van-button size="mini" :type="p.recommended ? 'danger' : 'default'" @click="setRecommended(p)">{{ p.recommended ? '已设为推荐' : '设为推荐' }}</van-button>
          <van-button size="mini" @click="adopt(p.input); showPlans = false">查看</van-button>
          <van-button size="mini" @click="removePlan(p)">删除</van-button>
        </div>
      </div>
    </van-popup>

    <van-popup v-model:show="posterBusy" :close-on-click-overlay="false" style="padding: 24px">正在生成海报…</van-popup>
    <van-popup :show="!!posterImg" closeable round style="width: 92%; max-height: 92%" @update:show="v => { if (!v) posterImg = '' }">
      <div style="padding: 36px 12px 12px; text-align: center">
        <img :src="posterImg" style="width: 100%" />
        <div class="muted">长按图片保存或发送给家长</div>
      </div>
    </van-popup>
    <div ref="posterEl" class="offscreen">
      <Poster v-if="posterBusy || posterImg" :cfg="cfg" :plans="toShow" :school="SCHOOL" :grade-name="gradeName"
        :teacher="me.teacher" :phone="me.phone" :today="today" :valid-days="7" :detail="posterDetail" />
    </div>

    <van-dialog v-model:show="manualDlg.show" title="手动改价" show-cancel-button @confirm="saveManual">
      <van-field v-model="manualDlg.amount" type="number" label="应收金额" placeholder="元" />
      <van-field v-model="manualDlg.reason" label="原因" placeholder="如：主管特批、老生优惠" />
    </van-dialog>
    <van-dialog v-model:show="wrongDlg.show" title="这个价格不对" show-cancel-button confirm-button-text="复制给教务" @confirm="reportWrong">
      <div class="muted" style="padding: 0 16px">填上您认为正确的金额，会复制一段核对信息，发给教务负责人即可。</div>
      <van-field v-model="wrongDlg.amount" type="number" label="应该是" placeholder="元" />
    </van-dialog>
    <van-dialog v-model:show="meShow" title="我的信息（印在海报上）">
      <van-field v-model="me.teacher" label="姓名" placeholder="如：王老师" />
      <van-field v-model="me.phone" label="电话/微信" />
    </van-dialog>
    <van-dialog :show="!!textToCopy" title="长按全选复制" @confirm="textToCopy = ''">
      <textarea readonly :value="textToCopy" style="width: 90%; height: 240px; margin: 0 5%"></textarea>
    </van-dialog>
  </template>
</template>

<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 16px; }
.chip { padding: 6px 12px; border-radius: 16px; background: #f2f3f5; font-size: 14px; user-select: none; }
.chip.on { background: #e2231a; color: #fff; }
.chip small { opacity: .7; }
.term { padding: 6px 0 8px; border-top: 1px solid #f2f3f5; }
.term-name { padding: 6px 16px 0; font-size: 13px; color: #888; }
.personal { display: flex; align-items: center; gap: 8px; padding: 6px 16px; }
.term .van-button { margin: 6px 16px; }
.sel, .date { font-size: 14px; padding: 4px; border: 1px solid #ddd; border-radius: 6px; background: #fff; }
.price { text-align: center; padding: 16px; }
.orig { color: #999; }
.pay { font-size: 40px; font-weight: 800; color: #e2231a; }
.save { background: #e2231a; color: #fff; border-radius: 12px; padding: 2px 12px; font-size: 14px; }
.muted { color: #888; font-size: 13px; margin-top: 6px; }
.detail { padding: 8px 16px; font-size: 13px; background: #fafafa; }
.dline { margin-bottom: 8px; }
.dname { font-weight: 600; }
.dstep { display: flex; justify-content: space-between; color: #555; }
.warn { color: #e2231a; padding: 4px 16px; font-size: 13px; }
.links { display: flex; justify-content: flex-end; gap: 16px; padding: 8px 16px; font-size: 13px; }
.links a, .muted a { color: #1989fa; }
.sug { padding: 10px 16px; border-top: 1px solid #f2f3f5; }
.sug-title { font-weight: 600; }
.sug-btns { margin-top: 6px; display: flex; gap: 8px; }
.bar { position: fixed; bottom: 0; left: 0; right: 0; display: flex; justify-content: space-around; padding: 10px 8px calc(10px + env(safe-area-inset-bottom)); background: #fff; box-shadow: 0 -2px 8px rgba(0,0,0,.06); }
.poster-opt { display: flex; justify-content: flex-end; align-items: center; gap: 8px; padding: 8px 16px; font-size: 13px; color: #666; }
.plan { border-top: 1px solid #eee; padding: 8px 0; }
.ver { font-size: 12px; color: #999; padding: 4px 16px; }
.offscreen { position: fixed; left: -10000px; top: 0; }
</style>
