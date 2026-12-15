// 生成海报图片、复制文字：和浏览器打交道的部分
import { ref } from 'vue'
import { showSuccessToast } from 'vant'
import { domToPng } from 'modern-screenshot'

/** 把海报节点截成 PNG（data URL） */
export function renderPoster(el: HTMLElement): Promise<string> {
  return domToPng(el, {
    scale: 2,
    // 截图库会把页面上算好的高度写死到每个元素上；手机截图时字体略宽一折行，文字就会叠到下一行上。
    // 有内容的元素一律改回自动高度，多出的行往下顶，而不是叠在一起。
    onCloneEachNode: (n: Node) => {
      if (n instanceof HTMLElement && n.childNodes.length && !n.classList.contains('poster')) { n.style.height = 'auto'; n.style.blockSize = 'auto' }
    },
  })
}

/** 复制不了（老浏览器、微信里有时会拒绝）时，弹出文本框让老师长按复制 */
export const copyFallbackText = ref('')
export async function copyText(text: string, okMsg: string) {
  try { await navigator.clipboard.writeText(text); showSuccessToast(okMsg) }
  catch { copyFallbackText.value = text }
}
