import type { Command } from 'commander'
import pc from 'picocolors'
import { resolve } from 'node:path'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import { buildIR } from '../../builder/index.js'
import { collect } from '../../collector/index.js'
import { applyCollectorToIR } from '../../collector/apply-to-ir.js'
import { author } from '../../author/index.js'
import { render } from '../../renderer/index.js'
import { loadConfig } from '../../builder/load-config.js'
import { parse as parseProject } from '../../parser/index.js'
import { discoverTasks } from '../../tasks/index.js'
import { applyTasksToIR } from '../../tasks/apply-to-ir.js'
import type { ManualIR } from '../../schema/index.js'

type Phase = 'ir' | 'discover' | 'capture' | 'author' | 'render'

export function registerBuildCommand(program: Command): void {
  program
    .command('build')
    .description('전체 파이프라인 실행 (ir → capture → author → render --build)')
    .argument('[path]', '대상 프로젝트 경로', '.')
    .option('--skip <phases>', 'skip할 단계 (쉼표 구분: capture,author)', '')
    .option('--no-site', 'MDX까지만. Astro 빌드 생략')
    .option('--capture-mode <mode>', 'preview | dev', 'preview')
    .option('--provider <name>', 'LLM provider (mock | codex)', undefined)
    .option('--verbose', '상세 로그', false)
    .action(
      async (
        path: string,
        opts: {
          skip: string
          site: boolean
          captureMode: 'preview' | 'dev'
          provider?: string
          verbose: boolean
        }
      ) => {
        const projectRoot = resolve(process.cwd(), path)
        const skip = new Set(
          opts.skip
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean) as Phase[]
        )

        console.log(pc.bold('\nmanual build'))
        console.log(pc.dim(`  project: ${projectRoot}`))
        console.log(pc.dim(`  skip: ${[...skip].join(',') || '(none)'}`))
        console.log('')

        const { config } = await loadConfig(projectRoot)
        const irPath = resolve(projectRoot, config.output?.ir ?? 'manual/ir', 'manual.ir.json')
        const startedAt = Date.now()

        // 1. IR
        step('ir')
        const irResult = await buildIR({ projectRoot })
        if (!irResult.validation.valid) {
          console.log(pc.red(`  ✗ IR 스키마 검증 실패 (${irResult.validation.errors.length} errors)`))
          process.exitCode = 1
          return
        }
        done(`pages=${irResult.ir.pages.length} components=${irResult.ir.components?.length ?? 0}`)

        let ir: ManualIR = irResult.ir

        // 2. Discover tasks (E2E + Pinia)
        if (!skip.has('discover')) {
          step('discover')
          try {
            const parseResult = await parseProject({ projectRoot })
            const discover = await discoverTasks({ projectRoot, parseResult })
            const applied = applyTasksToIR(ir, discover)
            await writeIr(irPath, ir)
            done(
              `e2e=${discover.tasks.length} pinia=${discover.piniaActions.length} added=${applied.added}`
            )
          } catch (err) {
            warn(`discover 실패: ${(err as Error).message}`)
          }
        } else {
          skipped('discover')
        }

        // 3. Capture
        if (!skip.has('capture')) {
          step('capture')
          try {
            const out = await collect({
              projectRoot,
              ir,
              config,
              mode: opts.captureMode,
              verbose: opts.verbose
            })
            applyCollectorToIR(ir, out)
            await writeIr(irPath, ir)
            done(
              `shots=${out.pageResults.filter((r) => r.screenshot).length} ` +
                `apis=${out.pageResults.reduce((a, r) => a + r.apis.length, 0)}`
            )
          } catch (err) {
            warn(`capture 실패: ${(err as Error).message}`)
          }
        } else {
          skipped('capture')
        }

        // 3. Author
        if (!skip.has('author')) {
          step('author')
          const authored = await author({
            projectRoot,
            ir,
            config,
            provider: opts.provider,
            cache: true
          })
          await writeIr(irPath, ir)
          done(
            `provider=${authored.provider} calls=${authored.callCount} cache=${authored.cachedCount}`
          )
        } else {
          skipped('author')
        }

        // 4. Render
        step('render')
        const rendered = await render({
          projectRoot,
          ir,
          config,
          build: opts.site !== false
        })
        done(
          `mdx=${rendered.mdxWritten} preserved=${rendered.mdxPreserved} ` +
            `site=${rendered.build.ran ? (rendered.build.exitCode === 0 ? 'ok' : 'FAIL') : 'skipped'}`
        )

        if (rendered.build.ran && rendered.build.exitCode !== 0) {
          console.log('')
          console.log(pc.red(`  ✗ Astro 빌드 실패 (exit ${rendered.build.exitCode})`))
          process.exitCode = 1
        }

        console.log('')
        console.log(pc.green(`✓ 전체 소요 ${((Date.now() - startedAt) / 1000).toFixed(1)}s`))
        if (rendered.build.ran && rendered.build.site && rendered.build.exitCode === 0) {
          console.log(pc.dim(`  site: ${rendered.build.site}`))
        }
        console.log('')
      }
    )
}

let _lastStep: Phase | null = null

function step(name: Phase): void {
  _lastStep = name
  process.stdout.write(pc.cyan(`[${name.padEnd(8)}]`) + pc.dim(' ...'))
}
function done(summary: string): void {
  process.stdout.write('\r')
  console.log(pc.green(`[${(_lastStep ?? '').padEnd(8)}] ✓ ${summary}`))
}
function skipped(name: Phase): void {
  console.log(pc.dim(`[${name.padEnd(8)}] skipped`))
}
function warn(message: string): void {
  process.stdout.write('\r')
  console.log(pc.yellow(`[${(_lastStep ?? '').padEnd(8)}] ! ${message}`))
}

async function writeIr(irPath: string, ir: ManualIR): Promise<void> {
  await mkdir(dirname(irPath), { recursive: true })
  await writeFile(irPath, JSON.stringify(ir, null, 2) + '\n', 'utf8')
}

// 미사용 readFile 경고 방지
void readFile
