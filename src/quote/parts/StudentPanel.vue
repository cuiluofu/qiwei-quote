<script setup lang="ts">
import { useQuote } from '../state'
const { stu } = useQuote()
</script>

<template>
  <section class="panel">
    <div class="panel-h"><span class="step">1</span>学员<span class="hint">选填，印在海报上，让家长看到是专属方案</span></div>
    <div class="two">
      <input v-model="stu.name" class="inp" placeholder="学生姓名，如 张小明" />
      <input v-model="stu.school" class="inp" placeholder="就读学校" />
    </div>
  </section>
</template>
