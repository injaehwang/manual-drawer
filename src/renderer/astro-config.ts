/**
 * IR → astro.config.mjs 생성기.
 *
 * locales, defaultLocale, sidebar, site title 등을 IR + ManualConfig에서 유도한다.
 */

import type { ManualIR } from '../schema/index.js'
import type { ManualConfig } from '../config/index.js'

export interface AstroConfigInput {
  ir: ManualIR
  config: ManualConfig
  /** scaffold 기준의 Astro outDir. 프로젝트 루트에서 계산된 상대 경로. */
  outDirRelative: string
  /** 매뉴얼 제목 (없으면 config.name 또는 기본값) */
  title?: string
}

export function generateAstroConfig(input: AstroConfigInput): string {
  const { ir, config, outDirRelative, title = '사용자 매뉴얼' } = input

  const defaultLocale = config.defaultLocale
  const locales: Record<string, { label: string; lang: string }> = {}
  for (const l of ir.locales) {
    const key = l.code === defaultLocale ? 'root' : l.code
    locales[key] = { label: l.name ?? l.code, lang: l.code }
  }

  // sidebar: pages/ 와 tasks/ 자동생성
  const sidebar = [
    {
      label: '페이지',
      autogenerate: { directory: 'pages' }
    }
  ]
  if ((ir.tasks?.length ?? 0) > 0) {
    sidebar.push({
      label: '작업 가이드',
      autogenerate: { directory: 'tasks' }
    })
  }

  const localesJson = JSON.stringify(locales, null, 2).replace(/\n/g, '\n      ')
  const sidebarJson = JSON.stringify(sidebar, null, 2).replace(/\n/g, '\n      ')

  return `// manual-drawer가 자동 생성. 수동 편집 시 \`manual render --no-config\` 옵션 참고.
import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'

export default defineConfig({
  outDir: ${JSON.stringify(outDirRelative)},
  integrations: [
    starlight({
      title: ${JSON.stringify(title)},
      description: 'manual-drawer로 생성된 사용자 매뉴얼',
      defaultLocale: 'root',
      locales: ${localesJson},
      customCss: ['./src/styles/custom.css'],
      sidebar: ${sidebarJson}
    })
  ]
})
`
}
