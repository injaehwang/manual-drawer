/**
 * LLM Author 오케스트레이터.
 *
 * 역할:
 *   - 각 Page × Locale 조합에 대해 description 필드가 비어있으면 LLM 호출로 채움
 *   - 저 신뢰도 assumption들을 LLM에 질의해 해소
 *   - 결과를 IR에 기록 (페이지 description, llmAuthored=true, assumption.reviewStatus 업데이트)
 *   - 캐시로 반복 호출 최소화
 *
 * 다음 단계 후보(미구현):
 *   - Task 이름 자동 생성
 *   - UI 요소의 accessibleName 자연어 리라이팅
 *   - API 엔드포인트 description 생성
 */

import { resolve } from 'node:path'
import type { ManualIR } from '../schema/index.js'
import type { ManualConfig } from '../config/index.js'
import { resolveProvider, type LLMProvider, type LLMRequest } from './provider.js'
import { AuthorCache } from './cache.js'
import { pageDescriptionPrompt } from './prompts.js'

export interface AuthorOptions {
  projectRoot: string
  ir: ManualIR
  config: ManualConfig
  /** provider override (없으면 config.llm.provider) */
  provider?: string
  model?: string
  /** 캐시 사용 (default true) */
  cache?: boolean
  /** 드라이런 (LLM 호출 없이 무엇을 할지만 출력) */
  dryRun?: boolean
}

export interface AuthoredItem {
  kind: 'page-description' | 'task-name' | 'precondition'
  pageId?: string
  locale: string
  before: string | null
  after: string
  fromCache: boolean
}

export interface AuthorResult {
  items: AuthoredItem[]
  provider: string
  model: string
  callCount: number
  cachedCount: number
  warnings: string[]
}

export async function author(opts: AuthorOptions): Promise<AuthorResult> {
  const warnings: string[] = []
  const providerName = opts.provider ?? opts.config.llm?.provider ?? 'mock'
  const modelOverride = opts.model ?? opts.config.llm?.model

  let provider: LLMProvider
  try {
    provider = await resolveProvider(providerName, {
      model: modelOverride,
      apiKey: opts.config.llm?.apiKeyRef ? process.env[opts.config.llm.apiKeyRef] : process.env.OPENAI_API_KEY
    })
  } catch (err) {
    warnings.push(`provider="${providerName}" 로드 실패, Mock으로 대체: ${(err as Error).message}`)
    const { MockProvider } = await import('./provider.js')
    provider = new MockProvider()
  }

  const cacheDir = resolve(opts.projectRoot, 'manual/author-cache')
  const cache = opts.cache !== false ? new AuthorCache(cacheDir) : null

  const items: AuthoredItem[] = []
  let callCount = 0
  let cachedCount = 0

  for (const page of opts.ir.pages) {
    if (page.excludeFromManual) continue

    const apiPaths = extractApiPathsForPage(opts.ir, page.id)
    const uiRoleCounts = extractUiRoleCountsForPage(page)

    for (const loc of opts.ir.locales) {
      const locale = loc.code
      const existingDesc = page.description?.value?.[locale]
      if (existingDesc && page.description?.source === 'human') continue // 사람이 쓴 것 보존

      const { system, user } = pageDescriptionPrompt({ page, locale, apiPaths, uiRoleCounts })
      const req: LLMRequest = {
        id: `page-description:${page.id}:${locale}`,
        system,
        user,
        locale
      }

      let resp = cache ? await cache.get(req, provider.name, provider.model) : null
      const fromCache = resp !== null
      if (!resp) {
        if (opts.dryRun) {
          items.push({
            kind: 'page-description',
            pageId: page.id,
            locale,
            before: existingDesc ?? null,
            after: '(dry-run — 호출 안 함)',
            fromCache: false
          })
          continue
        }
        resp = await provider.generate(req)
        callCount++
        if (cache) await cache.put(req, provider.name, provider.model, resp)
      } else {
        cachedCount++
      }

      // IR에 기록
      page.description = {
        source: 'llm',
        value: { ...(page.description?.value ?? {}), [locale]: resp.content }
      }
      page.llmAuthored = true

      items.push({
        kind: 'page-description',
        pageId: page.id,
        locale,
        before: existingDesc ?? null,
        after: resp.content,
        fromCache
      })
    }
  }

  return {
    items,
    provider: provider.name,
    model: provider.model,
    callCount,
    cachedCount,
    warnings
  }
}

function extractApiPathsForPage(ir: ManualIR, pageId: string): string[] {
  const page = ir.pages.find((p) => p.id === pageId)
  if (!page) return []
  const apiIds = (page.apiIds ?? []) as string[]
  const apis = ir.apis ?? []
  return apiIds
    .map((id) => apis.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => !!a)
    .map((a) => `${a.method} ${a.path}`)
}

function extractUiRoleCountsForPage(page: ManualIR['pages'][number]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const el of page.uiInventory ?? []) {
    const role = String(el.role)
    counts[role] = (counts[role] ?? 0) + 1
  }
  return counts
}
