import * as vscode from 'vscode'
import * as path from 'node:path'
import * as fs from 'node:fs/promises'
import { resolveProjectRoot } from './project-root.js'

export class IRTreeProvider implements vscode.TreeDataProvider<IRNode> {
  private _onDidChangeTreeData = new vscode.EventEmitter<IRNode | undefined>()
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event

  refresh(): void {
    this._onDidChangeTreeData.fire(undefined)
  }

  getTreeItem(element: IRNode): vscode.TreeItem {
    return element
  }

  async getChildren(element?: IRNode): Promise<IRNode[]> {
    const root = resolveProjectRoot()
    if (!root) return [info('워크스페이스를 여세요')]

    const irPath = path.resolve(root, 'manual/ir/manual.ir.json')
    let ir: ManualIRLike | null = null
    try {
      const text = await fs.readFile(irPath, 'utf8')
      ir = JSON.parse(text) as ManualIRLike
    } catch {
      return [info('IR이 없음 — "Manual: Build IR" 실행')]
    }

    if (!element) {
      return [
        group('env', `${ir.env?.framework ?? '?'}@${ir.env?.frameworkVersion ?? '?'}`, 'env'),
        group('locales', `${ir.locales?.length ?? 0}`, 'locales'),
        group('roles', `${ir.roles?.length ?? 0}`, 'roles'),
        group('pages', `${ir.pages?.length ?? 0}`, 'pages'),
        group('components', `${ir.components?.length ?? 0}`, 'components'),
        group('i18n', `${ir.i18n?.length ?? 0}`, 'i18n'),
        group('apis', `${ir.apis?.length ?? 0}`, 'apis'),
        group('screenshots', `${ir.screenshots?.length ?? 0}`, 'screenshots')
      ]
    }

    switch (element.kind) {
      case 'pages':
        return (ir.pages ?? []).map((p) =>
          pageNode(p, root)
        )
      case 'locales':
        return (ir.locales ?? []).map(
          (l) => leaf(`${l.code}${l.isDefault ? ' *' : ''}`, l.name ?? '', 'locale')
        )
      case 'roles':
        return (ir.roles ?? []).map((r) => leaf(r.id, '', 'role'))
      case 'components':
        return (ir.components ?? []).map((c) => leaf(c.name, c.filePath, 'component'))
      case 'screenshots':
        return (ir.screenshots ?? []).map((s) => {
          const abs = path.resolve(root, 'manual/assets', s.path)
          const n = new IRNode(s.id, vscode.TreeItemCollapsibleState.None, 'screenshot-item')
          n.description = `${s.roleId} / ${s.locale} / ${s.state}`
          n.command = {
            command: 'manualDrawer.openScreenshot',
            title: 'Open screenshot',
            arguments: [abs]
          }
          return n
        })
      case 'apis':
        return (ir.apis ?? []).map((a) => leaf(`${a.method} ${a.path}`, '', 'api'))
      case 'i18n':
        return (ir.i18n ?? []).slice(0, 200).map((e) => leaf(e.key, '', 'i18n-entry'))
      case 'env':
        return [
          leaf('framework', String(ir.env?.framework)),
          leaf('metaFramework', String(ir.env?.metaFramework ?? 'none')),
          leaf('bundler', String(ir.env?.bundler)),
          leaf('stateManagement', String(ir.env?.stateManagement ?? 'none')),
          leaf('i18nLibrary', String(ir.env?.i18nLibrary ?? 'none')),
          leaf('typescript', String(ir.env?.typescript))
        ]
      default:
        return []
    }
  }
}

interface ManualIRLike {
  env?: Record<string, unknown>
  locales?: Array<{ code: string; name?: string; isDefault?: boolean }>
  roles?: Array<{ id: string }>
  pages?: Array<{ id: string; route: { pattern: string }; mdPath?: string; screenshotIds?: string[] }>
  components?: Array<{ name: string; filePath: string }>
  i18n?: Array<{ key: string }>
  apis?: Array<{ id: string; method: string; path: string }>
  screenshots?: Array<{ id: string; path: string; roleId: string; locale: string; state: string }>
}

class IRNode extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly kind: string
  ) {
    super(label, collapsibleState)
  }
}

function group(label: string, description: string, kind: string): IRNode {
  const n = new IRNode(label, vscode.TreeItemCollapsibleState.Collapsed, kind)
  n.description = description
  return n
}

function leaf(label: string, description: string, kind = 'leaf'): IRNode {
  const n = new IRNode(label, vscode.TreeItemCollapsibleState.None, kind)
  if (description) n.description = description
  return n
}

function info(message: string): IRNode {
  return new IRNode(message, vscode.TreeItemCollapsibleState.None, 'info')
}

function pageNode(
  p: { id: string; route: { pattern: string }; mdPath?: string; screenshotIds?: string[] },
  root: string
): IRNode {
  const n = new IRNode(p.id, vscode.TreeItemCollapsibleState.None, 'page-item')
  n.description = p.route.pattern
  if (p.mdPath) {
    n.command = {
      command: 'manualDrawer.openPageMdx',
      title: 'Open page MDX',
      arguments: [path.resolve(root, 'manual/site-src/src/content/docs/pages', `${p.id}.mdx`)]
    }
  }
  return n
}
