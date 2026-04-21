# Manual Drawer — VS Code Extension

Vue/Nuxt 프로젝트를 열면 활성화되어 manual-drawer CLI를 VS Code 내부에서 구동합니다.

## 제공 기능

- **Activity Bar** — Manual Drawer 뷰에서 IR 트리(env, locales, roles, pages, components, i18n, apis, screenshots) 탐색
- **Command Palette** (`Ctrl+Shift+P` → `Manual: `)
  - `Manual: Detect environment`
  - `Manual: Parse static sources`
  - `Manual: Build IR`
  - `Manual: Capture (Playwright)`
  - `Manual: Author (LLM)`
  - `Manual: Render MDX + Build site`
  - `Manual: Refresh IR tree`
- **페이지 노드 클릭** → 해당 MDX를 에디터로 열기
- **스크린샷 노드 클릭** → 이미지 미리보기

## 빌드·실행

```bash
cd vscode-ext
npm install
npm run compile
# VS Code에서 F5 → 개발 호스트 실행
```

## 설정

`settings.json`:

```jsonc
{
  "manualDrawer.projectPath": "",           // 빈 값 = 워크스페이스 루트
  "manualDrawer.llmProvider": "mock"        // "mock" | "codex"
}
```

## 제한

- 현재는 CLI wrapper. 향후 webview로 리뷰 UI(diff, 재생성, 휴먼 블록 편집) 추가 예정.
- Playwright 설치·브라우저 다운로드는 `manual-drawer` npm install 시 이뤄짐.
