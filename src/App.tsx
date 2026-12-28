import { useEffect, useRef, useState } from 'react'
import { download } from './exchange'
import { LeaveView } from './LeaveView'
import { PeopleView } from './PeopleView'
import { ResultView } from './ResultView'
import { RuleView } from './RuleView'
import { emptyProject, sampleProject } from './sample'
import { Scale } from './Scale'
import type { SolveOptions, SolveResult } from './solver'
import { loadState, parseState, prune, saveState, type State } from './storage'
import { TaskView } from './TaskView'
import { discardOk } from './ui'
import type { Project } from './types'

const TABS = { people: '인원', tasks: '업무', rules: '조건', leaves: '휴가', result: '배정 결과' } as const
type Tab = keyof typeof TABS

const fresh = (): State => ({ project: sampleProject(), assignment: null, locked: {}, groupBy: 'grade' })
const sampleText = JSON.stringify(sampleProject())
const empty = (): State => ({ project: emptyProject(), assignment: null, locked: {}, groupBy: 'grade' })

export function App() {
  const [saved] = useState(() => loadState())
  const [state, setState] = useState<State>(() => saved ?? fresh())
  const [history, setHistory] = useState<State[]>([])
  const [tab, setTab] = useState<Tab>('people')
  const [busy, setBusy] = useState(false)
  const [replacement, setReplacement] = useState(0)
  const [notice, setNotice] = useState('')
  const worker = useRef<Worker | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const editingInput = useRef<HTMLInputElement | null>(null)
  const lastEdit = useRef<{ input: HTMLInputElement; at: number } | null>(null)

  useEffect(() => saveState(state), [state])
  useEffect(() => () => worker.current?.terminate(), [])

  const stop = () => {
    worker.current?.terminate()
    worker.current = null
    setBusy(false)
  }

  /** 되돌릴 수 있게 지금 상태를 남긴다 */
  const remember = () => {
    lastEdit.current = null
    setHistory((h) => [...h.slice(-49), state])
  }
  const undo = () => {
    const previous = history.at(-1)
    if (!previous) return
    stop()
    lastEdit.current = null
    setHistory(history.slice(0, -1))
    setState(previous)
    setNotice('이전 상태로 되돌렸습니다.')
  }

  const edit = (project: Project) => {
    // 이전 입력으로 계산 중인 결과는 쓰지 않는다
    setNotice(worker.current ? '입력이 바뀌어 계산을 멈췄습니다. 자동 배정을 다시 누르세요.' : '')
    stop()
    // 같은 칸에 이어서 입력한 글자는 한 번에 되돌린다
    const input = editingInput.current
    const previous = lastEdit.current
    const now = Date.now()
    if (!input || input !== previous?.input || now - previous.at > 1000) remember()
    lastEdit.current = input ? { input, at: now } : null
    setState((s) => prune({ ...s, project, stale: s.assignment !== null }))
  }

  const show = (next: Tab) => {
    if (next === tab || !discardOk()) return
    // 지난 작업의 안내는 다른 화면으로 가져가지 않는다
    if (!busy) setNotice('')
    setTab(next)
  }

  const calculate = (keep: boolean) => {
    if (!discardOk()) return
    const { project, locked, assignment } = state
    if (!project.people.length || !project.tasks.length) return setNotice('인원과 업무를 먼저 입력하세요.')
    const options: SolveOptions = { locked, previous: keep ? (assignment ?? undefined) : undefined }
    stop()
    setBusy(true)
    setNotice('')
    setTab('result')
    const next = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.current = next
    const fail = (kind?: string) => {
      if (worker.current !== next) return
      stop()
      setNotice(kind === 'timeout' ? '시간 안에 배정을 찾지 못했습니다. 조건을 줄이거나 다시 시도하세요.' : '계산하지 못했습니다. 입력값을 확인하고 다시 시도하세요.')
    }
    next.onerror = () => fail()
    next.onmessage = (event: MessageEvent<{ result?: SolveResult; error?: 'timeout' | 'failed' }>) => {
      if (worker.current !== next) return
      const { result } = event.data
      if (!result) return fail(event.data.error)
      stop()
      if (assignment) remember()
      setState((s) => ({ ...s, assignment: result.assignment, stale: false }))
      setNotice(
        !result.feasible
          ? result.timedOut
            ? '시간 안에 모든 조건을 만족하는 배정을 찾지 못했습니다. 지금까지 가장 가까운 배정을 표시합니다.'
            : '모든 조건을 만족하는 배정이 없습니다. 가장 가까운 배정과 어긋난 조건을 표시합니다.'
          : '배정을 마쳤습니다.',
      )
    }
    next.postMessage({ project, options })
  }

  const exportFile = () => {
    download('업무저울.json', JSON.stringify(state, null, 2), 'application/json')
    setNotice('저장 파일 내려받기를 시작했습니다.')
  }

  const importFile = async (chosen: File | undefined) => {
    if (!chosen) return
    const next = parseState(await chosen.text())
    if (!next) return setNotice('업무저울에서 내보낸 파일이 아니거나 내용이 잘못되었습니다.')
    replace(prune(next), '지금 내용을 파일 내용으로 바꿀까요?', '파일을 불러왔습니다.')
  }

  /** 새로고침하면 되돌릴 수 없으므로 먼저 확인한다 */
  const replace = (next: State, question: string | null, done: string) => {
    if (question && !window.confirm(question)) return
    stop()
    remember()
    setNotice(done)
    setState(next)
    setReplacement((n) => n + 1)
  }
  const clear = () => replace(empty(), '지금 내용을 모두 지울까요?', '모두 지웠습니다.')

  return (
    <div className="shell">
      <aside>
        <h1>업무저울</h1>
        <nav>
          {(Object.keys(TABS) as Tab[]).map((key) => (
            <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => show(key)}>{TABS[key]}</button>
          ))}
        </nav>
        <Scale />
      </aside>

      <main
        onChangeCapture={(e) => {
          editingInput.current = e.target instanceof HTMLInputElement && e.target.type === 'text' ? e.target : null
        }}
        onChange={() => { editingInput.current = null }}
        onBlurCapture={() => { lastEdit.current = null }}
      >
        <header>
          <h2>{TABS[tab]}</h2>
          <button onClick={undo} disabled={!history.length}>되돌리기</button>
          <details className="menu" onClick={(e) => { if (e.target instanceof HTMLButtonElement) e.currentTarget.open = false }}>
            <summary>파일</summary>
            <div>
              <button onClick={exportFile}>저장 파일 내보내기</button>
              <button onClick={() => file.current?.click()}>저장 파일 불러오기</button>
              <button onClick={() => replace(fresh(), '지금 내용을 지우고 예제를 불러올까요?', '예제를 불러왔습니다.')}>예제 불러오기</button>
              <button onClick={clear}>모두 지우기</button>
            </div>
          </details>
          <input ref={file} type="file" accept=".json" hidden onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = '' }} />
          <button className="primary run" disabled={busy} onClick={() => calculate(false)}>자동 배정</button>
        </header>

        <p role="status" className="notice">
          {busy ? '계산하고 있습니다… 인원과 업무가 많으면 1분 가까이 걸립니다.' : notice}
          {busy && <button onClick={stop}>중단</button>}
        </p>

        <div key={replacement} className={tab === 'result' || tab === 'rules' ? undefined : 'panel'}>
          {tab === 'people' && JSON.stringify(state.project) === sampleText && (
            <div className="row">
              <span>예제가 들어 있습니다. 자동 배정을 눌러 보세요.</span>
              <button onClick={clear}>예제 지우고 시작</button>
            </div>
          )}
          {tab === 'people' && <PeopleView project={state.project} groupBy={state.groupBy} onChange={edit} onGroupBy={(groupBy) => setState((s) => ({ ...s, groupBy }))} />}
          {tab === 'tasks' && <TaskView project={state.project} onChange={edit} onRules={() => show('rules')} />}
          {tab === 'rules' && <RuleView project={state.project} groupBy={state.groupBy} onChange={edit} />}
          {tab === 'leaves' && <LeaveView project={state.project} groupBy={state.groupBy} onChange={edit} />}
          {tab === 'result' && (
            <ResultView
              state={state}
              busy={busy}
              onChange={(patch) => { setNotice(''); remember(); setState((s) => ({ ...s, ...patch })) }}
              onNotice={setNotice}
              onRecalculate={() => calculate(true)}
            />
          )}
        </div>
        <footer className="privacy">입력한 명단과 업무는 외부로 업로드되지 않습니다.</footer>
      </main>
    </div>
  )
}
