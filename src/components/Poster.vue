<script setup lang="ts">
// 报价海报：固定 750px 宽，不随手机屏幕变化。单方案 = 详细版；2–3 个方案 = 对比版。
import { computed } from 'vue'
import type { PricingConfig } from '../engine/types'
import { type Plan, yuan, md, savingsBreakdown, courseSummary } from '../lib/present'

const props = defineProps<{
  cfg: PricingConfig; plans: Plan[]; school: string; gradeName: string
  teacher: string; phone: string; today: string; validDays: number
  detail?: boolean
}>()
const single = computed(() => props.plans.length === 1)
const p0 = computed(() => props.plans[0])
const validUntil = computed(() => {
  const t = new Date(props.today + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + props.validDays)
  return t.toISOString().slice(0, 10)
})
</script>

<template>
  <div class="poster">
    <div class="head">
      <div class="school">{{ school }}</div>
      <div class="title">{{ cfg.title }} · {{ gradeName }}报名方案</div>
    </div>

    <template v-if="single && p0">
      <div class="card">
        <div class="plan-name">{{ p0.name }}</div>
        <div v-for="s in courseSummary(cfg, p0.input)" :key="s" class="course">{{ s }}</div>
      </div>
      <div class="price-block">
        <div class="orig">原价 <s>¥{{ yuan(p0.quote.listTotal) }}</s></div>
        <div class="pay"><span class="cur">¥</span>{{ yuan(p0.quote.total) }}</div>
        <div class="save">已省 ¥{{ yuan(p0.quote.savings) }}</div>
        <div v-if="p0.quote.perLesson && p0.quote.totalLessons" class="per">共 {{ p0.quote.totalLessons }} 节，平均每节 ¥{{ yuan(p0.quote.perLesson) }}</div>
      </div>
      <div class="card">
        <div class="sub">优惠明细</div>
        <div v-for="b in savingsBreakdown(p0.quote)" :key="b.label" class="row">
          <span>{{ b.label }}</span><span class="minus">−¥{{ yuan(b.amount) }}</span>
        </div>
      </div>
      <div v-if="detail" class="card">
        <div class="sub">计算明细</div>
        <div v-for="l in p0.quote.lines" :key="l.key" class="dline">
          <div class="dname">{{ l.name }}（{{ l.qty }}）</div>
          <div v-for="(s, i) in l.steps" :key="i" class="dstep"><span>{{ i ? '→ ' : '' }}{{ s.label }}</span><span>{{ yuan(s.after) }}</span></div>
        </div>
        <div v-for="a in p0.quote.adjustments" :key="a.label" class="dstep"><span>{{ a.label }}</span><span>{{ yuan(a.amount) }}</span></div>
        <div class="dstep total"><span>合计 {{ yuan(p0.quote.beforeRounding) }}，{{ cfg.rounding.mode === 'floor' ? '抹零' : '取整' }}后</span><b>{{ yuan(p0.quote.total) }}</b></div>
      </div>
      <div v-if="p0.deadline && p0.lateTotal" class="deadline">
        {{ md(p0.deadline) }}前缴费享此价<br>之后需付 ¥{{ yuan(p0.lateTotal) }}，多付 ¥{{ yuan(p0.lateTotal - p0.quote.total) }}
      </div>
    </template>

    <template v-else>
      <div class="cols">
        <div v-for="p in plans" :key="p.id" class="col" :class="{ rec: p.recommended }">
          <div v-if="p.recommended" class="tag">推荐</div>
          <div class="plan-name">{{ p.name }}</div>
          <div v-for="s in courseSummary(cfg, p.input)" :key="s" class="course small">{{ s }}</div>
          <div class="orig">原价 <s>¥{{ yuan(p.quote.listTotal) }}</s></div>
          <div class="pay mid"><span class="cur">¥</span>{{ yuan(p.quote.total) }}</div>
          <div class="save small-save">省 ¥{{ yuan(p.quote.savings) }}</div>
          <div v-if="p.quote.perLesson && p.quote.totalLessons" class="per">{{ p.quote.totalLessons }} 节 · 每节 ¥{{ yuan(p.quote.perLesson) }}</div>
          <div v-if="detail" class="cdetail">
            <div v-for="b in savingsBreakdown(p.quote)" :key="b.label" class="crow"><span>{{ b.label }}</span><span class="minus">−{{ yuan(b.amount) }}</span></div>
            <div v-for="l in p.quote.lines" :key="l.key" class="cline">
              <div class="cname">{{ l.name }}（{{ l.qty }}）</div>
              <div v-for="(s, i) in l.steps" :key="i" class="cstep">{{ i ? '→ ' : '' }}{{ s.label }} {{ yuan(s.after) }}</div>
            </div>
            <div v-for="a in p.quote.adjustments" :key="a.label" class="cstep">{{ a.label }} {{ yuan(a.amount) }}</div>
          </div>
        </div>
      </div>
      <div v-if="plans.find(p => p.deadline)" class="deadline">
        以上为 {{ md(plans.find(p => p.deadline)!.deadline!) }}前缴费价格，之后各方案均会上涨
      </div>
    </template>

    <div class="foot">
      <div v-if="teacher || phone">咨询老师：{{ teacher }} {{ phone }}</div>
      <div class="muted">报价日期 {{ today }} · 有效期至 {{ validUntil }} · 以学校最终收费为准</div>
    </div>
  </div>
</template>

<style scoped>
.poster { width: 750px; background: #fff8f0; color: #222; font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif; padding: 40px 36px 32px; box-sizing: border-box; }
.head { text-align: center; margin-bottom: 28px; }
.school { font-size: 26px; color: #8a5a2b; letter-spacing: 2px; }
.title { font-size: 40px; font-weight: 700; margin-top: 8px; }
.dline { padding: 8px 0; border-bottom: 1px dashed #eadbc8; }
.dname { font-size: 23px; font-weight: 600; }
.dstep { display: flex; justify-content: space-between; font-size: 21px; color: #555; line-height: 1.6; font-variant-numeric: tabular-nums; }
.dstep.total { color: #222; font-size: 23px; margin-top: 8px; }
.cdetail { text-align: left; margin-top: 12px; border-top: 1px dashed #eadbc8; padding-top: 10px; }
.crow { display: flex; justify-content: space-between; font-size: 18px; line-height: 1.6; }
.cline { margin-top: 6px; }
.cname { font-size: 17px; font-weight: 600; line-height: 1.5; }
.cstep { font-size: 16px; color: #666; line-height: 1.45; }
.card { background: #fff; border-radius: 20px; padding: 24px 28px; margin-bottom: 20px; }
.plan-name { font-size: 30px; font-weight: 700; margin-bottom: 10px; }
.course { font-size: 26px; line-height: 1.6; }
.course.small { font-size: 21px; line-height: 1.5; }
.price-block { background: #fff; border-radius: 20px; padding: 28px; margin-bottom: 20px; text-align: center; }
.orig { font-size: 24px; color: #999; }
.pay { font-size: 96px; font-weight: 800; color: #e2231a; line-height: 1.1; font-variant-numeric: tabular-nums; }
.pay.mid { font-size: 52px; }
.cur { font-size: 0.5em; margin-right: 4px; }
.save { display: inline-block; background: #e2231a; color: #fff; font-size: 32px; font-weight: 700; padding: 8px 24px; border-radius: 40px; margin: 8px 0; }
.small-save { font-size: 22px; padding: 4px 14px; }
.per { font-size: 22px; color: #666; margin-top: 6px; }
.sub { font-size: 24px; color: #8a5a2b; margin-bottom: 8px; }
.row { display: flex; justify-content: space-between; font-size: 26px; line-height: 1.8; }
.minus { color: #e2231a; font-variant-numeric: tabular-nums; }
.deadline { background: #2b2b2b; color: #ffd27a; text-align: center; font-size: 28px; line-height: 1.5; padding: 18px; border-radius: 16px; margin-bottom: 20px; }
.cols { display: flex; gap: 14px; margin-bottom: 20px; align-items: stretch; }
.col { flex: 1; background: #fff; border-radius: 18px; padding: 22px 16px; text-align: center; position: relative; border: 3px solid transparent; }
.col.rec { border-color: #e2231a; transform: scale(1.03); }
.tag { position: absolute; top: -16px; left: 50%; transform: translateX(-50%); background: #e2231a; color: #fff; font-size: 20px; padding: 2px 16px; border-radius: 12px; }
.foot { text-align: center; font-size: 22px; color: #555; line-height: 1.7; }
.muted { color: #999; font-size: 18px; }
</style>
