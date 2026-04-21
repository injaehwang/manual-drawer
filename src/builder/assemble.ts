/**
 * IR 조립기.
 *
 * 입력:
 *   - DetectResult (env)
 *   - ParseResult (routes, components, i18n)
 *   - ManualConfig (policy: roles, locales, exclude)
 *
 * 출력: 스키마 호환 ManualIR.
 *
 * 규칙:
 *   - Parser가 수집한 정적 정보만 사용. 런타임 정보(screenshots, apis, tasks)는 비움.
 *   - 자동 추론이 불확실한 값(title, description 등)은 assumptions에 등록.
 *   - 모든 Page.contentHash는 sourceFiles로 계산.
 */

import { relative } from 'node:path'
import type { ManualIR, EnvInfo, Role, Locale } from '../schema/index.js'
import type { DetectResult } from '../detector/index.js'
import type { ParseResult, ParsedRoute, ParsedComponent } from '../parser/index.js'
import type { ManualConfig, RoleConfig } from '../config/index.js'
import { hashFiles, hashStrings } from './hash.js'
import { IR_SCHEMA_VERSION } from '../schema/index.js'

export interface AssembleOptions {
  env: DetectResult
  parseResult: ParseResult
  config: ManualConfig
  toolVersion: string
}

export async function assembleIR(opts: AssembleOptions): Promise<ManualIR> {
  const { env, parseResult, config, toolVersion } = opts

  const locales = buildLocales(config, parseResult)
  const roles = buildRoles(config)
  const i18n = buildI18nEntries(parseResult)
  const components = buildComponents(parseResult)
  const { pages, assumptions: pageAssumptions, contentHashes } = await buildPages({
    env,
    parseResult,
    config,
    roles,
    locales,
    i18n
  })

  const envForIR: EnvInfo = stripProjectRoot(env.env)

  const totalContentHash = hashStrings(contentHashes)

  if (locales.length === 0) throw new Error('locales must not be empty')
  if (roles.length === 0) throw new Error('roles must not be empty')

  const ir: ManualIR = {
    metadata: {
      schemaVersion: IR_SCHEMA_VERSION,
      toolVersion,
      generatedAt: new Date().toISOString(),
      projectRoot: env.env.projectRoot,
      totalContentHash,
      splitMode: false
    },
    env: envForIR,
    locales: locales as [Locale, ...Locale[]],
    roles: roles as [Role, ...Role[]],
    pages,
    tasks: [],
    components,
    i18n,
    apis: [],
    screenshots: [],
    fixtures: [],
    assumptions: pageAssumptions
  }

  return ir
}

// ---------- locales ----------

function buildLocales(config: ManualConfig, parse: ParseResult): Locale[] {
  const localeCodes = new Set<string>(config.locales)
  for (const l of parse.i18n.locales) localeCodes.add(l)

  const defaultCode = config.defaultLocale

  return Array.from(localeCodes).map((code) => ({
    code,
    name: localeDisplayName(code),
    isDefault: code === defaultCode,
    rtl: isRtlLocale(code)
  }))
}

function localeDisplayName(code: string): string {
  const names: Record<string, string> = {
    ko: '한국어',
    en: 'English',
    ja: '日本語',
    zh: '中文',
    'zh-CN': '中文(简体)',
    'zh-TW': '中文(繁體)',
    fr: 'Français',
    de: 'Deutsch',
    es: 'Español'
  }
  return names[code] ?? code
}

function isRtlLocale(code: string): boolean {
  const rtl = new Set(['ar', 'he', 'fa', 'ur'])
  return rtl.has(code.split('-')[0] ?? '')
}

// ---------- roles ----------

function buildRoles(config: ManualConfig): Role[] {
  return config.roles.map((r: RoleConfig) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    permissions: r.permissions ?? [],
    storageStatePath: r.storageStatePath ?? null,
    credentialsRef: r.credentialsRef ?? null,
    isAnonymous: r.isAnonymous ?? false
  }))
}

// ---------- i18n ----------

function buildI18nEntries(parse: ParseResult): ManualIR['i18n'] {
  return parse.i18n.entries.map((e) => ({
    key: e.key,
    namespace: e.namespace,
    translations: e.translations,
    hasInterpolation: e.hasInterpolation,
    interpolationVars: e.interpolationVars,
    pluralization: false,
    usedIn: [],
    missingLocales: e.missingLocales
  }))
}

// ---------- components ----------

function buildComponents(parse: ParseResult): ManualIR['components'] {
  return parse.components.map((c: ParsedComponent) => {
    const props = c.props.map((p) => {
      const base: { name: string; type: string; required: boolean; default?: string | null } = {
        name: p.name,
        type: p.type,
        required: p.required
      }
      if (p.default !== null) base.default = p.default
      return base
    })

    return {
      id: c.id,
      name: c.name,
      filePath: c.relativePath,
      kind: 'component' as const,
      props,
      events: c.events.map((e) => ({
        name: e.name,
        payloadType: e.payloadType
      })),
      slots: c.slots.map((s) => ({
        name: s.name,
        scopedProps: s.scopedProps
      })),
      scriptKind: c.scriptKind === 'none' ? ('setup' as const) : (c.scriptKind as 'setup' | 'options'),
      usedByPageIds: [],
      usedByComponentIds: [],
      i18nKeysUsed: c.i18nKeysUsed
    }
  })
}

// ---------- pages ----------

interface PagesResult {
  pages: NonNullable<ManualIR['pages']>
  assumptions: NonNullable<ManualIR['assumptions']>
  contentHashes: string[]
}

async function buildPages(args: {
  env: DetectResult
  parseResult: ParseResult
  config: ManualConfig
  roles: Role[]
  locales: Locale[]
  i18n: ManualIR['i18n']
}): Promise<PagesResult> {
  const { env, parseResult, config, roles, locales, i18n } = args
  const projectRoot = env.env.projectRoot
  const defaultLocale = config.defaultLocale
  const allRoleIds = roles.map((r) => r.id)
  const excludePatterns = (config.exclude ?? []).map(globToRegex)
  const mdDir = config.output?.md ?? 'manual/pages'

  const pages: NonNullable<ManualIR['pages']> = []
  const assumptions: NonNullable<ManualIR['assumptions']> = []
  const contentHashes: string[] = []

  for (const route of parseResult.routes) {
    if (isExcluded(route.pattern, excludePatterns)) continue

    const contentHash = await hashFiles(route.componentFiles)
    contentHashes.push(contentHash)

    const { title, titleSource } = resolveTitle(route, i18n ?? [], defaultLocale, locales, assumptions)
    const rolesAvailable = resolveRoles(route, allRoleIds, roles)
    const preconditions = buildPreconditions(route, rolesAvailable)

    const sourceFiles = route.componentFiles.map((f) => relativeOrKeep(f, projectRoot))
    type ParamType = 'string' | 'number' | 'unknown' | 'uuid' | 'slug'
    const params = route.params.map((p) => ({
      name: p.name,
      type: p.type as ParamType,
      required: true
    }))

    const page: NonNullable<ManualIR['pages']>[number] = {
      id: route.id,
      route: {
        pattern: route.pattern,
        params,
        matches: 'exact',
        middleware: [],
        layout: route.layout,
        isCatchAll: route.isCatchAll,
        localePrefix: null
      },
      sourceFiles,
      title: { source: titleSource, value: title },
      rolesAvailable,
      preconditions,
      uiInventory: [],
      taskIds: [],
      referencedByTaskIds: [],
      subStates: [],
      navigation: { incoming: [], outgoing: [] },
      apiIds: [],
      screenshotIds: [],
      contentHash,
      mdPath: `${mdDir}/${route.id}.md`,
      llmAuthored: false,
      excludeFromManual: false
    }

    pages.push(page)
  }

  return { pages, assumptions, contentHashes }
}

function resolveTitle(
  route: ParsedRoute,
  i18n: NonNullable<ManualIR['i18n']>,
  defaultLocale: string,
  locales: Locale[],
  assumptions: NonNullable<ManualIR['assumptions']>
): { title: Record<string, string>; titleSource: 'i18n' | 'route' | 'llm' } {
  const titleKey = typeof route.meta.title === 'string' ? route.meta.title : null

  if (titleKey) {
    const entry = i18n.find((e) => e.key === titleKey)
    if (entry) {
      return { title: entry.translations as Record<string, string>, titleSource: 'i18n' }
    }
  }

  // i18n 키 없음 → 라우트 id 기반 fallback
  const fallback: Record<string, string> = {}
  for (const l of locales) {
    fallback[l.code] = route.name ?? route.id
  }

  assumptions.push({
    id: `assumption-title-${route.id}`,
    kind: 'page-title',
    subject: { type: 'page', id: route.id },
    description: `Title for route "${route.pattern}" derived from route id; LLM review recommended`,
    suggestedValue: fallback[defaultLocale] ?? route.id,
    confidence: 0.3,
    reviewStatus: 'pending',
    reviewedBy: null,
    reviewedAt: null
  })

  return { title: fallback, titleSource: 'llm' }
}

function resolveRoles(
  route: ParsedRoute,
  allRoleIds: string[],
  roles: Role[]
): string[] {
  // meta.roles 명시 → 그대로
  if (Array.isArray(route.meta.roles)) {
    return route.meta.roles as string[]
  }

  // anonymous true → 익명 role만 (또는 전 role)
  if (route.meta.anonymous === true) {
    return allRoleIds
  }

  // requiresAuth true → 익명 제외 전 role
  if (route.meta.requiresAuth === true) {
    return roles.filter((r) => !r.isAnonymous).map((r) => r.id)
  }

  // 기본: 모든 role
  return allRoleIds
}

function buildPreconditions(
  route: ParsedRoute,
  _rolesAvailable: string[]
): NonNullable<NonNullable<ManualIR['pages']>[number]['preconditions']> {
  const out: NonNullable<NonNullable<ManualIR['pages']>[number]['preconditions']> = []

  if (route.meta.requiresAuth === true) {
    out.push({
      kind: 'auth',
      description: { ko: '로그인 필요', en: 'Sign-in required' },
      satisfiedBy: undefined,
      strict: true
    })
  }

  if (Array.isArray(route.meta.roles)) {
    const list = (route.meta.roles as string[]).join(', ')
    out.push({
      kind: 'role',
      description: { ko: `역할: ${list}`, en: `Role: ${list}` },
      satisfiedBy: undefined,
      strict: true
    })
  }

  return out
}

// ---------- utilities ----------

function globToRegex(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  const pattern = escaped.replace(/\*\*/g, '::DOUBLESTAR::').replace(/\*/g, '[^/]*').replace(/::DOUBLESTAR::/g, '.*')
  return new RegExp(`^${pattern}$`)
}

function isExcluded(pattern: string, regexes: RegExp[]): boolean {
  return regexes.some((re) => re.test(pattern))
}

function relativeOrKeep(abs: string, root: string): string {
  try {
    const r = relative(root, abs)
    return r.replace(/\\/g, '/')
  } catch {
    return abs
  }
}

function stripProjectRoot(env: EnvInfo & { projectRoot?: string }): EnvInfo {
  const { projectRoot: _, ...rest } = env
  return rest as EnvInfo
}
