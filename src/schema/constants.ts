import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

/**
 * IR 스키마 버전. breaking change 시 major 증가.
 * manual.ir.json의 metadata.schemaVersion과 일치해야 한다.
 */
export const IR_SCHEMA_VERSION = '1.0.0'

const __dirname = dirname(fileURLToPath(import.meta.url))

/**
 * 번들된 ir.schema.json의 절대 경로.
 * 패키지 설치 후에도 안정적으로 접근 가능.
 *
 * 개발 시: src/schema/constants.ts → ../../schemas/ir.schema.json
 * 빌드 후: dist/schema/constants.js → ../../schemas/ir.schema.json
 *
 * 두 경우 모두 상대 경로가 동일하다.
 */
export const SCHEMA_PATH = resolve(__dirname, '../../schemas/ir.schema.json')
