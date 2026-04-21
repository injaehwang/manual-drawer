import { defineConfig } from 'astro/config'
import starlight from '@astrojs/starlight'

export default defineConfig({
  integrations: [
    starlight({
      title: 'Project Tracker 매뉴얼',
      description: 'manual-drawer로 자동 생성된 최종 사용자 매뉴얼의 레이아웃 데모',
      defaultLocale: 'root',
      locales: {
        root: { label: '한국어', lang: 'ko' },
        en: { label: 'English', lang: 'en' }
      },
      social: {
        github: 'https://github.com/injaehwang/manual-drawer'
      },
      customCss: ['./src/styles/custom.css'],
      sidebar: [
        {
          label: '페이지',
          translations: { en: 'Pages' },
          autogenerate: { directory: 'pages' }
        },
        {
          label: '작업 가이드',
          translations: { en: 'Task Guides' },
          autogenerate: { directory: 'tasks' }
        }
      ]
    })
  ]
})
