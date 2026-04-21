/**
 * Detector: 프로젝트 환경 자동 감지.
 *
 * 입력: 프로젝트 루트 경로
 * 출력: IR의 env 영역 + 경고·미지원 항목 리스트
 *
 * 감지는 순서대로:
 *   1. package.json 읽기
 *   2. 모노레포 탐지 (상위로 거슬러 올라가며 workspace 설정 검색)
 *   3. 프레임워크 판별 (framework + version)
 *   4. 메타프레임워크 (Nuxt/Next 등)
 *   5. 번들러 (Vite/Webpack/...)
 *   6. 상태관리 / i18n / 테스트 프레임워크
 *   7. API 스키마 소스 스캔
 *   8. TypeScript 여부
 *   9. 패키지 매니저 (lock 파일 검사)
 */

import { readFile, access } from 'node:fs/promises'
import { constants as fsConstants } from 'node:fs'
import { resolve, dirname, relative } from 'node:path'
import semver from 'semver'
import type { EnvInfo } from '../schema/index.js'

export interface DetectOptions {
  projectRoot: string
}

export interface DetectResult {
  env: EnvInfo & { projectRoot: string }
  warnings: string[]
  unsupported: string[]
  rawPackageJson: PackageJson | null
}

interface PackageJson {
  name?: string
  version?: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  workspaces?: string[] | { packages?: string[] }
  type?: 'module' | 'commonjs'
}

const KNOWN_I18N_LIBRARIES: Record<string, EnvInfo['i18nLibrary']> = {
  'vue-i18n': 'vue-i18n',
  '@nuxtjs/i18n': '@nuxtjs/i18n',
  'react-intl': 'react-intl',
  i18next: 'i18next',
  '@lingui/core': 'lingui'
}

const KNOWN_TEST_FRAMEWORKS: Array<[string, NonNullable<EnvInfo['testFrameworks']>[number]]> = [
  ['cypress', 'cypress'],
  ['@playwright/test', 'playwright'],
  ['playwright', 'playwright'],
  ['nightwatch', 'nightwatch'],
  ['vitest', 'vitest'],
  ['jest', 'jest'],
  ['@testing-library/vue', 'testing-library'],
  ['@testing-library/react', 'testing-library']
]

const API_SCHEMA_CANDIDATES: Array<{ kind: NonNullable<EnvInfo['apiSchemaSources']>[number]['kind']; paths: string[] }> = [
  { kind: 'openapi', paths: ['openapi.json', 'openapi.yaml', 'openapi.yml', 'docs/openapi.yaml', 'api/openapi.yaml'] },
  { kind: 'swagger', paths: ['swagger.json', 'swagger.yaml'] },
  { kind: 'graphql', paths: ['schema.graphql', 'src/schema.graphql', 'graphql/schema.graphql'] }
]

export async function detect(opts: DetectOptions): Promise<DetectResult> {
  const projectRoot = resolve(opts.projectRoot)
  const warnings: string[] = []
  const unsupported: string[] = []

  const pkg = await readJson<PackageJson>(resolve(projectRoot, 'package.json'))
  if (!pkg) {
    return {
      env: emptyEnv(projectRoot),
      warnings: [],
      unsupported: ['package.json을 찾을 수 없음'],
      rawPackageJson: null
    }
  }

  const deps = mergeDeps(pkg)
  const monorepo = await detectMonorepo(projectRoot, pkg)

  const { framework, frameworkVersion, metaFramework, metaFrameworkVersion } = detectFramework(
    deps,
    warnings,
    unsupported
  )
  const { bundler, bundlerVersion } = await detectBundler(projectRoot, deps)
  const stateManagement = detectStateManagement(deps)
  const i18nLibrary = detectI18n(deps)
  const i18nStrategy = await detectI18nStrategy(projectRoot, i18nLibrary)
  const testFrameworks = detectTestFrameworks(deps)
  const typescript = await detectTypeScript(projectRoot, deps)
  const packageManager = await detectPackageManager(projectRoot)
  const apiSchemaSources = await detectApiSchemaSources(projectRoot, deps)
  const captureMode: EnvInfo['captureMode'] = 'build-preview'

  if (framework === 'vue' && !semver.satisfies(frameworkVersion, '>=3.0.0 <4.0.0')) {
    warnings.push(`Vue ${frameworkVersion} 감지 — Phase 1은 Vue 3만 공식 지원 (Vue 2는 Phase 1.5)`)
  }
  if (framework === 'react') {
    warnings.push('React 감지 — Phase 2 대상 (Vue 먼저)')
  }
  if (bundler === 'webpack' || bundler === 'rollup' || bundler === 'rspack') {
    warnings.push(`${bundler} 감지 — Phase 1은 Vite만 공식 지원`)
  }

  const env: EnvInfo & { projectRoot: string } = {
    projectRoot,
    framework,
    frameworkVersion,
    metaFramework,
    metaFrameworkVersion,
    bundler,
    bundlerVersion,
    stateManagement,
    i18nLibrary,
    i18nStrategy,
    testFrameworks,
    packageManager,
    typescript,
    monorepo,
    apiSchemaSources,
    captureMode
  }

  return { env, warnings, unsupported, rawPackageJson: pkg }
}

// ---------- 내부 구현 ----------

function mergeDeps(pkg: PackageJson): Record<string, string> {
  return {
    ...pkg.dependencies,
    ...pkg.devDependencies,
    ...pkg.peerDependencies,
    ...pkg.optionalDependencies
  }
}

function detectFramework(
  deps: Record<string, string>,
  warnings: string[],
  unsupported: string[]
): {
  framework: EnvInfo['framework']
  frameworkVersion: string
  metaFramework: EnvInfo['metaFramework']
  metaFrameworkVersion: string | null
} {
  // Meta framework 먼저 (Nuxt는 Vue에, Next는 React에 내포됨)
  let metaFramework: EnvInfo['metaFramework'] = null
  let metaFrameworkVersion: string | null = null

  if (deps['nuxt']) {
    metaFramework = 'nuxt'
    metaFrameworkVersion = cleanVersion(deps['nuxt'])
  } else if (deps['next']) {
    metaFramework = 'next'
    metaFrameworkVersion = cleanVersion(deps['next'])
  } else if (deps['@remix-run/react']) {
    metaFramework = 'remix'
    metaFrameworkVersion = cleanVersion(deps['@remix-run/react'])
  } else if (deps['@sveltejs/kit']) {
    metaFramework = 'sveltekit'
    metaFrameworkVersion = cleanVersion(deps['@sveltejs/kit'])
  } else if (deps['astro']) {
    metaFramework = 'astro'
    metaFrameworkVersion = cleanVersion(deps['astro'])
  }

  // Framework
  if (deps['vue']) {
    return { framework: 'vue', frameworkVersion: cleanVersion(deps['vue']), metaFramework, metaFrameworkVersion }
  }
  if (deps['react']) {
    return { framework: 'react', frameworkVersion: cleanVersion(deps['react']), metaFramework, metaFrameworkVersion }
  }
  if (deps['svelte']) {
    return { framework: 'svelte', frameworkVersion: cleanVersion(deps['svelte']), metaFramework, metaFrameworkVersion }
  }
  if (deps['solid-js']) {
    return { framework: 'solid', frameworkVersion: cleanVersion(deps['solid-js']), metaFramework, metaFrameworkVersion }
  }
  if (deps['@angular/core']) {
    return {
      framework: 'angular',
      frameworkVersion: cleanVersion(deps['@angular/core']),
      metaFramework,
      metaFrameworkVersion
    }
  }

  unsupported.push('UI 프레임워크를 판별하지 못함 (Vue/React/Svelte/Solid/Angular 모두 부재)')
  if (metaFramework === 'nuxt') warnings.push('Nuxt 있지만 vue 의존성 없음 — 비정상 상태')
  return { framework: 'unknown', frameworkVersion: '0.0.0', metaFramework, metaFrameworkVersion }
}

async function detectBundler(
  projectRoot: string,
  deps: Record<string, string>
): Promise<{ bundler: EnvInfo['bundler']; bundlerVersion: string | null }> {
  const configFiles: Array<[string, EnvInfo['bundler']]> = [
    ['vite.config.ts', 'vite'],
    ['vite.config.js', 'vite'],
    ['vite.config.mjs', 'vite'],
    ['webpack.config.ts', 'webpack'],
    ['webpack.config.js', 'webpack'],
    ['rollup.config.ts', 'rollup'],
    ['rollup.config.js', 'rollup'],
    ['rspack.config.ts', 'rspack'],
    ['rspack.config.js', 'rspack']
  ]
  for (const [file, kind] of configFiles) {
    if (await fileExists(resolve(projectRoot, file))) {
      return { bundler: kind, bundlerVersion: deps[kind] ? cleanVersion(deps[kind]) : null }
    }
  }

  if (deps['vite']) return { bundler: 'vite', bundlerVersion: cleanVersion(deps['vite']) }
  if (deps['webpack']) return { bundler: 'webpack', bundlerVersion: cleanVersion(deps['webpack']) }
  if (deps['rollup']) return { bundler: 'rollup', bundlerVersion: cleanVersion(deps['rollup']) }
  if (deps['@rspack/core']) return { bundler: 'rspack', bundlerVersion: cleanVersion(deps['@rspack/core']) }

  // Nuxt 3/Next 14+는 자체 내장 번들러 사용 → 명시 없으면 vite/turbopack 기본값 추정
  if (deps['nuxt']) return { bundler: 'vite', bundlerVersion: null }
  if (deps['next']) return { bundler: 'turbopack', bundlerVersion: null }

  return { bundler: 'unknown', bundlerVersion: null }
}

function detectStateManagement(deps: Record<string, string>): EnvInfo['stateManagement'] {
  if (deps['pinia']) return 'pinia'
  if (deps['vuex']) return 'vuex'
  if (deps['@reduxjs/toolkit'] || deps['redux']) return 'redux'
  if (deps['zustand']) return 'zustand'
  if (deps['jotai']) return 'jotai'
  if (deps['mobx']) return 'mobx'
  return 'none'
}

function detectI18n(deps: Record<string, string>): EnvInfo['i18nLibrary'] {
  for (const [pkg, kind] of Object.entries(KNOWN_I18N_LIBRARIES)) {
    if (deps[pkg]) return kind
  }
  return 'none'
}

async function detectI18nStrategy(
  projectRoot: string,
  i18nLibrary: EnvInfo['i18nLibrary']
): Promise<EnvInfo['i18nStrategy']> {
  if (i18nLibrary !== '@nuxtjs/i18n' && i18nLibrary !== 'vue-i18n') return null

  // Nuxt의 경우 nuxt.config.ts에 i18n 설정이 있음. 빠른 문자열 스캔.
  const candidates = ['nuxt.config.ts', 'nuxt.config.js', 'nuxt.config.mjs']
  for (const file of candidates) {
    const p = resolve(projectRoot, file)
    if (await fileExists(p)) {
      const src = await readFile(p, 'utf8').catch(() => '')
      const match = src.match(/strategy:\s*['"]([^'"]+)['"]/)
      if (match) {
        const value = match[1]
        if (value === 'prefix' || value === 'prefix_except_default' || value === 'no_prefix' || value === 'domain') {
          return value
        }
      }
    }
  }
  return null
}

function detectTestFrameworks(deps: Record<string, string>): NonNullable<EnvInfo['testFrameworks']> {
  const out = new Set<NonNullable<EnvInfo['testFrameworks']>[number]>()
  for (const [pkg, kind] of KNOWN_TEST_FRAMEWORKS) {
    if (deps[pkg]) out.add(kind)
  }
  return Array.from(out)
}

async function detectTypeScript(projectRoot: string, deps: Record<string, string>): Promise<boolean> {
  if (deps['typescript']) return true
  for (const f of ['tsconfig.json', 'jsconfig.json']) {
    if (await fileExists(resolve(projectRoot, f))) {
      return f === 'tsconfig.json'
    }
  }
  return false
}

async function detectPackageManager(projectRoot: string): Promise<EnvInfo['packageManager']> {
  if (await fileExists(resolve(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm'
  if (await fileExists(resolve(projectRoot, 'yarn.lock'))) return 'yarn'
  if (await fileExists(resolve(projectRoot, 'bun.lockb'))) return 'bun'
  if (await fileExists(resolve(projectRoot, 'package-lock.json'))) return 'npm'
  return 'unknown'
}

async function detectMonorepo(projectRoot: string, pkg: PackageJson): Promise<EnvInfo['monorepo']> {
  // 이 디렉터리가 직접 workspace를 선언했는지
  if (pkg.workspaces) {
    return { kind: 'npm-workspaces', appEntry: null } // 추후 lock 파일 보고 refine
  }

  // 위로 거슬러 올라가며 workspace 선언 검색
  let cur = projectRoot
  for (let i = 0; i < 6; i++) {
    const parent = dirname(cur)
    if (parent === cur) break
    cur = parent

    const parentPkgPath = resolve(cur, 'package.json')
    const parentPkg = await readJson<PackageJson>(parentPkgPath)
    if (parentPkg?.workspaces) {
      const kind = (await fileExists(resolve(cur, 'pnpm-workspace.yaml')))
        ? 'pnpm-workspaces'
        : 'npm-workspaces'
      return {
        kind,
        appEntry: relative(cur, projectRoot).replace(/\\/g, '/') || '.'
      }
    }
    if (await fileExists(resolve(cur, 'pnpm-workspace.yaml'))) {
      return {
        kind: 'pnpm-workspaces',
        appEntry: relative(cur, projectRoot).replace(/\\/g, '/') || '.'
      }
    }
    if (await fileExists(resolve(cur, 'nx.json'))) {
      return {
        kind: 'nx',
        appEntry: relative(cur, projectRoot).replace(/\\/g, '/') || '.'
      }
    }
    if (await fileExists(resolve(cur, 'turbo.json'))) {
      return {
        kind: 'turborepo',
        appEntry: relative(cur, projectRoot).replace(/\\/g, '/') || '.'
      }
    }
  }

  return { kind: 'none', appEntry: null }
}

async function detectApiSchemaSources(
  projectRoot: string,
  deps: Record<string, string>
): Promise<NonNullable<EnvInfo['apiSchemaSources']>> {
  const out: NonNullable<EnvInfo['apiSchemaSources']> = []

  for (const cand of API_SCHEMA_CANDIDATES) {
    for (const p of cand.paths) {
      if (await fileExists(resolve(projectRoot, p))) {
        out.push({ kind: cand.kind, path: p, version: null })
      }
    }
  }

  // tRPC 감지 (파일 없이 의존성으로만 판별)
  if (deps['@trpc/server'] || deps['@trpc/client']) {
    out.push({ kind: 'trpc', path: '@trpc/*', version: cleanVersion(deps['@trpc/server'] ?? deps['@trpc/client']) })
  }

  return out
}

// ---------- 유틸 ----------

async function readJson<T>(p: string): Promise<T | null> {
  try {
    const text = await readFile(p, 'utf8')
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await access(p, fsConstants.F_OK)
    return true
  } catch {
    return false
  }
}

function cleanVersion(raw: string): string {
  // '^3.4.21' → '3.4.21', 'workspace:*' → '0.0.0'
  const coerced = semver.coerce(raw)
  return coerced ? coerced.version : '0.0.0'
}

function emptyEnv(projectRoot: string): EnvInfo & { projectRoot: string } {
  return {
    projectRoot,
    framework: 'unknown',
    frameworkVersion: '0.0.0',
    metaFramework: null,
    metaFrameworkVersion: null,
    bundler: 'unknown',
    bundlerVersion: null,
    stateManagement: 'none',
    i18nLibrary: 'none',
    i18nStrategy: null,
    testFrameworks: [],
    packageManager: 'unknown',
    typescript: false,
    monorepo: { kind: 'none', appEntry: null },
    apiSchemaSources: [],
    captureMode: 'build-preview'
  }
}

