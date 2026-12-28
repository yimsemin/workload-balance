import type { Group, GroupBy, Person, Project } from './types'

export const COLORS = ['#c9772b', '#2f8f5b', '#2f6fc4', '#8a4fbf', '#c0436b', '#16838f', '#8a7a12', '#6b7280']
/** 사람을 나누는 두 구분의 이름. 사용자가 바꿀 수 있다 */
export const labelsOf = (project: Project) => ({ grade: project.labels?.grade.trim() || '직급', dept: project.labels?.dept.trim() || '부서' })
export const noneOf = (project: Project): Group => ({ id: '', name: `${labelsOf(project).dept} 없음`, color: '#9ca3af' })

export const nextColor = (groups: Group[]) => COLORS.find((c) => !groups.some((g) => g.color === c)) ?? COLORS[groups.length % COLORS.length]

/** 화면을 묶고 색을 칠하는 기준. 'both'는 직급을 먼저 쓴다 */
export function primary(project: Project, groupBy: GroupBy) {
  const dept = groupBy === 'dept'
  const used = project.people.some((p) => !p.deptId)
  return {
    dept,
    groups: dept ? (used || !project.depts.length ? [...project.depts, noneOf(project)] : project.depts) : project.grades,
    of: (p: Person) => (dept ? p.deptId : p.gradeId),
  }
}

export const groupName = (project: Project, id: string) => [...project.grades, ...project.depts].find((g) => g.id === id)?.name ?? noneOf(project).name

export function sortPeople(project: Project, groupBy: GroupBy, people: Person[]): Person[] {
  const main = primary(project, groupBy)
  const order = (p: Person) => main.groups.findIndex((g) => g.id === main.of(p))
  const sub = (p: Person) => (groupBy === 'both' ? project.depts.findIndex((g) => g.id === p.deptId) : 0)
  return [...people].sort((a, b) => order(a) - order(b) || sub(a) - sub(b) || a.name.localeCompare(b.name, 'ko'))
}
