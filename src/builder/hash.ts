import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

/**
 * 문자열 배열을 hex SHA-256 다이제스트로. 입력 순서 민감.
 */
export function hashStrings(parts: string[]): string {
  const h = createHash('sha256')
  for (const p of parts) {
    h.update(p, 'utf8')
    h.update('\0')
  }
  return h.digest('hex')
}

/**
 * 파일들의 내용을 합쳐서 해시. 경로는 정렬해서 순서 결정론 보장.
 */
export async function hashFiles(paths: string[]): Promise<string> {
  const sorted = [...paths].sort()
  const contents: string[] = []
  for (const p of sorted) {
    try {
      const text = await readFile(p, 'utf8')
      contents.push(`${p}\n${text}`)
    } catch {
      contents.push(`${p}\n<missing>`)
    }
  }
  return hashStrings(contents)
}
