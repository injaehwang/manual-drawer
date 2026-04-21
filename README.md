# manual-drawer

Vue/Nuxt 앱의 **소스 코드 + 실행 중인 상태**를 함께 분석해 **최종 사용자용 매뉴얼**을 자동 생성하는 도구.

> 개발 중(Phase 1). 현재 공개된 기능: **프로젝트 환경 자동 감지 (`manual detect`)**.
> 파이프라인의 나머지(Collector / IR Builder / Author / Renderer)는 순차 공개 예정.

## 설치

### GitHub에서 직접 설치 (npm 배포 전)

```bash
# npm
npm install --save-dev github:injaehwang/manual-drawer

# pnpm
pnpm add -D github:injaehwang/manual-drawer

# yarn
yarn add -D github:injaehwang/manual-drawer
```

`prepare` 스크립트가 설치 시점에 TypeScript를 빌드합니다. Node 20 이상 필요.

### npm 배포 후 (예정)

```bash
npm install --save-dev manual-drawer
```

## 빠른 사용

대상 Vue/Nuxt 프로젝트 루트에서:

```bash
# 1. 환경 감지만 먼저 확인
npx manual detect

# 2. 설정 파일 초안 생성
npx manual init

# 3. 전체 매뉴얼 빌드 (WIP)
npx manual build
```

## CLI

| 명령 | 설명 |
|---|---|
| `manual detect [path]` | 프레임워크·번들러·상태관리·i18n·테스트 프레임워크 자동 감지 |
| `manual init [path]` | `manual.config.ts` 초안 생성 |
| `manual parse [path]` | 정적 분석 (라우트·컴포넌트·i18n) |
| `manual ir [path]` | IR(`manual.ir.json`) 구축 + 스키마 검증 |
| `manual auth-setup --role <id>` | 역할별 로그인 세션을 대화형으로 캡처 (브라우저 띄움) |
| `manual capture [path]` | Playwright로 role × locale 매트릭스 캡처 |
| `manual discover [path]` | E2E 테스트 + Pinia actions에서 사용자 Task 발견 |
| `manual author [path]` | LLM(mock/codex)으로 페이지 설명·산문 생성 |
| `manual render [path] [--build]` | IR → MDX + Starlight + Astro 빌드 |
| `manual build [path]` | 전체 파이프라인 (ir → discover → capture → author → render) |

전체 흐름:

```bash
# 처음 한 번만
npx manual init
npx manual auth-setup --role admin    # 브라우저에서 admin 로그인
npx manual auth-setup --role member

# 매뉴얼 생성·갱신
npx manual build
```

`--json`으로 결과 파이핑, `--help`로 각 명령 상세, `--skip capture,author`로 단계 생략.

## 라이브러리로 사용

```ts
import { detect, validateIR, defineManualConfig } from 'manual-drawer'

const result = await detect({ projectRoot: process.cwd() })
console.log(result.env.framework)       // 'vue'
console.log(result.env.metaFramework)   // 'nuxt' | null
console.log(result.warnings)             // string[]
```

설정 파일은 `manual-drawer`에서 제공하는 헬퍼를 사용합니다:

```ts
// manual.config.ts
import { defineManualConfig } from 'manual-drawer'

export default defineManualConfig({
  locales: ['ko', 'en'],
  defaultLocale: 'ko',
  roles: [{ id: 'anonymous', isAnonymous: true }],
  llm: { provider: 'codex', model: 'gpt-5-codex' }
})
```

## IR 스키마

모든 분석 결과는 **IR(Intermediate Representation)** JSON으로 표현됩니다.
파이프라인의 모든 레이어는 이 스키마만 읽고 씁니다.

- 스키마 파일: `schemas/ir.schema.json` (JSON Schema draft 2020-12)
- 타입: `import type { ManualIR, EnvInfo, Page, Task, ... } from 'manual-drawer/schema'`
- 검증: `import { validateIR } from 'manual-drawer/schema'`

```ts
import { validateIR } from 'manual-drawer/schema'

const result = await validateIR(someJsonData)
if (!result.valid) {
  for (const err of result.errors) {
    console.error(`${err.path}: ${err.message}`)
  }
}
```

## 아키텍처

```
Detector → Collector → IR Builder → Content Author(LLM) → Reviewer → Renderer → Watcher
  ↑           ↑            ↑              ↑                  ↑           ↑           ↑
  감지     정적+런타임   Task 그래프    LLM 산문 생성      VS Code     Starlight   증분 갱신
          +E2E 테스트                 (Codex 기본,        확장        (다국어·
                                      provider 교체 가능)            검색 내장)
```

**핵심 원칙:**

- **MD 조직 단위 = 1 라우트 : 1 파일** (`manual/pages/*.md`)
- **최종 HTML = 결정론적 SSG (Starlight)**, LLM은 컨텐츠 저자만
- **DOM 식별자 = `data-source-loc`** (Vite 플러그인 주입). CSS 셀렉터 의존 제거
- **Task 발견**: E2E 테스트 → Pinia actions → 폼 submit → API 클러스터 (교차검증)
- **role × locale × state 매트릭스**로 캡처
- **증분 갱신 기본**. 사람이 수정한 MD 블록은 마커로 보존

## 지원 범위 (Phase 1)

| 지원 | 후속 Phase |
|---|---|
| Vue 3 (`<script setup>` + Composition API) | Vue 2, Options API (Phase 1.5) |
| Vite | Webpack, Rollup, Rspack (Phase 2) |
| Vue Router 4 / Nuxt 3 file-based | 커스텀 라우팅 |
| Pinia | Vuex (Phase 1.5) |
| vue-i18n v9+, @nuxtjs/i18n | 커스텀 i18n |
| React + Next.js | Phase 2 |
| Svelte / Angular | 추후 |

## 개발

```bash
git clone https://github.com/injaehwang/manual-drawer.git
cd manual-drawer
npm install          # prepare가 gen:types + build 실행
npm run dev          # watch 모드
npm run typecheck
npm run cli -- detect ./fixtures/vue3-spa-pinia
```

### IR 스키마 변경 시

```bash
npm run gen:types    # schemas/ir.schema.json → src/schema/types.generated.ts
npm run build
```

## 기여

진행 중인 설계 문서는 [docs/](docs/) (예정)에 있습니다. 현재는 이슈로 논의하세요.

## 라이선스

MIT © injaehwang
