import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { buildIR } from '../../builder/index.js'

export function registerIrCommand(program: Command): void {
  program
    .command('ir')
    .description('IR 파일(manual.ir.json) 구축 — detect + parse + config 통합, 스키마 검증 포함')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--dry-run', '파일 기록 없이 결과만 출력', false)
    .option('--json', '결과 요약을 JSON으로 출력', false)
    .action(async (path: string, opts: { dryRun: boolean; json: boolean }) => {
      const projectRoot = resolve(process.cwd(), path)
      const result = await buildIR({ projectRoot, dryRun: opts.dryRun })

      if (opts.json) {
        const summary = {
          valid: result.validation.valid,
          errors: result.validation.errors.length,
          warnings: result.warnings.length,
          configPath: result.configPath,
          isConfigDefault: result.isConfigDefault,
          written: result.written,
          counts: {
            locales: result.ir.locales.length,
            roles: result.ir.roles.length,
            pages: result.ir.pages.length,
            components: result.ir.components?.length ?? 0,
            i18n: result.ir.i18n?.length ?? 0,
            assumptions: result.ir.assumptions?.length ?? 0
          }
        }
        process.stdout.write(JSON.stringify(summary, null, 2) + '\n')
        if (!result.validation.valid) process.exitCode = 1
        return
      }

      printHuman(result)
      if (!result.validation.valid) process.exitCode = 1
    })
}

function printHuman(r: Awaited<ReturnType<typeof buildIR>>): void {
  console.log(pc.bold('\nmanual ir'))

  if (r.configPath) {
    console.log(pc.dim(`  config: ${r.configPath}`))
  } else {
    console.log(pc.yellow(`  config: (기본값 사용 — manual init 권장)`))
  }

  const line = (k: string, v: string | number) => console.log(`  ${pc.cyan(k.padEnd(14))} ${pc.white(String(v))}`)

  console.log('')
  line('locales', `${r.ir.locales.length}  (${r.ir.locales.map((l) => l.code).join(', ')})`)
  line('roles', `${r.ir.roles.length}  (${r.ir.roles.map((x) => x.id).join(', ')})`)
  line('pages', r.ir.pages.length)
  line('components', r.ir.components?.length ?? 0)
  line('i18n entries', r.ir.i18n?.length ?? 0)
  line('assumptions', r.ir.assumptions?.length ?? 0)

  console.log('')
  if (r.validation.valid) {
    console.log(pc.green(`  ✓ 스키마 검증 통과`))
  } else {
    console.log(pc.red(`  ✗ 스키마 검증 실패 (${r.validation.errors.length}개 에러)`))
    for (const err of r.validation.errors.slice(0, 10)) {
      console.log(pc.red(`    · ${err.path}: ${err.message}`))
    }
    if (r.validation.errors.length > 10) {
      console.log(pc.red(`    ... (+${r.validation.errors.length - 10})`))
    }
  }

  if (r.written) {
    console.log(pc.dim(`  → 기록됨: ${r.written.path}  (${(r.written.bytes / 1024).toFixed(1)} KB)`))
  } else {
    console.log(pc.dim(`  (dry-run: 파일 기록 안 함)`))
  }

  if (r.warnings.length > 0) {
    console.log('')
    console.log(pc.yellow(pc.bold('경고:')))
    for (const w of r.warnings) console.log(pc.yellow(`  • ${w}`))
  }

  console.log('')
}
