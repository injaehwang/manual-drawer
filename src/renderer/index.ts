/**
 * Renderer 오케스트레이터.
 *
 * 1. scaffold 확보 (없으면 템플릿 복사)
 * 2. astro.config.mjs 생성
 * 3. 각 Page × Locale 조합으로 MDX 생성 → scaffold/src/content/docs/{locale 또는 빈}/pages/{id}.mdx
 * 4. 빌드 옵션: --build일 때 scaffold에서 `npm run build` 호출
 * 5. 에셋(스크린샷) 복사 — IR에 screenshots 있으면
 */

import { mkdir, writeFile, readFile, readdir, stat, cp, rm } from 'node:fs/promises'
import { dirname, resolve, relative } from 'node:path'
import { spawn } from 'node:child_process'
import type { ManualIR } from '../schema/index.js'
import type { ManualConfig } from '../config/index.js'
import { loadConfig } from '../builder/load-config.js'
import { ensureScaffold, type ScaffoldResult } from './scaffold.js'
import { generateAstroConfig } from './astro-config.js'
import { renderPageMdx } from './mdx.js'
import { renderTaskMdx } from './task-mdx.js'
import { extractHumanBlocks, applyHumanBlocks } from './merge.js'

export interface RenderOptions {
  projectRoot: string
  /** IR을 직접 주입. 없으면 파일에서 로드. */
  ir?: ManualIR
  /** config 직접 주입. 없으면 loadConfig. */
  config?: ManualConfig
  /** Astro 빌드까지 실행 */
  build?: boolean
}

export interface RenderResult {
  scaffold: ScaffoldResult
  mdxWritten: number
  mdxPreserved: number
  mdxObsoleteRemoved: number
  astroConfigPath: string
  build: { ran: boolean; exitCode: number | null; site: string | null }
  warnings: string[]
}

export async function render(opts: RenderOptions): Promise<RenderResult> {
  const warnings: string[] = []

  const config = opts.config ?? (await loadConfig(opts.projectRoot)).config
  const ir = opts.ir ?? (await loadIRFromDisk(opts.projectRoot, config))

  const scaffoldDir = resolve(opts.projectRoot, config.output?.scaffold ?? 'manual/site-src')
  const siteDir = resolve(opts.projectRoot, config.output?.site ?? 'manual/site')

  const scaffold = await ensureScaffold(scaffoldDir)

  // astro.config.mjs 생성 (outDir는 scaffold 기준 상대 경로)
  const outDirRelative = posixRelative(scaffoldDir, siteDir)
  const astroConfig = generateAstroConfig({ ir, config, outDirRelative })
  const astroConfigPath = resolve(scaffoldDir, 'astro.config.mjs')
  await writeFile(astroConfigPath, astroConfig, 'utf8')

  // MDX 파일 생성 (locale 분기) — 휴먼 편집 블록은 기존 파일에서 추출해 보존
  const contentDir = resolve(scaffoldDir, 'src/content/docs')
  const defaultLocale = config.defaultLocale
  let mdxWritten = 0
  let mdxPreserved = 0

  const activePaths = new Set<string>()

  for (const page of ir.pages) {
    if (page.excludeFromManual) continue
    for (const l of ir.locales) {
      const dir =
        l.code === defaultLocale ? resolve(contentDir, 'pages') : resolve(contentDir, l.code, 'pages')
      const file = resolve(dir, `${page.id}.mdx`)
      await mkdir(dir, { recursive: true })

      let preservedBlocks = new Map<string, string>()
      if (await fileExists(file)) {
        const existing = await readFile(file, 'utf8')
        preservedBlocks = extractHumanBlocks(existing)
        if (preservedBlocks.size > 0) mdxPreserved += preservedBlocks.size
      }

      const freshMdx = renderPageMdx({ ir, page, locale: l.code })
      const finalMdx = applyHumanBlocks(freshMdx, preservedBlocks)

      await writeFile(file, finalMdx, 'utf8')
      activePaths.add(file)
      mdxWritten++
    }
  }

  // Task MDX 생성 (있으면)
  const tasks = ir.tasks ?? []
  if (tasks.length > 0) {
    for (const t of tasks) {
      for (const l of ir.locales) {
        const dir =
          l.code === defaultLocale ? resolve(contentDir, 'tasks') : resolve(contentDir, l.code, 'tasks')
        const file = resolve(dir, `${t.id}.mdx`)
        await mkdir(dir, { recursive: true })

        let preservedBlocks = new Map<string, string>()
        if (await fileExists(file)) {
          const existing = await readFile(file, 'utf8')
          preservedBlocks = extractHumanBlocks(existing)
          if (preservedBlocks.size > 0) mdxPreserved += preservedBlocks.size
        }

        const freshMdx = renderTaskMdx({ ir, task: t, locale: l.code })
        const finalMdx = applyHumanBlocks(freshMdx, preservedBlocks)
        await writeFile(file, finalMdx, 'utf8')
        activePaths.add(file)
        mdxWritten++
      }
    }
  }

  // 더 이상 IR에 없는 페이지·task의 MDX 제거 (exclude 포함)
  const mdxObsoleteRemoved = await pruneObsolete(contentDir, ir.locales, defaultLocale, activePaths)

  // 각 locale의 index.mdx (사이드바 autogenerate는 파일 있어야 함)
  for (const l of ir.locales) {
    const dir = l.code === defaultLocale ? contentDir : resolve(contentDir, l.code)
    await mkdir(dir, { recursive: true })
    const indexPath = resolve(dir, 'index.mdx')
    const existing = await fileExists(indexPath)
    if (!existing) {
      await writeFile(indexPath, renderIndexMdx(ir, l.code), 'utf8')
    }
  }

  // 에셋(스크린샷) 복사
  const assetsSrc = resolve(opts.projectRoot, config.output?.assets ?? 'manual/assets')
  if (await exists(assetsSrc)) {
    const assetsDst = resolve(scaffoldDir, 'public')
    await cp(assetsSrc, assetsDst, { recursive: true, force: true })
  }

  // 빌드
  let buildResult: RenderResult['build'] = { ran: false, exitCode: null, site: null }
  if (opts.build) {
    const code = await runAstroBuild(scaffoldDir)
    buildResult = { ran: true, exitCode: code, site: siteDir }
    if (code !== 0) {
      warnings.push(`Astro build 실패 (exit ${code}). ${scaffoldDir}에서 직접 디버깅 필요.`)
    }
  }

  return {
    scaffold,
    mdxWritten,
    mdxPreserved,
    mdxObsoleteRemoved,
    astroConfigPath,
    build: buildResult,
    warnings
  }
}

async function pruneObsolete(
  contentDir: string,
  locales: ManualIR['locales'],
  defaultLocale: string,
  activePaths: Set<string>
): Promise<number> {
  let removed = 0
  for (const l of locales) {
    for (const kind of ['pages', 'tasks']) {
      const dir =
        l.code === defaultLocale ? resolve(contentDir, kind) : resolve(contentDir, l.code, kind)
      if (!(await exists(dir))) continue
      const entries = await readdir(dir, { withFileTypes: true })
      for (const e of entries) {
        if (!e.isFile() || !e.name.endsWith('.mdx')) continue
        const full = resolve(dir, e.name)
        if (!activePaths.has(full)) {
          await rm(full, { force: true })
          removed++
        }
      }
    }
  }
  return removed
}

async function loadIRFromDisk(projectRoot: string, config: ManualConfig): Promise<ManualIR> {
  const irDir = config.output?.ir ?? 'manual/ir'
  const irPath = resolve(projectRoot, irDir, 'manual.ir.json')
  const text = await readFile(irPath, 'utf8')
  return JSON.parse(text) as ManualIR
}

function renderIndexMdx(ir: ManualIR, locale: string): string {
  const title = pick({ ko: '매뉴얼', en: 'Manual' }, locale)
  const desc = pick(
    { ko: 'manual-drawer로 자동 생성된 사용자 매뉴얼', en: 'Auto-generated user manual' },
    locale
  )
  const pageLinks = ir.pages
    .filter((p) => !p.excludeFromManual)
    .map((p) => {
      const t = p.title.value[locale] ?? p.title.value[Object.keys(p.title.value)[0] ?? ''] ?? p.id
      return `- [${t}](./pages/${p.id}/)`
    })
    .join('\n')

  return `---
title: ${title}
description: ${desc}
---

# ${title}

${desc}

## 페이지 목록

${pageLinks}
`
}

function pick(map: Record<string, string>, locale: string): string {
  return map[locale] ?? Object.values(map)[0] ?? ''
}

function posixRelative(from: string, to: string): string {
  return relative(from, to).replace(/\\/g, '/')
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

async function fileExists(p: string): Promise<boolean> {
  try {
    const s = await stat(p)
    return s.isFile()
  } catch {
    return false
  }
}

function runAstroBuild(cwd: string): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
      cwd,
      stdio: 'inherit',
      shell: process.platform === 'win32'
    })
    proc.on('close', (code) => resolve(code ?? 1))
    proc.on('error', () => resolve(1))
  })
}
