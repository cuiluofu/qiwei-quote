<script setup lang="ts">
// 规则卡片外壳：标题 + 内容 + 截止日期（可选）+ 删除。各规则标签页共用
import type { Rule } from '../../engine/types'
import { useAdmin } from '../state'
const props = withDefaults(defineProps<{ rule: Rule; title?: string; until?: boolean }>(), { until: true })
const { removeRule } = useAdmin()
</script>

<template>
  <div class="card">
    <div v-if="title" class="title">{{ title }}</div>
    <slot />
    <van-field v-if="until && 'until' in props.rule" label="截止日期">
      <template #input><input v-model="(props.rule as { until?: string }).until" type="date" class="sel" /></template>
    </van-field>
    <div class="right"><van-button size="mini" type="danger" plain @click="removeRule(rule)">删除</van-button></div>
  </div>
</template>
