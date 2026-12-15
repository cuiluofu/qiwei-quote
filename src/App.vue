<script setup lang="ts">
// 两个入口：老师报价页（默认）和教务后台（地址后加 #/admin）
import { ref, onMounted, onUnmounted, defineAsyncComponent } from 'vue'
import QuoteApp from './quote/QuoteApp.vue'
const Admin = defineAsyncComponent(() => import('./admin/Admin.vue'))
const isAdmin = ref(location.hash.startsWith('#/admin'))
const onHash = () => (isAdmin.value = location.hash.startsWith('#/admin'))
onMounted(() => window.addEventListener('hashchange', onHash))
onUnmounted(() => window.removeEventListener('hashchange', onHash))
</script>

<template>
  <Admin v-if="isAdmin" />
  <QuoteApp v-else />
</template>
