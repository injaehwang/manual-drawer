/**
 * 대상 프로젝트의 preview(빌드 후) 또는 dev 서버를 spawn하고
 * 포트가 열릴 때까지 대기한다. 캡처 종료 후 프로세스 정리.
 */

import { spawn } from 'node:child_process'
import { createServer, Socket } from 'node:net'

export interface LauncherOptions {
  projectRoot: string
  /** 'preview' = vite build + vite preview, 'dev' = vite dev, 'custom' = customCommand 사용 */
  mode: 'preview' | 'dev' | 'custom'
  customCommand?: string[]
  /** 호스트. 기본 127.0.0.1 */
  host?: string
  /** 고정 포트. 없으면 자동 할당 */
  port?: number
  /** 포트가 열릴 때까지 최대 대기 ms */
  readyTimeout?: number
  /** stdout/stderr를 콘솔에 펑 보낼지 */
  quiet?: boolean
}

export interface LaunchedServer {
  baseUrl: string
  host: string
  port: number
  stop: () => Promise<void>
  childPid: number | null
}

export async function launchServer(opts: LauncherOptions): Promise<LaunchedServer> {
  const host = opts.host ?? '127.0.0.1'
  const port = opts.port ?? (await getFreePort())
  const readyTimeout = opts.readyTimeout ?? 120000
  const quiet = opts.quiet ?? true

  const cmd = buildCommand(opts, port, host)
  const child = spawn(cmd[0], cmd.slice(1), {
    cwd: opts.projectRoot,
    shell: process.platform === 'win32',
    stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit'
  })

  if (quiet && child.stdout) child.stdout.on('data', () => {})
  if (quiet && child.stderr) child.stderr.on('data', () => {})

  // preview 모드의 경우 먼저 `vite build`가 끝나야 함. vite preview는 별도 스폰 필요.
  // 단순화: mode === 'preview'면 두 단계로 순차 실행.
  if (opts.mode === 'preview') {
    // 위에서 spawn한 child는 사실상 stub. 별도 로직.
    child.kill()
    await runOnce(['npx', 'vite', 'build'], opts.projectRoot, quiet)
    return spawnPreview(opts.projectRoot, host, port, readyTimeout, quiet)
  }

  await waitForPort(host, port, readyTimeout)

  return {
    baseUrl: `http://${host}:${port}`,
    host,
    port,
    childPid: child.pid ?? null,
    stop: async () => {
      child.kill()
    }
  }
}

function buildCommand(opts: LauncherOptions, port: number, host: string): string[] {
  if (opts.mode === 'custom') {
    if (!opts.customCommand || opts.customCommand.length === 0) {
      throw new Error('custom 모드는 customCommand 필요')
    }
    return opts.customCommand
  }

  const args = opts.mode === 'dev'
    ? ['npx', 'vite', 'dev', '--port', String(port), '--host', host, '--strictPort']
    : ['npx', 'vite', 'preview', '--port', String(port), '--host', host, '--strictPort']
  return args
}

async function runOnce(cmd: string[], cwd: string, quiet: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd[0]!, cmd.slice(1), {
      cwd,
      shell: process.platform === 'win32',
      stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit'
    })
    if (quiet && child.stdout) child.stdout.on('data', () => {})
    if (quiet && child.stderr) child.stderr.on('data', () => {})
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd.join(' ')} exited ${code}`))))
    child.on('error', reject)
  })
}

async function spawnPreview(
  projectRoot: string,
  host: string,
  port: number,
  readyTimeout: number,
  quiet: boolean
): Promise<LaunchedServer> {
  const child = spawn(
    'npx',
    ['vite', 'preview', '--port', String(port), '--host', host, '--strictPort'],
    {
      cwd: projectRoot,
      shell: process.platform === 'win32',
      stdio: quiet ? ['ignore', 'pipe', 'pipe'] : 'inherit'
    }
  )
  if (quiet && child.stdout) child.stdout.on('data', () => {})
  if (quiet && child.stderr) child.stderr.on('data', () => {})

  await waitForPort(host, port, readyTimeout)

  return {
    baseUrl: `http://${host}:${port}`,
    host,
    port,
    childPid: child.pid ?? null,
    stop: async () => {
      child.kill()
      // Windows에서 tree kill은 쉽지 않지만 vite preview는 빠르게 죽음
      await new Promise<void>((r) => setTimeout(r, 200))
    }
  }
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer()
    srv.listen(0, () => {
      const addr = srv.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      srv.close(() => (port ? resolve(port) : reject(new Error('no free port'))))
    })
    srv.on('error', reject)
  })
}

async function waitForPort(host: string, port: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const ok = await tryConnect(host, port, 500)
    if (ok) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`${host}:${port}에 서버가 ${timeoutMs}ms 내에 열리지 않음`)
}

function tryConnect(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const sock = new Socket()
    const done = (ok: boolean) => {
      sock.destroy()
      resolve(ok)
    }
    sock.setTimeout(timeoutMs)
    sock.once('connect', () => done(true))
    sock.once('timeout', () => done(false))
    sock.once('error', () => done(false))
    sock.connect(port, host)
  })
}
