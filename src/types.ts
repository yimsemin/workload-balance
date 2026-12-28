export type Slot = 'am' | 'pm' | 'day'
export const SLOT_LABEL: Record<Slot, string> = { am: '오전', pm: '오후', day: '종일' }

/** 직급 또는 부서 */
export interface Group {
  id: string
  name: string
  color: string
}

export interface Person {
  id: string
  name: string
  gradeId: string
  /** 부서가 없으면 빈 문자열 */
  deptId: string
}

export interface Task {
  id: string
  name: string
  difficulty: number
  /** YYYY-MM-DD */
  date: string
  slot: Slot
  /** 비우면 자동 */
  headcount?: number
}

export interface Leave {
  id: string
  personId: string
  from: string
  to: string
}

export type Rule =
  | { id: string; type: 'include'; personIds: string[]; taskIds: string[] }
  | { id: string; type: 'exclude'; personIds: string[]; taskIds: string[] }
  | { id: string; type: 'together'; personIds: string[] }
  | { id: string; type: 'apart'; personIds: string[] }
  | { id: string; type: 'consecutive'; personIds: string[] | '*'; maxDays: number; strength: 'must' | 'prefer' }

/** 업무 하나에 들어가는 그룹별 인원 */
export interface Limit {
  min?: number
  max?: number
}

export interface Project {
  grades: Group[]
  depts: Group[]
  people: Person[]
  tasks: Task[]
  leaves: Leave[]
  rules: Rule[]
  schema: 1
  /** 두 구분의 이름. 비우면 '직급'과 '부서' */
  labels?: { grade: string; dept: string }
  /** 한 업무에서 1인이 맡는 난이도의 범위. 업무 인원은 이 안에서 정해진다 */
  maxShare?: number
  minShare?: number
  /** 겹치는 시간에 한 사람이 맡을 수 있는 업무 수. 비우면 1 */
  sameTime?: number
  /** 1인이 전체 업무에서 맡는 부담의 상한(선택) */
  cap?: number
  limits: Record<string, Limit>
  /** a 그룹이 b 그룹보다 많아야 한다 */
  more: { id: string; a: string; b: string }[]
}

/** taskId -> personId 목록 */
export type Assignment = Record<string, string[]>

export interface Violation {
  severity: 'must' | 'prefer'
  message: string
}

export type GroupBy = 'grade' | 'dept' | 'both'
