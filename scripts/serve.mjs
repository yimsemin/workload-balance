// 업무저울 로컬 서버: 이 컴퓨터에서만 접속할 수 있고, 창을 닫으면 꺼진다.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const BASE_PORT = 5186
const open = !process.argv.includes('--no-open')

const show = (url) => {
  if (!open) return
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['open', [url]]
  spawn(command, args, { stdio: 'ignore' }).on('error', () => {})
}

/** 'mine' = 이 폴더의 서버가 이미 켜짐, 'other' = 다른 프로그램, 'free' = 비어 있음 */
async function probe(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/__id`, { signal: AbortSignal.timeout(1500) })
    return (await response.text()) === root ? 'mine' : 'other'
  } catch (error) {
    return error.cause?.code === 'ECONNREFUSED' ? 'free' : 'other'
  }
}

const identity = {
  name: 'identity',
  configureServer(server) {
    server.middlewares.use('/__id', (_request, response) => response.end(root))
  },
}

async function main() {
  for (let port = BASE_PORT; port < BASE_PORT + 10; port++) {
    const url = `http://127.0.0.1:${port}`
    const state = await probe(port)
    if (state === 'mine') {
      console.log(`업무저울이 이미 켜져 있습니다: ${url}`)
      show(url)
      return
    }
    if (state === 'other') continue
    const server = await createServer({ root, plugins: [identity], server: { host: '127.0.0.1', port, strictPort: true } })
    await server.listen()
    console.log(`업무저울: ${url}\n이 창을 닫으면 종료됩니다.`)
    show(url)
    for (const signal of ['SIGINT', 'SIGTERM']) {
      process.on(signal, async () => {
        await server.close()
        console.log('업무저울 서버를 껐습니다.')
        process.exit(0)
      })
    }
    return
  }
  console.error('사용할 수 있는 포트가 없습니다.')
  process.exitCode = 1
}

await main()
