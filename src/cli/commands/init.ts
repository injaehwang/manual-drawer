import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { writeFile, mkdir, stat } from 'node:fs/promises'
import { detect } from '../../detector/index.js'

export function registerInitCommand(program: Command): void {
  program
    .command('init')
    .description('manual.config.ts 초안을 감지 결과 기반으로 생성')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--force', '기존 manual.config.ts 덮어쓰기', false)
    .action(async (path: string, opts: { force: boolean }) => {
      const projectRoot = resolve(process.cwd(), path)
      const configPath = resolve(projectRoot, 'manual.config.ts')

      const exists = await fileExists(configPath)
      if (exists && !opts.force) {
        console.error(pc.red(`manual.config.ts가 이미 존재합니다. --force로 덮어쓰기.`))
        process.exit(1)
      }

      const r = await detect({ projectRoot })
      const content = renderConfig(r)

      await mkdir(resolve(projectRoot, 'manual'), { recursive: true })
      await writeFile(configPath, content, 'utf8')

      console.log(pc.green(`✓ ${configPath} 생성됨`))
      console.log(pc.dim('  다음: manual detect (또는 manual build)'))
    })
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

function renderConfig(r: Awaited<ReturnType<typeof detect>>): string {
  const locales = r.env.i18nLibrary ? `['ko', 'en']` : `['ko']`
  const defaultLocale = 'ko'

  return `import { defineManualConfig } from 'manual-drawer'

/**
 * manual-drawer 설정. 자동 감지되지 않는 정책(role, 제외 규칙, LLM 설정)을 정의.
 * 감지 결과: ${r.env.framework}@${r.env.frameworkVersion}${r.env.metaFramework ? ` + ${r.env.metaFramework}` : ''}
 */
export default defineManualConfig({
  // 분석 대상 앱 경로 (monorepo인 경우 패키지 지정)
  appRoot: '.',

  // 출력 locale. 앱의 i18n 설정에서 자동 추출되지만 수동 override 가능.
  locales: ${locales},
  defaultLocale: '${defaultLocale}',

  // 사용자 role 정의. 최소 하나. 익명만 있으면 [{ id: 'anonymous', isAnonymous: true }]
  roles: [
    {
      id: 'anonymous',
      name: { ko: '익명 사용자', en: 'Anonymous' },
      isAnonymous: true
    }
    // {
    //   id: 'admin',
    //   name: { ko: '관리자', en: 'Admin' },
    //   storageStatePath: '.manual/auth/admin.json',
    //   credentialsRef: 'MANUAL_ADMIN_CREDENTIALS'
    // }
  ],

  // 매뉴얼에서 제외할 라우트 (glob)
  exclude: [
    '/_debug/**',
    '/__dev__/**'
  ],

  // 캡처 설정
  capture: {
    mode: 'build-preview', // 'dev' | 'build-preview' | 'preview'
    workers: 4,
    viewports: [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844, isMobile: true }
    ]
  },

  // MSW + fixture 설정
  fixtures: {
    strategy: 'auto', // 'auto' = openapi → ast → llm fallback, 'manual' = fixtures/ 만 사용
    states: ['empty', 'populated', 'error']
  },

  // LLM 프로바이더 (컨텐츠 저자 전용, HTML 렌더에는 사용 안 함)
  llm: {
    provider: 'codex',
    model: 'gpt-5-codex',
    cache: true
    // apiKeyRef: 'OPENAI_API_KEY'
  },

  // 출력 경로
  output: {
    md: 'manual/pages',
    site: 'manual/site',
    ir: 'manual/ir'
  }
})
`
}
