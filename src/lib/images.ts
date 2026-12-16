// 图片引用 → 能显示的地址（云存储的临时链接一小时内复用）
import { ref, watchEffect, type Ref } from 'vue'
import { store } from './store'

const cache = new Map<string, { url: string; at: number }>()
const TTL = 50 * 60e3

export async function resolveImages(refs: string[]): Promise<string[]> {
  const now = Date.now()
  const miss = refs.filter(r => !(cache.get(r) && now - cache.get(r)!.at < TTL))
  if (miss.length) (await store.imageUrls(miss)).forEach((url, i) => cache.set(miss[i], { url, at: now }))
  return refs.map(r => cache.get(r)!.url)
}

/** 组件里用：refs 变了自动重新解析 */
export function useImageUrls(refs: () => string[]): Ref<string[]> {
  const out = ref<string[]>([])
  watchEffect(async () => {
    const list = refs()
    try { out.value = await resolveImages(list) } catch { out.value = [] }
  })
  return out
}
