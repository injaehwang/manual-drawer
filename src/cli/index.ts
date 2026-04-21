import { Command } from 'commander'
import pc from 'picocolors'
import { registerDetectCommand } from './commands/detect.js'
import { registerInitCommand } from './commands/init.js'
import { registerIrCommand } from './commands/ir.js'
import { registerBuildCommand } from './commands/build.js'
import { registerParseCommand } from './commands/parse.js'
import { registerRenderCommand } from './commands/render.js'
import { registerCaptureCommand } from './commands/capture.js'
import { registerAuthorCommand } from './commands/author.js'
import { registerDiscoverCommand } from './commands/discover.js'
import { registerAuthSetupCommand } from './commands/auth-setup.js'
import { VERSION } from '../index.js'

export async function run(argv: string[]): Promise<void> {
  const program = new Command()

  program
    .name('manual')
    .description('Vue/Nuxt 앱의 소스+런타임을 분석해 사용자 매뉴얼을 자동 생성')
    .version(VERSION, '-v, --version', '버전 출력')
    .showHelpAfterError()

  registerInitCommand(program)
  registerDetectCommand(program)
  registerParseCommand(program)
  registerIrCommand(program)
  registerAuthSetupCommand(program)
  registerCaptureCommand(program)
  registerDiscoverCommand(program)
  registerAuthorCommand(program)
  registerRenderCommand(program)
  registerBuildCommand(program)

  program.hook('preAction', (thisCommand) => {
    const name = thisCommand.args[0] ?? ''
    if (name) console.error(pc.dim(`[manual] ${name}`))
  })

  await program.parseAsync(argv)
}
