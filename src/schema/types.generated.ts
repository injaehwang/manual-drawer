/* eslint-disable */
/**
 * AUTO-GENERATED FILE — DO NOT EDIT
 *
 * Source: schemas/ir.schema.json
 * Regenerate: npm run gen:types
 */

/**
 * manual-drawer의 중간 표현. 모든 분석 결과가 이 구조로 통합되며, 하위 모든 레이어(Author/Reviewer/Renderer)는 이 계약만 읽는다. 단일 파일(manual.ir.json) 또는 분할 저장(ir/index.json + ir/pages/{id}.json 등) 모두 지원.
 */
export interface ManualIR {
  metadata: Metadata
  env: EnvInfo
  /**
   * 매뉴얼이 출력될 locale 목록. 첫 번째가 기본. 앱의 i18n 설정에서 자동 추출되며 수동 추가 가능.
   *
   * @minItems 1
   */
  locales: [Locale, ...Locale[]]
  /**
   * 캡처·매뉴얼 분기의 기준이 되는 사용자 역할. 최소 1개. 익명 사용자만 있는 앱은 [{ id: 'anonymous' }] 한 개로.
   *
   * @minItems 1
   */
  roles: [Role, ...Role[]]
  /**
   * 매뉴얼의 MD 파일 1:1 대응 단위. 라우트와 거의 일치하지만 라우트 파라미터 variant는 같은 페이지로 묶일 수 있다.
   */
  pages: Page[]
  /**
   * 여러 단계로 구성된 사용자 작업. startPageId의 MD에 주로 실리고 다른 페이지에서 cross-reference.
   */
  tasks?: Task[]
  /**
   * Vue SFC 카탈로그. 페이지를 구성하는 논리적 조각. 매뉴얼 본문에는 직접 노출되지 않지만 UIElement의 sourceLoc 해석에 쓰인다.
   */
  components?: Component[]
  /**
   * i18n 키와 각 locale의 실제 렌더 문자열. 정적 AST(키 존재) + 런타임(실제 렌더 값) 결합.
   */
  i18n?: I18NEntry[]
  /**
   * 감지된 API 엔드포인트. OpenAPI/GraphQL/tRPC 스키마 또는 AST/네트워크 트레이스에서 유래.
   */
  apis?: ApiEndpoint[]
  /**
   * 모든 스크린샷 메타데이터. 실제 이미지는 assets/screenshots/ 아래 저장.
   */
  screenshots?: Screenshot[]
  /**
   * MSW 핸들러에 연결된 fixture 데이터 레지스트리. state matrix (empty/populated/error) 포함.
   */
  fixtures?: Fixture[]
  /**
   * 자동 감지가 불확실했거나 LLM이 추측한 값의 목록. 휴먼 리뷰 대상을 표시한다.
   */
  assumptions?: Assumption[]
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Metadata".
 */
export interface Metadata {
  /**
   * 이 IR 스키마의 버전. 호환성 판단용.
   */
  schemaVersion: string
  /**
   * manual-drawer 도구 버전
   */
  toolVersion: string
  generatedAt: string
  /**
   * 분석 시점의 git commit SHA (있으면)
   */
  sourceCommit?: string
  /**
   * 분석 대상 프로젝트 루트 경로
   */
  projectRoot: string
  /**
   * 소스 파일 전체의 집계 해시. 증분 갱신 판단용. (hex)
   */
  totalContentHash?: string
  /**
   * true면 이 IR은 index이고 pages/components 등은 별도 파일에 분할 저장됨.
   */
  splitMode?: boolean
}
/**
 * Detector 결과. 후속 레이어가 프레임워크 분기를 결정할 때 참조.
 *
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "EnvInfo".
 */
export interface EnvInfo {
  framework: 'vue' | 'react' | 'svelte' | 'solid' | 'angular' | 'unknown'
  /**
   * semver
   */
  frameworkVersion: string
  metaFramework: 'nuxt' | 'next' | 'remix' | 'sveltekit' | 'astro' | null
  metaFrameworkVersion: string | null
  bundler: 'vite' | 'webpack' | 'rollup' | 'rspack' | 'turbopack' | 'unknown'
  bundlerVersion: string | null
  stateManagement: 'pinia' | 'vuex' | 'redux' | 'zustand' | 'jotai' | 'mobx' | 'none' | null
  i18nLibrary: 'vue-i18n' | '@nuxtjs/i18n' | 'react-intl' | 'i18next' | 'lingui' | 'none' | null
  /**
   * 다국어 라우팅 전략. @nuxtjs/i18n 설정에서 추출.
   */
  i18nStrategy: 'prefix' | 'prefix_except_default' | 'no_prefix' | 'domain' | null
  /**
   * E2E task 발견용. cypress, playwright, vitest-browser 등.
   */
  testFrameworks: (
    | 'cypress'
    | 'playwright'
    | 'nightwatch'
    | 'vitest'
    | 'jest'
    | 'testing-library'
  )[]
  packageManager: 'npm' | 'pnpm' | 'yarn' | 'bun' | 'unknown'
  typescript: boolean
  /**
   * 모노레포 감지 결과. 감지 안 됐으면 kind: 'none'.
   */
  monorepo: {
    kind:
      | 'none'
      | 'pnpm-workspaces'
      | 'npm-workspaces'
      | 'yarn-workspaces'
      | 'nx'
      | 'turborepo'
      | 'lerna'
    /**
     * 모노레포 내 분석 대상 앱의 상대 경로
     */
    appEntry: string | null
  }
  /**
   * 발견된 API 스키마 파일들. MSW 핸들러 생성의 1순위 입력.
   */
  apiSchemaSources: {
    kind: 'openapi' | 'swagger' | 'graphql' | 'trpc' | 'json-schema'
    path: string
    version?: string | null
  }[]
  /**
   * Playwright가 붙는 대상. 기본은 vite build 후 preview로 결정론 보장.
   */
  captureMode: 'preview' | 'dev' | 'build-preview'
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Locale".
 */
export interface Locale {
  /**
   * BCP 47 subset (ko, en, en-US 등)
   */
  code: string
  /**
   * 휴먼이 읽는 이름 (한국어, English 등)
   */
  name?: string
  isDefault?: boolean
  rtl?: boolean
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Role".
 */
export interface Role {
  id: string
  name?: LocalizedString
  description?: LocalizedString
  /**
   * 자유 형식 권한 태그. 앱 내부의 role 체계와 매핑하기 위한 용도.
   */
  permissions?: string[]
  /**
   * Playwright storageState JSON 파일 경로. 로그인 상태 재사용.
   */
  storageStatePath?: string | null
  /**
   * env var 이름(예: MANUAL_ADMIN_CREDENTIALS). 자격증명 자체는 IR에 절대 담지 않는다.
   */
  credentialsRef?: string | null
  isAnonymous?: boolean
}
/**
 * locale 키를 가진 문자열 맵. 최소 기본 locale 하나는 포함.
 *
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "LocalizedString".
 */
export interface LocalizedString {
  /**
   * This interface was referenced by `LocalizedString`'s JSON-Schema definition
   * via the `patternProperty` "^[a-z]{2}(-[A-Z]{2})?$".
   */
  [k: string]: string
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Page".
 */
export interface Page {
  /**
   * 파일 경로 기반 안정 식별자. 예: 'users.[id]' → 'users-id-detail'
   */
  id: string
  route: Route
  /**
   * 이 라우트를 구성하는 컴포넌트 파일들. Nuxt는 pages/ + layouts/ + middleware, SPA는 라우트 import 체인.
   */
  sourceFiles?: string[]
  title: {
    /**
     * 제목의 출처. human이 가장 신뢰, llm은 assumption으로 플래그됨.
     */
    source: 'heading' | 'route' | 'document' | 'i18n' | 'llm' | 'human'
    value: LocalizedString
  }
  /**
   * 이 페이지의 목적을 설명하는 요약. LLM 생성 가능. 매뉴얼 MD의 첫 문단이 됨.
   */
  description?: {
    source?: 'llm' | 'human' | 'heading'
    value?: LocalizedString
  }
  /**
   * 이 페이지에 접근 가능한 role 목록
   */
  rolesAvailable: string[]
  preconditions?: Precondition[]
  /**
   * 이 페이지의 인터랙티브 UI 요소 목록. source-loc 기준으로 안정적.
   */
  uiInventory?: UIElement[]
  /**
   * 이 페이지에서 '시작'되는 task 목록 (MD에 본문으로 실림)
   */
  taskIds?: string[]
  /**
   * 이 페이지를 경유하지만 다른 페이지에서 시작된 task 목록 (cross-reference로만 언급)
   */
  referencedByTaskIds?: string[]
  subStates?: SubState[]
  /**
   * 라우트 그래프 엣지. 매뉴얼의 '이전/다음' 링크 생성용.
   */
  navigation?: {
    incoming?: string[]
    outgoing?: string[]
  }
  /**
   * 이 페이지가 호출하는 API endpoint id들
   */
  apiIds?: string[]
  /**
   * 이 페이지에 속한 스크린샷 id들 (role × locale × state 조합)
   */
  screenshotIds?: string[]
  /**
   * sourceFiles + 주요 의존성의 집계 해시. 변경 감지용.
   */
  contentHash: string
  /**
   * 출력 MD 파일 경로 (locale별 변환은 Renderer가 처리)
   */
  mdPath?: string
  /**
   * 본문 산문이 LLM으로 생성됐는지. true면 휴먼 리뷰 대상.
   */
  llmAuthored?: boolean
  /**
   * manual.config.ts의 exclude 규칙에 걸렸거나 디버그 라우트.
   */
  excludeFromManual?: boolean
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Route".
 */
export interface Route {
  /**
   * 라우트 패턴. SPA: '/users/:id', Nuxt: '/users/[id]' → 정규화해서 :id 형식으로.
   */
  pattern: string
  params?: ParamSpec[]
  matches?: 'exact' | 'prefix' | 'regex'
  /**
   * Nuxt의 middleware 체인 또는 SPA의 beforeEach 가드에서 추출
   */
  middleware?: string[]
  /**
   * Nuxt layout 이름
   */
  layout?: string | null
  isCatchAll?: boolean
  /**
   * i18n 라우팅이 있으면 'ko', 'en' 등. 없으면 null.
   */
  localePrefix?: string | null
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "ParamSpec".
 */
export interface ParamSpec {
  name: string
  type?: 'string' | 'number' | 'uuid' | 'slug' | 'unknown'
  required?: boolean
  /**
   * 캡처 시 사용할 예시 값
   */
  example?: string | number
  description?: LocalizedString
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Precondition".
 */
export interface Precondition {
  kind: 'auth' | 'role' | 'feature-flag' | 'state' | 'navigation' | 'data'
  description: LocalizedString
  /**
   * 이 precondition을 만족시키는 참조 (role id, task id, flag 이름 등)
   */
  satisfiedBy?: {
    type?: 'role' | 'task' | 'flag' | 'fixture'
    id?: string
  }
  /**
   * false면 매뉴얼에 '권장되지만 필수 아님'으로 표기
   */
  strict?: boolean
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "UIElement".
 */
export interface UIElement {
  /**
   * 페이지 내 안정 식별자. sourceLoc 기반 해시.
   */
  id: string
  sourceLoc: SourceLoc
  /**
   * ARIA role 기반 분류 (+ 자주 쓰는 Vue UI 패턴)
   */
  role:
    | 'button'
    | 'link'
    | 'input'
    | 'textarea'
    | 'select'
    | 'checkbox'
    | 'radio'
    | 'form'
    | 'image'
    | 'heading'
    | 'region'
    | 'navigation'
    | 'main'
    | 'search'
    | 'menu'
    | 'menuitem'
    | 'tab'
    | 'tabpanel'
    | 'dialog'
    | 'alertdialog'
    | 'tooltip'
    | 'list'
    | 'listitem'
    | 'table'
    | 'row'
    | 'cell'
    | 'progressbar'
    | 'switch'
    | 'combobox'
    | 'listbox'
    | 'option'
    | 'tree'
    | 'treeitem'
    | 'slider'
    | 'spinbutton'
    | 'separator'
    | 'status'
    | 'alert'
    | 'banner'
    | 'contentinfo'
    | 'complementary'
    | 'custom'
  accessibleName?: {
    source:
      | 'aria-label'
      | 'aria-labelledby'
      | 'label'
      | 'i18n'
      | 'text'
      | 'placeholder'
      | 'alt'
      | 'llm'
    value: LocalizedString
    i18nKey?: string | null
  }
  actionType?:
    | 'submit'
    | 'reset'
    | 'navigate'
    | 'open'
    | 'close'
    | 'toggle'
    | 'select'
    | 'create'
    | 'delete'
    | 'edit'
    | 'save'
    | 'cancel'
    | 'confirm'
    | 'upload'
    | 'download'
    | 'search'
    | 'filter'
    | 'sort'
    | 'custom'
    | null
  /**
   * 버튼/링크가 어디로 이동하는지. 내부는 pageId, 외부는 url.
   */
  navigatesTo?: {
    pageId?: string | null
    url?: string | null
    opensSubStateId?: string | null
  }
  /**
   * 이 요소가 어떤 상태를 제어/표시하는지. Pinia store·props·composable 추적 결과.
   */
  boundState?: {
    piniaStore?: string | null
    piniaField?: string | null
    prop?: string | null
  }
  /**
   * 폼 요소인 경우의 유효성 스키마. Zod/Yup/VeeValidate에서 추출.
   */
  validation?: {
    /**
     * JSON Schema 직렬화본
     */
    schema?: string
    library?: 'zod' | 'yup' | 'vee-validate' | 'valibot' | 'ajv' | 'custom'
    required?: boolean
  }
  /**
   * 이 요소를 조작했을 때 발생하는 API 호출들
   */
  triggersApiIds?: string[]
}
/**
 * 소스 코드 위치. Vite 플러그인이 런타임에 주입하는 data-source-loc 값과 일치.
 *
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "SourceLoc".
 */
export interface SourceLoc {
  /**
   * 프로젝트 루트 기준 상대 경로
   */
  file: string
  line: number
  col?: number
  /**
   * 포함 컴포넌트 이름(PascalCase)
   */
  componentName?: string
}
/**
 * URL이 바뀌지 않는 페이지 내 상태 (모달, 드로어, 탭, ?query=). 별도 MD 파일로 분리되지 않고 부모 페이지 MD에 포함.
 *
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "SubState".
 */
export interface SubState {
  id: string
  kind: 'modal' | 'drawer' | 'dialog' | 'tab' | 'query-tab' | 'expand' | 'step'
  /**
   * 이 sub-state를 여는 UI 요소
   */
  triggerUIElementId?: string | null
  title?: LocalizedString
  uiInventory?: UIElement[]
  screenshotIds?: string[]
  /**
   * query-tab 유형일 때의 쿼리 키 (예: 'tab')
   */
  queryParam?: string | null
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Task".
 */
export interface Task {
  id: string
  humanName: LocalizedString
  description?: LocalizedString
  /**
   * 이 task가 어디서 발견됐는지. e2e가 가장 신뢰, llm이 가장 assumption.
   */
  source: 'e2e' | 'pinia' | 'form' | 'api-cluster' | 'manual' | 'llm'
  /**
   * 교차검증 소스 개수 비례. 0.5 미만이면 assumption으로 플래그.
   */
  confidence: number
  /**
   * @minItems 1
   */
  steps: [TaskStep, ...TaskStep[]]
  /**
   * 매뉴얼 본문이 실릴 페이지
   */
  startPageId: string
  /**
   * 완료 후 도달 페이지
   */
  endPageId?: string | null
  referencedPageIds?: string[]
  rolesRequired?: string[]
  preconditions?: Precondition[]
  tags?: string[]
  /**
   * 예상 소요 초. E2E 테스트 실행 시간에서 유추.
   */
  estimatedDuration?: number | null
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "TaskStep".
 */
export interface TaskStep {
  order: number
  kind: 'navigate' | 'interact' | 'input' | 'wait' | 'verify' | 'decision'
  description: LocalizedString
  pageId: string
  subStateId?: string | null
  uiElementId?: string | null
  /**
   * input 단계에서 예시로 보여줄 값. PII 주의.
   */
  inputValue?: string | number | boolean | null
  expectedOutcome?: LocalizedString
  screenshotId?: string | null
  /**
   * 이 단계에서 분기 가능한 경우 (예: '실패 시 에러 처리')
   */
  alternativeBranches?: {
    condition?: LocalizedString
    nextStepOrder?: number
  }[]
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Component".
 */
export interface Component {
  id: string
  name: string
  filePath: string
  kind: 'page' | 'layout' | 'component' | 'composable' | 'store' | 'middleware' | 'plugin'
  props?: PropDef[]
  events?: EventDef[]
  slots?: SlotDef[]
  /**
   * Vue 스크립트 유형
   */
  scriptKind?: 'setup' | 'options' | 'class' | 'functional'
  usedByPageIds?: string[]
  usedByComponentIds?: string[]
  i18nKeysUsed?: string[]
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "PropDef".
 */
export interface PropDef {
  name: string
  type?: string
  required?: boolean
  /**
   * 기본값. JSON 스칼라 또는 직렬화된 표현.
   */
  default?: string | number | boolean | null
  description?: LocalizedString
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "EventDef".
 */
export interface EventDef {
  name: string
  payloadType?: string | null
  description?: LocalizedString
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "SlotDef".
 */
export interface SlotDef {
  /**
   * 기본 슬롯이면 'default'
   */
  name: string
  scopedProps?: string[]
  description?: LocalizedString
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "I18nEntry".
 */
export interface I18NEntry {
  /**
   * 예: 'user.greeting'
   */
  key: string
  namespace?: string | null
  /**
   * locale 코드 → 번역 문자열. 누락된 locale은 fallback 대상.
   */
  translations: {
    /**
     * This interface was referenced by `undefined`'s JSON-Schema definition
     * via the `patternProperty` "^[a-z]{2}(-[A-Z]{2})?$".
     */
    [k: string]: string
  }
  hasInterpolation?: boolean
  interpolationVars?: string[]
  pluralization?: boolean
  usedIn?: SourceLoc[]
  /**
   * translations에 빠진 locale 코드. 매뉴얼 빌드 시 경고.
   */
  missingLocales?: string[]
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "ApiEndpoint".
 */
export interface ApiEndpoint {
  id: string
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS'
  /**
   * 예: '/api/users/:id'
   */
  path: string
  params?: ParamSpec[]
  queryParams?: ParamSpec[]
  /**
   * JSON Schema 객체 그대로 임베드
   */
  requestSchema?: {} | null
  responseSchema?: {} | null
  usedByPageIds?: string[]
  /**
   * 이 endpoint에 연결된 fixture (state별)
   */
  fixtureIds?: string[]
  source: 'openapi' | 'graphql' | 'trpc' | 'ast-scan' | 'network-trace'
  authRequired?: boolean
  description?: LocalizedString
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Screenshot".
 */
export interface Screenshot {
  id: string
  pageId: string
  subStateId?: string | null
  roleId: string
  locale: string
  state: 'empty' | 'populated' | 'error' | 'loading' | 'custom'
  customStateName?: string | null
  viewport?: {
    width: number
    height: number
    deviceScaleFactor?: number
    isMobile?: boolean
  }
  /**
   * assets/screenshots/ 이하 상대 경로
   */
  path: string
  format?: 'png' | 'webp' | 'jpg'
  annotations?: Annotation[]
  capturedAt: string
  /**
   * 캡처 시점의 관련 소스 해시. 변경 시 재캡처 필요.
   */
  sourceHash?: string
  /**
   * 이미지 파일 자체의 해시. diff 판단용.
   */
  fileHash?: string
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Annotation".
 */
export interface Annotation {
  uiElementId: string
  box: {
    x: number
    y: number
    width: number
    height: number
  }
  label?: LocalizedString
  kind?: 'highlight' | 'step-number' | 'callout' | 'redact'
  /**
   * task step과 연결 시 번호
   */
  stepOrder?: number | null
}
/**
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Fixture".
 */
export interface Fixture {
  id: string
  /**
   * 연결된 ApiEndpoint id
   */
  apiId: string
  /**
   * 이 fixture가 시뮬레이션하는 상태
   */
  state: 'empty' | 'populated' | 'error' | 'loading' | 'custom'
  customStateName?: string | null
  /**
   * fixtures/ 이하 상대 경로
   */
  path: string
  source?: 'schema-derived' | 'ast-inferred' | 'llm-generated' | 'human-edited'
  /**
   * HTTP 상태 (error 상태 구분용)
   */
  status?: number
  /**
   * 응답 지연 ms. loading 상태 캡처용.
   */
  delay?: number | null
  /**
   * true면 자동 재생성 시 건드리지 않음
   */
  humanLocked?: boolean
}
/**
 * 자동 추출이 불확실한 지점. 휴먼 리뷰 표적.
 *
 * This interface was referenced by `ManualIR`'s JSON-Schema
 * via the `definition` "Assumption".
 */
export interface Assumption {
  id: string
  kind:
    | 'task-name'
    | 'task-steps'
    | 'page-title'
    | 'page-description'
    | 'precondition'
    | 'role-mapping'
    | 'i18n-fallback'
    | 'route-purpose'
    | 'ui-label'
    | 'api-purpose'
    | 'fixture-data'
    | 'screenshot-annotation'
  subject: {
    type: 'page' | 'task' | 'ui' | 'role' | 'api' | 'i18n' | 'fixture' | 'screenshot'
    id: string
  }
  /**
   * 왜 assumption인지 설명 (영어 고정, 리뷰어가 읽음)
   */
  description: string
  /**
   * LLM이 추측한 값. 휴먼이 그대로 승인 가능.
   */
  suggestedValue?: string | {} | unknown[] | number | boolean | null
  confidence: number
  reviewStatus?: 'pending' | 'approved' | 'modified' | 'rejected'
  reviewedBy?: string | null
  reviewedAt?: string | null
}
