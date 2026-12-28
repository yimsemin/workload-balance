import type { Assignment, Group, Person, Project, Task, Violation } from './types'

const EPS = 1e-6

/** 화면에 보이는 부담·난이도 */
export const round = (n: number) => Math.round(n).toLocaleString()
/** 위반 안내에서는 한계값과의 차이가 보이게 소수까지 적는다 */
const exact = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })

export const inGroup = (person: Person, groupId: string) => person.gradeId === groupId || person.deptId === groupId

/** 그룹 조건을 채우는 데 필요한 최소 인원 */
function byComposition(project: Project, groups: Group[]): number {
  const need = new Map(groups.map((g) => [g.id, project.limits[g.id]?.min ?? 0]))
  for (let round = 0; round < groups.length; round++) {
    for (const { a, b } of project.more) {
      if (need.has(a) && need.has(b) && need.get(a)! <= need.get(b)!) need.set(a, need.get(b)! + 1)
    }
  }
  return [...need.values()].reduce((sum, n) => sum + n, 0)
}

/** 업무에 배정할 수 있는 인원 범위. 조건끼리 어긋나면 max가 min보다 작다 */
export function sizeRange(task: Task, project: Project): { min: number; max: number } {
  if (task.headcount) return { min: task.headcount, max: task.headcount }
  const { maxShare, minShare } = project
  const min = Math.max(1, byComposition(project, project.grades), byComposition(project, project.depts), maxShare ? Math.ceil(task.difficulty / maxShare) : 1)
  // 난이도가 최소보다 작은 업무는 한 사람이 맡는다
  const max = minShare ? Math.max(1, Math.floor(task.difficulty / minShare)) : Math.max(min, project.people.length)
  return { min, max }
}

/** 시간이 겹치는 업무의 묶음. 종일은 오전과 오후에 모두 들어간다 */
export function sameTimeGroups(tasks: Task[]): Task[][] {
  const groups = new Map<string, Task[]>()
  for (const date of new Set(tasks.map((t) => t.date))) {
    for (const half of ['am', 'pm']) {
      const found = tasks.filter((t) => t.date === date && (t.slot === half || t.slot === 'day'))
      if (found.length > 1) groups.set(found.map((t) => t.id).join(), found)
    }
  }
  return [...groups.values()]
}

export function dayNumber(date: string): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000)
}

export function onLeave(project: Project, personId: string, date: string): boolean {
  return project.leaves.some((l) => l.personId === personId && date >= l.from && date <= l.to)
}

/** 사람별 부담 합계. 업무 난이도는 실제 참여자가 똑같이 나눈다 */
export function loads(project: Project, assignment: Assignment): Record<string, number> {
  const result: Record<string, number> = Object.fromEntries(project.people.map((p) => [p.id, 0]))
  for (const task of project.tasks) {
    const members = (assignment[task.id] ?? []).filter((id) => id in result)
    for (const id of members) result[id] += task.difficulty / members.length
  }
  return result
}

export function validate(project: Project, assignment: Assignment, locked: Assignment = {}): Violation[] {
  const { people, tasks, rules, cap } = project
  const byId = new Map(people.map((p) => [p.id, p]))
  const out: Violation[] = []
  const must = (message: string) => out.push({ severity: 'must', message })
  const names = (ids: string[]) => ids.map((id) => byId.get(id)?.name).filter(Boolean).join(', ')
  const has = (taskId: string, personId: string) => assignment[taskId]?.includes(personId) ?? false
  const groups = [...project.grades, ...project.depts]

  const total = tasks.reduce((sum, t) => sum + t.difficulty, 0)
  if (cap !== undefined && total > people.length * cap) {
    must(`업무 난이도 합계 ${total.toLocaleString()}이 전체 인원의 합계 상한 ${(people.length * cap).toLocaleString()}을 넘습니다. 인원이나 전체 업무 합계 상한을 늘려야 합니다.`)
  }

  for (const task of tasks) {
    const members = (assignment[task.id] ?? []).flatMap((id) => byId.get(id) ?? [])
    if (task.headcount && members.length !== task.headcount) must(`${task.name}: ${task.headcount}명이 필요한데 ${members.length}명입니다.`)
    else if (!members.length) must(`${task.name}: 배정된 사람이 없습니다.`)
    if (members.length) {
      const share = task.difficulty / members.length
      const { maxShare, minShare } = project
      if (maxShare && share > maxShare + EPS) must(`${task.name}: 1인당 ${exact(share)}으로 최대 ${maxShare.toLocaleString()}을 넘습니다. ${Math.ceil(task.difficulty / maxShare)}명 이상이 필요합니다.`)
      if (minShare && members.length > 1 && share < minShare - EPS) must(`${task.name}: 1인당 ${exact(share)}으로 최소 ${minShare.toLocaleString()}보다 적습니다. ${Math.max(1, Math.floor(task.difficulty / minShare))}명까지 가능합니다.`)
    }
    if (new Set(members).size !== members.length) must(`${task.name}: 같은 사람이 두 번 들어 있습니다.`)
    const count = (id: string) => members.filter((p) => inGroup(p, id)).length
    for (const g of groups) {
      const { min, max } = project.limits[g.id] ?? {}
      if (min !== undefined && count(g.id) < min) must(`${task.name}: ${g.name} 인원이 ${min}명 이상이어야 합니다.`)
      if (max !== undefined && count(g.id) > max) must(`${task.name}: ${g.name} 인원은 ${max}명까지입니다.`)
    }
    for (const { a, b } of project.more) {
      const first = groups.find((g) => g.id === a)
      const second = groups.find((g) => g.id === b)
      if (first && second && count(a) <= count(b)) must(`${task.name}: ${first.name}(${count(a)}명)이 ${second.name}(${count(b)}명)보다 많아야 합니다.`)
    }
  }

  const load = loads(project, assignment)
  const sameTime = project.sameTime ?? 1
  const busy = sameTimeGroups(tasks)
  for (const person of people) {
    if (cap !== undefined && load[person.id] > cap + EPS) {
      must(`${person.name}: 부담 ${exact(load[person.id])}이 전체 업무 합계 상한 ${cap.toLocaleString()}을 넘습니다.`)
    }
    const mine = tasks.filter((t) => has(t.id, person.id))
    for (const a of mine) {
      if (onLeave(project, person.id, a.date)) must(`${a.name}: ${person.name}은(는) 휴가입니다.`)
    }
    for (const group of busy) {
      const at = group.filter((t) => has(t.id, person.id))
      if (at.length > sameTime) must(`${person.name}: 같은 시간에 ${at.map((t) => t.name).join(', ')}을(를) 맡습니다(최대 ${sameTime}개).`)
    }
  }

  for (const task of tasks) {
    for (const id of locked[task.id] ?? []) {
      if (byId.has(id) && !has(task.id, id)) {
        const reason = onLeave(project, id, task.date) ? ' 휴가로' : ''
        must(`${task.name}: 고정한 ${byId.get(id)!.name}이(가)${reason} 빠져 있습니다.`)
      }
    }
  }

  for (const rule of rules) {
    if (rule.type === 'consecutive') {
      for (const person of people) {
        if (rule.personIds !== '*' && !rule.personIds.includes(person.id)) continue
        const days = [...new Set(tasks.filter((t) => has(t.id, person.id)).map((t) => dayNumber(t.date)))].sort((a, b) => a - b)
        let run = 0
        let longest = 0
        days.forEach((day, i) => {
          run = i > 0 && day === days[i - 1] + 1 ? run + 1 : 1
          longest = Math.max(longest, run)
        })
        if (longest > rule.maxDays) {
          out.push({ severity: rule.strength, message: `${person.name}: ${longest}일 연속 참여합니다(최대 ${rule.maxDays}일).` })
        }
      }
      continue
    }
    const ids = rule.personIds.filter((id) => byId.has(id))
    for (const task of tasks) {
      const inside = ids.filter((id) => has(task.id, id))
      if (rule.type === 'apart') {
        if (inside.length > 1) must(`${task.name}: ${names(inside)}은(는) 따로 배정해야 합니다.`)
      } else if (rule.type === 'together') {
        if (inside.length > 0 && inside.length < ids.length) must(`${task.name}: ${names(ids)}은(는) 함께 배정해야 합니다.`)
      } else if (rule.taskIds.includes(task.id)) {
        if (rule.type === 'include' && inside.length < ids.length) {
          const missing = ids.filter((id) => !inside.includes(id))
          // 입력끼리 어긋난 것이 보이면 무엇과 부딪치는지 함께 적는다
          const away = missing.filter((id) => onLeave(project, id, task.date))
          const barred = missing.filter((id) => rules.some((r) => r.type === 'exclude' && r.personIds.includes(id) && r.taskIds.includes(task.id)))
          const why = [
            away.length ? ` ${names(away)}의 휴가와 부딪칩니다. 휴가나 조건을 바꾸세요.` : '',
            barred.length ? ` ${names(barred)}에게 '제외' 조건도 걸려 있습니다. 하나를 지우세요.` : '',
          ].join('')
          must(`${task.name}: ${names(missing)}이(가) 꼭 포함되어야 합니다.${why}`)
        }
        if (rule.type === 'exclude' && inside.length > 0) must(`${task.name}: ${names(inside)}은(는) 제외 대상입니다.`)
      }
    }
  }
  return out
}
