# vue3-spa-pinia fixture

manual-drawer 테스트용 Vue 3 SPA. 실제 앱에서 자주 보는 패턴을 작게 재현합니다.

## 포함된 패턴

- **라우터 가드**: 인증 필수 + role 기반 분기 (`admin` / `member`)
- **Pinia 스토어**: `auth`, `projects`, `users` — 상태·액션·게터
- **vue-i18n v10**: ko/en 다국어, 보간, 중첩 키
- **폼 + Zod 검증**: 로그인, 프로젝트 생성
- **모달 / 대화상자**: 삭제 확인
- **쿼리 기반 탭**: `?tab=overview|members|activity`
- **동적 라우트**: `/projects/:id`
- **404 catch-all**
- **role × state 분기 UI**: 관리자만 보이는 버튼, populated/empty 상태

## 의존성 설치·실행

```bash
cd fixtures/vue3-spa-pinia
npm install
npm run dev       # http://localhost:5173
npm run build
```

## manual-drawer로 분석 (개발 중)

```bash
cd fixtures/vue3-spa-pinia
npx --no-install manual detect
```

## 라우트 목록

| 경로 | 이름 | 접근 |
|---|---|---|
| `/` | home | 로그인 |
| `/login` | login | 익명 |
| `/projects` | projects | 로그인 |
| `/projects/new` | project-new | admin, member |
| `/projects/:id` | project-detail | 로그인 |
| `/users` | users | admin |
| `/settings` | settings | 로그인 |
| `/:pathMatch(.*)*` | not-found | 모두 |
