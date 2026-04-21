/**
 * IR Builder — 전체 조립 오케스트레이터.
 *
 * 1. Detector 실행 (이미 있으면 재사용)
 * 2. Parser 실행 (이미 있으면 재사용)
 * 3. manual.config.ts 로드 (없으면 기본값)
 * 4. IR 조립
 * 5. 스키마 검증
 * 6. 디스크 기록 (옵션)
 */

import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { detect, type DetectResult } from '../detector/index.js'
import { parse, type ParseResult } from '../parser/index.js'
import { loadConfig } from './load-config.js'
import { assembleIR } from './assemble.js'
import { validateIR, type ManualIR, type ValidationResult } from '../schema/index.js'
import type { ManualConfig } from '../config/index.js'
import { VERSION } from '../index.js'

export interface BuildIROptions {
  projectRoot: string
  /** 이미 돌린 detect 결과 재사용 */
  env?: DetectResult
  /** 이미 돌린 parse 결과 재사용 */
  parseResult?: ParseResult
  /** manual.config.ts가 아닌 값을 직접 주입 */
  config?: ManualConfig
  /** 디스크에 기록 안 함 */
  dryRun?: boolean
}

export interface BuildIRResult {
  ir: ManualIR
  validation: ValidationResult
  configPath: string | null
  isConfigDefault: boolean
  written: { path: string; bytes: number } | null
  warnings: string[]
}

export async function buildIR(opts: BuildIROptions): Promise<BuildIRResult> {
  const warnings: string[] = []

  const env = opts.env ?? (await detect({ projectRoot: opts.projectRoot }))
  const parseResult = opts.parseResult ?? (await parse({ projectRoot: opts.projectRoot, env }))
  warnings.push(...parseResult.warnings)

  let config: ManualConfig
  let configPath: string | null
  let isConfigDefault: boolean
  if (opts.config) {
    config = opts.config
    configPath = null
    isConfigDefault = false
  } else {
    const loaded = await loadConfig(opts.projectRoot)
    config = loaded.config
    configPath = loaded.configPath
    isConfigDefault = loaded.isDefault
    if (isConfigDefault) {
      warnings.push('manual.config.* 파일을 찾지 못해 기본값으로 진행 (manual init으로 생성 권장)')
    }
  }

  const ir = await assembleIR({
    env,
    parseResult,
    config,
    toolVersion: VERSION
  })

  const validation = await validateIR(ir)

  let written: BuildIRResult['written'] = null
  if (!opts.dryRun) {
    const outDir = resolve(opts.projectRoot, config.output?.ir ?? 'manual/ir')
    const outPath = resolve(outDir, 'manual.ir.json')
    const json = JSON.stringify(ir, null, 2)
    await mkdir(dirname(outPath), { recursive: true })
    await writeFile(outPath, json + '\n', 'utf8')
    written = { path: outPath, bytes: json.length }
  }

  return { ir, validation, configPath, isConfigDefault, written, warnings }
}
