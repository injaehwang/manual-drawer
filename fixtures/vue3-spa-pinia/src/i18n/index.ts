import { createI18n } from 'vue-i18n'
import ko from './locales/ko.json'
import en from './locales/en.json'

export const i18n = createI18n({
  legacy: false,
  locale: 'ko',
  fallbackLocale: 'en',
  messages: { ko, en }
})

export const SUPPORTED_LOCALES = ['ko', 'en'] as const
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]
