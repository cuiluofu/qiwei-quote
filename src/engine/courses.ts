import type { ClassCourse } from './types'

// 跨年级课程（如初一初二合班化学）：课程挂在一个年级下，可以再对其他年级开放。
// 学生报这类课时，多科价、早报、连报都按学生本人的年级算（用户 2026-12-16 定）。

/** 这门课对某年级的学生开放吗 */
export const openTo = (c: ClassCourse, grade: string) => c.grade === grade || !!c.alsoFor?.includes(grade)

/** 课程按学生年级参与优惠：学生年级在 alsoFor 里时，把课当成学生年级的课；否则原样 */
export function asStudent(c: ClassCourse, studentGrade: string | undefined): ClassCourse {
  return studentGrade && studentGrade !== c.grade && c.alsoFor?.includes(studentGrade) ? { ...c, grade: studentGrade } : c
}

/** 这门课开放的全部年级（本年级在前） */
export const gradesOf = (c: ClassCourse) => [c.grade, ...(c.alsoFor ?? []).filter(g => g !== c.grade)]
