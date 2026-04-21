/**
 * 단일 페이지 캡처:
 *   - 네비게이션
 *   - 로드 대기
 *   - DOM 인벤토리 스크래핑
 *   - 네트워크 트레이스 수집
 *   - 스크린샷 저장
 */

import type { Page } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { scrapeUIInventory, type ScrapedUIElement } from './dom.js'
import { attachNetworkCollector, type CapturedApi } from './network.js'

export interface PageCaptureRequest {
  pageId: string
  /** 방문할 경로 (URL, 쿼리 포함 가능) */
  visitPath: string
  /** 라우트 파라미터 치환용 예시 */
  routeExample?: Record<string, string>
  roleId: string
  locale: string
  state: 'empty' | 'populated' | 'error' | 'loading' | 'custom'
}

export interface PageCaptureResult {
  pageId: string
  roleId: string
  locale: string
  state: string
  url: string
  screenshot: { id: string; path: string; bytes: number } | null
  ui: ScrapedUIElement[]
  apis: CapturedApi[]
  navigationsTook: number
  error?: string
}

export interface CaptureContext {
  baseUrl: string
  assetsDir: string
  /** scaffold 내부에서 서빙될 경로 prefix (public/ 하위 상대 경로). 보통 'screenshots' */
  assetsRelativePrefix: string
}

export async function capturePage(
  page: Page,
  req: PageCaptureRequest,
  ctx: CaptureContext
): Promise<PageCaptureResult> {
  const started = Date.now()
  const { calls } = attachNetworkCollector(page, ctx.baseUrl)

  const url = buildUrl(ctx.baseUrl, req.visitPath, req.routeExample)
  let navError: string | undefined

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 })
  } catch (err) {
    navError = (err as Error).message
  }

  // 로드 안정화 짧은 대기
  await page.waitForTimeout(500)

  let ui: ScrapedUIElement[] = []
  let screenshot: PageCaptureResult['screenshot'] = null

  if (!navError) {
    try {
      ui = await scrapeUIInventory(page)
    } catch (err) {
      navError = `DOM 스크레이핑 실패: ${(err as Error).message}`
    }

    // 스크린샷
    try {
      const shotId = `${req.pageId}-${req.roleId}-${req.locale}-${req.state}`
      const relativePath = `${ctx.assetsRelativePrefix}/${shotId}.png`
      const absPath = resolve(ctx.assetsDir, relativePath)
      await mkdir(dirname(absPath), { recursive: true })
      const buffer = await page.screenshot({ type: 'png', fullPage: false })
      await writeFile(absPath, buffer)
      screenshot = { id: shotId, path: relativePath, bytes: buffer.length }
    } catch (err) {
      navError = navError ?? `스크린샷 실패: ${(err as Error).message}`
    }
  }

  return {
    pageId: req.pageId,
    roleId: req.roleId,
    locale: req.locale,
    state: req.state,
    url,
    screenshot,
    ui,
    apis: calls,
    navigationsTook: Date.now() - started,
    error: navError
  }
}

function buildUrl(baseUrl: string, visitPath: string, example?: Record<string, string>): string {
  let path = visitPath
  if (example) {
    for (const [k, v] of Object.entries(example)) {
      path = path.replace(`:${k}`, encodeURIComponent(v))
    }
  }
  if (path.includes(':')) {
    // 예시가 없는 파라미터는 'sample'로 치환
    path = path.replace(/:(\w+)(\([^)]+\))?\*?/g, 'sample')
  }
  return baseUrl.replace(/\/$/, '') + (path.startsWith('/') ? path : `/${path}`)
}
