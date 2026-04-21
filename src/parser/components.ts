/**
 * Vue SFC 파서.
 *
 * @vue/compiler-sfc로 SFC 블록 분해 → 각 블록에서:
 *   - template: 사용된 i18n 키, 자식 컴포넌트
 *   - script/setup: props, emits, composable 사용
 *   - style: 별도 처리 안 함 (매뉴얼 관점에서 무관)
 *
 * Phase 1 구현 범위:
 *   - `<script setup>` 지원 (Composition API + defineProps/defineEmits)
 *   - Options API는 부분 지원
 *   - 복잡한 TS 타입 해석은 후속 (vue-docgen-api 도입 예정)
 */

import { readFile } from 'node:fs/promises'
import { relative, basename, extname } from 'node:path'
import { parse as parseSfc } from '@vue/compiler-sfc'

export interface ParsedPropDef {
  name: string
  type: string
  required: boolean
  default: string | null
}

export interface ParsedEventDef {
  name: string
  payloadType: string | null
}

export interface ParsedSlotDef {
  name: string
  scopedProps: string[]
}

export interface ParsedComponent {
  /** 안정 식별자 (파일 경로 해시가 아닌 의미 있는 이름) */
  id: string
  /** 컴포넌트 이름 (파스칼케이스) */
  name: string
  /** 원본 파일 절대 경로 */
  filePath: string
  /** 프로젝트 루트 기준 상대 경로 */
  relativePath: string
  /** 스크립트 유형 */
  scriptKind: 'setup' | 'options' | 'none'
  props: ParsedPropDef[]
  events: ParsedEventDef[]
  slots: ParsedSlotDef[]
  /** 템플릿·스크립트에서 발견된 i18n 키 */
  i18nKeysUsed: string[]
  /** 템플릿에서 사용된 자식 컴포넌트 이름 */
  childComponents: string[]
  /** router-link / RouterLink 사용 여부 */
  hasRouterLink: boolean
  /** 추출 중 경고 */
  warnings: string[]
}

export async function parseComponent(filePath: string, projectRoot: string): Promise<ParsedComponent> {
  const source = await readFile(filePath, 'utf8')
  const relativePath = relative(projectRoot, filePath).replace(/\\/g, '/')
  const name = deriveComponentName(filePath)
  const warnings: string[] = []

  const { descriptor } = parseSfc(source, { filename: filePath })

  const scriptBlock = descriptor.scriptSetup ?? descriptor.script
  const scriptKind: ParsedComponent['scriptKind'] = descriptor.scriptSetup
    ? 'setup'
    : descriptor.script
      ? 'options'
      : 'none'

  const scriptSrc = scriptBlock?.content ?? ''
  const templateSrc = descriptor.template?.content ?? ''

  const props = scriptKind === 'setup' ? extractPropsSetup(scriptSrc) : extractPropsOptions(scriptSrc)
  const events = scriptKind === 'setup' ? extractEmitsSetup(scriptSrc) : extractEmitsOptions(scriptSrc)
  const slots = extractSlots(templateSrc)

  const i18nKeys = new Set<string>()
  collectI18nKeys(templateSrc, i18nKeys)
  collectI18nKeys(scriptSrc, i18nKeys)

  const childComponents = extractChildComponents(templateSrc)
  const hasRouterLink = /<RouterLink\b|<router-link\b/.test(templateSrc)

  return {
    id: relativePath,
    name,
    filePath,
    relativePath,
    scriptKind,
    props,
    events,
    slots,
    i18nKeysUsed: Array.from(i18nKeys),
    childComponents,
    hasRouterLink,
    warnings
  }
}

function deriveComponentName(filePath: string): string {
  const base = basename(filePath, extname(filePath))
  // 이미 PascalCase이면 그대로, 아니면 PascalCase로
  if (/^[A-Z]/.test(base)) return base
  return base.replace(/(^|[-_])(\w)/g, (_, __, c) => c.toUpperCase())
}

// ---------- script setup: defineProps / defineEmits ----------

function extractPropsSetup(src: string): ParsedPropDef[] {
  const out: ParsedPropDef[] = []

  // defineProps<{ foo: string; bar?: number }>()  — 타입 기반
  const typeForm = src.match(/defineProps\s*<\s*\{([^}]+)\}\s*>\s*\(/)
  if (typeForm) {
    const body = typeForm[1] ?? ''
    for (const line of body.split(/[;\n]/)) {
      const m = line.match(/(\w+)\s*(\?)?:\s*([^,;]+)/)
      if (m) {
        const name = m[1]
        if (!name) continue
        out.push({
          name,
          type: (m[3] ?? 'unknown').trim(),
          required: m[2] !== '?',
          default: null
        })
      }
    }
    return out
  }

  // defineProps({ foo: String, bar: { type: Number, required: true } })  — 객체 기반
  const objForm = src.match(/defineProps\s*\(\s*\{([^}]+)\}\s*\)/)
  if (objForm) {
    const body = objForm[1] ?? ''
    for (const propMatch of body.matchAll(/(\w+)\s*:\s*(\{[^}]*\}|[A-Za-z]+)/g)) {
      const name = propMatch[1]
      const val = propMatch[2] ?? ''
      if (!name) continue
      const required = /required\s*:\s*true/.test(val)
      const typeM = val.match(/type\s*:\s*(\w+)/) ?? val.match(/^([A-Za-z]+)$/)
      out.push({
        name,
        type: (typeM?.[1] ?? 'unknown').toLowerCase(),
        required,
        default: null
      })
    }
  }

  return out
}

function extractPropsOptions(src: string): ParsedPropDef[] {
  const out: ParsedPropDef[] = []
  const propsBlock = src.match(/props\s*:\s*\{([^}]+)\}/)
  if (!propsBlock) return out
  const body = propsBlock[1] ?? ''
  for (const m of body.matchAll(/(\w+)\s*:\s*(\{[^}]*\}|[A-Za-z]+)/g)) {
    const name = m[1]
    const val = m[2] ?? ''
    if (!name) continue
    const required = /required\s*:\s*true/.test(val)
    const typeM = val.match(/type\s*:\s*(\w+)/) ?? val.match(/^([A-Za-z]+)$/)
    out.push({
      name,
      type: (typeM?.[1] ?? 'unknown').toLowerCase(),
      required,
      default: null
    })
  }
  return out
}

function extractEmitsSetup(src: string): ParsedEventDef[] {
  const out: ParsedEventDef[] = []
  // defineEmits<{ (e: 'cancel'): void; (e: 'confirm', val: string): void }>()
  const typeForm = src.match(/defineEmits\s*<\s*\{([\s\S]*?)\}\s*>\s*\(/)
  if (typeForm) {
    const body = typeForm[1] ?? ''
    for (const m of body.matchAll(/\(\s*e\s*:\s*(['"`])([^'"`]+)\1(?:,\s*([^)]*))?\)/g)) {
      const name = m[2]
      if (!name) continue
      out.push({ name, payloadType: m[3]?.trim() || null })
    }
    return out
  }

  // defineEmits(['cancel', 'confirm'])
  const arrForm = src.match(/defineEmits\s*\(\s*\[([^\]]+)\]/)
  if (arrForm) {
    const body = arrForm[1] ?? ''
    for (const m of body.matchAll(/['"`]([^'"`]+)['"`]/g)) {
      const name = m[1]
      if (name) out.push({ name, payloadType: null })
    }
  }

  return out
}

function extractEmitsOptions(src: string): ParsedEventDef[] {
  const out: ParsedEventDef[] = []
  const emitsBlock = src.match(/emits\s*:\s*\[([^\]]+)\]/)
  if (emitsBlock) {
    const body = emitsBlock[1] ?? ''
    for (const m of body.matchAll(/['"`]([^'"`]+)['"`]/g)) {
      const name = m[1]
      if (name) out.push({ name, payloadType: null })
    }
  }
  return out
}

// ---------- template 분석 ----------

function extractSlots(tmpl: string): ParsedSlotDef[] {
  if (!tmpl) return []
  const out: ParsedSlotDef[] = []
  const seen = new Set<string>()

  // <slot /> → default
  if (/<slot(\s[^>]*)?\s*\/?>/.test(tmpl)) {
    for (const m of tmpl.matchAll(/<slot(\s[^/>]*)?\s*\/?>/g)) {
      const attrs = m[1] ?? ''
      const nameMatch = attrs.match(/name\s*=\s*['"`]([^'"`]+)['"`]/)
      const name = nameMatch?.[1] ?? 'default'
      if (seen.has(name)) continue
      seen.add(name)
      // scoped props 추출: :foo="bar" 를 제외한 일반 attribute
      const scopedProps: string[] = []
      for (const pm of attrs.matchAll(/:(\w+)\s*=/g)) {
        const p = pm[1]
        if (p && p !== 'name') scopedProps.push(p)
      }
      out.push({ name, scopedProps })
    }
  }

  return out
}

function collectI18nKeys(src: string, out: Set<string>): void {
  if (!src) return
  // t('foo.bar')  또는  $t('foo.bar')  또는  i18n.t('foo.bar')
  for (const m of src.matchAll(/(?:\$?t|i18n\.t)\(\s*(['"`])([^'"`]+)\1/g)) {
    const key = m[2]
    if (key) out.add(key)
  }
  // 템플릿 표현식 `{{ t('foo') }}` 도 위 regex로 커버됨
}

function extractChildComponents(tmpl: string): string[] {
  if (!tmpl) return []
  const out = new Set<string>()
  // PascalCase 태그만 (RouterLink, RouterView, MyCard 등)
  for (const m of tmpl.matchAll(/<([A-Z][A-Za-z0-9]+)\b/g)) {
    const name = m[1]
    if (name) out.add(name)
  }
  return Array.from(out)
}
