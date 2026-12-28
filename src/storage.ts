import type { Assignment, GroupBy, Project } from './types'

export interface State {
  project: Project
  assignment: Assignment | null
  locked: Assignment
  groupBy: GroupBy
  /** 입력이 바뀐 뒤 아직 다시 계산하지 않은 배정 결과 */
  stale?: boolean
}

const KEY = 'workload-balance:v1'

type Obj = Record<string, unknown>
const isObject = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown) => typeof v === 'string'
const isTexts = (v: unknown) => Array.isArray(v) && v.every(isText)
const isCount = (v: unknown, min: number) => typeof v === 'number' && Number.isInteger(v) && v >= min
const listOf = (v: unknown, ok: (item: Obj) => boolean) => Array.isArray(v) && v.every((i) => isObject(i) && ok(i))
const isAssignment = (v: unknown) => isObject(v) && Object.values(v).every(isTexts)

const isGroup = (g: Obj) => isText(g.id) && isText(g.name) && isText(g.color)
const isRule = (r: Obj) => {
  if (!isText(r.id)) return false
  if (r.type === 'consecutive') return (r.personIds === '*' || isTexts(r.personIds)) && isCount(r.maxDays, 1) && (r.strength === 'must' || r.strength === 'prefer')
  if (r.type === 'include' || r.type === 'exclude') return isTexts(r.personIds) && isTexts(r.taskIds)
  return (r.type === 'together' || r.type === 'apart') && isTexts(r.personIds)
}

export function parseState(text: string): State | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(data) || !isObject(data.project)) return null
  const p = data.project
  const optional = (v: unknown) => v === undefined || isCount(v, 1)
  const ok =
    p.schema === 1 &&
    listOf(p.grades, isGroup) && listOf(p.depts, isGroup) &&
    listOf(p.people, (x) => isText(x.id) && isText(x.name) && isText(x.gradeId) && isText(x.deptId)) &&
    listOf(p.tasks, (t) => isText(t.id) && isText(t.name) && isCount(t.difficulty, 0) && isText(t.date) && ['am', 'pm', 'day'].includes(t.slot as string) && (t.headcount === undefined || isCount(t.headcount, 1))) &&
    listOf(p.leaves, (l) => isText(l.id) && isText(l.personId) && isText(l.from) && isText(l.to)) &&
    listOf(p.rules, isRule) &&
    listOf(p.more, (m) => isText(m.id) && isText(m.a) && isText(m.b)) &&
    isObject(p.limits) && Object.values(p.limits).every((l) => isObject(l) && (l.min === undefined || isCount(l.min, 0)) && (l.max === undefined || isCount(l.max, 0))) &&
    (p.labels === undefined || (isObject(p.labels) && isText(p.labels.grade) && isText(p.labels.dept))) &&
    optional(p.cap) && optional(p.sameTime) && optional(p.maxShare) && optional(p.minShare) &&
    (data.assignment === null || isAssignment(data.assignment)) &&
    isAssignment(data.locked) &&
    (data.stale === undefined || typeof data.stale === 'boolean') &&
    ['grade', 'dept', 'both'].includes(data.groupBy as string)
  return ok ? (data as unknown as State) : null
}

export function loadState(): State | null {
  const raw = localStorage.getItem(KEY)
  if (raw === null) return null
  const state = parseState(raw)
  // 읽지 못한 내용은 덮어쓰기 전에 따로 남긴다
  if (!state) localStorage.setItem(`${KEY}:backup`, raw)
  return state
}
export const saveState = (state: State) => localStorage.setItem(KEY, JSON.stringify(state))

/** 삭제한 사람·업무·그룹을 가리키는 값을 지운다 */
export function prune(state: State): State {
  const { project } = state
  const people = new Set(project.people.map((p) => p.id))
  const tasks = new Set(project.tasks.map((t) => t.id))
  const groups = new Set([...project.grades, ...project.depts].map((g) => g.id))
  const clean = (a: Assignment) =>
    Object.fromEntries(Object.entries(a).filter(([t]) => tasks.has(t)).map(([t, ids]) => [t, ids.filter((id) => people.has(id))]))
  const rules = project.rules.flatMap((rule): Project['rules'] => {
    if (rule.personIds === '*') return [rule]
    const personIds = rule.personIds.filter((id) => people.has(id))
    if (rule.type === 'include' || rule.type === 'exclude') {
      const taskIds = rule.taskIds.filter((id) => tasks.has(id))
      return personIds.length && taskIds.length ? [{ ...rule, personIds, taskIds }] : []
    }
    const enough = rule.type === 'consecutive' ? 1 : 2
    return personIds.length >= enough ? [{ ...rule, personIds }] : []
  })
  return {
    ...state,
    project: {
      ...project,
      rules,
      leaves: project.leaves.filter((l) => people.has(l.personId)),
      limits: Object.fromEntries(Object.entries(project.limits).filter(([id]) => groups.has(id))),
      more: project.more.filter((m) => groups.has(m.a) && groups.has(m.b)),
    },
    assignment: state.assignment && clean(state.assignment),
    locked: clean(state.locked),
  }
}
