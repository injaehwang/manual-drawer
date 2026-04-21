import * as vscode from 'vscode'
import * as path from 'node:path'

/**
 * 분석 대상 프로젝트 루트. 설정값 > 활성 파일의 워크스페이스 > 첫 워크스페이스.
 */
export function resolveProjectRoot(): string | null {
  const config = vscode.workspace.getConfiguration('manualDrawer')
  const custom = (config.get<string>('projectPath') ?? '').trim()

  const ws = vscode.workspace.workspaceFolders?.[0]
  if (!ws) return null

  if (custom) {
    return path.isAbsolute(custom) ? custom : path.resolve(ws.uri.fsPath, custom)
  }
  return ws.uri.fsPath
}
