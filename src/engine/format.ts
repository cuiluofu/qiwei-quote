// 金额、日期的统一格式。引擎、文案、页面都用这一份。

/** 金额：千分位，最多两位小数，如 9,069.36 */
export const yuan = (n: number) => n.toLocaleString('zh-CN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
/** 日期 YYYY-MM-DD → “12 月 27 日” */
export const md = (d: string) => `${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日`
/** 日期加减天数（YYYY-MM-DD） */
export const addDays = (d: string, n: number) => {
  const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}
