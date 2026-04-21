import * as vscode from 'vscode'
import * as path from 'node:path'
import { spawn } from 'node:child_process'
import { resolveProjectRoot } from './project-root.js'
import type { IRTreeProvider } from './ir-tree.js'

type Cmd =
  | 'detect'
  | 'parse'
  | 'ir'
  | 'capture'
  | 'author'
  | 'render'

export function registerCommands(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel,
  treeProvider: IRTreeProvider
): void {
  const runners: Record<Cmd, { extra: () => string[] }> = {
    detect: { extra: () => [] },
    parse: { extra: () => [] },
    ir: { extra: () => [] },
    capture: { extra: () => [] },
    author: { extra: () => ['--provider', vscode.workspace.getConfiguration('manualDrawer').get<string>('llmProvider', 'mock')] },
    render: { extra: () => ['--build'] }
  }

  for (const [name, cfg] of Object.entries(runners) as Array<[Cmd, { extra: () => string[] }]>) {
    const disposable = vscode.commands.registerCommand(`manualDrawer.${name}`, async () => {
      const projectRoot = resolveProjectRoot()
      if (!projectRoot) {
        vscode.window.showErrorMessage('Manual Drawer: 워크스페이스를 먼저 여세요.')
        return
      }
      output.show(true)
      output.appendLine(`--- manual ${name} ---`)
      const ok = await runCli([name, projectRoot, ...cfg.extra()], output)
      if (ok) {
        treeProvider.refresh()
        output.appendLine(`✓ manual ${name} 완료`)
      } else {
        vscode.window.showErrorMessage(`Manual: "${name}" 실패. 출력 채널 확인.`)
      }
    })
    context.subscriptions.push(disposable)
  }

  context.subscriptions.push(
    vscode.commands.registerCommand('manualDrawer.refreshTree', () => treeProvider.refresh())
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('manualDrawer.openPageMdx', async (filePath: string) => {
      const uri = vscode.Uri.file(filePath)
      try {
        await vscode.workspace.fs.stat(uri)
        const doc = await vscode.workspace.openTextDocument(uri)
        await vscode.window.showTextDocument(doc)
      } catch {
        vscode.window.showWarningMessage(`MDX 파일이 아직 없습니다: ${filePath}\n'Manual: Render' 먼저 실행하세요.`)
      }
    })
  )

  context.subscriptions.push(
    vscode.commands.registerCommand('manualDrawer.openScreenshot', async (absPath: string) => {
      const uri = vscode.Uri.file(absPath)
      await vscode.commands.executeCommand('vscode.open', uri)
    })
  )
}

function runCli(args: string[], output: vscode.OutputChannel): Promise<boolean> {
  return new Promise((resolve) => {
    // CLI entry — 우리 확장과 함께 묶여 온 manual-drawer 패키지 bin 사용
    // vscode-ext/node_modules/manual-drawer/bin/manual.mjs
    const extRoot = path.resolve(__dirname, '..')
    const cliEntry = path.resolve(extRoot, 'node_modules/manual-drawer/bin/manual.mjs')

    const child = spawn(process.execPath, [cliEntry, ...args], {
      env: { ...process.env }
    })

    child.stdout.on('data', (b) => output.append(b.toString()))
    child.stderr.on('data', (b) => output.append(b.toString()))
    child.on('close', (code) => resolve(code === 0 || code === null))
    child.on('error', (err) => {
      output.appendLine(`[spawn error] ${err.message}`)
      resolve(false)
    })
  })
}
