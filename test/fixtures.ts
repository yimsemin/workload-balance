import type { Project, Rule } from '../src/types'

export const small = (rules: Rule[] = []): Project => ({
  grades: [{ id: 'lead', name: '책임급', color: '#000' }, { id: 'senior', name: '선임급', color: '#111' }],
  depts: [{ id: 'x', name: '기획팀', color: '#222' }, { id: 'y', name: '개발팀', color: '#333' }],
  people: ['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => ({ id, name: id.toUpperCase(), gradeId: i < 2 ? 'lead' : 'senior', deptId: i % 2 ? 'y' : 'x' })),
  tasks: [
    { id: 't1', name: '업무1', difficulty: 9000, date: '2027-01-04', slot: 'am' },
    { id: 't2', name: '업무2', difficulty: 9000, date: '2027-01-04', slot: 'pm' },
  ],
  leaves: [],
  rules,
  schema: 1,
  cap: 10000,
  minShare: 3000,
  limits: { lead: { min: 1 }, senior: { min: 1 } },
  more: [{ id: 'm', a: 'senior', b: 'lead' }],
})
