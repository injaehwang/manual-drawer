#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileFromFile } from 'json-schema-to-typescript'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

const input = resolve(root, 'schemas/ir.schema.json')
const output = resolve(root, 'src/schema/types.generated.ts')

const banner = `/* eslint-disable */
/**
 * AUTO-GENERATED FILE — DO NOT EDIT
 *
 * Source: schemas/ir.schema.json
 * Regenerate: npm run gen:types
 */
`

const ts = await compileFromFile(input, {
  bannerComment: banner,
  style: {
    semi: false,
    singleQuote: true,
    printWidth: 100
  },
  additionalProperties: false,
  strictIndexSignatures: true,
  declareExternallyReferenced: true,
  unreachableDefinitions: true,
  $refOptions: {}
})

await mkdir(dirname(output), { recursive: true })
await writeFile(output, ts, 'utf8')

console.log(`✓ Generated ${output}`)
