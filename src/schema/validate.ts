import ajv2020Pkg from 'ajv/dist/2020.js'
import ajvFormatsPkg from 'ajv-formats'
import type { ErrorObject, ValidateFunction } from 'ajv'
import { readFile } from 'node:fs/promises'
import { SCHEMA_PATH } from './constants.js'
import type { ManualIR } from './types.generated.js'

// AJV / ajv-formats는 CJS-ESM interop 때문에 런타임 default 해석이 필요.
// 타입만 AJV가 들고 있고 클래스 자체는 default 또는 Ajv2020 named export로 접근.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Ajv2020 = ((ajv2020Pkg as any).default ?? (ajv2020Pkg as any).Ajv2020) as new (
  opts?: Record<string, unknown>
) => {
  compile<T>(schema: unknown): ValidateFunction<T>
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const addFormats = ((ajvFormatsPkg as any).default ?? ajvFormatsPkg) as (ajv: unknown) => unknown

export interface ValidationError {
  path: string
  message: string
  keyword: string
  params: Record<string, unknown>
}

export interface ValidationResult {
  valid: boolean
  errors: ValidationError[]
  data?: ManualIR
}

let cachedValidator: ValidateFunction<ManualIR> | null = null

/**
 * 모듈 전역 AJV 인스턴스를 lazy하게 생성한다.
 * ir.schema.json을 디스크에서 읽어 컴파일 (비용이 커서 캐시).
 */
export async function createValidator(): Promise<ValidateFunction<ManualIR>> {
  if (cachedValidator) return cachedValidator

  const ajv = new Ajv2020({
    allErrors: true,
    strict: false,
    verbose: true
  })
  addFormats(ajv)

  const schemaText = await readFile(SCHEMA_PATH, 'utf8')
  const schema = JSON.parse(schemaText)

  const compiled = ajv.compile<ManualIR>(schema)
  cachedValidator = compiled
  return compiled
}

/**
 * 임의의 값이 유효한 ManualIR인지 검사. 성공 시 타입 가드로 동작한다.
 */
export async function validateIR(data: unknown): Promise<ValidationResult> {
  const validate = await createValidator()
  const valid = validate(data)

  if (valid) {
    return { valid: true, errors: [], data: data as ManualIR }
  }

  return {
    valid: false,
    errors: (validate.errors ?? []).map(toError)
  }
}

function toError(err: ErrorObject): ValidationError {
  return {
    path: err.instancePath || '/',
    message: err.message ?? 'validation error',
    keyword: err.keyword,
    params: err.params as Record<string, unknown>
  }
}

/** 테스트용. 캐시된 컴파일 결과를 버린다. */
export function _resetValidatorCache(): void {
  cachedValidator = null
}
