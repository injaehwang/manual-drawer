/**
 * 라우트 추출.
 *
 * 두 가지 경로:
 *   - Vue SPA: `src/router/index.ts` (혹은 유사 경로)의 `createRouter({ routes })` AST 파싱
 *   - Nuxt: `pages/` 디렉터리 파일시스템 스캔 (+[...slug].vue 등 catch-all 변환)
 *
 * Phase 1 범위는 SPA 우선. Nuxt 지원은 기본만.
 */

import { readFile, stat } from 'node:fs/promises'
import { resolve, dirname, basename, relative, join, extname } from 'node:path'
import { parse as parseSfc } from '@vue/compiler-sfc'
import type { DetectResult } from '../detector/index.js'

export interface ParsedRoute {
  /** 안정 식별자. id는 라우트 name 또는 파일 기반 slug. */
  id: string
  /** 라우트 name (있으면) */
  name: string | null
  /** 정규화된 라우트 패턴 ('/users/:id') */
  pattern: string
  /** 원본 파일 경로 (프로젝트 루트 기준 상대) */
  source: string
  /** 이 라우트를 구성하는 컴포넌트 파일들 (절대 경로) */
  componentFiles: string[]
  /** 라우트 파라미터 */
  params: Array<{ name: string; type: 'string' | 'number' | 'unknown' }>
  /** meta.requiresAuth, meta.roles 등 */
  meta: Record<string, unknown>
  /** catch-all 여부 */
  isCatchAll: boolean
  /** 레이아웃(Nuxt) */
  layout: string | null
  /** 추출 방식 */
  origin: 'router-ast' | 'nuxt-pages'
}

export interface ParseRoutesOptions {
  projectRoot: string
  env: DetectResult
  warnings: string[]
}

export async function parseRoutes(opts: ParseRoutesOptions): Promise<ParsedRoute[]> {
  if (opts.env.env.metaFramework === 'nuxt') {
    return parseNuxtRoutes(opts)
  }
  return parseSpaRoutes(opts)
}

// ---------- Nuxt pages/ 스캔 ----------

async function parseNuxtRoutes(opts: ParseRoutesOptions): Promise<ParsedRoute[]> {
  const pagesDir = resolve(opts.projectRoot, 'pages')
  if (!(await isDir(pagesDir))) {
    opts.warnings.push('Nuxt로 감지됐지만 pages/ 디렉터리가 없음')
    return []
  }

  const files = await collectVueFiles(pagesDir)
  return files.map((abs) => {
    const rel = relative(pagesDir, abs).replace(/\\/g, '/')
    const { pattern, params, isCatchAll } = nuxtFileToPattern(rel)
    const name = rel.replace(/\.vue$/, '').replace(/\//g, '-')

    return {
      id: name || 'index',
      name: name || 'index',
      pattern,
      source: relative(opts.projectRoot, abs).replace(/\\/g, '/'),
      componentFiles: [abs],
      params,
      meta: {},
      isCatchAll,
      layout: null,
      origin: 'nuxt-pages'
    } satisfies ParsedRoute
  })
}

function nuxtFileToPattern(rel: string): {
  pattern: string
  params: ParsedRoute['params']
  isCatchAll: boolean
} {
  // 'users/[id].vue' → '/users/:id', 'users/[...slug].vue' → catch-all
  const noExt = rel.replace(/\.vue$/, '')
  const segments = noExt.split('/')
  const params: ParsedRoute['params'] = []
  let isCatchAll = false

  const out = segments.map((seg) => {
    if (seg === 'index') return ''
    const catchMatch = seg.match(/^\[\.\.\.(\w+)\]$/)
    if (catchMatch) {
      isCatchAll = true
      const name = catchMatch[1] ?? 'all'
      params.push({ name, type: 'string' })
      return `:${name}(.*)*`
    }
    const dynMatch = seg.match(/^\[(\w+)\]$/)
    if (dynMatch) {
      const name = dynMatch[1] ?? 'id'
      params.push({ name, type: inferParamType(name) })
      return `:${name}`
    }
    return seg
  })

  const pattern = '/' + out.filter(Boolean).join('/')
  return { pattern: pattern === '/' ? '/' : pattern.replace(/\/+/g, '/'), params, isCatchAll }
}

// ---------- SPA router/index.ts AST ----------

const ROUTER_CANDIDATES = [
  'src/router/index.ts',
  'src/router/index.js',
  'src/router.ts',
  'src/router.js',
  'src/routes.ts',
  'src/routes.js'
]

async function parseSpaRoutes(opts: ParseRoutesOptions): Promise<ParsedRoute[]> {
  let routerFile: string | null = null
  for (const cand of ROUTER_CANDIDATES) {
    const p = resolve(opts.projectRoot, cand)
    if (await fileExists(p)) {
      routerFile = p
      break
    }
  }

  if (!routerFile) {
    opts.warnings.push('SPA 라우터 설정 파일을 찾지 못함 (src/router/index.ts 등)')
    return []
  }

  const source = await readFile(routerFile, 'utf8')
  const routes = extractRoutesFromSource(source, routerFile, opts.projectRoot, opts.warnings)

  // 컴포넌트 경로 해석: '@/pages/Foo.vue' → 절대 경로
  for (const r of routes) {
    r.componentFiles = r.componentFiles.map((spec) => resolveImportPath(spec, opts.projectRoot, routerFile!))
  }

  return routes
}

/**
 * 간단한 정규식 기반 추출. Phase 1 scope에서 충분.
 * 향후 Babel/ts-morph 기반으로 교체 예정.
 */
function extractRoutesFromSource(
  src: string,
  file: string,
  projectRoot: string,
  warnings: string[]
): ParsedRoute[] {
  const out: ParsedRoute[] = []
  // 라우트 객체 블록 캐치: 중괄호 균형 매칭은 기본 정규식 한계라 휴리스틱으로.
  const routePattern = /\{\s*path\s*:\s*(['"`])([^'"`]+)\1([\s\S]*?)\n\s*\}(?=\s*[,\]])/g
  let m: RegExpExecArray | null
  while ((m = routePattern.exec(src)) !== null) {
    const path = m[2]
    const body = m[3]
    if (path == null || body == null) continue

    const name = extractField(body, 'name') ?? null
    const componentImport = extractComponentImport(body)
    const { pattern, params, isCatchAll } = spaPathToPattern(path)

    // meta 간단 파싱
    const meta: Record<string, unknown> = {}
    const metaMatch = body.match(/meta\s*:\s*\{([^}]*)\}/)
    if (metaMatch) {
      const mb = metaMatch[1] ?? ''
      const requiresAuth = /requiresAuth\s*:\s*true/.test(mb)
      const anonymous = /anonymous\s*:\s*true/.test(mb)
      if (requiresAuth) meta.requiresAuth = true
      if (anonymous) meta.anonymous = true
      const rolesMatch = mb.match(/roles\s*:\s*\[([^\]]+)\]/)
      if (rolesMatch) {
        meta.roles = Array.from((rolesMatch[1] ?? '').matchAll(/['"`]([^'"`]+)['"`]/g)).map((x) => x[1])
      }
      const titleMatch = mb.match(/title\s*:\s*(['"`])([^'"`]+)\1/)
      if (titleMatch) meta.title = titleMatch[2]
    }

    if (!componentImport) {
      warnings.push(`라우트 "${path}"의 component import를 찾지 못함`)
    }

    out.push({
      id: name ?? slugify(path),
      name,
      pattern,
      source: relative(projectRoot, file).replace(/\\/g, '/'),
      componentFiles: componentImport ? [componentImport] : [],
      params,
      meta,
      isCatchAll,
      layout: null,
      origin: 'router-ast'
    })
  }

  return out
}

function extractField(body: string, field: string): string | null {
  const m = body.match(new RegExp(`${field}\\s*:\\s*(['"\`])([^'"\`]+)\\1`))
  return m?.[2] ?? null
}

function extractComponentImport(body: string): string | null {
  // component: () => import('@/pages/Foo.vue')  또는  component: Foo
  const dyn = body.match(/component\s*:\s*\(\s*\)\s*=>\s*import\s*\(\s*(['"`])([^'"`]+)\1/)
  if (dyn) return dyn[2] ?? null
  return null
}

function spaPathToPattern(path: string): {
  pattern: string
  params: ParsedRoute['params']
  isCatchAll: boolean
} {
  const params: ParsedRoute['params'] = []
  let isCatchAll = false

  // Vue Router의 '/:pathMatch(.*)*' 같은 catch-all
  if (path.includes('pathMatch') || path.endsWith('(.*)*') || path === '/:any+') {
    isCatchAll = true
  }

  // 파라미터 추출: ':id', ':slug'
  const paramRegex = /:(\w+)(?:\(([^)]+)\))?/g
  let m: RegExpExecArray | null
  while ((m = paramRegex.exec(path)) !== null) {
    const name = m[1]
    if (name) params.push({ name, type: inferParamType(name) })
  }

  return { pattern: path, params, isCatchAll }
}

function inferParamType(name: string): 'string' | 'number' | 'unknown' {
  if (/^id$|Id$|^num|^count/.test(name)) return 'number'
  if (/^slug$|Slug$|^name/.test(name)) return 'string'
  return 'unknown'
}

function slugify(p: string): string {
  return p
    .replace(/^\//, '')
    .replace(/[:/]/g, '-')
    .replace(/\*/g, 'any')
    .replace(/^-+|-+$/g, '') || 'root'
}

function resolveImportPath(spec: string, projectRoot: string, fromFile: string): string {
  if (spec.startsWith('@/')) {
    return resolve(projectRoot, 'src', spec.slice(2))
  }
  if (spec.startsWith('./') || spec.startsWith('../')) {
    return resolve(dirname(fromFile), spec)
  }
  return resolve(projectRoot, spec)
}

// ---------- 유틸 ----------

async function collectVueFiles(dir: string): Promise<string[]> {
  const out: string[] = []
  const { readdir } = await import('node:fs/promises')

  async function walk(current: string): Promise<void> {
    const entries = await readdir(current, { withFileTypes: true })
    for (const entry of entries) {
      const abs = join(current, entry.name)
      if (entry.isDirectory()) {
        await walk(abs)
      } else if (entry.isFile() && extname(entry.name) === '.vue') {
        out.push(abs)
      }
    }
  }

  await walk(dir)
  return out
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

async function isDir(p: string): Promise<boolean> {
  try {
    const s = await stat(p)
    return s.isDirectory()
  } catch {
    return false
  }
}

// 사용되지 않는 import 경고 방지용
void basename
void parseSfc
