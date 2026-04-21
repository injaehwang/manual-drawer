/**
 * LLM 프롬프트 템플릿.
 *
 * IR 조각 + locale → (system, user) 문자열 쌍.
 * 구조화된 필드(predicate name, classification)는 향후 jsonSchema로 보강 예정.
 */

import type { ManualIR } from '../schema/index.js'

type Page = ManualIR['pages'][number]

const SYSTEM_COMMON = `당신은 웹 앱의 사용자 매뉴얼을 쓰는 테크니컬 라이터입니다.
- 기술적 용어를 피하고 실제 사용자의 어휘로 설명합니다.
- 3~4 문장 내외, 군더더기 없이 명확하게.
- 코드블록, 헤더, 마크다운 리스트는 사용하지 마세요 (호출자가 알아서 감쌉니다).
- "이 페이지는..." 같은 상투적 시작은 피하고, 구체적인 사용자 가치로 시작합니다.`

export interface PageDescriptionInput {
  page: Page
  locale: string
  /** 이 페이지가 호출하는 API 경로 목록 (있으면) */
  apiPaths?: string[]
  /** 페이지의 UI 역할 분포 (있으면) */
  uiRoleCounts?: Record<string, number>
}

export function pageDescriptionPrompt(input: PageDescriptionInput): { system: string; user: string } {
  const { page, locale, apiPaths, uiRoleCounts } = input
  const title = page.title.value[locale] ?? page.title.value[Object.keys(page.title.value)[0] ?? ''] ?? page.id
  const pattern = page.route.pattern
  const roles = page.rolesAvailable?.join(', ') ?? '-'

  const context: string[] = []
  context.push(`경로: ${pattern}`)
  context.push(`제목: ${title}`)
  context.push(`허용 역할: ${roles}`)
  if (apiPaths && apiPaths.length > 0) {
    context.push(`호출 API: ${apiPaths.slice(0, 5).join(', ')}${apiPaths.length > 5 ? ', ...' : ''}`)
  }
  if (uiRoleCounts && Object.keys(uiRoleCounts).length > 0) {
    const summary = Object.entries(uiRoleCounts)
      .map(([k, v]) => `${k}×${v}`)
      .join(', ')
    context.push(`UI 요소: ${summary}`)
  }

  const user =
    locale === 'ko'
      ? `다음 정보를 기반으로 이 페이지의 목적·가치를 2~3 문장으로 설명해주세요.\n\n${context.join('\n')}`
      : `Based on the info below, describe this page's purpose and user value in 2-3 sentences.\n\n${context.join('\n')}`

  return { system: SYSTEM_COMMON, user }
}

export interface TaskNameInput {
  /** e2e 테스트 이름·Pinia action 이름 등 원 단서 */
  raw: string
  /** 시작 페이지 제목 */
  startPageTitle: string
  locale: string
}

export function taskNamePrompt(input: TaskNameInput): { system: string; user: string } {
  const user =
    input.locale === 'ko'
      ? `개발자가 붙인 단서 "${input.raw}"를 시작 페이지 "${input.startPageTitle}"의 문맥에서 사용자 친화적인 작업 이름(짧은 동사구)으로 번역해주세요. 1~6 단어.`
      : `Translate the developer hint "${input.raw}" into a user-friendly task name (short verb phrase) in the context of page "${input.startPageTitle}". 1-6 words.`
  return { system: SYSTEM_COMMON, user }
}

export interface PreconditionExplainInput {
  kind: string
  raw: string
  locale: string
}

export function preconditionPrompt(input: PreconditionExplainInput): { system: string; user: string } {
  const user =
    input.locale === 'ko'
      ? `전제조건 kind="${input.kind}", 원본="${input.raw}"를 사용자가 이해할 한 문장으로 풀어써주세요.`
      : `Rewrite the precondition kind="${input.kind}", raw="${input.raw}" as a single sentence users will understand.`
  return { system: SYSTEM_COMMON, user }
}
