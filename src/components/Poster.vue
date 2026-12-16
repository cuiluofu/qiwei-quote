<script setup lang="ts">
// 报价海报：固定 750px 宽。单方案 = 详细版；2–3 个方案 = 对比版。
// 销售设计（都基于真实价格，不虚构）：专属称呼（个性化）、原价划线与折合几折（锚定）、
// 截止倒计时与“之后多付”（损失厌恶）、每节/每天单价（心理账户）、对比方案“推荐/每节最低”（折中效应）。
import { computed } from 'vue'
import type { PricingConfig } from '../engine/types'
import { type Plan, yuan, md, savingsBreakdown, courseSummary, daysLeft, foldLabel, stripGrade } from '../lib/present'

const props = defineProps<{
  cfg: PricingConfig; plans: Plan[]; school: string; gradeName: string
  teacher: string; phone: string; today: string; validDays: number
  detail?: boolean; student?: string; studentSchool?: string; note?: string
}>()
const single = computed(() => props.plans.length === 1)
const p0 = computed(() => props.plans[0])
const deadlinePlan = computed(() => props.plans.find(p => p.recommended && p.deadline && p.lateTotal) ?? props.plans.find(p => p.deadline && p.lateTotal))
const left = computed(() => deadlinePlan.value ? daysLeft(props.today, deadlinePlan.value.deadline!) : -1)
const leftText = computed(() => left.value > 0 ? `仅剩 ${left.value} 天` : left.value === 0 ? '今天截止' : '')
// 对比版：每节最低的方案打标签（只有方案节数不同、单价确有差别时才显示）
const cheapestId = computed(() => {
  const xs = props.plans.filter(p => p.quote.perLesson && p.quote.totalLessons)
  if (xs.length < 2) return ''
  const min = xs.reduce((a, b) => (b.quote.perLesson! < a.quote.perLesson! ? b : a))
  return xs.some(p => p.quote.perLesson! > min.quote.perLesson! + 0.5) ? min.id : ''
})
const money = (x: number) => yuan(Math.round(x * 100) / 100)
const shortName = (n: string) => stripGrade(n, props.gradeName, props.cfg.grades)
</script>

<template>
  <div class="poster">
    <!-- 头部：专属感 -->
    <div class="hero">
      <div class="school">{{ school }}</div>
      <template v-if="student">
        <div class="for">专属报名方案</div>
        <div class="who">{{ student }} 同学</div>
        <div class="meta">{{ gradeName }}<template v-if="studentSchool"> · {{ studentSchool }}</template> · {{ cfg.title }}</div>
      </template>
      <template v-else>
        <div class="who">{{ gradeName }}报名方案</div>
        <div class="meta">{{ cfg.title }}</div>
      </template>
    </div>

    <!-- 单方案 -->
    <template v-if="single && p0">
      <div class="card price-card">
        <div class="label">{{ student ? '为你核算的应付金额' : '应付金额' }}</div>
        <div class="pay"><span class="cur">¥</span>{{ yuan(p0.quote.total) }}</div>
        <div class="anchor">
          <span>原价 <s>¥{{ yuan(p0.quote.listTotal) }}</s></span>
          <span v-if="p0.quote.savings > 0" class="save">立省 ¥{{ yuan(p0.quote.savings) }}</span>
          <span v-if="foldLabel(p0.quote.total, p0.quote.listTotal)" class="fold">{{ foldLabel(p0.quote.total, p0.quote.listTotal) }}</span>
        </div>
        <div v-if="p0.quote.perLesson && p0.quote.totalLessons" class="per">共 {{ p0.quote.totalLessons }} 节 · 平均每节 <b>¥{{ yuan(p0.quote.perLesson) }}</b></div>
      </div>

      <div class="card">
        <div class="sub">报名课程</div>
        <div v-for="s in courseSummary(cfg, p0.input)" :key="s" class="course">{{ s }}</div>
      </div>

      <div v-if="savingsBreakdown(p0.quote).length" class="card">
        <div class="sub">优惠构成</div>
        <div v-for="b in savingsBreakdown(p0.quote)" :key="b.label" class="row">
          <span>{{ b.label }}</span><span class="minus">−¥{{ yuan(b.amount) }}</span>
        </div>
      </div>

      <div v-if="detail" class="card">
        <div class="sub">计算明细</div>
        <table class="tbl">
          <thead><tr><th>课程</th><th>原价</th><th>优惠后</th></tr></thead>
          <tbody>
            <template v-for="l in p0.quote.lines" :key="l.key">
              <tr><td class="cn">{{ shortName(l.name) }} <small>{{ l.qty }}</small></td><td class="num"><s>{{ money(l.listTotal) }}</s></td><td class="num strong">{{ money(l.total) }}</td></tr>
              <tr class="chain"><td colspan="3">{{ l.steps.slice(1).map(s => s.label).join(' → ') || '按原价' }}</td></tr>
            </template>
            <tr v-for="a in p0.quote.adjustments" :key="a.label"><td class="cn">{{ a.label }}</td><td></td><td class="num minus">{{ money(a.amount) }}</td></tr>
          </tbody>
        </table>
        <div class="sumline">合计 {{ money(p0.quote.beforeRounding) }}，{{ cfg.rounding.mode === 'floor' ? '抹零' : '取整' }}后 <b>¥{{ yuan(p0.quote.total) }}</b></div>
      </div>
    </template>

    <!-- 对比版 -->
    <template v-else>
      <div class="cols">
        <div v-for="p in plans" :key="p.id" class="col" :class="{ rec: p.recommended }">
          <div class="tags">
            <span v-if="p.recommended" class="tag red">老师推荐</span>
            <span v-if="p.id === cheapestId" class="tag gold">每节最低</span>
          </div>
          <div class="plan-name">{{ p.name }}</div>
          <div class="pay mid" :class="{ long: yuan(p.quote.total).length > 5, xlong: yuan(p.quote.total).length > 6 }"><span class="cur">¥</span>{{ yuan(p.quote.total) }}</div>
          <div class="orig">原价 <s>¥{{ yuan(p.quote.listTotal) }}</s></div>
          <div v-if="p.quote.savings > 0" class="save sm">立省 ¥{{ yuan(p.quote.savings) }}</div>
          <div v-if="p.quote.perLesson && p.quote.totalLessons" class="per sm">{{ p.quote.totalLessons }} 节 · 每节 ¥{{ yuan(p.quote.perLesson) }}</div>
          <div class="divider"></div>
          <div v-for="s in courseSummary(cfg, p.input)" :key="s" class="course xs">{{ s }}</div>
          <template v-if="savingsBreakdown(p.quote).length">
            <div class="divider"></div>
            <div v-for="b in savingsBreakdown(p.quote)" :key="b.label" class="crow"><span>{{ b.label }}</span><span class="minus">−{{ yuan(b.amount) }}</span></div>
          </template>
        </div>
      </div>

      <div v-if="detail" class="card">
        <div class="sub">各方案计算明细</div>
        <div v-for="p in plans" :key="p.id" class="pdetail">
          <div class="pd-name">{{ p.name }}<span>¥{{ yuan(p.quote.total) }}</span></div>
          <table class="tbl small">
            <tbody>
              <tr v-for="l in p.quote.lines" :key="l.key">
                <td class="cn">{{ shortName(l.name) }} <small>{{ l.qty }}</small><div class="chain-in">{{ l.steps.slice(1).map(s => s.label).join(' → ') || '按原价' }}</div></td>
                <td class="num"><s>{{ money(l.listTotal) }}</s></td><td class="num strong">{{ money(l.total) }}</td>
              </tr>
              <tr v-for="a in p.quote.adjustments" :key="a.label"><td class="cn">{{ a.label }}</td><td></td><td class="num minus">{{ money(a.amount) }}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- 截止提醒：损失厌恶 -->
    <div v-if="deadlinePlan" class="deadline">
      <div class="dl-top">
        <span>{{ md(deadlinePlan.deadline!) }}前缴费享以上价格</span>
        <span v-if="leftText" class="left">{{ leftText }}</span>
      </div>
      <div v-if="single" class="dl-sub">截止后需付 ¥{{ yuan(deadlinePlan.lateTotal!) }}，将多付 <b>¥{{ yuan(deadlinePlan.lateTotal! - deadlinePlan.quote.total) }}</b></div>
      <div v-else class="dl-sub">截止后价格上涨，以{{ deadlinePlan.name }}为例将多付 <b>¥{{ yuan(deadlinePlan.lateTotal! - deadlinePlan.quote.total) }}</b></div>
    </div>

    <div v-if="note" class="note">
      <div class="q">“</div>
      <div class="note-text">{{ note }}</div>
    </div>

    <div class="foot">
      <div v-if="teacher || phone" class="contact">咨询老师：{{ teacher }}<template v-if="phone"> · {{ phone }}</template></div>
      <div class="muted">本方案生成于 {{ md(today) }}<template v-if="deadlinePlan">，优惠以上方截止日期为准</template>，最终以学校收费为准</div>
    </div>
  </div>
</template>

<style scoped>
.poster { width: 750px; background: #f6f1e8; color: #1c1d22; font-family: 'PingFang SC', -apple-system, 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; box-sizing: border-box; padding-bottom: 28px; font-variant-numeric: tabular-nums; }
.hero { background: radial-gradient(120% 140% at 0% 0%, #2c3350 0%, #151826 60%); color: #fff; padding: 44px 44px 92px; position: relative; }
.hero::after { content: ''; position: absolute; left: 44px; right: 44px; bottom: 60px; height: 1px; background: linear-gradient(90deg, rgba(212,175,106,.8), rgba(212,175,106,0)); }
.school { color: #d4af6a; font-size: 22px; letter-spacing: 4px; }
.for { margin-top: 26px; font-size: 22px; color: rgba(255,255,255,.65); letter-spacing: 2px; }
.who { margin-top: 8px; font-size: 52px; font-weight: 800; letter-spacing: 1px; }
.meta { margin-top: 10px; font-size: 22px; color: rgba(255,255,255,.7); }

.card { background: #fff; border-radius: 24px; margin: 0 32px 20px; padding: 26px 30px; box-shadow: 0 6px 24px rgba(40, 30, 10, .06); }
.price-card { margin-top: -64px; position: relative; text-align: center; padding: 30px 30px 26px; }
.label { font-size: 22px; color: #8a7a5c; letter-spacing: 2px; }
.pay { font-size: 108px; font-weight: 800; color: #d6262c; line-height: 1.1; letter-spacing: -2px; }
.pay.mid { font-size: 58px; letter-spacing: -1px; margin-top: 6px; white-space: nowrap; }
.pay.mid.long { font-size: 48px; }
.pay.mid.xlong { font-size: 40px; }
.cur { font-size: .42em; margin-right: 4px; vertical-align: .15em; }
.anchor { display: flex; flex-wrap: nowrap; justify-content: center; align-items: center; gap: 10px 14px; font-size: 24px; line-height: 1.4; color: #999; margin-top: 6px; }
/* 截图时手机字体可能比页面排版时略宽，单行的短文字一律不折行，避免“折了行却没留高度”而叠在一起 */
.anchor > span, .save, .fold, .per, .left, .dl-top > span, .dl-sub { white-space: nowrap; }
.save { background: #d6262c; color: #fff; border-radius: 999px; padding: 4px 16px; font-weight: 700; }
.save.sm { display: inline-block; font-size: 19px; padding: 3px 12px; margin-top: 6px; }
.fold { color: #b8892f; border: 1.5px solid #e2c588; border-radius: 999px; padding: 2px 12px; }
.per { margin-top: 12px; font-size: 22px; line-height: 1.4; color: #666; }
.per b { color: #1c1d22; }
.per.sm { font-size: 18px; margin-top: 8px; }
.sub { font-size: 21px; color: #9a7b3f; letter-spacing: 2px; margin-bottom: 10px; font-weight: 600; }
.course { font-size: 26px; line-height: 1.65; }
.course.xs { font-size: 18px; line-height: 1.55; color: #333; text-align: left; }
.row { display: flex; justify-content: space-between; font-size: 25px; line-height: 1.85; }
.minus { color: #d6262c; }

.tbl { width: 100%; border-collapse: collapse; font-size: 21px; }
.tbl th { text-align: right; color: #999; font-weight: 400; font-size: 18px; padding-bottom: 6px; }
.tbl th:first-child { text-align: left; }
.tbl td { padding: 8px 0 2px; vertical-align: top; }
.tbl .cn { font-weight: 600; }
.tbl .cn small { color: #999; font-weight: 400; }
.tbl .num { text-align: right; white-space: nowrap; padding-left: 16px; width: 1%; }
.tbl .num s { color: #aaa; }
.tbl .strong { font-weight: 700; }
.tbl .chain td { padding: 0 0 10px; font-size: 17px; color: #8c8c8c; border-bottom: 1px dashed #eee3cf; }
.tbl.small { font-size: 18px; }
.tbl.small td { border-bottom: 1px dashed #eee3cf; padding: 8px 0; }
.tbl.small td.num { padding-left: 18px; }
.chain-in { font-size: 15px; color: #999; font-weight: 400; margin-top: 2px; }
.sumline { text-align: right; font-size: 21px; color: #666; margin-top: 12px; }
.sumline b { color: #d6262c; font-size: 24px; }

.cols { display: flex; gap: 14px; margin: -64px 24px 20px; position: relative; align-items: stretch; }
.col { flex: 1; min-width: 0; background: #fff; border-radius: 22px; padding: 18px 16px 20px; text-align: center; border: 3px solid transparent; box-shadow: 0 6px 24px rgba(40, 30, 10, .06); overflow-wrap: anywhere; }
.col.rec { border-color: #d6262c; box-shadow: 0 10px 30px rgba(214, 38, 44, .18); }
.tags { min-height: 30px; display: flex; justify-content: center; gap: 6px; flex-wrap: wrap; }
.tag { font-size: 16px; border-radius: 999px; padding: 3px 10px; font-weight: 700; }
.tag.red { background: #d6262c; color: #fff; }
.tag.gold { background: #f3e3c0; color: #8a6420; }
.plan-name { font-size: 26px; font-weight: 800; margin-top: 4px; }
.orig { font-size: 18px; color: #999; }
.divider { height: 1px; background: #f0e7d6; margin: 14px 0 10px; }
.crow { display: flex; justify-content: space-between; font-size: 16px; line-height: 1.6; text-align: left; gap: 6px; }
.pdetail { margin-bottom: 14px; }
.pd-name { display: flex; justify-content: space-between; font-size: 22px; font-weight: 800; padding: 6px 0; border-bottom: 2px solid #1c1d22; }
.pd-name span { color: #d6262c; }

.deadline { margin: 4px 32px 20px; border-radius: 24px; padding: 24px 30px; background: linear-gradient(135deg, #1d2133, #2c3350); color: #fff; }
.dl-top { display: flex; justify-content: space-between; align-items: center; gap: 16px; font-size: 27px; line-height: 1.4; font-weight: 700; }
.dl-top > span:first-child { flex: 1; min-width: 0; }
.left { flex-shrink: 0; }
.left { background: #d4af6a; color: #1d2133; border-radius: 999px; padding: 4px 16px; font-size: 22px; }
.dl-sub { margin-top: 8px; font-size: 22px; line-height: 1.4; color: rgba(255,255,255,.75); }
.dl-sub b { color: #ffd27a; }

.note { margin: 0 32px 20px; background: #fffaf0; border: 1.5px solid #ecdcb8; border-radius: 24px; padding: 20px 30px 22px; position: relative; }
.q { position: absolute; left: 18px; top: -6px; font-size: 64px; color: #e2c588; font-family: Georgia, serif; }
.note-text { font-size: 24px; line-height: 1.6; padding-left: 18px; color: #4a3a1c; }
.sign { text-align: right; font-size: 20px; color: #9a7b3f; margin-top: 6px; }

.foot { text-align: center; margin-top: 8px; padding: 0 32px; }
.contact { font-size: 24px; font-weight: 600; }
.muted { color: #9a9a9a; font-size: 18px; margin-top: 8px; }
</style>
