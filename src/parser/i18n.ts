/**
 * i18n 로더.
 *
 * 1. i18n 설정 파일(예: src/i18n/index.ts)에서 지원 locale 추출
 * 2. locales/*.json 로드 → 모든 키·번역 수집
 * 3. 번역 누락 locale 감지
 *
 * 실제 렌더된 문자열(보간 결과)은 런타임(Collector)에서 채움. 여기선 정적 키 맵만.
 */

import { readFile, stat } from 'node:fs/promises'
import { resolve, relative, join } from 'node:path'
import fg from 'fast-glob'
import type { DetectResult } from '../detector/index.js'

export interface I18nEntry {
  key: string
  namespace: string | null
  translations: Record<string, string>
  missingLocales: string[]
  hasInterpolation: boolean
  interpolationVars: string[]
}

export interface LoadedI18n {
  locales: string[]
  defaultLocale: string | null
  entries: I18nEntry[]
  /** 번역 파일이 있던 디렉터리 (상대 경로) */
  sourceDir: string | null
}

export interface LoadI18nOptions {
  projectRoot: string
  env: DetectResult
  warnings: string[]
}

export async function loadI18n(opts: LoadI18nOptions): Promise<LoadedI18n> {
  if (opts.env.env.i18nLibrary === 'none' || opts.env.env.i18nLibrary == null) {
    return { locales: [], defaultLocale: null, entries: [], sourceDir: null }
  }

  // 후보 디렉터리: i18n 설정의 관례적 위치
  const candidates = [
    'src/i18n/locales',
    'src/locales',
    'locales',
    'src/lang',
    'lang',
    'i18n/locales'
  ]

  let dir: string | null = null
  for (const c of candidates) {
    const p = resolve(opts.projectRoot, c)
    if (await isDir(p)) {
      dir = p
      break
    }
  }

  if (!dir) {
    opts.warnings.push('i18n 라이브러리 감지되었으나 locales 디렉터리를 찾지 못함')
    return { locales: [], defaultLocale: null, entries: [], sourceDir: null }
  }

  const files = await fg('*.json', { cwd: dir, absolute: true })
  const perLocale: Record<string, Record<string, string>> = {}

  for (const f of files) {
    const locale = f.replace(/\\/g, '/').split('/').pop()!.replace(/\.json$/, '')
    const text = await readFile(f, 'utf8')
    try {
      const json = JSON.parse(text)
      perLocale[locale] = flatten(json, '')
    } catch (err) {
      opts.warnings.push(`${f} JSON 파싱 실패: ${(err as Error).message}`)
    }
  }

  // 설정에서 default locale 추출 (있으면)
  const defaultLocale = (await readDefaultLocaleFromConfig(opts.projectRoot)) ?? Object.keys(perLocale)[0] ?? null

  const locales = Object.keys(perLocale)
  const allKeys = new Set<string>()
  for (const map of Object.values(perLocale)) {
    for (const k of Object.keys(map)) allKeys.add(k)
  }

  const entries: I18nEntry[] = []
  for (const key of allKeys) {
    const translations: Record<string, string> = {}
    const missing: string[] = []
    for (const loc of locales) {
      const val = perLocale[loc]?.[key]
      if (typeof val === 'string') {
        translations[loc] = val
      } else {
        missing.push(loc)
      }
    }

    const sampleValue = Object.values(translations)[0] ?? ''
    const interpolationVars = Array.from(sampleValue.matchAll(/\{(\w+)\}/g)).map((m) => m[1] ?? '')
    const hasInterpolation = interpolationVars.length > 0

    entries.push({
      key,
      namespace: key.includes('.') ? (key.split('.')[0] ?? null) : null,
      translations,
      missingLocales: missing,
      hasInterpolation,
      interpolationVars
    })
  }

  return {
    locales,
    defaultLocale,
    entries,
    sourceDir: relative(opts.projectRoot, dir).replace(/\\/g, '/')
  }
}

function flatten(obj: unknown, prefix: string): Record<string, string> {
  const out: Record<string, string> = {}
  if (obj == null || typeof obj !== 'object') return out
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k
    if (typeof v === 'string') {
      out[key] = v
    } else if (v != null && typeof v === 'object') {
      Object.assign(out, flatten(v, key))
    }
  }
  return out
}

async function readDefaultLocaleFromConfig(projectRoot: string): Promise<string | null> {
  const candidates = ['src/i18n/index.ts', 'src/i18n/index.js', 'src/i18n.ts', 'src/i18n.js']
  for (const c of candidates) {
    const p = resolve(projectRoot, c)
    if (await fileExists(p)) {
      const src = await readFile(p, 'utf8')
      const m = src.match(/locale\s*:\s*(['"`])([^'"`]+)\1/)
      if (m) return m[2] ?? null
    }
  }
  return null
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

// 미사용 import 제거용
void join
