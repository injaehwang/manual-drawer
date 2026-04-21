/**
 * manual-drawer 프로그램matic API 엔트리.
 *
 * CLI 대신 라이브러리로 사용할 때 import 진입점.
 * CLI 전용 로직은 여기서 export하지 않는다.
 */

export * from './schema/index.js'
export { detect, type DetectResult, type DetectOptions } from './detector/index.js'
export {
  parse,
  type ParseOptions,
  type ParseResult,
  type ParsedRoute,
  type ParsedComponent,
  type LoadedI18n,
  type I18nEntry
} from './parser/index.js'
export {
  buildIR,
  type BuildIROptions,
  type BuildIRResult
} from './builder/index.js'
export { loadConfig, type LoadConfigResult } from './builder/load-config.js'
export {
  render,
  type RenderOptions,
  type RenderResult
} from './renderer/index.js'
export {
  collect,
  type CollectOptions,
  type CollectorOutput,
  type PageCaptureResult,
  type ScrapedUIElement,
  type CapturedApi
} from './collector/index.js'
export { applyCollectorToIR } from './collector/apply-to-ir.js'
export {
  author,
  type AuthorOptions,
  type AuthorResult,
  type AuthoredItem
} from './author/index.js'
export {
  resolveProvider,
  MockProvider,
  type LLMProvider,
  type LLMRequest,
  type LLMResponse
} from './author/provider.js'
export {
  discoverTasks,
  type DiscoverOptions,
  type DiscoverResult,
  type DiscoveredTask,
  type DiscoveredPiniaAction
} from './tasks/index.js'
export { applyTasksToIR } from './tasks/apply-to-ir.js'
export {
  defineManualConfig,
  type ManualConfig,
  type RoleConfig,
  type CaptureConfig,
  type FixturesConfig,
  type LLMConfig,
  type LLMProviderName,
  type OutputConfig,
  type ViewportConfig
} from './config/index.js'

export const VERSION = '0.0.1'
