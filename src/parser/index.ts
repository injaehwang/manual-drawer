/**
 * Parser 모듈 — 정적 분석 진입점.
 *
 * Vue/Nuxt 프로젝트의 소스에서 IR의 pages·components·i18n·apis 영역을 채운다.
 * 런타임 캡처(Collector) 없이도 동작하는 "최대치의 정적 정보" 수집이 목표.
 *
 * 파이프라인:
 *   1. 라우트 추출 (router/index.ts의 routes 배열 AST 또는 Nuxt pages/ 스캔)
 *   2. 컴포넌트 파싱 (SFC → props/events/slots/i18n 키/폼 스키마)
 *   3. i18n 로드 (locales JSON + $t() 사용처 AST 스캔)
 *   4. IR 단편 통합 (Route ↔ Component ↔ I18n 그래프)
 */

import { parseRoutes, type ParsedRoute } from './routes.js'
import { parseComponent, type ParsedComponent } from './components.js'
import { loadI18n, type LoadedI18n } from './i18n.js'
import { detect, type DetectResult } from '../detector/index.js'

export interface ParseOptions {
  projectRoot: string
  /** 이미 실행된 detect 결과 재사용. 없으면 내부에서 실행. */
  env?: DetectResult
}

export interface ParseResult {
  env: DetectResult
  routes: ParsedRoute[]
  components: ParsedComponent[]
  i18n: LoadedI18n
  warnings: string[]
}

export async function parse(opts: ParseOptions): Promise<ParseResult> {
  const env = opts.env ?? (await detect({ projectRoot: opts.projectRoot }))
  const warnings: string[] = []

  const routes = await parseRoutes({ projectRoot: opts.projectRoot, env, warnings })

  const componentPaths = new Set<string>()
  for (const r of routes) {
    for (const f of r.componentFiles) componentPaths.add(f)
  }

  const components: ParsedComponent[] = []
  for (const p of componentPaths) {
    try {
      components.push(await parseComponent(p, opts.projectRoot))
    } catch (err) {
      warnings.push(`Component parse failed: ${p} — ${(err as Error).message}`)
    }
  }

  const i18n = await loadI18n({ projectRoot: opts.projectRoot, env, warnings })

  return { env, routes, components, i18n, warnings }
}

export { type ParsedRoute } from './routes.js'
export { type ParsedComponent } from './components.js'
export { type LoadedI18n, type I18nEntry } from './i18n.js'
