/**
 * manual.config.ts의 사용자 설정 타입.
 * IR에 들어가지 않고 정책만 담는다. Detector가 못 맞추는 부분.
 */

export type LLMProviderName = 'codex' | 'claude' | 'gemini' | 'custom'

export interface ManualConfig {
  /** 분석 대상 앱 경로 (monorepo 대응). 기본 '.' */
  appRoot?: string

  /** 출력 locale. 앱의 i18n 설정에서 자동 추출 후 override. */
  locales: string[]
  defaultLocale: string

  /** 사용자 role 정의. 최소 1개. */
  roles: RoleConfig[]

  /** 매뉴얼에서 제외할 라우트 glob 패턴. */
  exclude?: string[]

  /** 캡처 관련 설정. */
  capture?: CaptureConfig

  /** MSW + fixture 생성 설정. */
  fixtures?: FixturesConfig

  /** LLM 프로바이더 설정 (컨텐츠 저자 전용). */
  llm?: LLMConfig

  /** 출력 경로. */
  output?: OutputConfig

  /** 비용 상한. 예상치가 이를 넘으면 build 중단. */
  budget?: {
    maxUsd?: number
    maxTokens?: number
  }
}

export interface RoleConfig {
  id: string
  name?: Record<string, string>
  description?: Record<string, string>
  permissions?: string[]
  storageStatePath?: string
  credentialsRef?: string
  isAnonymous?: boolean
}

export interface CaptureConfig {
  mode?: 'dev' | 'preview' | 'build-preview'
  workers?: number
  viewports?: ViewportConfig[]
  /** 캡처 시 적용할 URL prefix (dev 서버 호스트). */
  baseUrl?: string
  /** 페이지당 최대 캡처 대기 시간 (ms). */
  timeout?: number
}

export interface ViewportConfig {
  name: string
  width: number
  height: number
  deviceScaleFactor?: number
  isMobile?: boolean
}

export interface FixturesConfig {
  strategy?: 'auto' | 'manual'
  states?: Array<'empty' | 'populated' | 'error' | 'loading'>
  /** 수동 fixture 디렉터리. `fixtures/` 기본. */
  dir?: string
}

export interface LLMConfig {
  provider?: LLMProviderName
  model?: string
  apiKeyRef?: string
  cache?: boolean
  /** custom provider 모듈 경로. provider: 'custom'일 때 필수. */
  customProviderPath?: string
}

export interface OutputConfig {
  md?: string
  /** Astro+Starlight scaffold (소스). `manual render`가 처음 한 번 생성하고 이후 재생성 시 `src/content/docs/_generated/`만 덮어씀. */
  scaffold?: string
  /** 최종 빌드된 HTML이 나갈 경로 (Astro outDir). */
  site?: string
  /** manual.ir.json 저장 경로. */
  ir?: string
  /** 스크린샷·기타 에셋. */
  assets?: string
}

/**
 * manual.config.ts에서 import해서 쓰는 헬퍼. 타입 안전성 + autocomplete 목적만.
 */
export function defineManualConfig(config: ManualConfig): ManualConfig {
  return config
}
