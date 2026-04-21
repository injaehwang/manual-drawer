/**
 * 페이지 DOM에서 UI 인벤토리 수집.
 *
 * 전략:
 *   - ARIA role 기반 탐색 (button, link, textbox, checkbox, radio, combobox, heading, dialog 등)
 *   - 각 요소의 accessible name + role + 위치 + 간단한 selector 기록
 *   - source-loc은 Phase A v2 (Vite plugin)에서 보강. 이 MVP에서는 null.
 */

import type { Page, Locator } from 'playwright'

export interface ScrapedUIElement {
  /** 페이지 내 안정 식별자 (accessible name + role + index 기반 해시) */
  id: string
  role: string
  accessibleName: string
  /** 안정 selector (role + name 기반. Playwright의 getByRole과 호환) */
  selector: string
  /** 요소의 bounding box (스크린샷 좌표계, %) */
  box: { x: number; y: number; width: number; height: number } | null
  /** 해당 요소가 속한 sub-state (모달 내부 등). 기본 null */
  subStateId: string | null
}

const TARGET_ROLES: Array<{ role: string; allowCustom?: boolean }> = [
  { role: 'button' },
  { role: 'link' },
  { role: 'textbox' },
  { role: 'checkbox' },
  { role: 'radio' },
  { role: 'combobox' },
  { role: 'listbox' },
  { role: 'tab' },
  { role: 'switch' }
]

export async function scrapeUIInventory(page: Page): Promise<ScrapedUIElement[]> {
  const viewport = page.viewportSize()
  const w = viewport?.width ?? 1280
  const h = viewport?.height ?? 720

  const out: ScrapedUIElement[] = []
  const seen = new Set<string>()

  for (const { role } of TARGET_ROLES) {
    const loc = page.getByRole(role as any)
    const count = await loc.count()
    for (let i = 0; i < count; i++) {
      const el = loc.nth(i)
      const visible = await el.isVisible().catch(() => false)
      if (!visible) continue

      const name = (await accessibleName(el)).trim()
      if (!name) continue

      const id = `${role}:${name}:${i}`.replace(/\s+/g, '-').toLowerCase()
      if (seen.has(id)) continue
      seen.add(id)

      const box = await el.boundingBox().catch(() => null)

      out.push({
        id,
        role,
        accessibleName: name,
        selector: `role=${role}[name="${escapeForSelector(name)}"]`,
        box: box
          ? {
              x: +((box.x / w) * 100).toFixed(2),
              y: +((box.y / h) * 100).toFixed(2),
              width: +((box.width / w) * 100).toFixed(2),
              height: +((box.height / h) * 100).toFixed(2)
            }
          : null,
        subStateId: null
      })
    }
  }

  return out
}

async function accessibleName(locator: Locator): Promise<string> {
  // Playwright의 evaluate로 브라우저 측 AccessibleName 계산 (aria-label, 텍스트, alt, placeholder 순)
  return locator.evaluate((el) => {
    const e = el as HTMLElement
    const label = e.getAttribute('aria-label')
    if (label) return label
    const labelledby = e.getAttribute('aria-labelledby')
    if (labelledby) {
      const refs = labelledby.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
      const joined = refs.filter(Boolean).join(' ')
      if (joined) return joined
    }
    const text = (e.innerText || e.textContent || '').trim()
    if (text) return text
    const alt = e.getAttribute('alt')
    if (alt) return alt
    const placeholder = e.getAttribute('placeholder')
    if (placeholder) return placeholder
    const title = e.getAttribute('title')
    if (title) return title
    return ''
  })
}

function escapeForSelector(s: string): string {
  return s.replace(/"/g, '\\"')
}
