import { useState, type ClipboardEvent } from 'react'
import { parseTasks, pasteTasks, taskText } from './exchange'
import { round, sizeRange } from './model'
import { SLOT_LABEL, type Project, type Slot } from './types'
import { Empty, NumberInput, TextEditor, moveInSheet, newId, update } from './ui'

const today = () => new Date().toLocaleDateString('sv')

export function TaskView({ project, onChange, onRules }: { project: Project; onChange: (p: Project) => void; onRules: () => void }) {
  const [texting, setTexting] = useState(false)
  const [added, setAdded] = useState('')
  const { tasks, cap, people, minShare, maxShare } = project
  const set = (next: typeof tasks) => onChange({ ...project, tasks: next })
  const total = tasks.reduce((sum, t) => sum + t.difficulty, 0)
  const room = cap === undefined ? undefined : people.length * cap

  const paste = (row: number, col: number) => (e: ClipboardEvent) => {
    const text = e.clipboardData.getData('text')
    // 한 칸짜리는 입력란이 그대로 받는다
    if (!/[\t\n]/.test(text.replace(/[\r\n]+$/, ''))) return
    e.preventDefault()
    const result = pasteTasks(tasks, row, col, text, today(), newId)
    if (result.errors.length) return window.alert(`붙여 넣지 않았습니다.\n${result.errors.slice(0, 5).join('\n')}`)
    set(result.tasks)
  }

  return (
    <section>
      <div className="toolbar">
        <span>1인당 최소 <strong>{minShare?.toLocaleString() ?? '없음'}</strong> · 최대 <strong>{maxShare?.toLocaleString() ?? '없음'}</strong> <button className="link" onClick={onRules}>바꾸기</button></span>
        <span className={room !== undefined && total > room ? 'must' : ''}>난이도 합계 {total.toLocaleString()}{room !== undefined && ` / ${people.length}명이 맡을 수 있는 ${room.toLocaleString()}`}</span>
        {!texting && <button className="end" onClick={() => setTexting(true)}>텍스트로 편집</button>}
      </div>
      {texting ? (
        <TextEditor label="업무 목록" initial={taskText(tasks)}
          hint="한 줄에 한 업무: 업무, 난이도, 날짜(2027-01-04), 시간(오전·오후·종일), 인원(생략하면 자동). 엑셀에서 복사해 붙여 넣어도 됩니다."
          onApply={(text) => {
            const result = parseTasks(text, tasks, newId)
            if (result.errors.length) return result.errors
            const removed = tasks.filter((t) => !result.tasks.some((n) => n.id === t.id)).length
            if (removed && !window.confirm(`업무 ${removed}개가 목록에서 빠집니다. 적용할까요?`)) return ['적용하지 않았습니다.']
            set(result.tasks)
            return []
          }}
          onClose={() => setTexting(false)} />
      ) : (
        <>
          {tasks.length === 0 ? <Empty>아직 업무가 없습니다. 업무를 추가하거나 '텍스트로 편집'에 붙여 넣으세요.</Empty> : <div className="scroll taskwrap">
            <table className="sheet tasksheet" onKeyDown={moveInSheet}>
              <thead><tr><th className="row-no" /><th>업무</th><th className="number">난이도</th><th>날짜</th><th>시간</th><th>인원</th><th className="number">1인당</th><th /></tr></thead>
              <tbody>
                {tasks.map((t, row) => {
                  const { min, max } = sizeRange(t, project)
                  const auto = sizeRange({ ...t, headcount: undefined }, project)
                  const fixed = t.difficulty / min
                  const wrong = max < min || (!!t.headcount && ((!!maxShare && fixed > maxShare) || (!!minShare && min > 1 && fixed < minShare)))
                  const autoLabel = auto.max < auto.min ? '조건 충돌' : auto.min === auto.max ? `자동 ${auto.min}` : minShare ? `자동 ${auto.min}~${auto.max}` : `자동 ${auto.min} 이상`
                  return (
                    <tr key={t.id}>
                      <td className="row-no">{row + 1}</td>
                      <td className="name" onPaste={paste(row, 0)}><input aria-label="업무 이름" autoFocus={t.id === added} onFocus={(e) => e.target.select()} value={t.name} onChange={(e) => set(update(tasks, t.id, { name: e.target.value }))} /></td>
                      <td data-label="난이도" onPaste={paste(row, 1)}><NumberInput className="amount" aria-label={`${t.name} 난이도`} min={0} value={t.difficulty} onValue={(v) => set(update(tasks, t.id, { difficulty: v }))} /></td>
                      <td data-label="날짜" onPaste={paste(row, 2)}><input aria-label={`${t.name} 날짜`} type="date" value={t.date} onChange={(e) => e.target.value && set(update(tasks, t.id, { date: e.target.value }))} /></td>
                      <td data-label="시간" onPaste={paste(row, 3)}>
                        <select aria-label={`${t.name} 시간`} value={t.slot} onChange={(e) => set(update(tasks, t.id, { slot: e.target.value as Slot }))}>
                          {Object.entries(SLOT_LABEL).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                        </select>
                      </td>
                      <td data-label="인원" onPaste={paste(row, 4)}><NumberInput className="people" aria-label={`${t.name} 인원`} min={1} optional value={t.headcount} placeholder={autoLabel} onValue={(v) => set(update(tasks, t.id, { headcount: v }))} /></td>
                      <td data-label="1인당" className={wrong ? 'number read must' : 'number read'}>
                        {min === max ? round(fixed) : max < min ? '-' : minShare ? `${round(t.difficulty / max)}~${round(fixed)}` : `${round(fixed)} 이하`}
                      </td>
                      <td className="remove"><button className="icon" aria-label={`${t.name} 삭제`} onClick={() => set(tasks.filter((x) => x.id !== t.id))}>×</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>}
          <div className="row">
            <button onClick={() => {
              const id = newId()
              setAdded(id)
              set([...tasks, { id, name: `새 업무 ${tasks.length + 1}`, difficulty: 10000, date: tasks.at(-1)?.date ?? today(), slot: 'day' }])
            }}>+ 업무 추가</button>
            <span className="hint">엑셀에서 복사한 여러 칸은 시작할 칸에 붙여 넣습니다. Enter와 ↑↓로 줄을 옮깁니다.</span>
          </div>
        </>
      )}
    </section>
  )
}
