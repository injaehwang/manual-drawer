/**
 * Collector 결과를 기존 IR에 주입.
 *
 * 수정하는 필드:
 *   - ManualIR.screenshots (추가)
 *   - ManualIR.apis (추가)
 *   - Page.uiInventory (교체)
 *   - Page.screenshotIds (추가)
 *   - Page.apiIds (추가)
 */

import type { ManualIR } from '../schema/index.js'
import type { CollectorOutput } from './index.js'
import { createHash } from 'node:crypto'

type UIRole = NonNullable<NonNullable<NonNullable<ManualIR['pages']>[number]['uiInventory']>>[number]['role']
type HttpMethod = NonNullable<ManualIR['apis']>[number]['method']
type ScreenshotState = NonNullable<ManualIR['screenshots']>[number]['state']

const KNOWN_UI_ROLES = new Set<string>([
  'button', 'link', 'input', 'textarea', 'select', 'checkbox', 'radio', 'form',
  'image', 'heading', 'region', 'navigation', 'main', 'search',
  'menu', 'menuitem', 'tab', 'tabpanel', 'dialog', 'alertdialog', 'tooltip',
  'list', 'listitem', 'table', 'row', 'cell', 'progressbar', 'switch',
  'combobox', 'listbox', 'option', 'tree', 'treeitem', 'slider', 'spinbutton',
  'separator', 'status', 'alert', 'banner', 'contentinfo', 'complementary',
  'custom'
])
const KNOWN_METHODS = new Set<string>(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])
const KNOWN_STATES = new Set<string>(['empty', 'populated', 'error', 'loading', 'custom'])

function narrowRole(role: string): UIRole {
  return (KNOWN_UI_ROLES.has(role) ? role : 'custom') as UIRole
}
function narrowMethod(m: string): HttpMethod {
  const up = m.toUpperCase()
  return (KNOWN_METHODS.has(up) ? up : 'GET') as HttpMethod
}
function narrowState(s: string): ScreenshotState {
  return (KNOWN_STATES.has(s) ? s : 'custom') as ScreenshotState
}

export function applyCollectorToIR(ir: ManualIR, output: CollectorOutput): ManualIR {
  const screenshotsNew: NonNullable<ManualIR['screenshots']> = []
  const apisNew = new Map<string, NonNullable<ManualIR['apis']>[number]>()
  const pagesByIdx = new Map(ir.pages.map((p, i) => [p.id, i]))

  // 이번에 캡처한 페이지의 기존 스크린샷을 선제 제거 (중복 방지)
  const capturedPageIds = new Set(output.pageResults.map((r) => r.pageId))
  ir.screenshots = (ir.screenshots ?? []).filter((s) => !capturedPageIds.has(String(s.pageId)))
  for (const pid of capturedPageIds) {
    const idx = pagesByIdx.get(pid)
    if (idx !== undefined) {
      const p = ir.pages[idx]
      if (p) {
        p.screenshotIds = []
        p.apiIds = []
      }
    }
  }

  for (const r of output.pageResults) {
    const pageIdx = pagesByIdx.get(r.pageId)
    if (pageIdx === undefined) continue
    const page = ir.pages[pageIdx]!

    // Screenshot → IR.screenshots + Page.screenshotIds
    if (r.screenshot) {
      screenshotsNew.push({
        id: r.screenshot.id,
        pageId: r.pageId,
        subStateId: null,
        roleId: r.roleId,
        locale: r.locale,
        state: narrowState(r.state),
        customStateName: null,
        viewport: {
          width: 1440,
          height: 900,
          deviceScaleFactor: 1,
          isMobile: false
        },
        path: r.screenshot.path,
        format: 'png',
        annotations: [],
        capturedAt: new Date().toISOString(),
        sourceHash: page.contentHash,
        fileHash: sha256(r.screenshot.id + r.screenshot.bytes)
      })
      page.screenshotIds = [...(page.screenshotIds ?? []), r.screenshot.id]
    }

    // UI inventory → Page.uiInventory (교체)
    page.uiInventory = r.ui.map((u) => ({
      id: u.id,
      sourceLoc: {
        file: page.sourceFiles?.[0] ?? 'unknown',
        line: 0,
        col: 0,
        componentName: ''
      },
      role: narrowRole(u.role),
      accessibleName: {
        source: 'text' as const,
        value: { ko: u.accessibleName, en: u.accessibleName },
        i18nKey: null
      }
    }))

    // APIs → IR.apis (dedup by method+path) + Page.apiIds
    const thisPageApiIds: string[] = []
    for (const api of r.apis) {
      const apiId = `api:${api.method.toLowerCase()}:${api.path}`.replace(/[^a-z0-9:/.-]/g, '-')
      thisPageApiIds.push(apiId)
      if (!apisNew.has(apiId)) {
        apisNew.set(apiId, {
          id: apiId,
          method: narrowMethod(api.method),
          path: api.path,
          params: [],
          queryParams: [],
          requestSchema: null,
          responseSchema: null,
          usedByPageIds: [],
          fixtureIds: [],
          source: 'network-trace' as const,
          authRequired: false
        })
      }
      const entry = apisNew.get(apiId)!
      const usedBy = (entry as { usedByPageIds?: string[] }).usedByPageIds ?? []
      if (!usedBy.includes(r.pageId)) usedBy.push(r.pageId)
      ;(entry as { usedByPageIds: string[] }).usedByPageIds = usedBy
    }
    page.apiIds = Array.from(new Set(thisPageApiIds))
  }

  ir.screenshots = [...(ir.screenshots ?? []), ...screenshotsNew]
  ir.apis = [...(ir.apis ?? []), ...apisNew.values()]

  return ir
}

function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex')
}
