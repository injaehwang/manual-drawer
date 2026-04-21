/**
 * Collector 오케스트레이터.
 *
 * 파이프라인:
 *   1. 대상 프로젝트 서버 launch (preview 기본)
 *   2. 각 Role × Locale 조합으로 Playwright context 생성
 *      - Role: storageStatePath 있으면 로드 (미리 capture된 로그인 상태)
 *      - Locale: 페이지 방문 전 i18n 설정 주입 (localStorage 또는 URL prefix)
 *   3. 각 Page에 대해 capturePage 실행
 *   4. 결과를 CollectorOutput으로 반환
 *
 * 현재 MVP+ 제한:
 *   - state: 'populated' 기본 고정 (MSW·fixture 주입은 후속)
 *   - i18n 전환 방식: vue-i18n은 localStorage 키 'locale' 사용이 관례. 다른 방식은 후속 확장.
 */

import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'
import { resolve } from 'node:path'
import { stat } from 'node:fs/promises'
import { launchServer, type LaunchedServer } from './launcher.js'
import { capturePage, type PageCaptureResult } from './capture.js'
import type { ManualIR } from '../schema/index.js'
import type { ManualConfig } from '../config/index.js'

type Role = ManualIR['roles'][number]
type Locale = ManualIR['locales'][number]

export interface CollectOptions {
  projectRoot: string
  ir: ManualIR
  config: ManualConfig
  mode?: 'preview' | 'dev'
  /** 캡처할 viewport (기본 desktop) */
  viewport?: { width: number; height: number }
  /** 스크린샷/에셋 저장 디렉터리 (절대 또는 projectRoot 기준) */
  assetsDir?: string
  /** 콘솔 상세 출력 */
  verbose?: boolean
  /** 캡처할 role 제한 (없으면 모든 role). storageStatePath 있는 role만 로그인 상태로 방문. */
  onlyRoles?: string[]
  /** 캡처할 locale 제한 (없으면 모든 locale) */
  onlyLocales?: string[]
  /** 단일 role × locale 만 (dev용) */
  singleCombo?: { roleId: string; locale: string }
}

export interface CollectorOutput {
  baseUrl: string
  pageResults: PageCaptureResult[]
  durationMs: number
  warnings: string[]
  combos: Array<{ roleId: string; locale: string; authed: boolean }>
}

export async function collect(opts: CollectOptions): Promise<CollectorOutput> {
  const mode = opts.mode ?? 'preview'
  const viewport = opts.viewport ?? { width: 1440, height: 900 }
  const assetsDir = resolve(
    opts.projectRoot,
    opts.assetsDir ?? opts.config.output?.assets ?? 'manual/assets'
  )
  const started = Date.now()
  const warnings: string[] = []

  let server: LaunchedServer | null = null
  let browser: Browser | null = null

  try {
    if (opts.verbose) console.error(`[collector] ${mode} 서버 시작 중...`)
    server = await launchServer({ projectRoot: opts.projectRoot, mode, quiet: !opts.verbose })
    if (opts.verbose) console.error(`[collector] ready: ${server.baseUrl}`)

    browser = await chromium.launch({ headless: true })

    // role × locale 매트릭스
    const roles = filterRoles(opts.ir.roles, opts.onlyRoles, opts.singleCombo?.roleId)
    const locales = filterLocales(opts.ir.locales, opts.onlyLocales, opts.singleCombo?.locale)

    const pageResults: PageCaptureResult[] = []
    const combos: CollectorOutput['combos'] = []

    for (const role of roles) {
      const storageState = await resolveStorageState(role, opts.projectRoot)
      const authed = Boolean(storageState) || role.isAnonymous === true

      if (!authed && !role.isAnonymous) {
        warnings.push(
          `role "${role.id}": storageStatePath 없음 → 로그인 필요 페이지는 로그인 화면이 캡처됩니다. 'manual auth-setup --role ${role.id}' 실행 권장.`
        )
      }

      for (const locale of locales) {
        combos.push({ roleId: role.id, locale: locale.code, authed })

        const contextOptions: Parameters<Browser['newContext']>[0] = { viewport }
        if (storageState) contextOptions.storageState = storageState

        const context = await browser.newContext(contextOptions)
        const page = await context.newPage()

        // locale 주입 (페이지 로드 전 localStorage에 세팅)
        await injectLocalePreference(page, locale.code, server.baseUrl)

        for (const pg of opts.ir.pages) {
          if (pg.excludeFromManual) continue
          if (!isRoleCompatible(role, pg)) continue

          if (opts.verbose) {
            console.error(`[collector] ${role.id}/${locale.code} ${pg.route.pattern}`)
          }

          const example: Record<string, string> = {}
          for (const p of pg.route.params ?? []) {
            example[p.name] = p.example != null ? String(p.example) : 'sample'
          }

          const result = await capturePage(
            page,
            {
              pageId: pg.id,
              visitPath: pg.route.pattern,
              routeExample: example,
              roleId: role.id,
              locale: locale.code,
              state: 'populated'
            },
            {
              baseUrl: server.baseUrl,
              assetsDir,
              assetsRelativePrefix: 'screenshots'
            }
          )

          if (result.error) warnings.push(`${pg.id} [${role.id}/${locale.code}]: ${result.error}`)
          pageResults.push(result)
        }

        await context.close().catch(() => {})
      }
    }

    return {
      baseUrl: server.baseUrl,
      pageResults,
      durationMs: Date.now() - started,
      warnings,
      combos
    }
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (server) await server.stop().catch(() => {})
  }
}

// ---------- 헬퍼 ----------

function filterRoles(all: ManualIR['roles'], onlyIds: string[] | undefined, singleId: string | undefined): Role[] {
  if (singleId) return all.filter((r) => r.id === singleId)
  if (onlyIds && onlyIds.length > 0) return all.filter((r) => onlyIds.includes(r.id))
  return [...all]
}

function filterLocales(
  all: ManualIR['locales'],
  onlyCodes: string[] | undefined,
  singleCode: string | undefined
): Locale[] {
  if (singleCode) return all.filter((l) => l.code === singleCode)
  if (onlyCodes && onlyCodes.length > 0) return all.filter((l) => onlyCodes.includes(l.code))
  return [...all]
}

/**
 * Role의 storageStatePath가 유효하고 존재하면 사용, 아니면 null.
 */
async function resolveStorageState(role: Role, projectRoot: string): Promise<string | null> {
  const path = role.storageStatePath
  if (!path) return null
  const abs = resolve(projectRoot, path)
  try {
    const s = await stat(abs)
    if (s.isFile()) return abs
  } catch {
    /* not exists */
  }
  return null
}

/**
 * 페이지가 해당 role에서 접근 가능한지 체크.
 * rolesAvailable에 role.id가 있거나 비어 있으면 통과.
 */
function isRoleCompatible(role: Role, page: ManualIR['pages'][number]): boolean {
  const avail = page.rolesAvailable ?? []
  if (avail.length === 0) return true
  return avail.includes(role.id)
}

/**
 * vue-i18n 기본 localStorage 키를 세팅.
 * (프로젝트가 다른 전환 방식을 쓰면 config에서 오버라이드 가능하도록 후속 확장)
 */
async function injectLocalePreference(page: Page, localeCode: string, baseUrl: string): Promise<void> {
  // blank 페이지 상태에서 localStorage에 접근하려면 도메인 컨텍스트가 있어야 하므로,
  // 먼저 baseUrl의 빈 상태로 이동한 뒤 localStorage 세팅.
  try {
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 15000 })
    await page.evaluate((code) => {
      try {
        localStorage.setItem('locale', code)
        localStorage.setItem('i18n-locale', code)
        localStorage.setItem('vue-i18n-locale', code)
      } catch {
        /* cross-origin 등 */
      }
    }, localeCode)
  } catch {
    /* 초기 네비게이션 실패 시 무시 — capturePage가 다시 시도 */
  }
}

export { type PageCaptureResult } from './capture.js'
export { type ScrapedUIElement } from './dom.js'
export { type CapturedApi } from './network.js'
