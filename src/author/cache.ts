/**
 * LLM 호출 캐시.
 *
 * 키: provider + model + locale + 프롬프트 해시
 * 저장: manual/author-cache/{hash}.json (프로젝트별)
 *
 * 동일한 IR에서 동일한 프롬프트가 재호출되면 네트워크 요청 없이 파일로 복원.
 * IR이 바뀌면 (해시 변경) 자연히 새로 호출.
 */

import { readFile, writeFile, mkdir, stat } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import type { LLMRequest, LLMResponse } from './provider.js'

export class AuthorCache {
  constructor(private readonly dir: string) {}

  async get(req: LLMRequest, providerName: string, model: string): Promise<LLMResponse | null> {
    const key = this.keyFor(req, providerName, model)
    const path = this.pathFor(key)
    if (!(await exists(path))) return null
    try {
      const text = await readFile(path, 'utf8')
      return JSON.parse(text) as LLMResponse
    } catch {
      return null
    }
  }

  async put(req: LLMRequest, providerName: string, model: string, resp: LLMResponse): Promise<void> {
    const key = this.keyFor(req, providerName, model)
    const path = this.pathFor(key)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, JSON.stringify(resp, null, 2), 'utf8')
  }

  private keyFor(req: LLMRequest, providerName: string, model: string): string {
    const h = createHash('sha256')
    h.update(providerName)
    h.update('\0')
    h.update(model)
    h.update('\0')
    h.update(req.locale)
    h.update('\0')
    h.update(req.id)
    h.update('\0')
    h.update(req.system)
    h.update('\0')
    h.update(req.user)
    return h.digest('hex').slice(0, 24)
  }

  private pathFor(key: string): string {
    return resolve(this.dir, `${key}.json`)
  }
}

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}
