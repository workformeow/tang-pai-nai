export enum AppEnv {
  PRODUCTION = 'production',
  DEVELOPMENT = 'development',
  TEST = 'test',
}

export type AppResponse<T> = {
  message: string
  timestamp: string
  data?: T
  /** Error responses only, set with `AppError.withCode` (AGENTS.md §7). */
  code?: string
}

export type ErrorDebugData = {
  name: string
  metadata?: Record<string, unknown>
  stack?: string[]
}
