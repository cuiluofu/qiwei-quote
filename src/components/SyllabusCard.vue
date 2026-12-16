<script setup lang="ts">
// 课程大纲图（统一模板）：固定 750px 宽，学科定配色、内容定图形。截图方式和报价海报相同。
import { computed } from 'vue'
import type { Syllabus } from '../engine/types'
import { themeOf } from '../syllabus/theme'
import { headerMotif, iconMotif } from '../syllabus/motifs'

const props = defineProps<{ s: Syllabus; school: string }>()
const th = computed(() => themeOf(props.s.subject, props.s.grade))
const vars = computed(() => ({
  '--dark': th.value.dark, '--mid': th.value.mid, '--bright': th.value.bright, '--ink': th.value.ink,
  '--soft': th.value.soft, '--soft-line': th.value.softLine, '--accent': th.value.accent,
}))
const deco = computed(() => headerMotif(props.s)?.header('rgba(255,255,255,.24)', th.value.accent + 'aa') ?? '')
const icon = (g: { title: string; text: string }) => iconMotif(props.s.subject, g.title + g.text)?.icon(th.value.ink, th.value.accent) ?? ''
const LEVELS = ['', '基础', '提高', '拔高']
const hasLevel = computed(() => (props.s.units ?? []).some(u => u.level))
const headline = computed(() => (props.s.headline ?? '').split('\n').filter(Boolean))
</script>

<template>
  <div class="poster syl" :style="vars">
    <div class="sy-h">
      <div class="sy-deco" v-html="deco"></div>
      <div class="sy-top"><div class="sy-sch">{{ school }}</div><div class="sy-badge">课程大纲</div></div>
      <div class="sy-t">{{ s.title }}<small v-if="s.subtitle">{{ s.subtitle }}</small></div>
      <div v-if="headline.length" class="sy-sub"><div v-for="(l, i) in headline" :key="i">{{ l }}</div></div>
      <div v-if="s.stats?.length" class="sy-meta"><div v-for="(x, i) in s.stats" :key="i"><b>{{ x.value }}</b>{{ x.label }}</div></div>
    </div>

    <div v-if="s.pains?.length" class="sy-card sy-why">
      <div class="sy-st">{{ s.whyTitle || '为什么要学' }}</div>
      <div v-for="(p, i) in s.pains" :key="i" class="sy-pain"><i>{{ i + 1 }}</i><div>
        <b>{{ p.title }}</b><span>{{ p.text }}<em v-if="p.stress">{{ p.stress }}</em></span>
      </div></div>
    </div>

    <div v-if="s.gains?.length" class="sy-card" :class="{ 'sy-first': !s.pains?.length }">
      <div class="sy-st">学完能做到</div>
      <div class="sy-gain"><div v-for="(g, i) in s.gains" :key="i"><span class="sy-ic" v-html="icon(g)"></span><b>{{ g.title }}</b>{{ g.text }}</div></div>
    </div>

    <div v-if="s.units?.length" class="sy-card" :class="{ 'sy-first': !s.pains?.length && !s.gains?.length }">
      <div class="sy-st">课程安排</div>
      <div v-if="hasLevel" class="sy-legend">难度：<span class="sy-lv sy-l1">基础</span><span class="sy-lv sy-l2">提高</span><span class="sy-lv sy-l3">拔高</span></div>
      <div v-for="(u, i) in s.units" :key="i" class="sy-row">
        <div class="sy-n"><b>{{ u.range }}</b><small v-if="u.tag">{{ u.tag }}</small></div>
        <div class="sy-c"><b>{{ u.title }}<span v-if="u.level" class="sy-lv" :class="'sy-l' + u.level">{{ LEVELS[u.level] }}</span></b>
          <div v-if="u.points.length">{{ u.points.join(' · ') }}</div></div>
      </div>
    </div>
    <div class="sy-f">{{ s.footer || '课程以实际授课为准' }}</div>
  </div>
</template>

<style scoped>
.syl { width: 750px; background: #eef2f8; color: #0f172a; padding-bottom: 34px; box-sizing: border-box; font-family: 'PingFang SC', -apple-system, 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif; -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
.sy-h { background: linear-gradient(150deg, var(--dark) 0%, var(--mid) 70%, var(--bright) 100%); color: #fff; padding: 40px 44px 84px; position: relative; overflow: hidden; }
.sy-h > *:not(.sy-deco) { position: relative; z-index: 1; }
.sy-deco { position: absolute; z-index: 0; right: -30px; top: 56px; width: 420px; height: 300px; }
.sy-deco :deep(svg) { width: 420px; height: 300px; display: block; }
.sy-top { display: flex; justify-content: space-between; align-items: center; }
.sy-sch { color: rgba(255,255,255,.75); font-size: 22px; letter-spacing: 3px; font-weight: 600; white-space: nowrap; }
.sy-badge { background: var(--accent); color: var(--dark); font-weight: 900; font-size: 24px; padding: 6px 18px; border-radius: 10px; letter-spacing: 2px; white-space: nowrap; }
.sy-t { font-size: 72px; font-weight: 900; margin-top: 30px; letter-spacing: 2px; line-height: 1.1; }
.sy-t small { display: block; font-size: 34px; font-weight: 700; color: var(--accent); margin-top: 14px; letter-spacing: 6px; }
.sy-sub { font-size: 28px; font-weight: 600; margin-top: 26px; line-height: 1.55; border-left: 6px solid var(--accent); padding-left: 18px; max-width: 560px; }
.sy-meta { display: flex; margin-top: 30px; background: rgba(255,255,255,.12); border-radius: 18px; }
.sy-meta div { flex: 1; text-align: center; padding: 16px 0; font-size: 22px; color: rgba(255,255,255,.85); }
.sy-meta div + div { border-left: 1px solid rgba(255,255,255,.18); }
.sy-meta b { font-size: 44px; color: #fff; display: block; font-weight: 900; line-height: 1.2; white-space: nowrap; }
.sy-card { background: #fff; margin: 0 28px 22px; border-radius: 26px; padding: 32px 32px 26px; box-shadow: 0 8px 28px rgba(11,37,69,.12); position: relative; }
.sy-why, .sy-card.sy-first { margin-top: -52px; }
.sy-st { font-size: 32px; font-weight: 900; color: var(--dark); margin-bottom: 22px; display: flex; align-items: center; gap: 12px; }
.sy-st::before { content: ''; width: 8px; height: 32px; border-radius: 4px; background: var(--bright); }
.sy-why { border-top: 8px solid #dc2626; }
.sy-why .sy-st::before { background: #dc2626; }
.sy-pain { display: flex; gap: 18px; padding: 18px 0; border-top: 1px solid #f1f5f9; }
.sy-st + .sy-pain { border: none; padding-top: 0; }
.sy-pain i { flex: none; width: 48px; height: 48px; border-radius: 14px; background: #dc2626; color: #fff; font-style: normal; font-weight: 900; font-size: 26px; display: grid; place-items: center; }
.sy-pain b { font-size: 29px; font-weight: 800; display: block; line-height: 1.35; }
.sy-pain span { font-size: 24px; color: #334155; line-height: 1.6; display: block; margin-top: 6px; }
.sy-pain em { font-style: normal; color: #dc2626; font-weight: 800; }
.sy-gain { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.sy-gain > div { background: var(--soft); border: 2px solid var(--soft-line); border-radius: 18px; padding: 16px 70px 16px 18px; font-size: 24px; line-height: 1.5; color: #1e293b; position: relative; }
.sy-gain b { color: var(--ink); font-size: 27px; display: block; font-weight: 900; }
.sy-ic { position: absolute; right: 12px; top: 14px; width: 52px; height: 52px; }
.sy-ic :deep(svg) { width: 52px; height: 52px; display: block; }
.sy-legend { display: flex; gap: 10px; align-items: center; font-size: 21px; color: #475569; margin: -8px 0 10px; }
.sy-lv { display: inline-block; font-size: 20px; font-weight: 800; padding: 2px 12px; border-radius: 8px; vertical-align: 4px; margin-left: 10px; white-space: nowrap; }
.sy-legend .sy-lv { margin: 0; }
.sy-l1 { background: #dcfce7; color: #166534; } .sy-l2 { background: #fef3c7; color: #92400e; } .sy-l3 { background: #fee2e2; color: #b91c1c; }
.sy-row { display: flex; gap: 18px; padding: 20px 0; border-bottom: 2px dashed #e2e8f0; }
.sy-row:last-child { border: none; padding-bottom: 4px; }
.sy-n { flex: none; width: 156px; }
.sy-n b { display: block; font-size: 25px; color: var(--ink); font-weight: 900; white-space: nowrap; }
.sy-n small { display: block; color: #64748b; font-size: 20px; margin-top: 2px; }
.sy-c { flex: 1; min-width: 0; }
.sy-c b { font-size: 29px; font-weight: 800; }
.sy-c div { font-size: 23px; color: #334155; line-height: 1.6; margin-top: 6px; }
.sy-f { text-align: center; color: #64748b; font-size: 20px; margin-top: 8px; }
</style>
