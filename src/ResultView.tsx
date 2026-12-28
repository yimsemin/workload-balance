import { useCallback, useEffect, useRef, useState } from 'react'
import { download, resultRows, toCsv, toTsv } from './exchange'
import { groupName, primary, sortPeople } from './groups'
import { loads, onLeave, round, sizeRange, validate } from './model'
import type { State } from './storage'
import { SLOT_LABEL, type Assignment, type Person } from './types'
import { Empty } from './ui'

interface Props {
  state: State
  busy: boolean
  onChange: (patch: Partial<State>) => void
  onRecalculate: () => void
  onNotice: (message: string) => void
}

export function ResultView({ state, busy, onChange, onRecalculate, onNotice }: Props) {
  const { project, assignment, locked, groupBy } = state
  const [picked, setPicked] = useState<{ taskId: string; personId: string } | null>(null)
  const bar = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const open = picked !== null
  const closeEditor = useCallback(() => {
    setPicked(null)
    opener.current?.focus()
  }, [])
  // 수정 막대를 열면 그 안으로, 닫으면 누른 이름으로 초점을 옮긴다
  useEffect(() => {
    if (!open) return
    bar.current?.querySelector('select')?.focus()
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEditor()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open, closeEditor])
  if (!assignment) return <section className="panel"><Empty>{busy ? '배정표를 만들고 있습니다.' : <>아직 배정 결과가 없습니다. <strong>자동 배정</strong>을 누르세요.</>}</Empty></section>

  const violations = validate(project, assignment, locked)
  const broken = violations.filter((v) => v.severity === 'must').length
  const staleMessage = '입력이 바뀐 뒤 다시 계산하지 않았습니다.'
  const confirmExport = (action: string) => {
    const warnings = [state.stale ? staleMessage : '', broken ? `지키지 못한 조건이 ${broken}건 있습니다.` : ''].filter(Boolean)
    return !warnings.length || window.confirm(`${warnings.join('\n')}\n그래도 ${action}까요?`)
  }
  const pins = Object.values(locked).reduce((sum, ids) => sum + ids.length, 0)
  const load = loads(project, assignment)
  const main = primary(project, groupBy)
  const columns = main.groups.filter((g) => project.people.some((p) => main.of(p) === g.id))
  const byId = new Map(project.people.map((p) => [p.id, p]))
  const tasks = [...project.tasks].sort((a, b) => a.date.localeCompare(b.date))
  const everyone = sortPeople(project, groupBy, project.people)
  // 직급별로 볼 때는 부서색, 그 밖에는 묶음 색을 쓴다. 부서 이름을 함께 적어 색에만 기대지 않는다
  const tint = (p: Person) => (groupBy !== 'dept' && project.depts.find((g) => g.id === p.deptId)?.color) || main.groups.find((g) => g.id === main.of(p))?.color
  const dept = (p: Person) => groupBy !== 'dept' && p.deptId && <small>{groupName(project, p.deptId)}</small>
  const values = project.people.map((p) => load[p.id])
  const full = project.cap ?? Math.max(1, ...values)

  const task = tasks.find((t) => t.id === picked?.taskId)
  const person = picked && assignment[picked.taskId]?.includes(picked.personId) ? byId.get(picked.personId) : undefined
  const taskPins = (task && locked[task.id]) || []

  const setMembers = (taskId: string, members: string[], pins = locked[taskId] ?? []) =>
    onChange({ assignment: { ...assignment, [taskId]: members }, locked: { ...locked, [taskId]: pins.filter((id) => members.includes(id)) } })

  const exchange = (a: string, b: string) => {
    const swap = (all: Assignment): Assignment =>
      Object.fromEntries(Object.entries(all).map(([t, ids]) => [t, ids.map((id) => (id === a ? b : id === b ? a : id))]))
    onChange({ assignment: swap(assignment), locked: swap(locked) })
    setPicked(null)
  }

  const options = (exclude: string[], date: string) => everyone.filter((p) => !exclude.includes(p.id)).map((p) => (
    <option key={p.id} value={p.id}>{p.name} ({groupName(project, main.of(p))}, {round(load[p.id])}){onLeave(project, p.id, date) && ' · 휴가'}</option>
  ))

  return (
    <section>
      <dl className="stats">
        <div>
          <dt>조건 위반</dt>
          <dd className={broken ? 'must' : 'ok'}>{broken ? `${broken}건` : '없음'}</dd>
          {violations.length > broken && <dd className="note prefer">권장 조건 {violations.length - broken}건 어긋남</dd>}
        </div>
        <div><dt>업무</dt><dd>{project.tasks.length}</dd></div>
        <div><dt>인원</dt><dd>{project.people.length}</dd></div>
        <div><dt>1인 부담</dt><dd>{values.length ? `${round(Math.min(...values))} ~ ${round(Math.max(...values))}` : '-'}</dd></div>
      </dl>

      {state.stale && <p className="prefer" role="status">{staleMessage}</p>}

      {violations.length > 0 && (
        <ul className="violations">
          {violations.slice(0, 6).map((v, i) => <li key={i} className={v.severity}>{v.severity === 'must' ? '위반' : '권장 위반'} · {v.message}</li>)}
          {violations.length > 6 && (
            <li>
              <details>
                <summary>{violations.length - 6}개 더 보기</summary>
                {violations.slice(6).map((v, i) => <p key={i} className={v.severity}>{v.message}</p>)}
              </details>
            </li>
          )}
        </ul>
      )}

      <div className="toolbar">
        <span className="hint">이름을 누르면 교체하거나 고정할 수 있습니다.</span>
        {/* 버튼은 함께 줄을 바꾼다 */}
        <div className="row end">
          <button onClick={() => confirmExport('복사할') && navigator.clipboard.writeText(toTsv(resultRows(project, assignment))).then(
            () => onNotice('배정표를 복사했습니다. 엑셀이나 메신저에 붙여 넣으세요.'),
            () => onNotice('복사하지 못했습니다. 엑셀용 파일 받기를 사용하세요.'))}>배정표 복사</button>
          <button onClick={() => {
            if (!confirmExport('내려받을')) return
            download('업무저울 배정표.csv', toCsv(resultRows(project, assignment)), 'text/csv')
            onNotice('엑셀용 배정표 내려받기를 시작했습니다.')
          }}>엑셀용 파일 받기</button>
          {pins > 0 && <button disabled={busy} onClick={() => onChange({ locked: {} })}>고정 {pins}개 모두 해제</button>}
          <button disabled={busy} onClick={onRecalculate} title="고정한 사람은 그대로 두고, 지금 배정에서 가능한 한 적게 바꿉니다">적게 바꿔 다시 계산</button>
        </div>
      </div>

      <div className="scroll">
        <table className="board">
          <thead>
            <tr>
              <th>업무</th>
              {columns.map((g) => <th key={g.id}>{g.name}</th>)}
              <th className="number">1인당</th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((t) => {
              const members = (assignment[t.id] ?? []).flatMap((id) => byId.get(id) ?? [])
              return (
                <tr key={t.id}>
                  <th scope="row">
                    {t.name}
                    <small>{t.date.slice(5)} {SLOT_LABEL[t.slot]} · {members.length}명</small>
                    {members.length < sizeRange(t, project).min && (
                      <select aria-label={`${t.name} 빈 자리 채우기`} value="" disabled={busy} onChange={(e) => setMembers(t.id, [...members.map((p) => p.id), e.target.value])}>
                        <option value="">빈 자리 채우기</option>
                        {options(members.map((p) => p.id), t.date)}
                      </select>
                    )}
                  </th>
                  {columns.map((g) => (
                    <td key={g.id}>
                      <ul className="chips">
                        {sortPeople(project, groupBy, members.filter((p) => main.of(p) === g.id)).map((p) => {
                          const pinned = locked[t.id]?.includes(p.id) ?? false
                          const active = picked?.taskId === t.id && picked.personId === p.id
                          return (
                            <li key={p.id}>
                              <button className={pinned ? 'chip pinned' : 'chip'} aria-pressed={active} disabled={busy}
                                onClick={(e) => { opener.current = e.currentTarget; setPicked(active ? null : { taskId: t.id, personId: p.id }) }}>
                                <span className="dot" style={{ background: tint(p) }} />{p.name}{dept(p)}{pinned && <small>고정</small>}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </td>
                  ))}
                  <td className="number">{members.length ? round(t.difficulty / members.length) : '-'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* 다시 계산하는 동안 고친 내용은 결과가 덮어쓰므로 막는다 */}
      {person && task && !busy && (
        <div ref={bar} className="actionbar" role="dialog" aria-label={`${person.name} 배정 수정`}>
          <strong>{person.name} · {task.name}</strong>
          <select aria-label="다른 사람으로 교체" value="" onChange={(e) => {
            const members = assignment[task.id]
            const replace = (ids: string[]) => ids.map((id) => (id === person.id ? e.target.value : id))
            setMembers(task.id, replace(members), replace(taskPins))
            setPicked({ taskId: task.id, personId: e.target.value })
          }}>
            <option value="">다른 사람으로 교체</option>
            {options(assignment[task.id], task.date)}
          </select>
          <button onClick={() => onChange({ locked: { ...locked, [task.id]: taskPins.includes(person.id) ? taskPins.filter((id) => id !== person.id) : [...taskPins, person.id] } })}>
            {taskPins.includes(person.id) ? '고정 해제' : '고정'}
          </button>
          <button onClick={() => { setMembers(task.id, assignment[task.id].filter((id) => id !== person.id)); setPicked(null) }}>빼기</button>
          <select aria-label="모든 업무 맞바꾸기" value="" onChange={(e) => exchange(person.id, e.target.value)}>
            <option value="">모든 업무를 맞바꾸기</option>
            {options([person.id], task.date)}
          </select>
          <button onClick={closeEditor}>닫기</button>
        </div>
      )}

      <h2>사람별 부담</h2>
      <div className="scroll">
        <table className="load">
          <thead><tr><th>이름</th><th className="number">부담</th><th>{project.cap ? '상한 대비' : '가장 많은 사람 대비'}</th><th>맡은 업무</th></tr></thead>
          {columns.map((g) => (
            <tbody key={g.id}>
              <tr><th colSpan={4} scope="rowgroup">{g.name}</th></tr>
              {everyone.filter((p) => main.of(p) === g.id).map((p) => (
                <tr key={p.id}>
                  <td>{p.name}{dept(p)}</td>
                  <td className={project.cap && load[p.id] > project.cap ? 'number must' : 'number'}>{round(load[p.id])}</td>
                  <td><span className="bar"><span style={{ width: `${Math.min(100, (load[p.id] / full) * 100)}%`, background: tint(p) }} /></span></td>
                  <td className="wrap">{tasks.filter((t) => assignment[t.id]?.includes(p.id)).map((t) => `${t.date.slice(5)} ${t.name}`).join(', ') || '없음'}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </section>
  )
}
