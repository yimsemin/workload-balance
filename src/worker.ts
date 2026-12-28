import highsLoader from 'highs'
import wasmUrl from 'highs/runtime?url'
import { solve, type SolveOptions } from './solver'
import type { Project } from './types'

self.onmessage = async (event: MessageEvent<{ project: Project; options: SolveOptions }>) => {
  try {
    const highs = await highsLoader({ locateFile: () => wasmUrl })
    self.postMessage({ result: solve(highs, event.data.project, event.data.options) })
  } catch (error) {
    console.error(error)
    self.postMessage({ error: error instanceof Error && error.message === 'timeout' ? 'timeout' : 'failed' })
  }
}
