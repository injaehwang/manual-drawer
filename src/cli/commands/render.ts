import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { render } from '../../renderer/index.js'

export function registerRenderCommand(program: Command): void {
  program
    .command('render')
    .description('IR → MDX 생성 + Starlight scaffold 준비 (옵션: Astro 빌드까지)')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--build', 'MDX 생성 후 Astro 빌드 실행', false)
    .action(async (path: string, opts: { build: boolean }) => {
      const projectRoot = resolve(process.cwd(), path)
      const result = await render({ projectRoot, build: opts.build })

      console.log(pc.bold('\nmanual render'))
      console.log(pc.dim(`  scaffold: ${result.scaffold.scaffoldDir}`))
      console.log(pc.dim(`  action:   ${result.scaffold.action}`))
      console.log('')
      console.log(`  ${pc.cyan('MDX 생성')}     ${pc.white(String(result.mdxWritten))}개`)
      if (result.mdxPreserved > 0) {
        console.log(`  ${pc.cyan('휴먼 블록 보존')} ${pc.white(String(result.mdxPreserved))}개`)
      }
      if (result.mdxObsoleteRemoved > 0) {
        console.log(`  ${pc.cyan('구 MDX 제거')}   ${pc.white(String(result.mdxObsoleteRemoved))}개`)
      }
      console.log(`  ${pc.cyan('astro.config')}   ${pc.dim(result.astroConfigPath)}`)

      if (result.build.ran) {
        if (result.build.exitCode === 0) {
          console.log('')
          console.log(pc.green(`  ✓ Astro 빌드 성공 → ${result.build.site}`))
        } else {
          console.log('')
          console.log(pc.red(`  ✗ Astro 빌드 실패 (exit ${result.build.exitCode})`))
          process.exitCode = 1
        }
      } else {
        console.log('')
        console.log(pc.dim(`  (--build 옵션 없어 MDX만 생성)`))
        console.log(pc.dim(`  다음: cd ${result.scaffold.scaffoldDir} && npm install && npm run build`))
      }

      if (result.warnings.length > 0) {
        console.log('')
        console.log(pc.yellow(pc.bold('경고:')))
        for (const w of result.warnings) console.log(pc.yellow(`  • ${w}`))
      }

      console.log('')
    })
}
