import { useState } from 'react'
import { leaveText, parseLeaves } from './exchange'
import type { GroupBy, Project } from './types'
import { Empty, PeoplePicker, TextEditor, newId } from './ui'

export function LeaveView({ project, groupBy, onChange }: { project: Project; groupBy: GroupBy; onChange: (p: Project) => void }) {
  const [texting, setTexting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [from, setFrom] = useState(project.tasks[0]?.date ?? '')
  const [to, setTo] = useState(project.tasks[0]?.date ?? '')
  const name = (id: string) => project.people.find((p) => p.id === id)?.name ?? ''
  const leaves = [...project.leaves].sort((a, b) => a.from.localeCompare(b.from) || name(a.personId).localeCompare(name(b.personId), 'ko'))

  return (
    <section>
      {!texting && <div className="toolbar"><button className="end" onClick={() => setTexting(true)}>텍스트로 편집</button></div>}
      {texting ? (
        <TextEditor label="휴가 목록" initial={leaveText(project, leaves)}
          hint="한 줄에 하나: 이름, 시작일(2027-01-04), 끝일(하루면 생략). 엑셀에서 복사해 붙여 넣어도 됩니다."
          onApply={(text) => {
            const result = parseLeaves(text, project.people, newId)
            if (result.errors.length) return result.errors
            onChange({ ...project, leaves: result.leaves })
            return []
          }}
          onClose={() => setTexting(false)} />
      ) : leaves.length === 0 ? <Empty>등록한 휴가가 없습니다.</Empty> : (
        <ul className="rules">
          {leaves.map((l) => (
            <li key={l.id}>
              <span><strong>{name(l.personId)}</strong> {l.from}{l.to !== l.from && ` ~ ${l.to}`}</span>
              <button className="icon" aria-label={`${name(l.personId)} 휴가 삭제`} onClick={() => onChange({ ...project, leaves: project.leaves.filter((x) => x.id !== l.id) })}>×</button>
            </li>
          ))}
        </ul>
      )}
      {!texting && (
        <>
          <h2>휴가 추가</h2>
          <div className="row">
            <label>시작 <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} /></label>
            <label>끝 <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
            <button className="primary" disabled={!picked.length || !from || to < from} onClick={() => {
              onChange({ ...project, leaves: [...project.leaves, ...picked.map((personId) => ({ id: newId(), personId, from, to }))] })
              setPicked([])
            }}>휴가 추가</button>
          </div>
          <PeoplePicker project={project} groupBy={groupBy} value={picked} onChange={setPicked} />
        </>
      )}
    </section>
  )
}
