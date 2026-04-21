/**
 * DiscoverResult를 IR.tasks에 병합하고, 각 Page의 taskIds / referencedByTaskIds를 갱신한다.
 *
 * 매칭 전략:
 *   - E2E task의 첫 startPath로 시작 페이지를 찾는다 (pattern 매칭)
 *   - visitedPaths 나머지는 referencedPageIds가 된다
 *   - Pinia action은 startPage를 알 수 없으므로 humanName만 두고 startPageId는 첫 페이지로 fallback + 낮은 confidence
 *   - E2E task와 Pinia action이 유사 이름이면 confidence를 올린다 (교차검증)
 */

import type { ManualIR } from '../schema/index.js'
import type { DiscoverResult, DiscoveredTask } from './index.js'

export function applyTasksToIR(ir: ManualIR, discover: DiscoverResult): { added: number; crossValidated: number } {
  const pages = ir.pages
  const piniaActions = discover.piniaActions

  const existingTaskIds = new Set((ir.tasks ?? []).map((t) => t.id))
  const newTasks: NonNullable<ManualIR['tasks']> = [...(ir.tasks ?? [])]
  let added = 0
  let crossValidated = 0

  // 각 페이지의 taskIds/referencedByTaskIds를 먼저 초기화 (방금 발견한 것만 반영되게)
  for (const p of pages) {
    p.taskIds = []
    p.referencedByTaskIds = []
  }

  for (const t of discover.tasks) {
    const startPage = findBestPage(t.startPaths[0] ?? '', pages) ?? pages[0]
    if (!startPage) continue

    const visited = t.visitedPaths
      .map((vp) => findBestPage(vp, pages))
      .filter((p): p is NonNullable<typeof p> => !!p && p.id !== startPage.id)
    const referencedPageIds = Array.from(new Set(visited.map((p) => p.id)))

    const piniaMatch = piniaActions.find((a) => similarNames(a.humanName, t.humanName))
    const confidence = piniaMatch ? Math.min(1, t.confidence + 0.1) : t.confidence
    if (piniaMatch) crossValidated++

    let id = t.id
    if (existingTaskIds.has(id)) id = `${id}-${newTasks.length + 1}`

    newTasks.push({
      id,
      humanName: { ko: t.humanName, en: t.humanName },
      description: { ko: '', en: '' },
      source: 'e2e' as const,
      confidence,
      steps: synthesizeSteps(t),
      startPageId: startPage.id,
      endPageId: null,
      referencedPageIds,
      rolesRequired: startPage.rolesAvailable ?? [],
      preconditions: [],
      tags: t.group ? [t.group] : [],
      estimatedDuration: null
    })
    existingTaskIds.add(id)
    added++

    // 페이지 taskIds 갱신
    startPage.taskIds = Array.from(new Set([...(startPage.taskIds ?? []), id]))
    for (const rel of visited) {
      rel.referencedByTaskIds = Array.from(new Set([...(rel.referencedByTaskIds ?? []), id]))
    }
  }

  // Pinia-only actions: E2E에 매칭 안 된 것만 낮은 신뢰도 task로
  for (const a of piniaActions) {
    const alreadyMatched = discover.tasks.some((t) => similarNames(a.humanName, t.humanName))
    if (alreadyMatched) continue

    const id = slugify(a.id)
    if (existingTaskIds.has(id)) continue

    const startPage = pages[0]
    if (!startPage) continue

    newTasks.push({
      id,
      humanName: { ko: a.humanName, en: a.humanName },
      description: { ko: `Pinia action \`${a.storeName}.${a.actionName}\`에서 유추된 작업`, en: '' },
      source: 'pinia' as const,
      confidence: 0.4,
      steps: [
        {
          order: 1,
          kind: 'interact' as const,
          description: { ko: '관련 UI 조작', en: 'Trigger related UI' },
          pageId: startPage.id,
          subStateId: null,
          uiElementId: null
        }
      ],
      startPageId: startPage.id,
      endPageId: null,
      referencedPageIds: [],
      rolesRequired: [],
      preconditions: [],
      tags: ['pinia'],
      estimatedDuration: null
    })
    existingTaskIds.add(id)
    added++
  }

  ir.tasks = newTasks
  return { added, crossValidated }
}

function synthesizeSteps(t: DiscoveredTask): NonNullable<ManualIR['tasks']>[number]['steps'] {
  type StepArr = NonNullable<ManualIR['tasks']>[number]['steps']
  type Step = StepArr[number]
  const steps: Step[] = []
  t.visitedPaths.forEach((path, i) => {
    steps.push({
      order: i + 1,
      kind: 'navigate' as const,
      description: { ko: `\`${path}\`로 이동`, en: `Navigate to \`${path}\`` },
      pageId: '',
      subStateId: null,
      uiElementId: null
    })
  })
  if (steps.length === 0) {
    steps.push({
      order: 1,
      kind: 'interact' as const,
      description: { ko: '작업 시작', en: 'Begin task' },
      pageId: '',
      subStateId: null,
      uiElementId: null
    })
  }
  return steps as StepArr
}

function findBestPage(
  path: string,
  pages: ManualIR['pages']
): ManualIR['pages'][number] | null {
  if (!path) return null
  // 1. 정확 일치
  const exact = pages.find((p) => p.route.pattern === path)
  if (exact) return exact
  // 2. 파라미터 허용 매칭 (/projects/p-alpha → /projects/:id)
  const paramMatch = pages
    .filter((p) => p.route.pattern.includes(':'))
    .find((p) => patternToRegex(p.route.pattern).test(path))
  if (paramMatch) return paramMatch
  // 3. prefix
  const prefixMatch = pages.find((p) => path.startsWith(p.route.pattern + '/'))
  return prefixMatch ?? null
}

function patternToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  const regex = escaped.replace(/:\w+(\([^)]+\))?/g, '[^/]+').replace(/\*\*?/g, '.*')
  return new RegExp(`^${regex}$`)
}

function similarNames(a: string, b: string): boolean {
  const na = normalize(a)
  const nb = normalize(b)
  if (!na || !nb) return false
  return na === nb || na.includes(nb) || nb.includes(na)
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s_\-]+/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80) || 'task'
}
