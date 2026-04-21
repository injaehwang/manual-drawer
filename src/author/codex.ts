/**
 * Codex SDK 기반 LLMProvider.
 *
 * @openai/codex-sdk는 런타임에 동적 import된다 — 패키지가 설치돼 있지 않거나 API 키가 없으면
 * 실행 시점에 친절한 에러를 던지고 그 외의 환경에는 영향을 주지 않는다.
 *
 * 참고: codex-sdk는 내부적으로 OpenAI Responses API를 호출한다.
 * 환경변수: OPENAI_API_KEY 또는 options.apiKey
 */

import type { LLMProvider, LLMRequest, LLMResponse } from './provider.js'

export interface CodexProviderOptions {
  apiKey?: string
  model?: string
}

export async function createCodexProvider(opts: CodexProviderOptions): Promise<LLMProvider> {
  const apiKey = opts.apiKey ?? process.env.OPENAI_API_KEY
  const model = opts.model ?? 'gpt-5-codex'

  if (!apiKey) {
    throw new Error(
      'Codex provider는 OPENAI_API_KEY가 필요합니다. env var로 설정하거나 manual.config.ts의 llm.apiKeyRef를 지정하세요.'
    )
  }

  type CodexSdk = {
    Codex: new (opts: { apiKey: string }) => {
      startThread: () => { run: (prompt: string) => Promise<{ finalResponse: string }> }
    }
  }
  let sdk: CodexSdk
  try {
    // 선택 의존성: 변수 경유로 dynamic import해서 TS가 컴파일 시점에 해석하지 않도록.
    const moduleName = '@openai/codex-sdk'
    sdk = (await import(moduleName)) as CodexSdk
  } catch (err) {
    throw new Error(
      `@openai/codex-sdk 모듈을 로드할 수 없습니다. 설치: npm install @openai/codex-sdk\n원인: ${(err as Error).message}`
    )
  }

  const client = new sdk.Codex({ apiKey })

  return {
    name: 'codex',
    model,
    async generate(req: LLMRequest): Promise<LLMResponse> {
      const thread = client.startThread()
      const prompt = buildPrompt(req)
      const result = await thread.run(prompt)
      return {
        id: req.id,
        content: result.finalResponse,
        provider: 'codex',
        model
      }
    }
  }
}

function buildPrompt(req: LLMRequest): string {
  return [
    `System: ${req.system}`,
    '',
    `Locale: ${req.locale}`,
    '',
    `User: ${req.user}`,
    '',
    req.jsonSchema
      ? `Output: 아래 JSON Schema에 맞춰 JSON만 반환하세요.\n${JSON.stringify(req.jsonSchema, null, 2)}`
      : 'Output: 설명문(산문)만 반환하세요. 코드블록이나 헤더 없이.'
  ].join('\n')
}
