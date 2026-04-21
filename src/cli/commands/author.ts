import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { loadConfig } from '../../builder/load-config.js'
import { author } from '../../author/index.js'
import type { ManualIR } from '../../schema/index.js'

export function registerAuthorCommand(program: Command): void {
  program
    .command('author')
    .description('LLM으로 페이지 설명·산문 생성. IR에 반영.')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--provider <name>', 'LLM provider (mock | codex)', undefined)
    .option('--model <name>', 'model id override', undefined)
    .option('--no-cache', '캐시 비활성화')
    .option('--dry-run', 'LLM 호출 없이 대상만 표시', false)
    .action(
      async (
        path: string,
        opts: { provider?: string; model?: string; cache: boolean; dryRun: boolean }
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

        console.log(pc.bold('\nmanual author'))
        console.log(pc.dim(`  pages: ${ir.pages.length}  locales: ${ir.locales.map((l) => l.code).join(', ')}`))

        const result = await author({
          projectRoot,
          ir,
          config,
          provider: opts.provider,
          model: opts.model,
          cache: opts.cache,
          dryRun: opts.dryRun
        })

        if (!opts.dryRun) {
          await mkdir(dirname(irPath), { recursive: true })
          await writeFile(irPath, JSON.stringify(ir, null, 2) + '\n', 'utf8')
        }

        console.log('')
        console.log(`  ${pc.cyan('provider')}       ${pc.white(`${result.provider} / ${result.model}`)}`)
        console.log(`  ${pc.cyan('LLM 호출')}       ${pc.white(String(result.callCount))}`)
        console.log(`  ${pc.cyan('캐시 히트')}      ${pc.white(String(result.cachedCount))}`)
        console.log(`  ${pc.cyan('IR 업데이트')}    ${pc.white(String(result.items.length))}`)
        console.log('')
        for (const it of result.items.slice(0, 10)) {
          const tag = it.fromCache ? pc.dim('[cache]') : pc.green('[new] ')
          console.log(`  ${tag} ${it.pageId ?? '-'} (${it.locale})`)
          console.log(pc.dim(`    → ${truncate(it.after, 90)}`))
        }
        if (result.items.length > 10) {
          console.log(pc.dim(`  ... (+${result.items.length - 10})`))
        }

        if (result.warnings.length > 0) {
          console.log('')
          console.log(pc.yellow(pc.bold('경고:')))
          for (const w of result.warnings) console.log(pc.yellow(`  • ${w}`))
        }

        if (!opts.dryRun) {
          console.log('')
          console.log(pc.green(`  ✓ IR 갱신: ${irPath}`))
        }
        console.log('')
      }
    )
}

function truncate(s: string, n: number): string {
  if (s.length <= n) return s
  return s.slice(0, n - 1) + '…'
}
