/**
 * 휴먼 편집 블록 보존 로직.
 *
 * MDX에 다음 마커를 삽입한다:
 *
 *   {/* manual:human-block:start name="..." *\/}
 *   사람이 작성한 내용
 *   {/* manual:human-block:end *\/}
 *
 * JSX 주석 `{/* ... *\/}`를 사용한 이유:
 *   - MDX 안에서 컴파일된 HTML에 남지 않음 (사이트에 노출 X)
 *   - 정규식으로 안정적 추출 가능
 *   - `<HumanBlock>` 시각 컴포넌트의 slot 안쪽에 배치해 에디터에서도 편집 영역을 명확히 드러냄
 *
 * 정책:
 *   - 재생성 시 기존 파일에서 블록을 추출해 Map<name, content>에 보존
 *   - 새 MDX의 동일 name 블록을 덮어쓰기
 *   - 새 MDX에 없는 name은 버림 (페이지 삭제·재구성 시 자연스러운 정리)
 *   - 블록은 공백만 있어도 보존 (의도적 빈 공간)
 */

export interface HumanBlock {
  name: string
  content: string
}

const BLOCK_RE = /\{\/\*\s*manual:human-block:start\s+name\s*=\s*"([^"]+)"\s*\*\/\}([\s\S]*?)\{\/\*\s*manual:human-block:end\s*\*\/\}/g

export function extractHumanBlocks(mdxContent: string): Map<string, string> {
  const out = new Map<string, string>()
  const re = new RegExp(BLOCK_RE.source, 'g')
  let m: RegExpExecArray | null
  while ((m = re.exec(mdxContent)) !== null) {
    const name = m[1]
    const content = m[2] ?? ''
    if (name !== undefined) out.set(name, content)
  }
  return out
}

/**
 * 새 MDX의 human-block placeholder 내용을 기존 맵으로 대체한다.
 * 기존 맵에 없는 블록은 새 MDX의 기본 내용을 유지.
 */
export function applyHumanBlocks(newMdx: string, blocks: Map<string, string>): string {
  if (blocks.size === 0) return newMdx

  const re = new RegExp(BLOCK_RE.source, 'g')
  return newMdx.replace(re, (match, name: string) => {
    const preserved = blocks.get(name)
    if (preserved === undefined) return match
    return `{/* manual:human-block:start name="${name}" */}${preserved}{/* manual:human-block:end */}`
  })
}

export function buildHumanBlockMarker(name: string, defaultContent: string): string {
  return `{/* manual:human-block:start name="${name}" */}\n${defaultContent}\n{/* manual:human-block:end */}`
}
