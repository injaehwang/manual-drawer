/**
 * LLMProvider 추상화.
 *
 * 모든 LLM 호출은 이 인터페이스 뒤에서 이뤄진다.
 * 기본 구현은 Codex(OpenAI). 교체 가능: Claude, Gemini, 로컬, Mock.
 *
 * Mock 구현은:
 *   - API 키 없이 오프라인에서 파이프라인 검증용
 *   - 일관된 placeholder 문장 생성
 *   - 실제 사용 시에는 codex provider로 교체
 */

export interface LLMRequest {
  /** 재생성 캐시 키를 만들 때 쓰는 고유 id (prompt hash가 아니라 논리적 id) */
  id: string
  /** LLM에 넣을 시스템 프롬프트 */
  system: string
  /** 사용자 프롬프트 */
  user: string
  /** 출력 locale (LLM에게 어느 언어로 답할지) */
  locale: string
  /** 선호 최대 토큰 */
  maxTokens?: number
  /** 구조화 출력 JSON Schema (provider가 지원하면 사용) */
  jsonSchema?: unknown
}

export interface LLMResponse {
  id: string
  content: string
  /** JSON 출력 요구 시 파싱된 객체 */
  json?: unknown
  /** 사용된 provider 이름 */
  provider: string
  /** 사용된 모델 */
  model: string
  /** 토큰/비용 (있으면) */
  usage?: { inputTokens?: number; outputTokens?: number; estimatedUsd?: number }
}

export interface LLMProvider {
  readonly name: string
  readonly model: string
  generate(req: LLMRequest): Promise<LLMResponse>
}

/**
 * Mock — API 키 없이 파이프라인을 검증하기 위한 스텁.
 * 결정론적(동일 input → 동일 output) 출력.
 */
export class MockProvider implements LLMProvider {
  readonly name = 'mock'
  readonly model = 'mock-v1'

  async generate(req: LLMRequest): Promise<LLMResponse> {
    // 간단한 규칙:
    //   - id에 'page-description' 포함 → 라우트 기반 placeholder
    //   - id에 'task-name' 포함 → 단순 동사 조합
    //   - 그 외 → user 프롬프트의 앞머리 에코
    const reqAny = req as unknown as { id: string; locale: string; user: string }
    const ko = reqAny.locale === 'ko'

    if (reqAny.id.includes('page-description')) {
      const m = reqAny.user.match(/경로[:\s]+([^\s.]+)/) ?? reqAny.user.match(/route[:\s]+([^\s.]+)/i)
      const path = m?.[1] ?? '/'
      const content = ko
        ? `이 페이지는 \`${path}\` 경로의 화면이며, 이곳에서 사용자는 관련 작업을 확인·수행할 수 있습니다.`
        : `This page at \`${path}\` allows users to view and perform related actions.`
      return { id: req.id, content, provider: this.name, model: this.model }
    }

    if (reqAny.id.includes('task-name')) {
      return {
        id: req.id,
        content: ko ? '작업 수행하기' : 'Perform the task',
        provider: this.name,
        model: this.model
      }
    }

    // 기본
    return {
      id: req.id,
      content: ko ? '(mock 생성 내용)' : '(mock generated content)',
      provider: this.name,
      model: this.model
    }
  }
}

/**
 * provider 이름에서 구현체를 resolve.
 */
export async function resolveProvider(
  name: string | undefined,
  options: { apiKey?: string; model?: string } = {}
): Promise<LLMProvider> {
  const n = (name ?? 'mock').toLowerCase()
  if (n === 'mock') return new MockProvider()
  if (n === 'codex') {
    const { createCodexProvider } = await import('./codex.js')
    return createCodexProvider(options)
  }
  throw new Error(`Unknown LLM provider: ${name}`)
}
