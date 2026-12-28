import { COLORS } from './groups'
import type { Person, Project, Slot, Task } from './types'

const LEADS = ['강민준', '김서연', '박도윤', '이지우', '정하은', '최시우', '한수아', '윤건우', '임채원', '조현우', '장예린', '오태윤']
const SENIORS = ['신지호', '서유진', '권준서', '황다은', '안승현', '송나윤', '류재원', '전소율', '홍지환', '문아린', '양도현', '손가은', '배주원', '백서아', '허우진', '남지민', '심규리', '노선우']
const DEPTS = ['기획팀', '개발팀', '운영팀']

const people: Person[] = [['lead', LEADS], ['senior', SENIORS]].flatMap(([gradeId, names]) =>
  (names as string[]).map((name, i) => ({ id: `${gradeId}-${i + 1}`, name, gradeId: gradeId as string, deptId: `d${(i % 3) + 1}` })),
)

const task = (id: string, name: string, difficulty: number, date: string, slot: Slot): Task => ({
  id, name, difficulty, date, slot,
})

const defaultGrades = () => [{ id: 'lead', name: '책임급', color: COLORS[0] }, { id: 'senior', name: '선임급', color: COLORS[1] }]

export const sampleProject = (): Project => ({
  grades: defaultGrades(),
  depts: DEPTS.map((name, i) => ({ id: `d${i + 1}`, name, color: COLORS[i + 2] })),
  people: structuredClone(people),
  tasks: [
    task('t1', '신규 시스템 전환', 100000, '2027-01-04', 'day'),
    task('t2', '연간 감사 대응', 50000, '2027-01-05', 'day'),
    task('t3', '고객 설명회', 24000, '2027-01-06', 'am'),
    task('t4', '월간 정기 점검', 15000, '2027-01-06', 'pm'),
    task('t5', '신입 교육 자료 제작', 12000, '2027-01-07', 'am'),
    task('t6', '장애 대응 훈련', 18000, '2027-01-07', 'day'),
  ],
  leaves: [{ id: 'l1', personId: 'senior-2', from: '2027-01-06', to: '2027-01-07' }],
  rules: [
    { id: 'r1', type: 'include', personIds: ['lead-1'], taskIds: ['t1'] },
    { id: 'r2', type: 'exclude', personIds: ['senior-1'], taskIds: ['t2'] },
    { id: 'r3', type: 'consecutive', personIds: '*', maxDays: 2, strength: 'prefer' },
  ],
  schema: 1,
  maxShare: 10000,
  minShare: 3000,
  limits: { lead: { min: 1 }, senior: { min: 1 } },
  more: [{ id: 'm1', a: 'senior', b: 'lead' }],
})

/** 모두 지운 상태. 예제의 조건은 남기지 않고 직급 이름만 둔다 */
export const emptyProject = (): Project => ({ schema: 1, grades: defaultGrades(), depts: [], people: [], tasks: [], leaves: [], rules: [], limits: {}, more: [] })
