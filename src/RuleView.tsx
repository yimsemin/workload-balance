import { useState } from 'react'
import { labelsOf } from './groups'
import type { Group, GroupBy, Limit, Project, Rule } from './types'
import { NumberInput, moveInSheet, PeoplePicker, newId, update } from './ui'

const KINDS = {
  include: '꼭 포함',
  exclude: '제외',
  together: '함께 배정',
  apart: '따로 배정',
  consecutive: '연속 참여 제한',
} as const

function names(ids: string[], list: { id: string; name: string }[]): string {
  const found = ids.flatMap((id) => list.find((x) => x.id === id)?.name ?? [])
  return found.length > 3 ? `${found.slice(0, 3).join(', ')} 외 ${found.length - 3}` : found.join(', ')
}

function describe(rule: Rule, project: Project): { who: string; detail: string } {
  const who = rule.personIds === '*' ? '모든 사람' : names(rule.personIds, project.people)
  switch (rule.type) {
    case 'include':
    case 'exclude':
      return { who, detail: names(rule.taskIds, project.tasks) }
    case 'together':
      return { who, detail: '같은 업무에 함께' }
    case 'apart':
      return { who, detail: '같은 업무에 넣지 않음' }
    case 'consecutive':
      return { who, detail: `최대 ${rule.maxDays}일 연속` }
  }
}

function RuleForm({ project, groupBy, onAdd, onClose }: { project: Project; groupBy: GroupBy; onAdd: (rule: Rule) => void; onClose: () => void }) {
  const [type, setType] = useState<Rule['type']>('include')
  const [people, setPeople] = useState<string[]>([])
  const [tasks, setTasks] = useState<string[]>([])
  const [everyone, setEveryone] = useState(true)
  const [maxDays, setMaxDays] = useState(2)
  const [strength, setStrength] = useState<'must' | 'prefer'>('must')
  const needsTasks = type === 'include' || type === 'exclude'
  const allowAll = type === 'consecutive' && everyone
  const enough = allowAll || people.length >= (type === 'together' || type === 'apart' ? 2 : 1)

  const add = () => {
    const id = newId()
    if (type === 'consecutive') onAdd({ id, type, personIds: everyone ? '*' : people, maxDays, strength })
    else if (type === 'include' || type === 'exclude') onAdd({ id, type, personIds: people, taskIds: tasks })
    else onAdd({ id, type, personIds: people })
    onClose()
  }

  return (
    <div className="editor">
      <div className="segment" role="group" aria-label="조건 종류">
        {(Object.keys(KINDS) as Rule['type'][]).map((k) => <button key={k} aria-pressed={type === k} onClick={() => setType(k)}>{KINDS[k]}</button>)}
      </div>
      {type === 'consecutive' && (
        <div className="row">
          <label>최대 <NumberInput className="short" aria-label="최대 연속 일수" min={1} value={maxDays} onValue={(v) => setMaxDays(v!)} />일 연속</label>
          <select aria-label="강도" value={strength} onChange={(e) => setStrength(e.target.value as 'must' | 'prefer')}>
            <option value="must">반드시</option>
            <option value="prefer">가능하면</option>
          </select>
          <label><input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />모든 사람에게</label>
        </div>
      )}
      <div className="pickers">
        {!allowAll && <PeoplePicker project={project} groupBy={groupBy} value={people} onChange={setPeople} />}
        {needsTasks && (
          <fieldset className="picker">
            <legend>업무 {tasks.length > 0 && `${tasks.length}개 선택`}</legend>
            <div className="choices tasks">
              {project.tasks.map((t) => (
                <label key={t.id}><input type="checkbox" checked={tasks.includes(t.id)} onChange={(e) => setTasks(e.target.checked ? [...tasks, t.id] : tasks.filter((x) => x !== t.id))} />{t.name}</label>
              ))}
            </div>
          </fieldset>
        )}
      </div>
      <div className="row">
        <button className="primary" disabled={!enough || (needsTasks && !tasks.length)} onClick={add}>조건 추가</button>
        <button onClick={onClose}>취소</button>
        {(type === 'together' || type === 'apart')
          ? <span className="hint">두 명 이상 고르세요.</span>
          : (!enough || (needsTasks && !tasks.length)) && <span className="hint">{needsTasks ? '사람과 업무를 고르세요.' : '사람을 고르세요.'}</span>}
      </div>
    </div>
  )
}

export function RuleView({ project, groupBy, onChange }: { project: Project; groupBy: GroupBy; onChange: (p: Project) => void }) {
  const [adding, setAdding] = useState(false)
  const { limits, more, rules } = project
  const groups = [...project.grades, ...project.depts]
  const labels = labelsOf(project)

  const setLimit = (id: string, patch: Limit) => onChange({ ...project, limits: { ...limits, [id]: { ...limits[id], ...patch } } })
  const limitRows = (title: string, list: Group[]) => list.length > 0 && (
    <tbody>
      <tr><th scope="rowgroup" colSpan={3} className="kind">{title}</th></tr>
      {list.map((g) => (
        <tr key={g.id}>
          <th scope="row"><span className="dot" style={{ background: g.color }} />{g.name}</th>
          <td><NumberInput className="amount" aria-label={`${g.name} 최소`} min={0} optional placeholder="–" value={limits[g.id]?.min} onValue={(min) => setLimit(g.id, { min })} /></td>
          <td><NumberInput className="amount" aria-label={`${g.name} 최대`} min={0} optional placeholder="–" value={limits[g.id]?.max} onValue={(max) => setLimit(g.id, { max })} /></td>
        </tr>
      ))}
    </tbody>
  )
  const groupSelect = (label: string, value: string, set: (id: string) => void) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  )
  const wrongShare = !!project.minShare && !!project.maxShare && project.minShare > project.maxShare

  return (
    <section className="rule-grid">
      <article className="block">
        <header><h3>업무 하나에 들어갈 인원</h3><p>모든 업무에 똑같이 적용합니다. 비운 칸은 제한이 없습니다.</p></header>
        {groups.length > 0 && (
          <table className="sheet limits" onKeyDown={moveInSheet}>
            <thead><tr><th>이름</th><th className="number">최소</th><th className="number">최대</th></tr></thead>
            {limitRows(labels.grade, project.grades)}
            {limitRows(labels.dept, project.depts)}
          </table>
        )}
        {groups.length > 1 && (
          <div className="compare">
            <h4>인원 비교</h4>
            {more.map((m) => (
              <div key={m.id} className="row">
                {groupSelect('많은 쪽', m.a, (a) => onChange({ ...project, more: update(more, m.id, { a }) }))}
                <span>&gt;</span>
                {groupSelect('적은 쪽', m.b, (b) => onChange({ ...project, more: update(more, m.id, { b }) }))}
                <button className="icon" aria-label="비교 삭제" onClick={() => onChange({ ...project, more: more.filter((x) => x.id !== m.id) })}>×</button>
              </div>
            ))}
            <button className="link" onClick={() => onChange({ ...project, more: [...more, { id: newId(), a: groups[1].id, b: groups[0].id }] })}>+ 어느 쪽이 더 많아야 하는지 정하기</button>
          </div>
        )}
      </article>

      <article className="block">
        <header><h3>한 사람이 맡는 양</h3><p>이 범위 안에서 업무별 인원을 정합니다.</p></header>
        <dl className="fields">
          <dt>한 업무에서<small>난이도를 나눠 맡는 몫</small></dt>
          <dd>
            <span className="range">
              <NumberInput className="amount" aria-label="1인당 최소 난이도" min={1} optional placeholder="최소 없음" value={project.minShare} onValue={(minShare) => onChange({ ...project, minShare })} />
              <span>~</span>
              <NumberInput className="amount" aria-label="1인당 최대 난이도" min={1} optional placeholder="최대 없음" value={project.maxShare} onValue={(maxShare) => onChange({ ...project, maxShare })} />
            </span>
            {wrongShare && <p className="must">최소가 최대보다 큽니다.</p>}
            {!!project.minShare && <p className="hint">난이도가 최소보다 작은 업무는 한 사람이 맡습니다.</p>}
          </dd>
          <dt>전체 업무 합계<small>모든 업무를 더한 상한</small></dt>
          <dd><NumberInput className="amount" aria-label="1인 전체 업무 합계 상한" min={1} optional placeholder="상한 없음" value={project.cap} onValue={(cap) => onChange({ ...project, cap })} /></dd>
          <dt>같은 시간<small>종일은 오전·오후와 겹침</small></dt>
          <dd><NumberInput className="short" aria-label="같은 시간에 맡는 업무 수" min={1} value={project.sameTime ?? 1} onValue={(sameTime) => onChange({ ...project, sameTime })} /><span>개까지</span></dd>
        </dl>
      </article>

      <article className="block wide-block">
        <header><h3>특정 사람에게만</h3><p>꼭 넣거나 빼기, 함께·따로, 연속 참여를 정합니다.</p></header>
        {rules.length > 0 && (
          <table className="matrix list">
            <thead><tr><th>조건</th><th>대상</th><th>내용</th><th>강도</th><th /></tr></thead>
            <tbody>
              {rules.map((rule) => {
                const { who, detail } = describe(rule, project)
                return (
                  <tr key={rule.id}>
                    <td><span className={`tag ${rule.type}`}>{KINDS[rule.type]}</span></td>
                    <td>{who}</td>
                    <td>{detail}</td>
                    <td>{rule.type === 'consecutive' && rule.strength === 'prefer' ? '가능하면' : '반드시'}</td>
                    <td className="number"><button className="icon" aria-label="조건 삭제" onClick={() => onChange({ ...project, rules: rules.filter((x) => x.id !== rule.id) })}>×</button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {adding
          ? <RuleForm project={project} groupBy={groupBy} onAdd={(rule) => onChange({ ...project, rules: [...rules, rule] })} onClose={() => setAdding(false)} />
          : <button disabled={!project.people.length} onClick={() => setAdding(true)}>+ 조건 추가</button>}
      </article>
    </section>
  )
}
