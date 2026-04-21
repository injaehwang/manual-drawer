import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { loadConfig } from '../../builder/load-config.js'
import { parse as parseProject } from '../../parser/index.js'
import { discoverTasks } from '../../tasks/index.js'
import { applyTasksToIR } from '../../tasks/apply-to-ir.js'
import type { ManualIR } from '../../schema/index.js'

export function registerDiscoverCommand(program: Command): void {
  program
    .command('discover')
    .description('E2E 테스트 + Pinia actions에서 사용자 Task 후보 발견 → IR.tasks에 병합')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--json', 'JSON 출력', false)
    .action(async (path: string, opts: { json: boolean }) => {
      const projectRoot = resolve(process.cwd(), path)
      const { config } = await loadConfig(projectRoot)
      const irPath = resolve(projectRoot, config.output?.ir ?? 'manual/ir', 'manual.ir.json')

      const irText = await readFile(irPath, 'utf8').catch(() => null)
      if (!irText) {
        console.error(pc.red(`${irPath}이 없음. 먼저 'manual ir' 실행 필요.`))
        process.exit(1)
      }
      const ir = JSON.parse(irText!) as ManualIR

      const parseResult = await parseProject({ projectRoot })
      const discover = await discoverTasks({ projectRoot, parseResult })
      const applied = applyTasksToIR(ir, discover)

      await mkdir(dirname(irPath), { recursive: true })
      await writeFile(irPath, JSON.stringify(ir, null, 2) + '\n', 'utf8')

      if (opts.json) {
        process.stdout.write(
          JSON.stringify(
            {
              tasks: discover.tasks,
              piniaActions: discover.piniaActions,
              applied,
              warnings: discover.warnings
            },
            null,
            2
          ) + '\n'
        )
        return
      }

      console.log(pc.bold('\nmanual discover'))
      console.log('')
      console.log(`  ${pc.cyan('E2E Tasks')}         ${pc.white(String(discover.tasks.length))}`)
      console.log(`  ${pc.cyan('Pinia actions')}     ${pc.white(String(discover.piniaActions.length))}`)
      console.log(`  ${pc.cyan('교차검증')}          ${pc.white(String(applied.crossValidated))}`)
      console.log(`  ${pc.cyan('IR 추가')}           ${pc.white(String(applied.added))}`)
      console.log('')

      for (const t of discover.tasks.slice(0, 10)) {
        const cross = discover.piniaActions.some((a) =>
          a.humanName.toLowerCase().includes(t.humanName.toLowerCase().slice(0, 6))
        )
        console.log(
          `  ${pc.green('[e2e]')} ${pc.white(t.humanName.padEnd(28))} ${pc.dim(t.sourceFile)} ${cross ? pc.yellow('✓ pinia') : ''}`
        )
      }
      if (discover.tasks.length > 10) console.log(pc.dim(`  ... (+${discover.tasks.length - 10})`))

      if (discover.piniaActions.length > 0) {
        console.log('')
        for (const a of discover.piniaActions.slice(0, 10)) {
          console.log(`  ${pc.blue('[pinia]')} ${pc.white(a.humanName.padEnd(26))} ${pc.dim(`${a.storeName}.${a.actionName}`)}`)
        }
        if (discover.piniaActions.length > 10)
          console.log(pc.dim(`  ... (+${discover.piniaActions.length - 10})`))
      }

      if (discover.warnings.length > 0) {
        console.log('')
        console.log(pc.yellow(pc.bold('경고:')))
        for (const w of discover.warnings) console.log(pc.yellow(`  • ${w}`))
      }

      console.log('')
      console.log(pc.green(`  ✓ IR 갱신: ${irPath}`))
      console.log('')
    })
}
