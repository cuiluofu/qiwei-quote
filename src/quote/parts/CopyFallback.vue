<script setup lang="ts">
// 浏览器不让直接复制时，弹出文本框让老师长按全选复制
import { copyFallbackText } from '../output'
</script>

<template>
  <van-dialog :show="!!copyFallbackText" title="长按全选复制" @confirm="copyFallbackText = ''">
    <textarea readonly :value="copyFallbackText" style="width: 90%; height: 240px; margin: 0 5%"></textarea>
  </van-dialog>
</template>
