import { useState, type CSSProperties } from 'react'
import { applyPeople, peopleText, type Fixed } from './exchange'
import { groupName, labelsOf, nextColor, noneOf, primary, sortPeople } from './groups'
import type { Group, GroupBy, Person, Project } from './types'
import { TextEditor, cleanName, discardOk, newId, update } from './ui'

interface Props {
  project: Project
  groupBy: GroupBy
  onChange: (project: Project) => void
  onGroupBy: (groupBy: GroupBy) => void
}

export function PeopleView({ project, groupBy, onChange, onGroupBy }: Props) {
  const [editing, setEditing] = useState('')
  /** 텍스트로 편집 중인 묶음. 'all'은 전체 */
  const [texting, setTexting] = useState<string | null>(null)
  const main = primary(project, groupBy)
  const labels = labelsOf(project)
  const views: Record<GroupBy, string> = { grade: `${labels.grade}별`, dept: `${labels.dept}별`, both: `${labels.grade} + ${labels.dept}` }
  const rename = (key: 'grade' | 'dept', value: string) =>
    onChange({ ...project, labels: { grade: project.labels?.grade ?? '직급', dept: project.labels?.dept ?? '부서', [key]: cleanName(value) } })
  const none = noneOf(project)
  const [renaming, setRenaming] = useState(false)
  const kind = main.dept ? labels.dept : labels.grade
  const list = main.dept ? project.depts : project.grades
  const setGroups = (next: Group[]) => onChange({ ...project, [main.dept ? 'depts' : 'grades']: next })
  const setPeople = (people: Person[]) => onChange({ ...project, people })

  const apply = (scope: Person[], fixed: Fixed) => (text: string) => {
    const result = applyPeople(project, scope, fixed, text, newId)
    if (result.errors.length) return result.errors
    if (result.removed && !window.confirm(`${result.removed}명이 명단에서 빠집니다. 이 사람이 들어간 조건과 휴가도 지워집니다. 적용할까요?`)) return ['적용하지 않았습니다.']
    onChange(result.project)
    return []
  }

  const chips = (people: Person[]) => (
    <ul className="chips">
      {people.map((p) => (
        <li key={p.id}>
          <button className="chip" aria-expanded={editing === p.id} onClick={() => setEditing(editing === p.id ? '' : p.id)}>
            {p.name}
            {groupBy !== 'both' && (main.dept
              ? <small>{groupName(project, p.gradeId)}</small>
              : p.deptId && <small>{groupName(project, p.deptId)}</small>)}
          </button>
        </li>
      ))}
    </ul>
  )

  const personEditor = (p: Person) => {
    const patch = (change: Partial<Person>) => setPeople(update(project.people, p.id, change))
    const problem = !p.name.trim()
      ? '이름을 입력하세요.'
      : project.people.some((x) => x.id !== p.id && x.name === p.name) && '같은 이름이 있습니다. 다르게 적으세요.'
    return (
      <div className="editor row">
        <input aria-label="이름" value={p.name} onChange={(e) => patch({ name: cleanName(e.target.value) })} />
        <select aria-label={labels.grade} value={p.gradeId} onChange={(e) => patch({ gradeId: e.target.value })}>
          {project.grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <select aria-label={labels.dept} value={p.deptId} onChange={(e) => patch({ deptId: e.target.value })}>
          <option value="">{none.name}</option>
          {project.depts.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <button onClick={() => { setPeople(project.people.filter((x) => x.id !== p.id)); setEditing('') }}>삭제</button>
        <button onClick={() => setEditing('')}>닫기</button>
        {problem && <span className="must" role="alert">{problem}</span>}
      </div>
    )
  }

  const card = (group: Group) => {
    const members = sortPeople(project, groupBy, project.people.filter((p) => main.of(p) === group.id))
    const fixed: Fixed = main.dept ? { deptId: group.id } : { gradeId: group.id }
    const selected = members.find((p) => p.id === editing)
    const real = group.id !== none.id
    const gradeId = main.dept ? project.grades.at(-1)?.id : group.id
    return (
      <article key={group.id} className="card" style={{ '--color': group.color } as CSSProperties}>
        <header>
          <span className="dot" style={{ background: group.color }} />
          {real
            ? <input className="title" aria-label={`${kind} 이름`} value={group.name} onChange={(e) => setGroups(update(list, group.id, { name: cleanName(e.target.value) }))} />
            : <span className="title">{group.name}</span>}
          <span className="count">{members.length}명</span>
          <button className="link" onClick={() => discardOk() && setTexting(texting === group.id ? null : group.id)}>텍스트로 편집</button>
          {real && !members.length && <button className="link" onClick={() => setGroups(list.filter((g) => g.id !== group.id))}>{kind} 삭제</button>}
        </header>
        {texting === group.id ? (
          <TextEditor label={`${group.name} 명단`} initial={peopleText(project, members, fixed)}
            hint={main.dept ? `한 줄에 한 명: 이름, ${labels.grade}` : `한 줄에 한 명: 이름, ${labels.dept}(생략 가능)`}
            onApply={apply(members, fixed)} onClose={() => setTexting(null)} />
        ) : (
          <>
            {groupBy === 'both'
              ? [...project.depts, none].map((d) => {
                  const sub = members.filter((p) => p.deptId === d.id)
                  return sub.length > 0 && <div key={d.id}><h4>{d.name}</h4>{chips(sub)}</div>
                })
              : chips(members)}
            {selected && personEditor(selected)}
            <input className="adder" aria-label={`${group.name}에 추가`} placeholder="이름 입력 후 Enter" disabled={!gradeId}
              onKeyDown={(e) => {
                const name = cleanName(e.currentTarget.value).trim()
                // 한글을 조합하는 중의 Enter는 건너뛴다
                if (e.key !== 'Enter' || e.nativeEvent.isComposing || !name) return
                if (project.people.some((p) => p.name === name)) return window.alert(`같은 이름이 있습니다: ${name}`)
                setPeople([...project.people, { id: newId(), name, gradeId: gradeId!, deptId: main.dept ? group.id : '' }])
                e.currentTarget.value = ''
              }} />
          </>
        )}
      </article>
    )
  }

  return (
    <section>
      <div className="toolbar">
        <div className="segment" role="group" aria-label="묶어 보기">
          {(Object.keys(views) as GroupBy[]).map((key) => (
            <button key={key} aria-pressed={groupBy === key} onClick={() => { if (!discardOk()) return; setTexting(null); onGroupBy(key) }}>{views[key]}</button>
          ))}
        </div>
        <button className="link" aria-expanded={renaming} onClick={() => setRenaming(!renaming)}>구분 이름 바꾸기</button>
        <button className="end" onClick={() => discardOk() && setTexting(texting === 'all' ? null : 'all')}>전체 명단 텍스트로 편집</button>
      </div>
      {renaming && (
        <div className="row rename">
          <label>첫째 구분 <input className="people" value={project.labels?.grade ?? '직급'} onChange={(e) => rename('grade', e.target.value)} /></label>
          <label>둘째 구분 <input className="people" value={project.labels?.dept ?? '부서'} onChange={(e) => rename('dept', e.target.value)} /></label>
          <span className="hint">예: 숙련도와 팀, 역할과 지점. 첫째는 모두에게 필요하고, 둘째는 비워 둘 수 있습니다.</span>
        </div>
      )}
      {texting === 'all' ? (
        <TextEditor label="전체 명단" initial={peopleText(project, sortPeople(project, groupBy, project.people), {})}
          hint={`한 줄에 한 명: 이름, ${labels.grade}, ${labels.dept}(생략 가능). 엑셀에서 세 칸을 복사해 붙여 넣어도 됩니다. 처음 보는 ${labels.grade}·${labels.dept} 이름은 새로 만듭니다.`}
          onApply={apply(project.people, {})} onClose={() => setTexting(null)} />
      ) : (
        <div className="cards">
          {main.groups.map(card)}
          <button className="card add" onClick={() => setGroups([...list, { id: newId(), name: `새 ${kind} ${list.length + 1}`, color: nextColor(list) }])}>+ {kind} 추가</button>
        </div>
      )}
    </section>
  )
}
