import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { loadConfig } from '../../builder/load-config.js'
import { collect } from '../../collector/index.js'
import { applyCollectorToIR } from '../../collector/apply-to-ir.js'
import type { ManualIR } from '../../schema/index.js'

export function registerCaptureCommand(program: Command): void {
  program
    .command('capture')
    .description('Playwright로 런타임 캡처 (role × locale 매트릭스) → IR에 병합')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--mode <mode>', 'preview | dev', 'preview')
    .option('--role <id>', '특정 role만 (반복 가능)', collectArg, [] as string[])
    .option('--locale <code>', '특정 locale만 (반복 가능)', collectArg, [] as string[])
    .option('--single <roleId:locale>', '단일 조합만 캡처 (예: admin:ko)')
    .option('--verbose', '상세 로그', false)
    .action(
      async (
        path: string,
        opts: {
          mode: 'preview' | 'dev'
          role: string[]
          locale: string[]
          single?: string
          verbose: boolean
        }
      ) => {
        const projectRoot = resolve(process.cwd(), path)
        const { config } = await loadConfig(projectRoot)

        const irPath = resolve(projectRoot, config.output?.ir ?? 'manual/ir', 'manual.ir.json')
        const irText = await readFile(irPath, 'utf8').catch(() => null)
        if (!irText) {
          console.error(pc.red(`${irPath}이 없음. 먼저 'manual ir' 실행 필요.`))
          process.exit(1)
        }
        const ir = JSON.parse(irText!) as ManualIR

        const singleCombo = opts.single
          ? parseSingleCombo(opts.single)
          : undefined

        console.log(pc.bold('\nmanual capture'))
        console.log(
          pc.dim(
            `  pages=${ir.pages.length}  roles=${ir.roles.length}  locales=${ir.locales.length}  mode=${opts.mode}`
          )
        )
        console.log('')

        const result = await collect({
          projectRoot,
          ir,
          config,
          mode: opts.mode,
          verbose: opts.verbose,
          onlyRoles: opts.role.length > 0 ? opts.role : undefined,
          onlyLocales: opts.locale.length > 0 ? opts.locale : undefined,
          singleCombo
        })

        applyCollectorToIR(ir, result)
        await mkdir(dirname(irPath), { recursive: true })
        await writeFile(irPath, JSON.stringify(ir, null, 2) + '\n', 'utf8')

        const successCount = result.pageResults.filter((r) => !r.error).length
        const errorCount = result.pageResults.length - successCount
        const totalShots = result.pageResults.filter((r) => r.screenshot).length
        const totalUI = result.pageResults.reduce((a, r) => a + r.ui.length, 0)
        const totalApis = result.pageResults.reduce((a, r) => a + r.apis.length, 0)

        console.log(
          `  ${pc.cyan('조합')}         ${pc.white(String(result.combos.length))}  ${pc.dim(
            result.combos.map((c) => `${c.roleId}/${c.locale}${c.authed ? '*' : ''}`).join(' ')
          )}`
        )
        console.log(
          `  ${pc.cyan('캡처 성공')}     ${pc.white(`${successCount} / ${result.pageResults.length}`)}`
        )
        if (errorCount > 0) console.log(`  ${pc.red('캡처 실패')}     ${pc.red(String(errorCount))}`)
        console.log(`  ${pc.cyan('스크린샷')}      ${pc.white(String(totalShots))}`)
        console.log(`  ${pc.cyan('UI 요소')}       ${pc.white(String(totalUI))}`)
        console.log(`  ${pc.cyan('API 트레이스')}  ${pc.white(String(totalApis))}`)
        console.log(`  ${pc.cyan('소요')}          ${pc.white(`${(result.durationMs / 1000).toFixed(1)}s`)}`)
        console.log('')
        console.log(pc.green(`  ✓ IR 갱신: ${irPath}`))

        if (result.warnings.length > 0) {
          console.log('')
          console.log(pc.yellow(pc.bold('경고:')))
          for (const w of result.warnings) console.log(pc.yellow(`  • ${w}`))
        }

        console.log('')
      }
    )
}

function collectArg(value: string, previous: string[]): string[] {
  return [...previous, value]
}

function parseSingleCombo(spec: string): { roleId: string; locale: string } {
  const [roleId, locale] = spec.split(':')
  if (!roleId || !locale) throw new Error(`--single은 roleId:locale 형식 (예: admin:ko)`)
  return { roleId, locale }
}
