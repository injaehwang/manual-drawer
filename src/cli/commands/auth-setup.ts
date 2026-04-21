import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { loadConfig } from '../../builder/load-config.js'
import { runAuthSetup } from '../../collector/auth-setup.js'
import type { ManualIR } from '../../schema/index.js'

export function registerAuthSetupCommand(program: Command): void {
  program
    .command('auth-setup')
    .description('Role별 로그인 세션을 대화형으로 캡처 (브라우저 창에서 수동 로그인 후 storageState 저장)')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .requiredOption('--role <roleId>', '캡처할 role id')
    .option('--mode <mode>', 'preview | dev', 'preview')
    .option('--login-path <path>', '로그인 페이지 경로', '/login')
    .action(
      async (
        path: string,
        opts: { role: string; mode: 'preview' | 'dev'; loginPath: string }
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

        console.log(pc.bold('\nmanual auth-setup'))
        console.log(pc.dim(`  role: ${opts.role}  mode: ${opts.mode}`))

        const result = await runAuthSetup({
          projectRoot,
          ir,
          config,
          roleId: opts.role,
          mode: opts.mode,
          loginPath: opts.loginPath
        })

        console.log('')
        console.log(pc.green(`✓ storage state 저장: ${result.storageStatePath}`))
        console.log('')
      }
    )
}
