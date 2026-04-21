/**
 * Task 발견기.
 *
 * E2E 테스트 파일(Playwright/Cypress)과 Pinia actions를 정적으로 훑어
 * "사용자 작업 후보"를 추출한다.
 *
 * 우선순위:
 *   1. Playwright/Cypress test(name) — 이름이 가장 자연어에 가깝고 시퀀스도 있음
 *   2. Pinia action 이름 — 단서는 강하지만 흐름 정보 부족
 *
 * 둘 중 무엇이든 발견되면 ParseResult의 routes를 매칭해 Task.startPageId·referencedPageIds를 채운다.
 */

import { readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import fg from 'fast-glob'
import type { ParseResult } from '../parser/index.js'
import type { ManualIR } from '../schema/index.js'

export interface DiscoveredTask {
  id: string
  humanName: string
  source: 'e2e' | 'pinia'
  /** 신뢰도: 1 (여러 소스 교차), 0.8 (단일 소스 강한 단서), 0.5 (약한 단서) */
  confidence: number
  /** 힌트로 잡은 시작 경로 (e2e에서 goto로 발견) */
  startPaths: string[]
  /** 경유한 경로들 */
  visitedPaths: string[]
  /** describe 그룹(있으면) */
  group?: string
  /** 원본 파일 상대 경로 */
  sourceFile: string
}

export interface DiscoveredPiniaAction {
  id: string
  humanName: string
  storeName: string
  actionName: string
  sourceFile: string
}

export interface DiscoverOptions {
  projectRoot: string
  parseResult: ParseResult
}

export interface DiscoverResult {
  tasks: DiscoveredTask[]
  piniaActions: DiscoveredPiniaAction[]
  warnings: string[]
}

const TEST_GLOBS = [
  'e2e/**/*.{ts,js,spec.ts,spec.js,test.ts,test.js}',
  'tests/e2e/**/*.{ts,js}',
  'cypress/e2e/**/*.{ts,js}',
  'cypress/integration/**/*.{ts,js}',
  'playwright/**/*.spec.{ts,js}',
  'tests/**/*.spec.{ts,js}'
]

export async function discoverTasks(opts: DiscoverOptions): Promise<DiscoverResult> {
  const warnings: string[] = []
  const tasks: DiscoveredTask[] = []
  const piniaActions: DiscoveredPiniaAction[] = []

  // 1) E2E 테스트 수집
  const testFiles = await fg(TEST_GLOBS, {
    cwd: opts.projectRoot,
    dot: false,
    absolute: true
  })

  for (const abs of testFiles) {
    try {
      const text = await readFile(abs, 'utf8')
      const rel = abs.slice(opts.projectRoot.length + 1).replace(/\\/g, '/')
      const discovered = extractTestsFromSource(text, rel)
      for (const t of discovered) tasks.push(t)
    } catch (err) {
      warnings.push(`테스트 파일 읽기 실패: ${abs} — ${(err as Error).message}`)
    }
  }

  // 2) Pinia actions 수집
  for (const comp of opts.parseResult.components) {
    if (comp.filePath.includes('/stores/') || comp.filePath.includes('\\stores\\')) {
      try {
        const abs = resolve(opts.projectRoot, comp.relativePath)
        if (!(await fileExists(abs))) continue
        const text = await readFile(abs, 'utf8')
        const actions = extractPiniaActions(text, comp.relativePath)
        for (const a of actions) piniaActions.push(a)
      } catch (err) {
        warnings.push(`Pinia 스토어 읽기 실패: ${comp.filePath} — ${(err as Error).message}`)
      }
    }
  }

  // 혹은 src/stores 폴더 직접 스캔 (components에 누락된 store 파일 보강)
  const storeFiles = await fg(['src/stores/**/*.ts', 'src/stores/**/*.js'], {
    cwd: opts.projectRoot,
    absolute: true
  })
  for (const abs of storeFiles) {
    if (opts.parseResult.components.some((c) => abs.includes(c.relativePath.replace(/\//g, '\\')))) continue
    try {
      const text = await readFile(abs, 'utf8')
      const rel = abs.slice(opts.projectRoot.length + 1).replace(/\\/g, '/')
      const actions = extractPiniaActions(text, rel)
      for (const a of actions) piniaActions.push(a)
    } catch {
      // skip
    }
  }

  return { tasks, piniaActions, warnings }
}

// ---------- E2E 테스트 파싱 (문자열 기반 휴리스틱) ----------

function extractTestsFromSource(src: string, sourceFile: string): DiscoveredTask[] {
  const tasks: DiscoveredTask[] = []

  // describe 그룹 추적 (간단히 각 test에 가장 가까운 describe의 이름 매칭)
  const describeRanges: Array<{ name: string; start: number; end: number }> = []
  const describeRe = /\b(?:test\.describe|describe)\s*\(\s*(['"`])([^'"`]+)\1/g
  const blockBounds = findBlockBounds(src)

  let m: RegExpExecArray | null
  while ((m = describeRe.exec(src)) !== null) {
    const name = m[2]
    if (!name) continue
    const start = m.index
    const end = findMatchingBlockEnd(blockBounds, start) ?? src.length
    describeRanges.push({ name, start, end })
  }

  // test('이름', async ({page}) => {...})
  const testRe = /(?:^|[\s;])\b(?:test|it)(?:\.only|\.skip)?\s*\(\s*(['"`])([^'"`]+)\1\s*,\s*(?:async\s*)?\(/g
  while ((m = testRe.exec(src)) !== null) {
    const name = m[2]
    if (!name) continue
    const testStart = m.index
    const testEnd = findMatchingBlockEnd(blockBounds, testStart) ?? src.length
    const body = src.slice(testStart, testEnd)

    // 가장 가까운(포함하는) describe
    const parent = describeRanges
      .filter((d) => d.start < testStart && d.end > testStart)
      .sort((a, b) => b.start - a.start)[0]
    const group = parent?.name

    // 방문 경로
    const visited = Array.from(body.matchAll(/\.goto\(\s*(['"`])([^'"`]+)\1/g))
      .map((match) => match[2])
      .filter((p): p is string => !!p)
    const startPaths = visited.slice(0, 1)

    tasks.push({
      id: slugify(name),
      humanName: name,
      source: 'e2e',
      confidence: 0.85,
      startPaths,
      visitedPaths: visited,
      group,
      sourceFile
    })
  }

  return tasks
}

// ---------- Pinia actions 파싱 ----------

function extractPiniaActions(src: string, sourceFile: string): DiscoveredPiniaAction[] {
  const out: DiscoveredPiniaAction[] = []

  // defineStore('id', () => { function foo() {...}; return { foo, ... } })
  const storeMatch = src.match(/defineStore\s*\(\s*(['"`])([^'"`]+)\1/)
  if (!storeMatch) return out
  const storeName = storeMatch[2] ?? 'unknown'

  // setup syntax의 `function name(...)` 중 return 객체에 포함된 것만
  const functions = Array.from(src.matchAll(/function\s+([a-zA-Z_$][\w$]*)\s*\(/g))
    .map((m) => m[1])
    .filter((n): n is string => !!n && !isHelperName(n))

  // options syntax: actions: { name() {...}, name2: () => {...} }
  const actionsBlock = src.match(/actions\s*:\s*\{([\s\S]*?)\n\s*\}/)
  const optionActions: string[] = actionsBlock
    ? Array.from(actionsBlock[1]!.matchAll(/(?:^|\n)\s*([a-zA-Z_$][\w$]*)\s*(?:\([^)]*\)|[:=])/g))
        .map((m) => m[1])
        .filter((n): n is string => !!n && !isHelperName(n))
    : []

  const allActions = new Set([...functions, ...optionActions])

  for (const name of allActions) {
    if (!looksLikeAction(name)) continue
    out.push({
      id: `${storeName}.${name}`,
      humanName: humanizeActionName(name),
      storeName,
      actionName: name,
      sourceFile
    })
  }

  return out
}

function isHelperName(n: string): boolean {
  return ['computed', 'ref', 'reactive', 'watch', 'onMounted', 'defineStore'].includes(n)
}

/**
 * 사용자 의도로 보일 법한 action 이름만 task 후보로.
 * 동사로 시작하거나 create/update/delete/submit/save 등 동작어 포함.
 */
function looksLikeAction(name: string): boolean {
  return /^(create|add|new|update|edit|save|delete|remove|archive|submit|send|upload|download|export|import|login|logout|register|search|filter|sort|toggle|switch|enable|disable|start|stop|cancel|confirm|approve|reject|fetch|load|reload|change|set)/i.test(
    name
  )
}

function humanizeActionName(name: string): string {
  // camelCase → space-separated: "createProject" → "Create project"
  const spaced = name.replace(/([A-Z])/g, ' $1').trim().toLowerCase()
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

// ---------- 블록 범위 추적 (정확한 end 잡기용) ----------

interface BlockBounds {
  opens: number[] // { 위치
  closes: number[] // } 위치
  matching: Map<number, number> // open → close
}

function findBlockBounds(src: string): BlockBounds {
  const opens: number[] = []
  const closes: number[] = []
  const matching = new Map<number, number>()
  const stack: number[] = []
  let inString: string | null = null
  let inComment: null | 'line' | 'block' = null
  let escape = false

  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    const n = src[i + 1]
    if (escape) {
      escape = false
      continue
    }
    if (inComment === 'line') {
      if (c === '\n') inComment = null
      continue
    }
    if (inComment === 'block') {
      if (c === '*' && n === '/') {
        inComment = null
        i++
      }
      continue
    }
    if (inString) {
      if (c === '\\') {
        escape = true
        continue
      }
      if (c === inString) inString = null
      continue
    }
    if (c === '/' && n === '/') {
      inComment = 'line'
      continue
    }
    if (c === '/' && n === '*') {
      inComment = 'block'
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      inString = c
      continue
    }
    if (c === '{') {
      opens.push(i)
      stack.push(i)
      continue
    }
    if (c === '}') {
      closes.push(i)
      const open = stack.pop()
      if (open !== undefined) matching.set(open, i)
      continue
    }
  }

  return { opens, closes, matching }
}

/**
 * 주어진 test() 호출 시작 위치에서 이어지는 가장 가까운 { 의 닫힘 위치를 찾는다.
 */
function findMatchingBlockEnd(b: BlockBounds, afterIdx: number): number | null {
  const open = b.opens.find((o) => o >= afterIdx)
  if (open === undefined) return null
  return b.matching.get(open) ?? null
}

function slugify(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9\-가-힣]/g, '')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80) || 'task'
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}
