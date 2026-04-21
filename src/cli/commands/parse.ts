import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { parse as parseProject } from '../../parser/index.js'

export function registerParseCommand(program: Command): void {
  program
    .command('parse')
    .description('소스 코드 정적 분석 (라우트·컴포넌트·i18n 추출)')
    .argument('[path]', '분석 대상 프로젝트 경로', '.')
    .option('--json', '결과를 JSON으로 출력', false)
    .option('--verbose', '경고·세부 정보 포함', false)
    .action(async (path: string, opts: { json: boolean; verbose: boolean }) => {
      const projectRoot = resolve(process.cwd(), path)
      const result = await parseProject({ projectRoot })

      if (opts.json) {
        // detect 결과의 rawPackageJson은 생략 (출력 부피 축소)
        const { env, ...rest } = result
        const cleanEnv = { ...env, rawPackageJson: undefined }
        process.stdout.write(JSON.stringify({ env: cleanEnv, ...rest }, null, 2) + '\n')
        return
      }

      printHuman(result, opts.verbose)
    })
}

function printHuman(r: Awaited<ReturnType<typeof parseProject>>, verbose: boolean): void {
  console.log(pc.bold('\nmanual parse'))
  console.log(pc.dim(`  ${r.env.env.framework}@${r.env.env.frameworkVersion}${r.env.env.metaFramework ? ` + ${r.env.env.metaFramework}` : ''}`))
  console.log('')

  console.log(pc.cyan(pc.bold(`라우트 (${r.routes.length})`)))
  for (const route of r.routes) {
    const params = route.params.length > 0 ? pc.dim(` [${route.params.map((p) => `:${p.name}`).join(', ')}]`) : ''
    const meta: string[] = []
    if (route.meta.requiresAuth) meta.push('auth')
    if (Array.isArray(route.meta.roles)) meta.push(`roles:${(route.meta.roles as string[]).join(',')}`)
    if (route.isCatchAll) meta.push('catch-all')
    const metaStr = meta.length > 0 ? pc.yellow(` {${meta.join(', ')}}`) : ''
    console.log(`  ${pc.white(route.pattern.padEnd(28))} ${pc.dim(route.id)}${params}${metaStr}`)
  }

  console.log('')
  console.log(pc.cyan(pc.bold(`컴포넌트 (${r.components.length})`)))
  for (const c of r.components) {
    const details: string[] = []
    if (c.props.length > 0) details.push(`props:${c.props.length}`)
    if (c.events.length > 0) details.push(`events:${c.events.length}`)
    if (c.slots.length > 0) details.push(`slots:${c.slots.length}`)
    if (c.i18nKeysUsed.length > 0) details.push(`i18n:${c.i18nKeysUsed.length}`)
    console.log(`  ${pc.white(c.name.padEnd(20))} ${pc.dim(c.scriptKind.padEnd(7))} ${pc.dim(details.join(' '))}`)
    if (verbose && c.props.length > 0) {
      for (const p of c.props) {
        console.log(pc.dim(`    · ${p.name}: ${p.type}${p.required ? ' (required)' : ''}`))
      }
    }
  }

  console.log('')
  console.log(pc.cyan(pc.bold(`i18n`)))
  if (r.i18n.locales.length === 0) {
    console.log(pc.dim('  (없음)'))
  } else {
    console.log(`  locales: ${pc.white(r.i18n.locales.join(', '))}  (default: ${r.i18n.defaultLocale ?? '?'})`)
    console.log(`  entries: ${pc.white(String(r.i18n.entries.length))}`)
    const missingCount = r.i18n.entries.filter((e) => e.missingLocales.length > 0).length
    if (missingCount > 0) {
      console.log(pc.yellow(`  누락: ${missingCount}개 키에 번역 빠짐`))
    }
    if (verbose) {
      for (const e of r.i18n.entries.slice(0, 10)) {
        const keys = Object.entries(e.translations)
          .map(([loc, val]) => `${loc}: ${truncate(val, 30)}`)
          .join('  ')
        console.log(pc.dim(`    ${e.key} → ${keys}`))
      }
      if (r.i18n.entries.length > 10) {
        console.log(pc.dim(`    ... (+${r.i18n.entries.length - 10})`))
      }
    }
  }

  if (r.warnings.length > 0) {
    console.log('')
    console.log(pc.yellow(pc.bold('경고:')))
    for (const w of r.warnings) console.log(pc.yellow(`  • ${w}`))
  }

  console.log('')
}

function truncate(s: string, n: number): string {
  if (s.length <= n) return s
  return s.slice(0, n - 1) + '…'
}
