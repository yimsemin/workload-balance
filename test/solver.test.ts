import highsLoader, { type Highs } from 'highs'
import { beforeAll, describe, expect, it } from 'vitest'
import { loads, sizeRange, validate } from '../src/model'
import { emptyProject, sampleProject } from '../src/sample'
import { solve } from '../src/solver'
import type { Project } from '../src/types'
import { small } from './fixtures'

let highs: Highs
beforeAll(async () => {
  highs = await highsLoader()
})

const solved = (project = small(), options = {}) => {
  const result = solve(highs, project, options)
  expect(result.violations.filter((v) => v.severity === 'must')).toEqual([])
  expect(result.feasible).toBe(true)
  return result.assignment
}

describe('자동 배정', () => {
  it('예제 데이터는 모든 조건을 지킨다', () => {
    const project = sampleProject()
    const assignment = solved(project)
    for (const t of project.tasks) {
      const { min, max } = sizeRange(t, project)
      expect(assignment[t.id].length).toBeGreaterThanOrEqual(min)
      expect(assignment[t.id].length).toBeLessThanOrEqual(max)
    }
  }, 60_000)

  it('부담을 고르게 나눈다', () => {
    const project = small()
    expect(Object.values(loads(project, solved(project)))).toEqual(Array(6).fill(3000))
  })

  it('겹치는 시간의 두 업무에 한 사람을 넣지 않는다', () => {
    const project = small()
    project.tasks[1].slot = 'day'
    const a = solved(project)
    expect(a.t1.filter((id) => a.t2.includes(id))).toEqual([])
  })

  it('포함·제외·고정을 지킨다', () => {
    const project = small([
      { id: '1', type: 'include', personIds: ['a', 'c'], taskIds: ['t1'] },
      { id: '2', type: 'exclude', personIds: ['d'], taskIds: ['t1', 't2'] },
    ])
    const a = solved(project, { locked: { t2: ['b'] } })
    expect(a.t1).toEqual(expect.arrayContaining(['a', 'c']))
    expect([...a.t1, ...a.t2]).not.toContain('d')
    expect(a.t2).toContain('b')
  })

  it('휴가인 날에는 배정하지 않는다', () => {
    const project = small()
    project.leaves = [{ id: '1', personId: 'a', from: '2027-01-04', to: '2027-01-04' }]
    const a = solved(project)
    expect([...a.t1, ...a.t2]).not.toContain('a')
  })

  it('함께·따로 배정을 지킨다', () => {
    const a = solved(small([{ id: '1', type: 'together', personIds: ['a', 'c'] }, { id: '2', type: 'apart', personIds: ['d', 'e'] }]))
    for (const ids of Object.values(a)) {
      expect(ids.includes('a')).toBe(ids.includes('c'))
      expect(ids.includes('d') && ids.includes('e')).toBe(false)
    }
  })

  it('부서별 인원 조건을 지킨다', () => {
    const project = small()
    project.limits.x = { min: 2 }
    project.limits.y = { max: 1 }
    const a = solved(project)
    for (const ids of Object.values(a)) expect(ids.filter((id) => ['b', 'd', 'f'].includes(id)).length).toBeLessThanOrEqual(1)
  })

  it('부서 최대 인원이 0이면 그 부서를 넣지 않는다', () => {
    const project = small()
    project.limits.y = { max: 0 }
    const a = solved(project)
    expect([...a.t1, ...a.t2].filter((id) => ['b', 'd', 'f'].includes(id))).toEqual([])
  })

  it('부서 최소 인원을 채울 수 없으면 알려준다', () => {
    const project = small()
    project.limits.x = { min: 4 }
    expect(solve(highs, project).violations.some((v) => v.message.includes('기획팀'))).toBe(true)
  })

  it('연속 참여 금지를 지킨다', () => {
    const project = small([{ id: '1', type: 'consecutive', personIds: '*', maxDays: 1, strength: 'must' }])
    project.tasks[0].date = '1969-12-31'
    project.tasks[1].date = '1970-01-01'
    const a = solved(project)
    expect(a.t1.filter((id) => a.t2.includes(id))).toEqual([])
  })

  it('적게 바꾸기는 문제가 없는 배정을 유지한다', () => {
    const previous = { t1: ['a', 'c', 'd'], t2: ['b', 'e', 'f'] }
    expect(validate(small(), previous)).toEqual([])
    const a = solved(small(), { previous })
    expect([a.t1.sort(), a.t2.sort()]).toEqual([previous.t1, previous.t2])
  })
})

describe('답이 없거나 입력이 어긋난 경우', () => {
  it('부딪치는 조건을 알려준다', () => {
    const project = small()
    project.cap = 2000
    const result = solve(highs, project)
    expect(result.feasible).toBe(false)
    expect(result.violations.some((v) => v.message.includes('상한'))).toBe(true)
  })

  it('해당 직급이 없어도 알려준다', () => {
    const project = small()
    project.people = project.people.filter((p) => p.gradeId === 'senior')
    expect(solve(highs, project).violations.some((v) => v.message.includes('책임급'))).toBe(true)
  })

  it('지키지 못한 고정 배정을 알려준다', () => {
    const project = small([{ id: '1', type: 'exclude', personIds: ['a'], taskIds: ['t1'] }])
    const result = solve(highs, project, { locked: { t1: ['a'] } })
    expect(result.violations.some((v) => v.message.includes('고정'))).toBe(true)
  })

  it('휴가와 꼭 포함이 부딪치면 시간 초과가 아니라 그 원인을 알린다', () => {
    const project = small([{ id: '1', type: 'include', personIds: ['a'], taskIds: ['t1'] }])
    project.leaves = [{ id: '1', personId: 'a', from: '2027-01-04', to: '2027-01-04' }]
    const result = solve(highs, project)
    expect(result.feasible).toBe(false)
    expect(result.timedOut).toBe(false)
    expect(result.violations.some((v) => v.severity === 'must' && v.message.includes('휴가'))).toBe(true)
  })

  it('시간 초과를 조건 충돌로 알리지 않는다', () => {
    expect(() => solve(highs, small(), { timeLimit: 0 })).toThrow('timeout')
  })

  it('해를 늦게 찾아 조건을 모두 지키면 배정 성공으로 알린다', () => {
    let calls = 0
    // 처음 두 번(짧게·길게)은 시간 초과, 그다음 조건을 풀어 준 계산만 실제로 돌린다
    const slow = {
      solve: (...args: Parameters<Highs['solve']>) => (calls++ < 2 ? { Status: 'Time limit reached', Columns: {} } : highs.solve(...args)),
    } as unknown as Highs
    const result = solve(slow, small())
    expect(result.violations.filter((v) => v.severity === 'must')).toEqual([])
    expect([result.feasible, result.timedOut]).toEqual([true, false])
  })

  it('배정에서 빠진 고정은 위반으로 보인다', () => {
    expect(validate(small(), { t1: ['b', 'c', 'd'], t2: [] }, { t1: ['a'] }).some((v) => v.message.includes('고정'))).toBe(true)
  })

  it('명단에 없는 사람은 인원으로 세지 않는다', () => {
    expect(validate(small(), { t1: ['ghost'], t2: [] }).map((v) => v.message)).toContain('업무1: 배정된 사람이 없습니다.')
  })
})

const project = (people: number, difficulties: number[], minShare?: number, maxShare?: number): Project => ({
  schema: 1,
  grades: [{ id: 'g', name: '직원', color: '#000' }],
  depts: [],
  people: Array.from({ length: people }, (_, i) => ({ id: `p${i}`, name: `P${i}`, gradeId: 'g', deptId: '' })),
  tasks: difficulties.map((difficulty, i) => ({ id: `t${i}`, name: `업무${i}`, difficulty, date: `2027-01-0${i + 1}`, slot: 'am' })),
  leaves: [],
  rules: [],
  limits: {},
  more: [],
  minShare,
  maxShare,
})

it('모두 지운 뒤 한 사람과 업무를 입력하면 예제 조건 없이 배정한다', () => {
  const cleared = emptyProject()
  expect(cleared).toEqual({
    schema: 1, grades: expect.any(Array), depts: [], people: [], tasks: [], leaves: [], rules: [], limits: {}, more: [],
  })

  const person = { id: 'p0', name: '가상 직원', gradeId: cleared.grades[0].id, deptId: '' }
  const task = { id: 't0', name: '가상 업무', difficulty: 50000, date: '2027-01-01', slot: 'day' as const }
  const result = solve(highs, { ...cleared, people: [person], tasks: [task] })
  expect(result.feasible).toBe(true)
  expect(result.assignment).toEqual({ t0: ['p0'] })
})

describe('1인당 난이도 범위', () => {
  it('난이도 100, 최소 10, 최대 30이면 4~10명', () => {
    const p = project(12, [100], 10, 30)
    expect(sizeRange(p.tasks[0], p)).toEqual({ min: 4, max: 10 })
  })

  it('범위 안에서 부담이 고르게 되는 인원을 정한다', () => {
    const p = project(12, [100, 40], 10, 30)
    const { assignment, feasible } = solve(highs, p)
    expect(feasible).toBe(true)
    // 100은 8명(12.5), 40은 4명(10)이면 12명이 모두 비슷하게 맡는다
    const values = Object.values(loads(p, assignment))
    expect(Math.min(...values)).toBeGreaterThan(0)
    expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(3)
  })

  it('최대만 있으면 필요한 만큼 늘리고, 꼭 포함 조건이 겹쳐도 인원을 늘려 푼다', () => {
    const p = project(2, [100, 100], undefined, 100)
    p.rules = [{ id: 'r', type: 'include', personIds: ['p0'], taskIds: ['t0', 't1'] }]
    p.cap = 100
    const { assignment, feasible } = solve(highs, p)
    expect(feasible).toBe(true)
    expect([assignment.t0.length, assignment.t1.length]).toEqual([2, 2])
  })

  it('인원이 모자라면 몇 명이 필요한지 알려준다', () => {
    const result = solve(highs, project(3, [100], 10, 25))
    expect(result.feasible).toBe(false)
    expect(result.violations.some((v) => v.message.includes('4명 이상'))).toBe(true)
  })

  it('지정한 인원이 범위를 벗어나면 알려준다', () => {
    const p = project(12, [100], 10, 30)
    p.tasks[0].headcount = 2
    expect(validate(p, { t0: ['p0', 'p1'] }).some((v) => v.message.includes('최대'))).toBe(true)
  })

})

describe('같은 시간에 맡는 업무 수', () => {
  const overlapping = (sameTime?: number): Project => {
    const p = project(1, [10, 10, 10])
    p.tasks[1].date = p.tasks[2].date = p.tasks[0].date
    p.tasks[2].slot = 'pm'
    p.tasks[0].slot = 'day'
    p.tasks[1].slot = 'am'
    p.sameTime = sameTime
    return p
  }

  it('기본은 겹치는 업무 하나만 맡는다', () => {
    const all = { t0: ['p0'], t1: ['p0'], t2: ['p0'] }
    expect(validate(overlapping(), all)).toHaveLength(2)
    expect(solve(highs, overlapping()).feasible).toBe(false)
  })

  it('2개로 올리면 오전·오후가 다른 업무까지 맡는다', () => {
    const result = solve(highs, overlapping(2))
    expect(result.feasible).toBe(true)
    expect(Object.values(result.assignment).flat()).toHaveLength(3)
  })
})
