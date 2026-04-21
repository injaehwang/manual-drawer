/**
 * manual.config.ts / .js / .mjs / .json 로더.
 *
 * jiti로 TypeScript·ESM을 런타임에 평가. 컴파일 불필요.
 * 파일이 없으면 기본값으로 채운 최소 config 반환.
 */

import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createJiti } from 'jiti'
import type { ManualConfig, RoleConfig } from '../config/index.js'

const CONFIG_CANDIDATES = [
  'manual.config.ts',
  'manual.config.mts',
  'manual.config.mjs',
  'manual.config.js',
  'manual.config.cjs',
  'manual.config.json'
]

export interface LoadConfigResult {
  config: ManualConfig
  configPath: string | null
  isDefault: boolean
}

/**
 * 프로젝트 루트에서 manual.config.* 파일을 찾아 로드.
 * 없으면 감지 결과 기반 기본값을 반환.
 */
export async function loadConfig(projectRoot: string): Promise<LoadConfigResult> {
  for (const name of CONFIG_CANDIDATES) {
    const p = resolve(projectRoot, name)
    if (await fileExists(p)) {
      const loaded = await importConfig(p)
      return { config: applyDefaults(loaded), configPath: p, isDefault: false }
    }
  }
  return { config: applyDefaults({}), configPath: null, isDefault: true }
}

async function importConfig(path: string): Promise<Partial<ManualConfig>> {
  if (path.endsWith('.json')) {
    const { readFile } = await import('node:fs/promises')
    const text = await readFile(path, 'utf8')
    return JSON.parse(text)
  }

  // jiti로 TS/ESM 파일을 런타임에 평가
  const jiti = createJiti(pathToFileURL(path).href, {
    interopDefault: true,
    moduleCache: false
  })
  const mod = await jiti.import<{ default?: unknown } | unknown>(path)
  const resolved = (mod && typeof mod === 'object' && 'default' in mod
    ? (mod as { default: unknown }).default
    : mod) as Partial<ManualConfig>
  return resolved
}

function applyDefaults(input: Partial<ManualConfig>): ManualConfig {
  const defaultRole: RoleConfig = { id: 'anonymous', isAnonymous: true }
  return {
    appRoot: input.appRoot ?? '.',
    locales: input.locales && input.locales.length > 0 ? input.locales : ['ko'],
    defaultLocale: input.defaultLocale ?? (input.locales?.[0] ?? 'ko'),
    roles: input.roles && input.roles.length > 0 ? input.roles : [defaultRole],
    exclude: input.exclude ?? [],
    capture: {
      mode: 'build-preview',
      workers: 4,
      viewports: [{ name: 'desktop', width: 1440, height: 900 }],
      timeout: 30000,
      ...input.capture
    },
    fixtures: {
      strategy: 'auto',
      states: ['empty', 'populated', 'error'],
      dir: 'fixtures',
      ...input.fixtures
    },
    llm: {
      provider: 'codex',
      cache: true,
      ...input.llm
    },
    output: {
      md: 'manual/pages',
      scaffold: 'manual/site-src',
      site: 'manual/site',
      ir: 'manual/ir',
      assets: 'manual/assets',
      ...input.output
    },
    budget: input.budget
  }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}
