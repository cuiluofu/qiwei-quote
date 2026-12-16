// 大纲配色：学科定主色，年级定强调色。新学科没配就用默认蓝。
export interface Theme {
  dark: string; mid: string; bright: string // 头部渐变
  ink: string     // 标题文字
  soft: string; softLine: string // 浅色块
  accent: string  // 强调色（年级）
}

const SUBJECT: Record<string, Omit<Theme, 'accent'>> = {
  数学: { dark: '#0b2545', mid: '#134074', bright: '#1d5fa8', ink: '#134074', soft: '#eff6ff', softLine: '#dbeafe' },
  物理: { dark: '#1e1b4b', mid: '#3730a3', bright: '#4f46e5', ink: '#3730a3', soft: '#eef2ff', softLine: '#e0e7ff' },
  化学: { dark: '#053b36', mid: '#0f766e', bright: '#14a394', ink: '#0f766e', soft: '#ecfdf8', softLine: '#ccf5ea' },
  英语: { dark: '#4a1d0a', mid: '#9a3412', bright: '#d4570f', ink: '#9a3412', soft: '#fff4ec', softLine: '#fde3cf' },
  语文: { dark: '#3f0d12', mid: '#8b1e2b', bright: '#b3343f', ink: '#8b1e2b', soft: '#fdf2f2', softLine: '#f8dcdc' },
  生物: { dark: '#14351a', mid: '#2f6b2f', bright: '#4a9a3a', ink: '#2f6b2f', soft: '#f0fbea', softLine: '#d9f2cc' },
}
/** 年级强调色：初一 / 初二 / 初三 …（按年级顺序循环） */
const ACCENTS = ['#5eead4', '#fbbf24', '#fb923c']
const ACCENT_BY_GRADE: Record<string, string> = { g7: ACCENTS[0], g8: ACCENTS[1], g9: ACCENTS[2], g10: ACCENTS[0], g11: ACCENTS[1], g12: ACCENTS[2] }

export function themeOf(subject: string, grade?: string): Theme {
  const key = Object.keys(SUBJECT).find(k => subject.includes(k)) ?? '数学'
  return { ...SUBJECT[key], accent: (grade && ACCENT_BY_GRADE[grade]) || '#fbbf24' }
}
