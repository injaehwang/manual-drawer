import { defineCollection } from 'astro:content'
import { docsSchema } from '@astrojs/starlight/schema'

// Astro 4 / Starlight 0.29: loader 필요 없음. Astro 5 / Starlight 0.30+에서만 필요.
export const collections = {
  docs: defineCollection({ schema: docsSchema() })
}
