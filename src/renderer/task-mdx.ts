/**
 * Task 1개 → MDX (locale별).
 * Renderer가 각 Page MDX와 별도로 tasks/{id}.mdx를 생성.
 */

import type { ManualIR } from '../schema/index.js'
import { buildHumanBlockMarker } from './merge.js'

type Task = NonNullable<ManualIR['tasks']>[number]

export interface TaskMdxInput {
  ir: ManualIR
  task: Task
  locale: string
}

export function renderTaskMdx(input: TaskMdxInput): string {
  const { ir, task, locale } = input
  const title = pick(task.humanName as Record<string, string>, locale) ?? task.id
  const description = pick((task.description ?? {}) as Record<string, string>, locale)

  const startPage = ir.pages.find((p) => p.id === task.startPageId)
  const startTitle = startPage
    ? pick(startPage.title.value as Record<string, string>, locale) ?? task.startPageId
    : task.startPageId

  const parts: string[] = []
  parts.push('---')
  parts.push(`title: ${yamlString(title)}`)
  if (description) parts.push(`description: ${yamlString(description)}`)
  parts.push('---')
  parts.push('')
  parts.push('import HumanBlock from \'@components/HumanBlock.astro\'')
  parts.push('')

  parts.push(locale === 'ko' ? `> **시작 지점:** [${startTitle}](../pages/${task.startPageId}/)` : `> **Starts at:** [${startTitle}](../pages/${task.startPageId}/)`)
  parts.push('')

  if ((task.rolesRequired ?? []).length > 0) {
    parts.push(locale === 'ko' ? `**필요 역할:** ${(task.rolesRequired ?? []).join(', ')}` : `**Required role:** ${(task.rolesRequired ?? []).join(', ')}`)
    parts.push('')
  }

  if (typeof task.confidence === 'number' && task.confidence < 0.6) {
    parts.push(locale === 'ko' ? `> ⚠️ 자동 추론 (신뢰도 ${(task.confidence * 100).toFixed(0)}%) — 사람 검토 필요` : `> ⚠️ Auto-inferred (confidence ${(task.confidence * 100).toFixed(0)}%) — human review needed`)
    parts.push('')
  }

  parts.push(locale === 'ko' ? '## 단계' : '## Steps')
  parts.push('')

  const steps = task.steps ?? []
  steps.forEach((step, i) => {
    const stepDesc = pick((step.description ?? {}) as Record<string, string>, locale) ?? `Step ${i + 1}`
    parts.push(`### ${i + 1}. ${stepDesc}`)
    parts.push('')
    if (step.pageId) {
      const relatedPage = ir.pages.find((p) => p.id === step.pageId)
      if (relatedPage) {
        const rt = pick(relatedPage.title.value as Record<string, string>, locale) ?? step.pageId
        parts.push(locale === 'ko' ? `페이지: [${rt}](../pages/${step.pageId}/)` : `Page: [${rt}](../pages/${step.pageId}/)`)
        parts.push('')
      }
    }
  })

  if (task.referencedPageIds && task.referencedPageIds.length > 0) {
    parts.push(locale === 'ko' ? '## 관련 페이지' : '## Related pages')
    parts.push('')
    for (const pid of task.referencedPageIds) {
      const page = ir.pages.find((p) => p.id === pid)
      const t = page
        ? pick(page.title.value as Record<string, string>, locale) ?? pid
        : pid
      parts.push(`- [${t}](../pages/${pid}/)`)
    }
    parts.push('')
  }

  parts.push('<HumanBlock name="추가 메모">')
  parts.push(buildHumanBlockMarker('추가 메모', locale === 'ko' ? '*(팁·주의사항을 여기에 적어두세요. 재생성 시 보존됩니다.)*' : '*(Add tips or cautions here. Preserved on regeneration.)*'))
  parts.push('</HumanBlock>')
  parts.push('')

  return parts.join('\n')
}

function pick(map: Record<string, string>, locale: string): string | null {
  if (map[locale]) return map[locale]
  const fallback = Object.values(map)[0]
  return fallback ?? null
}

function yamlString(s: string): string {
  if (/[:#[\]{}&*!|>'"%@`\n]/.test(s) || s.startsWith(' ') || s.endsWith(' ')) {
    return JSON.stringify(s)
  }
  return s
}
