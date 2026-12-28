import { describe, expect, it, vi } from 'vitest'
import { sampleProject } from '../src/sample'
import { loadState, parseState, prune, saveState, type State } from '../src/storage'
import { small } from './fixtures'

describe('저장', () => {
  it('저장한 상태를 다시 읽는다', () => {
    const state = { project: sampleProject(), assignment: null, locked: {}, groupBy: 'both' }
    expect(parseState(JSON.stringify(state))).toEqual(state)
  })

  it.each([true, false])('결과의 재계산 필요 여부(%s)를 저장했다가 그대로 읽는다', (stale) => {
    const entries = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
    })
    const state: State = { project: sampleProject(), assignment: { t1: ['lead-1'] }, locked: {}, groupBy: 'grade', stale }
    try {
      saveState(state)
      expect(loadState()).toEqual(state)
      expect(parseState(JSON.stringify(state))).toEqual(state)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('바꾼 구분 이름을 저장했다가 그대로 읽는다', () => {
    const state = { project: { ...small(), labels: { grade: '숙련도', dept: '지점' } }, assignment: null, locked: {}, groupBy: 'grade' }
    expect(parseState(JSON.stringify(state))?.project.labels).toEqual(state.project.labels)
  })

  it('지운 사람이 들어 있던 조건을 정리한다', () => {
    const project = small([{ id: '1', type: 'apart', personIds: ['a', 'b'] }])
    project.people = project.people.filter((p) => p.id !== 'a')
    const next = prune({ project, assignment: { t1: ['a', 'b'] }, locked: {}, groupBy: 'grade' })
    expect(next.project.rules).toEqual([])
    expect(next.assignment?.t1).toEqual(['b'])
  })

  it('저장 형식 번호가 다르면 읽지 않는다', () => {
    const saved = (schema: number) => JSON.stringify({ project: { ...small(), schema }, assignment: null, locked: {}, groupBy: 'grade' })
    expect(parseState(saved(1))?.project.schema).toBe(1)
    expect(parseState(saved(2))).toBeNull()
  })
})
