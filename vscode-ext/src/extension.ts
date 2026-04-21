import * as vscode from 'vscode'
import { registerCommands } from './commands.js'
import { IRTreeProvider } from './ir-tree.js'

let statusBar: vscode.StatusBarItem | undefined

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel('Manual Drawer')
  context.subscriptions.push(output)

  statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100)
  statusBar.text = '$(book) Manual'
  statusBar.tooltip = 'Manual Drawer — click for commands'
  statusBar.command = 'workbench.action.quickOpen'
  statusBar.show()
  context.subscriptions.push(statusBar)

  const irProvider = new IRTreeProvider()
  const treeView = vscode.window.createTreeView('manualDrawer.irTree', {
    treeDataProvider: irProvider,
    showCollapseAll: true
  })
  context.subscriptions.push(treeView)

  registerCommands(context, output, irProvider)

  output.appendLine('[manual-drawer] activated')
  irProvider.refresh()
}

export function deactivate(): void {
  statusBar?.dispose()
}
