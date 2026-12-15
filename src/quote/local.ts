// 存在本机（localStorage）的小设置：老师姓名电话、海报开关、访问码
import { ref, watch, type Ref } from 'vue'

/** 一个会自动保存到本机的字符串 */
export function useLocalRef(key: string, init: string): Ref<string> {
  const r = ref(localStorage.getItem(key) ?? init)
  watch(r, v => localStorage.setItem(key, v))
  return r
}
/** 一个会自动保存到本机的开关 */
export function useLocalFlag(key: string, init: boolean): Ref<boolean> {
  const v = localStorage.getItem(key)
  const r = ref(v === null ? init : v === '1')
  watch(r, x => localStorage.setItem(key, x ? '1' : '0'))
  return r
}
