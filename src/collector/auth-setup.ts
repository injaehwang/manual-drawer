/**
 * manual auth-setup: 로컬 브라우저 창을 띄워 사람이 직접 로그인한 뒤 storage state를 저장.
 *
 * 흐름:
 *   1. preview/dev 서버 띄움
 *   2. headful Chromium 창 열기
 *   3. /login 으로 이동
 *   4. 사람이 로그인 + 홈 화면 도달 후 터미널에서 Enter
 *   5. storageState를 role.storageStatePath에 저장
 */

import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { launchServer } from './launcher.js'
import type { ManualIR } from '../schema/index.js'
import type { ManualConfig } from '../config/index.js'

export interface AuthSetupOptions {
  projectRoot: string
  ir: ManualIR
  config: ManualConfig
  roleId: string
  mode?: 'preview' | 'dev'
  /** 시작 경로. 기본 '/login' */
  loginPath?: string
}

export interface AuthSetupResult {
  roleId: string
  storageStatePath: string
  baseUrl: string
}

export async function runAuthSetup(opts: AuthSetupOptions): Promise<AuthSetupResult> {
  const role = opts.ir.roles.find((r) => r.id === opts.roleId)
  if (!role) throw new Error(`role "${opts.roleId}"를 IR에서 찾을 수 없음`)

  // 저장 경로 결정: role.storageStatePath 없으면 기본값 생성
  const relPath = role.storageStatePath ?? `.manual/auth/${opts.roleId}.json`
  const absPath = resolve(opts.projectRoot, relPath)
  await mkdir(dirname(absPath), { recursive: true })

  const mode = opts.mode ?? 'preview'
  const server = await launchServer({ projectRoot: opts.projectRoot, mode, quiet: true })

  const browser = await chromium.launch({ headless: false })
  const context = await browser.newContext()
  const page = await context.newPage()

  const loginPath = opts.loginPath ?? '/login'
  const loginUrl = server.baseUrl + (loginPath.startsWith('/') ? loginPath : `/${loginPath}`)

  try {
    await page.goto(loginUrl, { waitUntil: 'domcontentloaded' })

    console.log('')
    console.log(`브라우저 창이 열렸습니다. "${role.id}" 역할로 로그인하세요.`)
    console.log(`완료되면 이 터미널에서 Enter를 누르세요.`)
    console.log('')

    const rl = createInterface({ input: process.stdin, output: process.stdout })
    await rl.question('로그인 완료 후 Enter ▶ ')
    rl.close()

    await context.storageState({ path: absPath })
  } finally {
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
    await server.stop().catch(() => {})
  }

  // manual.config.ts의 role.storageStatePath 미설정 상태였다면 안내
  if (!role.storageStatePath) {
    console.log('')
    console.log(
      `ℹ  manual.config.ts의 role "${opts.roleId}"에 storageStatePath를 추가하세요:`
    )
    console.log(`     storageStatePath: '${relPath}'`)
  }

  return { roleId: opts.roleId, storageStatePath: absPath, baseUrl: server.baseUrl }
}
