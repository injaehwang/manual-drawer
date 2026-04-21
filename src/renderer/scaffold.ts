/**
 * Starlight scaffold를 대상 디렉터리에 복사.
 *
 * 정책:
 *   - scaffold 디렉터리가 없으면 템플릿 전체 복사 (최초 1회)
 *   - 이미 있으면 핵심 파일(`src/components/`, `src/styles/`, `package.json`, `tsconfig.json`)만 덮어쓰기
 *     → 사용자가 편집한 컨텐츠(`src/content/docs/` 이하)는 보존
 *   - `astro.config.mjs`는 별도 생성기가 담당 (여기서는 건드리지 않음)
 */

import { cp, mkdir, stat } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * 번들된 templates/starlight/ 디렉터리의 절대 경로.
 * 개발 시: src/renderer/ → ../../templates/starlight
 * 설치 후: dist/renderer/ → ../../templates/starlight (동일)
 */
export const TEMPLATE_DIR = resolve(__dirname, '../../templates/starlight')

export type ScaffoldAction = 'created' | 'upgraded' | 'skipped'

export interface ScaffoldResult {
  action: ScaffoldAction
  scaffoldDir: string
  copied: string[]
}

export async function ensureScaffold(scaffoldDir: string): Promise<ScaffoldResult> {
  const exists = await isDir(scaffoldDir)

  if (!exists) {
    await mkdir(scaffoldDir, { recursive: true })
    await cp(TEMPLATE_DIR, scaffoldDir, { recursive: true, errorOnExist: false })
    return {
      action: 'created',
      scaffoldDir,
      copied: ['(full template)']
    }
  }

  // 업그레이드 모드: 우리가 관리하는 파일들만 덮어쓰기
  const OWNED = [
    'src/components',
    'src/styles',
    'src/content/config.ts',
    'package.json',
    'tsconfig.json'
  ]

  const copied: string[] = []
  for (const rel of OWNED) {
    const src = resolve(TEMPLATE_DIR, rel)
    const dst = resolve(scaffoldDir, rel)
    if (!(await exists_fs(src))) continue
    await mkdir(dirname(dst), { recursive: true })
    await cp(src, dst, { recursive: true, force: true })
    copied.push(rel)
  }

  return { action: 'upgraded', scaffoldDir, copied }
}

async function isDir(p: string): Promise<boolean> {
  try {
    const s = await stat(p)
    return s.isDirectory()
  } catch {
    return false
  }
}

async function exists_fs(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}
