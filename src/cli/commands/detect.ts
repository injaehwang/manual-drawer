import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { detect } from '../../detector/index.js'

export function registerDetectCommand(program: Command): void {
  program
    .command('detect')
    .description('프로젝트 환경(Vue/Nuxt/Vite/i18n/상태관리/테스트) 자동 감지')
    .argument('[path]', '분석 대상 프로젝트 경로', '.')
    .option('--json', '결과를 JSON으로 출력 (파이핑용)', false)
    .action(async (path: string, opts: { json: boolean }) => {
      const projectRoot = resolve(process.cwd(), path)
      const result = await detect({ projectRoot })

      if (opts.json) {
        process.stdout.write(JSON.stringify(result, null, 2) + '\n')
        return
      }

      printHuman(result)
    })
}

function printHuman(r: Awaited<ReturnType<typeof detect>>): void {
  const ok = (k: string, v: unknown) => `  ${pc.cyan(k.padEnd(22))} ${pc.white(String(v))}`
  const dim = (k: string, v: unknown) => `  ${pc.dim(k.padEnd(22))} ${pc.dim(String(v))}`

  console.log(pc.bold('\nmanual detect'))
  console.log(pc.dim(`  projectRoot: ${r.env.projectRoot}`))
  console.log('')
  console.log(ok('framework', `${r.env.framework}@${r.env.frameworkVersion}`))
  console.log(
    r.env.metaFramework
      ? ok('metaFramework', `${r.env.metaFramework}@${r.env.metaFrameworkVersion ?? '?'}`)
      : dim('metaFramework', 'none')
  )
  console.log(ok('bundler', `${r.env.bundler}${r.env.bundlerVersion ? `@${r.env.bundlerVersion}` : ''}`))
  console.log(ok('stateManagement', r.env.stateManagement ?? 'none'))
  console.log(ok('i18n', r.env.i18nLibrary ?? 'none'))
  console.log(ok('typescript', r.env.typescript))
  console.log(ok('packageManager', r.env.packageManager))
  console.log(
    r.env.monorepo.kind === 'none'
      ? dim('monorepo', 'none')
      : ok('monorepo', `${r.env.monorepo.kind}${r.env.monorepo.appEntry ? ` (${r.env.monorepo.appEntry})` : ''}`)
  )

  if (r.env.testFrameworks.length > 0) {
    console.log(ok('testFrameworks', r.env.testFrameworks.join(', ')))
  }

  if (r.env.apiSchemaSources.length > 0) {
    console.log(ok('apiSchemas', r.env.apiSchemaSources.map((s) => `${s.kind}: ${s.path}`).join(', ')))
  }

  if (r.warnings.length > 0) {
    console.log('')
    console.log(pc.yellow(pc.bold('경고:')))
    for (const w of r.warnings) {
      console.log(pc.yellow(`  • ${w}`))
    }
  }

  if (r.unsupported.length > 0) {
    console.log('')
    console.log(pc.red(pc.bold('미지원 감지:')))
    for (const u of r.unsupported) {
      console.log(pc.red(`  • ${u}`))
    }
  }

  console.log('')
}
