import type { Highs } from 'highs'
import { dayNumber, inGroup, onLeave, sameTimeGroups, sizeRange, validate } from './model'
import type { Assignment, Project, Violation } from './types'

export interface SolveOptions {
  /** 그대로 두어야 하는 배정 */
  locked?: Assignment
  /** 주면 이 배정에서 가능한 한 적게 바꾼다 */
  previous?: Assignment
  timeLimit?: number
}

export interface SolveResult {
  /** 반드시 조건을 모두 지켰는지 */
  feasible: boolean
  /** 시간 제한에 걸려 더 고른 배정이 있을 수 있음 */
  timedOut: boolean
  assignment: Assignment
  violations: Violation[]
}

type Term = [number, string]

function expr(terms: Term[]): string {
  return terms
    .map(([c, v], i) => `${c < 0 ? '-' : '+'} ${Math.abs(c)} ${v}${i % 8 === 7 ? '\n ' : ''}`)
    .join(' ')
}

/** t번 업무에 p번 사람을 넣는지 나타내는 변수 */
const x = (t: number, p: number) => `x_${t}_${p}`

/** 벌점과 허용 오차의 기준이 되는 부담 크기 */
const scaleOf = (project: Project) => project.maxShare ?? project.cap ?? Math.max(1, ...project.tasks.map((t) => t.difficulty))

/** relaxed: 답이 없을 때 조건을 벌점으로 바꿔 어디가 부딪치는지 찾는다 */
function buildModel(project: Project, options: SolveOptions, relaxed: boolean): string {
  const { people, tasks, rules, cap } = project
  const rows: string[] = []
  const binaries: string[] = []
  const objective: Term[] = [[1, 'lmax'], [-1, 'lmin']]
  const scale = scaleOf(project)
  const hard = scale * 1000
  /** 사람별 부담의 항. 인원이 고정이면 x의 계수, 아니면 업무별 몫 w */
  const shares: Term[][] = people.map(() => [])
  let slackCount = 0

  const add = (terms: Term[], op: '<=' | '>=' | '=', rhs: number, penalty?: number) => {
    if (penalty !== undefined) {
      const s = `s_${slackCount++}`
      objective.push([penalty, s])
      terms = [...terms, [op === '>=' ? 1 : -1, s]]
      if (op === '=') {
        const s2 = `s_${slackCount++}`
        objective.push([penalty, s2])
        terms.push([1, s2])
      }
    }
    rows.push(` c${rows.length}: ${expr(terms)} ${op} ${rhs}`)
  }
  const soft = relaxed ? hard : undefined

  const groups = [...project.grades, ...project.depts]
  const sameTime = project.sameTime ?? 1
  const crowded = sameTimeGroups(tasks).filter((group) => group.length > sameTime)
  // 변수 이름에 음수가 생기지 않게 첫 업무일을 0으로 둔다
  const firstDay = Math.min(...tasks.map((task) => dayNumber(task.date)))
  const days = new Map<number, number[]>()
  tasks.forEach((task, t) => {
    const day = dayNumber(task.date) - firstDay
    days.set(day, [...(days.get(day) ?? []), t])
  })

  tasks.forEach((task, t) => {
    people.forEach((_, p) => binaries.push(x(t, p)))
    const count = (groupId: string) => people.flatMap((person, p): Term[] => (inGroup(person, groupId) ? [[1, x(t, p)]] : []))
    // 해당하는 사람이 없으면 LP 식이 비지 않게 0항을 둔다
    const terms = (list: Term[]): Term[] => (list.length ? list : [[0, x(t, 0)]])
    const everyone = people.map((_, p): Term => [1, x(t, p)])
    const range = sizeRange(task, project)
    // 답이 없어 인원 조건을 풀어 줄 때는 실제 인원으로 나눈 몫을 쓴다
    if (range.min === range.max && !relaxed) {
      add(everyone, '=', range.min, soft)
      everyone.forEach(([, v], p) => shares[p].push([task.difficulty / range.min, v]))
    } else {
      add(everyone, '>=', range.min, soft)
      add(everyone, '<=', range.max, soft)
      // 참여자는 모두 같은 몫 s를 맡고 몫의 합이 난이도다. 인원수는 이 식에서 정해진다
      const top = relaxed ? task.difficulty : Math.min(project.maxShare ?? task.difficulty, task.difficulty)
      const bottom = relaxed ? 0 : Math.min(project.minShare ?? 0, task.difficulty)
      const share = `s_t${t}`
      people.forEach((_, p) => {
        const w = `w_${t}_${p}`
        shares[p].push([1, w])
        add([[1, w], [-top, x(t, p)]], '<=', 0)
        if (bottom > 0) add([[1, w], [-bottom, x(t, p)]], '>=', 0)
        add([[1, w], [-1, share]], '<=', 0)
        add([[1, share], [-1, w], [top, x(t, p)]], '<=', top)
        // 고르기가 같다면 적은 인원을 고른다
        objective.push([scale * 0.001, x(t, p)])
      })
      add(people.map((_, p): Term => [1, `w_${t}_${p}`]), '=', task.difficulty, relaxed ? 1000 : undefined)
    }
    for (const g of groups) {
      const { min, max } = project.limits[g.id] ?? {}
      const members = count(g.id)
      if (min && (members.length || !relaxed)) add(terms(members), '>=', min, soft)
      if (max !== undefined && members.length) add(members, '<=', max, soft)
    }
    for (const { a, b } of project.more) {
      if (!groups.some((g) => g.id === a) || !groups.some((g) => g.id === b)) continue
      add(terms([...count(a), ...count(b).map(([, v]): Term => [-1, v])]), '>=', 1, soft)
    }
    people.forEach((person, p) => {
      if (onLeave(project, person.id, task.date)) add([[1, x(t, p)]], '<=', 0)
    })
  })

  people.forEach((person, p) => {
    const load = shares[p]
    add([...load, [-1, 'lmax']], '<=', 0)
    add([...load, [-1, 'lmin']], '>=', 0)
    if (cap !== undefined) add(load, '<=', cap, relaxed ? 100 : undefined)
    for (const group of crowded) add(group.map((task): Term => [1, x(tasks.indexOf(task), p)]), '<=', sameTime, soft)

    rules.forEach((rule, r) => {
      if (rule.type !== 'consecutive' || (rule.personIds !== '*' && !rule.personIds.includes(person.id))) return
      const penalty = rule.strength === 'prefer' ? scale * 10 : soft
      const used = new Set<number>()
      for (const start of days.keys()) {
        const window = Array.from({ length: rule.maxDays + 1 }, (_, k) => start + k)
        if (!window.every((d) => days.has(d))) continue
        for (const d of window) {
          const y = `d_${r}_${p}_${d}`
          if (used.has(d)) continue
          used.add(d)
          binaries.push(y)
          for (const t of days.get(d)!) add([[1, x(t, p)], [-1, y]], '<=', 0)
        }
        add(window.map((d): Term => [1, `d_${r}_${p}_${d}`]), '<=', rule.maxDays, penalty)
      }
    })
  })

  const index = (taskId: string, personId: string): string | undefined => {
    const t = tasks.findIndex((task) => task.id === taskId)
    const p = people.findIndex((person) => person.id === personId)
    return t < 0 || p < 0 ? undefined : x(t, p)
  }
  for (const rule of rules) {
    if (rule.type === 'consecutive') continue
    for (const task of tasks) {
      const picked = rule.personIds.flatMap((id) => index(task.id, id) ?? [])
      if (rule.type === 'apart') {
        if (picked.length > 1) add(picked.map((v): Term => [1, v]), '<=', 1, soft)
      } else if (rule.type === 'together') {
        for (const v of picked.slice(1)) add([[1, picked[0]], [-1, v]], '=', 0, soft)
      } else if (rule.taskIds.includes(task.id)) {
        for (const v of picked) {
          if (rule.type === 'include') add([[1, v]], '>=', 1, soft)
          else add([[1, v]], '<=', 0)
        }
      }
    }
  }
  for (const [taskId, ids] of Object.entries(options.locked ?? {})) {
    for (const id of ids) {
      const v = index(taskId, id)
      if (v) add([[1, v]], '>=', 1, soft)
    }
  }
  for (const [taskId, ids] of Object.entries(options.previous ?? {})) {
    for (const id of ids) {
      const v = index(taskId, id)
      // 기존 배정을 유지할수록 유리하게 한다
      if (v) objective.push([-scale * 2, v])
    }
  }

  return ['Minimize', ` obj: ${expr(objective)}`, 'Subject To', ...rows, 'Bounds', ' lmax >= 0', ' lmin >= 0', 'Binary', ...binaries.map((b) => ` ${b}`), 'End'].join('\n')
}

function run(highs: Highs, project: Project, options: SolveOptions, relaxed: boolean): SolveResult | null {
  const solution = highs.solve(buildModel(project, options, relaxed), {
    time_limit: options.timeLimit ?? 5,
    mip_abs_gap: scaleOf(project) * 0.05,
    output_flag: false,
  })
  const timedOut = solution.Status === 'Time limit reached'
  if (solution.Status !== 'Optimal' && !timedOut) return null
  const assignment: Assignment = Object.fromEntries(project.tasks.map((t) => [t.id, [] as string[]]))
  project.tasks.forEach((task, t) => project.people.forEach((person, p) => {
    const column = solution.Columns[x(t, p)]
    if (column && 'Primal' in column && column.Primal > 0.5) assignment[task.id].push(person.id)
  }))
  const violations = validate(project, assignment, options.locked)
  const empty = Object.values(assignment).every((ids) => ids.length === 0)
  const feasible = !violations.some((v) => v.severity === 'must')
  // 시간 안에 쓸 만한 해를 못 찾은 것은 조건 충돌과 구분한다
  if (timedOut && !feasible && (empty || !relaxed)) throw new Error('timeout')
  return { feasible, timedOut, assignment, violations }
}

export function solve(highs: Highs, project: Project, options: SolveOptions = {}): SolveResult {
  if (!project.people.length || !project.tasks.length) throw new Error('empty-project')
  // 짧게 풀어 보고, 해를 못 찾았으면 더 오래 계산한다
  const limits = options.timeLimit === undefined ? [5, 45] : [options.timeLimit]
  let strict: SolveResult | null = null
  let unsure = false
  for (const timeLimit of limits) {
    try {
      strict = run(highs, project, { ...options, timeLimit }, false)
      unsure = false
      break
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'timeout') throw error
      unsure = true
    }
  }
  if (strict?.feasible) return strict
  const relaxed = run(highs, project, options, true)
  if (!relaxed) throw new Error('no-solution')
  // timedOut은 해가 있는지 확인하지 못했을 때만 켠다. 가장 가까운 배정을 찾는 계산의 시간 초과는 상관없다
  return { ...relaxed, timedOut: unsure && !relaxed.feasible }
}
