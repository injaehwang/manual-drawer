/**
 * IR 스키마 공개 API.
 *
 * types.generated.ts는 schemas/ir.schema.json에서 자동 생성된다.
 * 이 모듈이 manual-drawer의 공개 계약이며 다른 패키지(SDK 소비자·VS Code 확장·
 * 외부 도구)는 여기에만 의존해야 한다.
 */

export * from './types.generated.js'

export { createValidator, validateIR, type ValidationResult } from './validate.js'

export { IR_SCHEMA_VERSION, SCHEMA_PATH } from './constants.js'
