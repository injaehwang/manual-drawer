/**
 * 네트워크 요청 캡처 → API 엔드포인트 그래프.
 *
 * page.on('request')로 모든 요청을 기록하고, fetch/XHR만 필터해 경로 정규화.
 */

import type { Page, Request } from 'playwright'

export interface CapturedApi {
  id: string
  method: string
  /** 프로젝트 baseUrl 제거, 동적 세그먼트 정규화 (:id) */
  path: string
  rawUrl: string
  pageUrl: string
  status?: number
  isApi: boolean
}

export function attachNetworkCollector(page: Page, baseUrl: string): { calls: CapturedApi[] } {
  const calls: CapturedApi[] = []

  page.on('request', (req: Request) => {
    const url = req.url()
    // 같은 origin만
    if (!url.startsWith(baseUrl) && !isCrossOriginApi(url)) return
    if (!isApiType(req.resourceType())) return

    const rel = url.startsWith(baseUrl) ? url.slice(baseUrl.length) : url
    const path = normalizeApiPath(rel)
    const pageUrl = page.url()

    calls.push({
      id: `${req.method()}:${path}`.toLowerCase(),
      method: req.method(),
      path,
      rawUrl: url,
      pageUrl,
      isApi: true
    })
  })

  page.on('response', async (resp) => {
    const url = resp.url()
    const found = calls.find((c) => c.rawUrl === url && c.status === undefined)
    if (found) found.status = resp.status()
  })

  return { calls }
}

function isApiType(t: string): boolean {
  return t === 'fetch' || t === 'xhr'
}

function isCrossOriginApi(url: string): boolean {
  // api. 또는 /api/ 패턴의 외부 호출도 포함
  return /\/api\//.test(url) || /\/graphql\b/.test(url)
}

/**
 * /users/42 → /users/:id, /users/abc-123 → /users/:id
 * UUID/숫자/slug 추정 세그먼트를 파라미터로 정규화.
 */
function normalizeApiPath(path: string): string {
  const [pathOnly, query] = path.split('?', 2)
  const segments = (pathOnly ?? '').split('/').map((seg) => {
    if (/^\d+$/.test(seg)) return ':id'
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg)) return ':uuid'
    if (/^[A-Za-z0-9]{10,}$/.test(seg) && /\d/.test(seg)) return ':id'
    return seg
  })
  return segments.join('/') + (query ? '?' + query : '')
}
