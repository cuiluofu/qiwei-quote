<script setup lang="ts">
// 可以推荐给家长：再加一科、同科连报、早报截止前后
import { useQuote } from '../state'
const { suggestions, adopt, addPlan } = useQuote()
</script>

<template>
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
</template>
