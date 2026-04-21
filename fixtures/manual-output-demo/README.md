# manual-output-demo

manual-drawer의 Renderer가 **최종적으로 생성할 MDX 구조·레이아웃·컴포넌트**를 미리 보여주는 Starlight 프로젝트.

실제 Parser/Collector가 만든 IR 없이도 mock MDX로 "사용자가 어떤 매뉴얼을 보게 될지"를 검증할 수 있습니다.

## 포함된 것

- **Starlight 구성** — 다국어(ko, en), 사이드바 자동생성
- **커스텀 MDX 컴포넌트** — `PageHero`, `Annotated`, `StateVariants`, `RoleMatrix`, `TaskList`, `HumanBlock`
- **샘플 스크린샷** — 실물 대신 SVG 5개
- **샘플 페이지** — 프로젝트 목록·상세·생성 + 작업 가이드 2개 + 영문 버전

## 실행

```bash
cd fixtures/manual-output-demo
npm install
npm run dev       # http://localhost:4321
npm run build
```

## 레이아웃 확인 포인트

- **페이지 상단 hero** — 대표 스크린샷 + role/locale/state 배지
- **Annotated** — 번호 달린 주석이 이미지 위에 떠 있고, 하단에 매칭되는 설명 리스트
- **StateVariants** — empty / populated / error 탭 전환 (JS 인터랙션)
- **RoleMatrix** — 역할별 차이 표 (옵션 A의 핵심)
- **TaskList** — 이 페이지에서 시작되는 작업 카드
- **HumanBlock** — 사람이 편집한 영역임을 시각적으로 표시 (재생성 시 보존)
- **다국어 스위처** — 상단 우측
- **Pagefind 검색** — 빌드 시 자동 인덱스
- **좌측 사이드바** — 페이지/작업 자동 분류
- **우측 TOC** — heading 기반 자동

## 실제 Renderer에서의 차이

여기는 **수작업 MDX** 지만, 실제 Renderer는 IR에서 다음을 자동 생성합니다:

| 이 데모 | 실제 Renderer |
|---|---|
| 하드코딩된 SVG 스크린샷 | Playwright가 실시간 캡처한 PNG + annotations 좌표 |
| 하드코딩된 marker 배열 | `Page.uiInventory` + 스크린샷 bounding box |
| 하드코딩된 RoleMatrix 행 | 역할별 `UIElement.rolesAvailable` 비교 결과 |
| 손으로 쓴 산문 | LLM이 IR + UI 요소에서 생성 |
| 1 파일당 한 locale | 같은 IR에서 locale별로 병렬 생성 |
