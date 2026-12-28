import { describe, expect, it } from 'vitest'
import { applyPeople, leaveText, parseLeaves, parseTasks, pasteTasks, peopleText, taskText, toCsv } from '../src/exchange'
import { sampleProject } from '../src/sample'
import { small } from './fixtures'

let n = 0
const id = () => `n${n++}`

describe('텍스트 편집', () => {
  it('내보낸 글을 그대로 적용하면 바뀌지 않는다', () => {
    const project = sampleProject()
    const whole = applyPeople(project, project.people, {}, peopleText(project, project.people, {}), id)
    expect(whole).toMatchObject({ removed: 0, added: 0, errors: [] })
    expect(whole.project.people).toEqual(project.people)
    expect(parseTasks(taskText(project.tasks), project.tasks, id).tasks).toEqual(project.tasks)
  })

  it('업무 이름에 구분 글자가 있어도 그대로 다시 읽는다', () => {
    const tasks = [{ ...small().tasks[0], name: '점검|보고, 회의' }]
    expect(parseTasks(taskText(tasks), tasks, id)).toEqual({ tasks, errors: [] })
  })

  it('한 직급만 고치면 다른 직급은 그대로 두고 새 부서를 만든다', () => {
    const project = small()
    const leads = project.people.filter((p) => p.gradeId === 'lead')
    const result = applyPeople(project, leads, { gradeId: 'lead' }, 'A, 영업팀\n새사람', id)
    expect(result).toMatchObject({ removed: 1, added: 1, errors: [] })
    expect(result.project.people).toHaveLength(6)
    expect(result.project.depts.map((d) => d.name)).toContain('영업팀')
  })

  it('같은 이름은 거절한다', () => {
    const project = small()
    expect(applyPeople(project, [], { gradeId: 'lead' }, 'A', id).errors).toHaveLength(1)
  })

  it('탭으로 시작하는 줄의 빈 이름 칸을 보고한다', () => {
    const project = small()
    const people = applyPeople(project, [], {}, '\t책임급\t운영팀', id)
    expect(people.added).toBe(0)
    expect(people.errors).toEqual([expect.stringContaining('이름이 없습니다')])

    const tasks = parseTasks('\t100\t2027-01-01\t종일', [], id)
    expect(tasks.tasks).toEqual([])
    expect(tasks.errors).toEqual([expect.stringContaining('업무 이름이 없습니다')])

    const leaves = parseLeaves('\t2027-01-01\t2027-01-02', project.people, id)
    expect(leaves.leaves).toEqual([])
    expect(leaves.errors).toEqual([expect.stringContaining('이름이 없습니다')])
  })

  it('숫자로 끝나는 업무 이름과 천 단위 쉼표가 있는 난이도를 구분한다', () => {
    const { tasks, errors } = parseTasks('가상 검토 01,100,2027-01-01,종일,1\n점검, 10,000, 2027-01-04', [], id)
    expect(errors).toEqual([])
    expect(tasks).toMatchObject([
      { name: '가상 검토 01', difficulty: 100, date: '2027-01-01', slot: 'day', headcount: 1 },
      { name: '점검', difficulty: 10000, date: '2027-01-04', slot: 'day' },
    ])
  })

  it('엑셀에서 복사한 업무와 쉼표가 있는 난이도를 읽는다', () => {
    const { tasks, errors } = parseTasks('점검\t10,000\t2027.1.4\t오전\t3\n행사, 1,000, 2027-01-05\n오류, 100, 2027-02-30', [], id)
    expect(tasks).toMatchObject([{ difficulty: 10000, slot: 'am', headcount: 3 }, { difficulty: 1000, slot: 'day' }])
    expect(errors).toHaveLength(1)
  })

  it('같은 이름의 업무를 위에 추가해도 기존 업무는 그대로다', () => {
    const old = [{ id: 'keep', name: '점검', difficulty: 100, date: '2027-01-04', slot: 'am' as const }]
    const { tasks } = parseTasks('점검, 100, 2027-01-05, 오전\n점검, 100, 2027-01-04, 오전', old, id)
    expect(tasks.map((t) => t.id === 'keep')).toEqual([false, true])
  })

  it('수식으로 시작하는 값은 실행되지 않게 내보낸다', () => {
    expect(toCsv([['=1+1']])).toContain(`"'=1+1"`)
  })

  it('직급이나 부서 이름이 겹치면 명단 글을 적용하지 않는다', () => {
    const project = small()
    project.depts[1].name = project.depts[0].name
    const result = applyPeople(project, project.people, {}, peopleText(project, project.people, {}), id)
    expect(result.errors).toContainEqual(expect.stringContaining('부서 이름이 비었거나 겹칩니다'))
  })
})

describe('휴가 텍스트', () => {
  it('내보낸 글을 다시 읽으면 같은 휴가다', () => {
    const project = sampleProject()
    const { leaves, errors } = parseLeaves(leaveText(project, project.leaves), project.people, id)
    expect(errors).toEqual([])
    expect(leaves.map(({ personId, from, to }) => ({ personId, from, to }))).toEqual(project.leaves.map(({ personId, from, to }) => ({ personId, from, to })))
  })

  it('끝일을 생략하면 하루이고 잘못된 줄은 알려준다', () => {
    const { leaves, errors } = parseLeaves('A\t2027.1.4\n없는사람, 2027-01-04\nB, 2027-01-05, 2027-01-04', small().people, id)
    expect(leaves).toMatchObject([{ personId: 'a', from: '2027-01-04', to: '2027-01-04' }])
    expect(errors).toHaveLength(2)
  })
})

describe("표에 붙여 넣기", () => {
  const tasks = small().tasks
  it("시작 칸부터 채우고 기존 업무는 이어받으며 넘치는 줄은 새로 만든다", () => {
    const result = pasteTasks(tasks, 1, 0, "회의\t12,000\n점검\t500\n", "2027-01-04", () => "new")
    expect(result.errors).toEqual([])
    expect(result.tasks.map((t) => [t.id, t.name, t.difficulty])).toEqual([["t1", "업무1", 9000], ["t2", "회의", 12000], ["new", "점검", 500]])
  })
  it("읽을 수 없는 값이 있으면 아무것도 바꾸지 않는다", () => {
    const result = pasteTasks(tasks, 0, 1, "많음", "2027-01-04", () => "new")
    expect(result.errors).toHaveLength(1)
    expect(result.tasks).toBe(tasks)
  })
  it("중간 열부터 붙이면 앞 열은 그대로다", () => {
    const result = pasteTasks(tasks, 0, 2, "2027-02-01\t오후\t3", "2027-01-04", () => "new")
    expect(result.tasks[0]).toEqual({ ...tasks[0], date: "2027-02-01", slot: "pm", headcount: 3 })
  })
  it("뒷줄에 오류가 있으면 앞줄도 반영하지 않는다", () => {
    const result = pasteTasks(tasks, 0, 2, "2027-02-01\n내일", "2027-01-04", () => "new")
    expect(result.errors).toHaveLength(1)
    expect(result.tasks).toEqual(small().tasks)
  })
})
