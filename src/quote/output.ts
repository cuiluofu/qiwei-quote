// 生成海报图片、复制文字：和浏览器打交道的部分
import { ref } from 'vue'
import { showSuccessToast } from 'vant'
import { domToCanvas } from 'modern-screenshot'

/** 把海报节点截成 PNG（data URL）
 *  截图时字体和页面上可能略有不同（尤其电脑上的火狐、部分手机），内容会比页面上量到的高。
 *  所以先多留一截高度截下来，再把底部多出来的空白裁掉：内容多高，图就多高，不会被截断。 */
export async function renderPoster(el: HTMLElement): Promise<string> {
  const SCALE = 2
  const h = el.offsetHeight
  const canvas = await domToCanvas(el, {
    scale: SCALE,
    height: Math.ceil(h * 1.2 + 120),
    // 截图库会把页面上算好的高度写死到每个元素上；字体略宽一折行，文字就会叠到下一行上。
    // 一律改回自动高度（包括海报本身），多出的行往下顶。
    onCloneEachNode: (n: Node) => {
      if (n instanceof HTMLElement && (n.childNodes.length || n === el)) { n.style.height = 'auto'; n.style.blockSize = 'auto' }
    },
  })
  return trimBottom(canvas, h * SCALE, 32 * SCALE).toDataURL('image/png')
}

/** 从下往上找到第一行不是底色（或透明）的像素，裁掉下面多余的部分 */
function trimBottom(c: HTMLCanvasElement, minH: number, pad: number): HTMLCanvasElement {
  const ctx = c.getContext('2d')
  if (!ctx) return c
  const { width: w, height: H } = c
  const data = ctx.getImageData(0, 0, w, H).data
  const at = (x: number, y: number) => (y * w + x) * 4
  const bg = data.slice(at(2, H - 1), at(2, H - 1) + 4)   // 最底下一行左边的颜色 = 海报底色
  const same = (i: number) => Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) + Math.abs(data[i + 3] - bg[3]) < 24
  let last = H - 1
  outer: for (; last > 0; last--) { for (let x = 0; x < w; x += 2) if (!same(at(x, last))) break outer }
  // 海报本身改成自动高度后，下面多出来的是透明的：正好裁到海报底边。万一底色不透明，就按原高度兜底并留边距
  const newH = bg[3] === 0 ? last + 1 : Math.min(H, Math.max(Math.round(minH), last + 1 + pad))
  if (newH >= H) return c
  const out = document.createElement('canvas'); out.width = w; out.height = newH
  out.getContext('2d')!.drawImage(c, 0, 0)
  return out
}

/** 复制不了（老浏览器、微信里有时会拒绝）时，弹出文本框让老师长按复制 */
export const copyFallbackText = ref('')
export async function copyText(text: string, okMsg: string) {
  try { await navigator.clipboard.writeText(text); showSuccessToast(okMsg) }
  catch { copyFallbackText.value = text }
}
