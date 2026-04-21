/**
 * IR의 Page 하나 → MDX 문자열 (locale별).
 *
 * 현재 범위(LLM 미연동, Collector 미연동):
 *   - frontmatter: title, description
 *   - 개요: placeholder (있으면 page.description.value[locale])
 *   - 접근 조건: preconditions 리스트
 *   - 화면 구성: uiInventory 있을 때만
 *   - 상태별: screenshots 있을 때만
 *   - 역할별 차이: rolesAvailable vs 전체 roles 비교
 *   - 관련 페이지: navigation.outgoing
 *   - 휴먼 편집 영역: HumanBlock placeholder
 */

import type { ManualIR } from '../schema/index.js'
import { buildHumanBlockMarker } from './merge.js'

type Page = ManualIR['pages'][number]
type Role = ManualIR['roles'][number]

export interface MdxPageInput {
  ir: ManualIR
  page: Page
  locale: string
}

export function renderPageMdx(input: MdxPageInput): string {
  const { ir, page, locale } = input

  const title = pick(page.title.value, locale) ?? page.id
  const description = page.description?.value ? pick(page.description.value, locale) : null

  const parts: string[] = []

  // frontmatter
  const frontmatter: Record<string, unknown> = { title }
  if (description) frontmatter.description = description
  parts.push('---')
  for (const [k, v] of Object.entries(frontmatter)) {
    parts.push(`${k}: ${yamlString(String(v))}`)
  }
  parts.push('---')
  parts.push('')

  // imports
  const imports = ['PageHero', 'Annotated', 'StateVariants', 'RoleMatrix', 'TaskList', 'HumanBlock', 'Precondition']
  for (const c of imports) {
    parts.push(`import ${c} from '@components/${c}.astro'`)
  }
  parts.push('')

  // PageHero (스크린샷 있으면)
  const heroScreenshot = firstScreenshot(ir, page, locale)
  if (heroScreenshot) {
    parts.push(
      `<PageHero screenshot=${jsxString(heroScreenshot.path)} alt=${jsxString(title)} role=${jsxString(heroScreenshot.roleId)} locale=${jsxString(heroScreenshot.locale)} state=${jsxString(heroScreenshot.state)} />`
    )
    parts.push('')
  }

  // 개요
  parts.push('## 개요')
  parts.push('')
  if (description) {
    parts.push(description)
  } else {
    parts.push(`이 페이지는 \`${page.route.pattern}\` 경로에 매핑됩니다.`)
    parts.push('')
    parts.push('*(상세 설명은 LLM 저자가 채울 예정)*')
  }
  parts.push('')

  // 접근 조건
  if (page.preconditions && page.preconditions.length > 0) {
    parts.push('## 접근 조건')
    parts.push('')
    const items = page.preconditions.map((pc) => ({
      kind: pc.kind,
      description: pick(pc.description ?? {}, locale) ?? pc.kind
    }))
    parts.push(`<Precondition items={${jsonExpr(items)}} />`)
    parts.push('')
  }

  // 라우트 파라미터
  if (page.route.params && page.route.params.length > 0) {
    parts.push('## URL 파라미터')
    parts.push('')
    parts.push('| 파라미터 | 타입 | 예시 |')
    parts.push('|---|---|---|')
    for (const p of page.route.params) {
      const type = p.type ?? 'unknown'
      const example = p.example ?? '—'
      parts.push(`| \`:${p.name}\` | ${type} | ${example} |`)
    }
    parts.push('')
  }

  // 화면 구성 (uiInventory) — 런타임 전까진 비어있을 가능성 큼
  if (page.uiInventory && page.uiInventory.length > 0) {
    parts.push('## 화면 구성')
    parts.push('')
    parts.push('*(uiInventory 기반 주석은 Collector 도입 후 자동 완성)*')
    parts.push('')
  }

  // Substates
  if (page.subStates && page.subStates.length > 0) {
    parts.push('## 서브 화면')
    parts.push('')
    for (const sub of page.subStates) {
      const subTitle = pick(sub.title ?? {}, locale) ?? sub.id
      parts.push(`### ${subTitle}`)
      parts.push('')
      parts.push(`유형: \`${sub.kind}\``)
      parts.push('')
    }
  }

  // 상태별 화면
  const stateShots = screenshotsForPage(ir, page, locale)
  if (stateShots.length > 1) {
    const variants = stateShots.map((s) => ({
      id: s.state,
      label: s.state,
      image: s.path
    }))
    parts.push('## 상태별 화면')
    parts.push('')
    parts.push(`<StateVariants variants={${jsonExpr(variants)}} />`)
    parts.push('')
  }

  // 역할별 차이
  const allRoleNames = ir.roles.map((r: Role) => pick(r.name ?? {}, locale) ?? r.id)
  const available = new Set(page.rolesAvailable)
  const accessRow = {
    feature: '이 페이지 접근',
    values: ir.roles.map((r) => (available.has(r.id) ? '✅' : '—'))
  }
  if (ir.roles.length > 1) {
    parts.push('## 역할별 차이')
    parts.push('')
    parts.push(`<RoleMatrix roles={${jsonExpr(allRoleNames)}} rows={${jsonExpr([accessRow])}} />`)
    parts.push('')
    parts.push('*(세부 UI 요소별 차이는 uiInventory 수집 후 자동 확장됩니다.)*')
    parts.push('')
  }

  // 관련 페이지
  if (page.navigation?.outgoing && page.navigation.outgoing.length > 0) {
    parts.push('## 관련 페이지')
    parts.push('')
    for (const to of page.navigation.outgoing) {
      parts.push(`- [${to}](../${to}/)`)
    }
    parts.push('')
  }

  // HumanBlock placeholder (항상 마지막에 하나)
  parts.push('<HumanBlock name="추가 설명">')
  parts.push(buildHumanBlockMarker('추가 설명', '*(여기에 자유롭게 내용을 작성하세요. 재생성 시 보존됩니다.)*'))
  parts.push('</HumanBlock>')
  parts.push('')

  return parts.join('\n')
}

// ---------- 헬퍼 ----------

function pick(map: Record<string, string>, locale: string): string | null {
  if (map[locale]) return map[locale]
  const fallback = Object.values(map)[0]
  return fallback ?? null
}

function firstScreenshot(
  ir: ManualIR,
  page: Page,
  locale: string
): { path: string; roleId: string; locale: string; state: string } | null {
  const shots = ir.screenshots ?? []
  const ids = new Set(page.screenshotIds ?? [])
  for (const s of shots) {
    if (!ids.has(s.id as string)) continue
    if (s.locale !== locale) continue
    return {
      path: `/${(s.path as string).replace(/^\/+/, '')}`,
      roleId: String(s.roleId),
      locale: String(s.locale),
      state: String(s.state)
    }
  }
  return null
}

function screenshotsForPage(
  ir: ManualIR,
  page: Page,
  locale: string
): Array<{ path: string; state: string }> {
  const shots = ir.screenshots ?? []
  const ids = new Set(page.screenshotIds ?? [])
  const matches = shots.filter((s) => ids.has(s.id as string) && s.locale === locale)
  return matches.map((s) => ({
    path: `/${(s.path as string).replace(/^\/+/, '')}`,
    state: String(s.state)
  }))
}

function yamlString(s: string): string {
  if (/[:#\[\]{}&*!|>'"%@`\n]/.test(s) || s.startsWith(' ') || s.endsWith(' ')) {
    return JSON.stringify(s)
  }
  return s
}

function jsxString(s: string): string {
  // MDX JSX attribute: double-quoted with escaping
  return JSON.stringify(s)
}

function jsonExpr(v: unknown): string {
  // JSX 속성 표현식의 "내부" 값만 반환. 호출자가 `attr={${jsonExpr(x)}}` 형태로 감싼다.
  return JSON.stringify(v)
}
