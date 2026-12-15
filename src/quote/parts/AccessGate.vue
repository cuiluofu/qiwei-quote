<script setup lang="ts">
// 访问码：全校共用一个，输对一次这台手机就记住
import { ref } from 'vue'
import { showToast } from 'vant'
const props = defineProps<{ code: string }>()
const emit = defineEmits<{ unlock: [] }>()
const val = ref('')
function unlock() {
  if (val.value.trim() !== props.code) return showToast('访问码不对')
  localStorage.setItem('qw-code', props.code); emit('unlock')
}
</script>

<template>
  <div class="gate">
    <div class="gate-card">
      <div class="brand-mark">启</div>
      <div class="gate-title">启维报价</div>
      <div class="gate-sub">招生老师专用 · 请输入学校给的访问码</div>
      <input v-model="val" class="gate-input" placeholder="访问码" @keyup.enter="unlock" />
      <button class="btn-primary block" @click="unlock">进入</button>
    </div>
  </div>
</template>
