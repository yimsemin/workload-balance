import { useLayoutEffect, useRef, useState } from 'react'
import emptyImage from './assets/empty.webp'
import { primary, sortPeople } from './groups'
import type { GroupBy, Project } from './types'

/** 아직 내용이 없는 화면 */
export const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="empty">
    <img src={emptyImage} alt="" width={320} height={170} />
    <p>{children}</p>
  </div>
)

/** 텍스트 편집에서 칸을 나누는 글자를 뺀다 */
export const cleanName = (name: string) => name.replace(/[,|\t]/g, '')

export const newId = () => crypto.randomUUID()

export function update<T extends { id: string }>(list: T[], id: string, patch: Partial<T>): T[] {
  return list.map((item) => (item.id === id ? { ...item, ...patch } : item))
}

/** 표 입력: Enter와 위·아래 화살표로 같은 열의 다른 줄로 옮긴다 */
export function moveInSheet(e: React.KeyboardEvent<HTMLTableElement>) {
  const input = e.target
  if (!(input instanceof HTMLInputElement) || e.nativeEvent.isComposing) return
  // 날짜 칸의 화살표는 날짜를 바꾸는 데 쓴다
  const arrow = input.type !== 'date' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')
  if (e.key !== 'Enter' && !arrow) return
  const cell = input.closest('td')!
  const rows = [...e.currentTarget.rows]
  const at = rows.indexOf(cell.parentElement as HTMLTableRowElement)
  const up = e.key === 'ArrowUp' || (e.key === 'Enter' && e.shiftKey)
  // 입력란이 없는 구분 줄은 건너뛴다
  const target = (up ? rows.slice(0, at).reverse() : rows.slice(at + 1))
    .map((row) => row.cells[cell.cellIndex]?.querySelector('input'))
    .find(Boolean)
  if (!target) return
  e.preventDefault()
  target.focus()
}

/** 천 단위 쉼표가 보이는 정수 입력. 비우면 optional일 때 undefined, 아니면 이전 값을 유지한다 */
export function NumberInput({ value, min, optional, onValue, ...rest }: {
  value: number | undefined
  min: number
  optional?: boolean
  onValue: (value: number | undefined) => void
  className?: string
  placeholder?: string
  'aria-label': string
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  const caret = useRef<number | null>(null)

  // 쉼표가 늘거나 줄어도 커서가 같은 숫자 뒤에 있게 한다
  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return
    let at = 0
    for (let digits = 0; at < ref.current.value.length && digits < caret.current; at++) {
      if (/\d/.test(ref.current.value[at])) digits++
    }
    ref.current.setSelectionRange(at, at)
    caret.current = null
  })

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode="numeric"
      aria-invalid={(draft !== null && !/^[\d,]*$/.test(draft)) || undefined}
      value={draft ?? value?.toLocaleString('ko-KR') ?? ''}
      onChange={(e) => {
        const text = e.target.value.trim()
        // 잘못된 숫자가 이어서 입력되어도 유효한 정수로 바뀌지 않게 한다
        if (!/^[\d,]*$/.test(text)) {
          setDraft(e.target.value)
          return
        }
        const digits = text.replaceAll(',', '').slice(0, 12)
        caret.current = e.target.value.slice(0, e.target.selectionStart ?? undefined).replace(/\D/g, '').length
        const parsed = digits === '' ? undefined : Number(digits)
        setDraft(parsed?.toLocaleString('ko-KR') ?? '')
        if (parsed !== value && (parsed === undefined ? optional : parsed >= min)) onValue(parsed)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

/** 적용하지 않은 텍스트 편집이 있으면 버려도 되는지 묻는다 */
export const discardOk = () =>
  !document.querySelector('textarea[data-dirty]') || window.confirm('적용하지 않은 편집 내용이 있습니다. 버릴까요?')

export function TextEditor({ label, initial, hint, onApply, onClose }: {
  label: string
  initial: string
  hint: string
  /** 적용하지 못하면 이유를 돌려준다 */
  onApply: (text: string) => string[]
  onClose: () => void
}) {
  const [text, setText] = useState(initial)
  const [errors, setErrors] = useState<string[]>([])
  return (
    <div className="editor">
      <p className="hint">{hint}</p>
      <textarea aria-label={label} data-dirty={text !== initial || undefined} autoFocus rows={Math.min(20, Math.max(6, text.split('\n').length + 1))} value={text} onChange={(e) => setText(e.target.value)} />
      {errors.map((error) => <p key={error} className="must">{error}</p>)}
      <div className="row">
        <button className="primary" onClick={() => {
          const found = onApply(text)
          setErrors(found)
          if (!found.length) onClose()
        }}>적용</button>
        <button onClick={onClose}>취소</button>
      </div>
    </div>
  )
}

export function PeoplePicker({ project, groupBy, value, onChange }: {
  project: Project
  groupBy: GroupBy
  value: string[]
  onChange: (ids: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const main = primary(project, groupBy)
  const shown = sortPeople(project, groupBy, project.people).filter((p) => p.name.includes(query.trim()))
  const toggle = (ids: string[], on: boolean) => onChange(on ? [...new Set([...value, ...ids])] : value.filter((id) => !ids.includes(id)))
  return (
    <fieldset className="picker">
      <legend>사람 {value.length > 0 && `${value.length}명 선택`}</legend>
      <input aria-label="이름 검색" placeholder="이름 검색" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="choices">
        {main.groups.map((g) => {
          const members = shown.filter((p) => main.of(p) === g.id)
          if (!members.length) return null
          const ids = members.map((p) => p.id)
          return (
            <div key={g.id} className="choice-group" style={{ '--color': g.color } as React.CSSProperties}>
              <label className="choice-head"><input type="checkbox" checked={ids.every((id) => value.includes(id))} onChange={(e) => toggle(ids, e.target.checked)} />{g.name} {query.trim() && '검색 결과 '}전체</label>
              <div>
                {members.map((p) => <label key={p.id}><input type="checkbox" checked={value.includes(p.id)} onChange={(e) => toggle([p.id], e.target.checked)} />{p.name}</label>)}
              </div>
            </div>
          )
        })}
      </div>
    </fieldset>
  )
}
