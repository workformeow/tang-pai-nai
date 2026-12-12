import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AppEnv,
  EmailProviderName,
  LiveProviderName,
  PasswordBreachCheck,
  SmsProviderName,
} from '@/shared/types'
import { envSchema } from './env'
import { requiredTestEnv } from './env.fixture'

/** What production needs besides the required variables: no console providers. */
const productionEnv = {
  ...requiredTestEnv,
  NODE_ENV: AppEnv.PRODUCTION,
  EMAIL_PROVIDER: 'smtp',
  SMTP_URL: 'smtp://mail.test',
  SMS_PROVIDER: 'disabled',
}

const failedFields = (input: Record<string, string>) =>
  envSchema.safeParse(input).error?.issues.map((issue) => issue.path.join('.'))

describe('env', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('skips the .env file under NODE_ENV=test', async () => {
    const loadEnvFile = vi.spyOn(process, 'loadEnvFile')
    vi.resetModules()

    await import('./env')

    expect(loadEnvFile).not.toHaveBeenCalled()
  })
})

describe('envSchema', () => {
  it('fills every optional variable with its default', () => {
    const data = envSchema.parse(requiredTestEnv)

    expect(data).toEqual({
      ...requiredTestEnv,
      PORT: 3000,
      BASE_URL: 'http://localhost:3000',
      CORS_ORIGINS: [],
      LOG_LEVEL: 'info',
      LOG_FILE: false,
      SHUTDOWN_TIMEOUT_MS: 10_000,
      EMAIL_PROVIDER: EmailProviderName.CONSOLE,
      EMAIL_FROM: 'Tang Pai Nai <no-reply@localhost>',
      SMS_PROVIDER: SmsProviderName.CONSOLE,
      DATABASE_URL: 'file:./data/local.db',
      WEB_ORIGIN: 'http://localhost:4200',
      TRUST_PROXY_HOPS: 1,
      SIGNUP_ENABLED: true,
      TEST_VERSION: false,
      DEMO_ENABLED: false,
      EMAIL_DAILY_LIMIT: 100,
      SMS_DAILY_LIMIT: 100,
      PASSWORD_BREACH_CHECK: PasswordBreachCheck.HIBP,
      HIBP_API_URL: 'https://api.pwnedpasswords.com',
      GOOGLE_ISSUER: 'https://accounts.google.com',
      LIVE_PROVIDER: LiveProviderName.DISABLED,
    })
  })

  it('coerces numeric strings to numbers', () => {
    const result = envSchema.parse({
      ...requiredTestEnv,
      PORT: '8080',
      SHUTDOWN_TIMEOUT_MS: '5000',
    })
    expect(result.PORT).toBe(8080)
    expect(result.SHUTDOWN_TIMEOUT_MS).toBe(5000)
  })

  it('parses "false" as false', () => {
    const result = envSchema.parse({ ...requiredTestEnv, SIGNUP_ENABLED: 'false' })
    expect(result.SIGNUP_ENABLED).toBe(false)
  })

  it('splits CORS_ORIGINS into a trimmed list', () => {
    const result = envSchema.parse({
      ...requiredTestEnv,
      CORS_ORIGINS: 'http://localhost:4000 , http://localhost:4200, ',
    })
    expect(result.CORS_ORIGINS).toEqual(['http://localhost:4000', 'http://localhost:4200'])
  })

  it('rejects invalid values', () => {
    const fields = failedFields({
      ...requiredTestEnv,
      NODE_ENV: 'staging',
      PORT: '70000',
      LOG_LEVEL: 'trace',
      SHUTDOWN_TIMEOUT_MS: '0',
    })

    expect(fields).toEqual(['NODE_ENV', 'PORT', 'LOG_LEVEL', 'SHUTDOWN_TIMEOUT_MS'])
  })

  it('treats an empty value as unset', () => {
    const result = envSchema.parse({
      ...requiredTestEnv,
      GOOGLE_CLIENT_ID: '',
      GOOGLE_CLIENT_SECRET: '',
      CRON_SECRET: '',
    })

    expect(result.GOOGLE_CLIENT_ID).toBeUndefined()
    expect(result.CRON_SECRET).toBeUndefined()
  })

  it.each([
    [{ GOOGLE_CLIENT_ID: 'id' }, 'GOOGLE_CLIENT_SECRET'],
    [{ GOOGLE_CLIENT_SECRET: 'secret' }, 'GOOGLE_CLIENT_ID'],
    [{ TURNSTILE_SITE_KEY: 'site' }, 'TURNSTILE_SECRET_KEY'],
    [{ EMAIL_PROVIDER: 'smtp' }, 'SMTP_URL'],
    [{ LIVE_PROVIDER: 'ably' }, 'ABLY_API_KEY'],
  ])('names the setting %o needs', (setting, missing) => {
    expect(failedFields({ ...requiredTestEnv, ...setting })).toEqual([missing])
  })

  it('refuses a CRON_SECRET shorter than 32 characters', () => {
    expect(failedFields({ ...requiredTestEnv, CRON_SECRET: 'x'.repeat(31) })).toEqual([
      'CRON_SECRET',
    ])
  })

  it('allows a plain-http Google issuer (the local stand-in) only outside production', () => {
    const google = {
      GOOGLE_CLIENT_ID: 'dev-client',
      GOOGLE_CLIENT_SECRET: 'dev-secret',
      GOOGLE_ISSUER: 'http://localhost:4400/',
    }

    expect(envSchema.parse({ ...requiredTestEnv, ...google }).GOOGLE_ISSUER).toBe(
      'http://localhost:4400'
    )
    expect(failedFields({ ...productionEnv, ...google })).toEqual(['GOOGLE_ISSUER'])
  })

  it('refuses console providers and the example secrets in production', () => {
    const fields = failedFields({
      ...requiredTestEnv,
      NODE_ENV: AppEnv.PRODUCTION,
      JWT_SECRET: 'local-dev-jwt-secret-not-for-production',
      OTP_PEPPER: 'local-dev-otp-pepper-not-for-production',
    })

    expect(fields).toEqual(['EMAIL_PROVIDER', 'SMS_PROVIDER', 'JWT_SECRET', 'OTP_PEPPER'])
    expect(failedFields(productionEnv)).toBeUndefined()
  })

  it('names every missing required variable', () => {
    const result = envSchema.safeParse({})

    const fields = result.error?.issues.map((issue) => String(issue.path[0])).sort()
    expect(fields).toEqual(Object.keys(requiredTestEnv).sort())
  })
})
