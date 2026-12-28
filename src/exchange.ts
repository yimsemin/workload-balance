// 텍스트 편집·붙여넣기와 결과 내보내기
import { COLORS, groupName, labelsOf, nextColor, sortPeople } from './groups'
import { SLOT_LABEL, type Assignment, type Group, type Leave, type Person, type Project, type Slot, type Task } from './types'

const lines = (text: string) => text.split(/\r?\n/).filter((line) => line.trim())

function cells(line: string, task = false): string[] {
  const separator = line.includes('\t') ? '\t' : line.includes('|') ? '|' : ','
  // 쉼표로 나눈 업무 줄에서는 두 번째 칸의 천 단위 쉼표만 합친다
  const text = task && separator === ','
    ? line.replace(/^([^,]*,\s*)(\d+(?:,\d{3})+)(?=\s*,)/, (_, before: string, difficulty: string) => before + difficulty.replaceAll(',', ''))
    : line
  return text.split(separator).map((c) => c.trim())
}

/** 값에 구분 글자가 들어 있으면 다른 글자로 나눈다 */
const join = (values: (string | number)[]) => {
  const has = (mark: string) => values.some((v) => String(v).includes(mark))
  return values.join(has('|') ? '\t' : has(',') ? ' | ' : ', ')
}

export type Fixed = { gradeId: string } | { deptId: string } | Record<string, never>

/** 고정된 묶음(직급 또는 부서) 안에서는 그 항목을 뺀 형식을 쓴다 */
export function peopleText(project: Project, people: Person[], fixed: Fixed): string {
  return people
    .map((p) => {
      const row = [p.name]
      if (!('gradeId' in fixed)) row.push(groupName(project, p.gradeId))
      if (!('deptId' in fixed) && (p.deptId || !('gradeId' in fixed))) row.push(p.deptId ? groupName(project, p.deptId) : '')
      return join(row).replace(/[,| ]+$/, '')
    })
    .join('\n')
}

/** 범위(scope) 안의 명단을 텍스트 내용으로 바꾼다. 같은 이름은 같은 사람으로 본다 */
export function applyPeople(project: Project, scope: Person[], fixed: Fixed, text: string, newId: () => string) {
  const grades = [...project.grades]
  const depts = [...project.depts]
  const errors: string[] = []
  const outside = new Set(project.people.filter((p) => !scope.includes(p)).map((p) => p.name))
  const seen = new Set<string>()
  const find = (list: Group[], name: string) => {
    let group = list.find((g) => g.name === name)
    if (!group) {
      group = { id: newId(), name, color: list.length ? nextColor(list) : COLORS[0] }
      list.push(group)
    }
    return group.id
  }
  // 글에서는 이름으로 직급·부서를 찾으므로, 이름이 비었거나 겹치면 소속이 바뀐다
  for (const [list, column, kind] of [[grades, 'gradeId', labelsOf(project).grade], [depts, 'deptId', labelsOf(project).dept]] as const) {
    const names = list.map((g) => g.name.trim())
    if (!(column in fixed) && (names.includes('') || new Set(names).size !== names.length)) {
      errors.push(`${kind} 이름이 비었거나 겹칩니다. 이름을 서로 다르게 바꾼 뒤 적용하세요.`)
    }
  }
  const next: Person[] = []
  for (const line of lines(text)) {
    const row = cells(line)
    const name = row.shift()!
    const gradeName = 'gradeId' in fixed ? '' : (row.shift() ?? '')
    const deptName = 'deptId' in fixed ? '' : (row.shift() ?? '')
    if (!name) errors.push(`이름이 없습니다: ${line}`)
    else if (seen.has(name) || outside.has(name)) errors.push(`같은 이름이 있습니다: ${name}`)
    else if (!('gradeId' in fixed) && !gradeName) errors.push(`${labelsOf(project).grade} 칸이 비어 있습니다: ${line}`)
    else {
      seen.add(name)
      const gradeId = 'gradeId' in fixed ? (fixed.gradeId as string) : find(grades, gradeName)
      const deptId = 'deptId' in fixed ? (fixed.deptId as string) : deptName ? find(depts, deptName) : ''
      const old = scope.find((p) => p.name === name)
      next.push({ id: old?.id ?? newId(), name, gradeId, deptId })
    }
  }
  const kept = new Set(next.map((p) => p.id))
  return {
    project: { ...project, grades, depts, people: [...project.people.filter((p) => !scope.includes(p)), ...next] },
    removed: scope.filter((p) => !kept.has(p.id)).length,
    added: next.filter((p) => !scope.some((o) => o.id === p.id)).length,
    errors,
  }
}

export const taskText = (tasks: Task[]) =>
  tasks.map((t) => join([t.name, t.difficulty, t.date, SLOT_LABEL[t.slot], ...(t.headcount ? [t.headcount] : [])])).join('\n')

function parseDate(text: string): string | null {
  const match = /^(\d{4})[-./]\s?(\d{1,2})[-./]\s?(\d{1,2})\.?$/.exec(text)
  if (!match) return null
  const iso = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`
  const time = Date.parse(`${iso}T00:00:00Z`)
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== iso ? null : iso
}

/** 업무, 난이도, 날짜, 시간(선택), 인원(선택) */
export function parseTasks(text: string, existing: Task[], newId: () => string): { tasks: Task[]; errors: string[] } {
  const tasks: Task[] = []
  const errors: string[] = []
  const unused = [...existing]
  // 이름·날짜·시간이 모두 같은 줄이 먼저 기존 업무를 이어받는다
  const rows: { task: Omit<Task, 'id'>; id?: string }[] = []
  for (const line of lines(text)) {
    const [name, difficultyText = '', dateText = '', slotText = '', headText = ''] = cells(line, true)
    const difficulty = Number(difficultyText.replaceAll(',', ''))
    const date = parseDate(dateText)
    const slot = slotText === '' ? 'day' : (Object.keys(SLOT_LABEL) as Slot[]).find((s) => SLOT_LABEL[s] === slotText)
    const headcount = headText === '' ? undefined : Number(headText)
    if (!name) errors.push(`업무 이름이 없습니다: ${line}`)
    else if (difficultyText === '' || !Number.isInteger(difficulty) || difficulty < 0) errors.push(`난이도를 읽을 수 없습니다: ${line}`)
    else if (!date) errors.push(`날짜는 2027-01-04처럼 씁니다: ${line}`)
    else if (!slot) errors.push(`시간은 오전, 오후, 종일 중 하나입니다: ${line}`)
    else if (headcount !== undefined && !(Number.isInteger(headcount) && headcount >= 1)) errors.push(`인원은 1 이상의 숫자입니다: ${line}`)
    else {
      const at = unused.findIndex((t) => t.name === name && t.date === date && t.slot === slot)
      rows.push({ task: { name, difficulty, date, slot, ...(headcount ? { headcount } : {}) }, id: at < 0 ? undefined : unused.splice(at, 1)[0].id })
    }
  }
  for (const row of rows) {
    const at = row.id ? -1 : unused.findIndex((t) => t.name === row.task.name)
    tasks.push({ id: row.id ?? (at < 0 ? newId() : unused.splice(at, 1)[0].id), ...row.task })
  }
  return { tasks, errors }
}

export function leaveText(project: Project, leaves: Leave[]): string {
  const name = (id: string) => project.people.find((p) => p.id === id)?.name ?? ''
  return leaves.map((l) => join([name(l.personId), l.from, ...(l.to === l.from ? [] : [l.to])])).join('\n')
}

/** 이름, 시작일, 끝일(생략하면 하루) */
export function parseLeaves(text: string, people: Person[], newId: () => string): { leaves: Leave[]; errors: string[] } {
  const leaves: Leave[] = []
  const errors: string[] = []
  for (const line of lines(text)) {
    const [name, fromText = '', toText = ''] = cells(line)
    const person = people.find((p) => p.name === name)
    const from = parseDate(fromText)
    const to = toText === '' ? from : parseDate(toText)
    if (!name) errors.push(`이름이 없습니다: ${line}`)
    else if (!person) errors.push(`명단에 없는 이름입니다: ${line}`)
    else if (!from || !to) errors.push(`날짜는 2027-01-04처럼 씁니다: ${line}`)
    else if (to < from) errors.push(`끝일이 시작일보다 앞섭니다: ${line}`)
    else leaves.push({ id: newId(), personId: person.id, from, to })
  }
  return { leaves, errors }
}

export function resultRows(project: Project, assignment: Assignment): string[][] {
  const byId = new Map(project.people.map((p) => [p.id, p]))
  return [
    ['날짜', '시간', '업무', labelsOf(project).grade, labelsOf(project).dept, '이름', '부담'],
    ...[...project.tasks].sort((a, b) => a.date.localeCompare(b.date)).flatMap((t) => {
      const members = (assignment[t.id] ?? []).flatMap((id) => byId.get(id) ?? [])
      // 빈 업무가 표에서 사라지지 않게 남긴다
      if (!members.length) return [[t.date, SLOT_LABEL[t.slot], t.name, '', '', '미배정', '']]
      return sortPeople(project, 'grade', members)
        .map((p) => [t.date, SLOT_LABEL[t.slot], t.name, groupName(project, p.gradeId), p.deptId ? groupName(project, p.deptId) : '', p.name, String(Math.round(t.difficulty / members.length))])
    }),
  ]
}

/** 표 계산 프로그램이 수식으로 실행하지 않게 한다 */
const safe = (cell: string) => (/^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell)

export const toTsv = (rows: string[][]) => rows.map((r) => r.map((c) => safe(c).replace(/[\t\r\n]/g, ' ')).join('\t')).join('\n')
/** 엑셀이 한글을 읽도록 BOM을 붙인다 */
export const toCsv = (rows: string[][]) => `\uFEFF${rows.map((r) => r.map((c) => `"${safe(c).replaceAll('"', '""')}"`).join(',')).join('\r\n')}`

export function download(name: string, content: string, type: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

/** 표의 (row, col) 칸부터 엑셀에서 복사한 여러 칸을 채운다. 열 순서는 업무, 난이도, 날짜, 시간, 인원 */
export function pasteTasks(tasks: Task[], row: number, col: number, text: string, date: string, newId: () => string): { tasks: Task[]; errors: string[] } {
  const next = [...tasks]
  const errors: string[] = []
  text.replace(/\r/g, '').replace(/\n+$/, '').split('\n').forEach((line, i) => {
    const at = row + i
    const old = next[at]
    const values = old
      ? [old.name, String(old.difficulty), old.date, SLOT_LABEL[old.slot], old.headcount ? String(old.headcount) : '']
      : ['', '10000', next.at(-1)?.date ?? date, SLOT_LABEL.day, '']
    line.split('\t').forEach((cell, j) => {
      if (col + j < values.length) values[col + j] = cell.trim()
    })
    values[0] ||= `새 업무 ${at + 1}`
    const parsed = parseTasks(values.join('\t'), [], newId)
    errors.push(...parsed.errors)
    // 같은 줄의 업무는 조건이 가리키는 값을 이어받는다
    if (parsed.tasks[0]) next[at] = { ...parsed.tasks[0], id: old?.id ?? parsed.tasks[0].id }
  })
  return errors.length ? { tasks, errors } : { tasks: next, errors }
}
