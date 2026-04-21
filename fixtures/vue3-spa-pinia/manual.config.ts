import { defineManualConfig } from 'manual-drawer'

export default defineManualConfig({
  appRoot: '.',
  locales: ['ko', 'en'],
  defaultLocale: 'ko',
  roles: [
    {
      id: 'anonymous',
      name: { ko: '익명 사용자', en: 'Anonymous' },
      isAnonymous: true
    },
    {
      id: 'member',
      name: { ko: '일반 사용자', en: 'Member' },
      description: { ko: '프로젝트 조회·생성 가능', en: 'Can view and create projects' }
    },
    {
      id: 'admin',
      name: { ko: '관리자', en: 'Admin' },
      description: { ko: '모든 기능 + 사용자 관리', en: 'Full access including user management' }
    }
  ],
  exclude: ['/_debug/**', '/__dev__/**'],
  capture: {
    mode: 'build-preview',
    workers: 4,
    viewports: [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844, isMobile: true }
    ]
  },
  llm: {
    provider: 'codex',
    cache: true
  }
})
