export enum AppEnv {
  PRODUCTION = 'production',
  DEVELOPMENT = 'development',
}

export type AppResponse<T> = {
  message: string
  timestamp: string
  data?: T
}
