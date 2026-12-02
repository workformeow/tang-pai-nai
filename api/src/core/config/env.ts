import { existsSync } from 'node:fs'
import { z } from 'zod'
import { ERRORS } from '@/shared/constants'
import {
  AppEnv,
  EmailProviderName,
  LiveProviderName,
  PasswordBreachCheck,
  SmsProviderName,
} from '@/shared/types'

// One `.env` (copied from `.env.example`) locally; Vercel and Docker inject the variables. The
// schema is the single source of truth, and `Env` is inferred from it.

const ENV_FILE = '.env'

// The dev-only secrets in `.env.example`, which sits in git: refused in production.
const EXAMPLE_SECRETS = new Set([
  'local-dev-jwt-secret-not-for-production',
  'local-dev-otp-pepper-not-for-production',
])

const LOG_LEVELS = ['error', 'warn', 'info', 'http', 'verbose', 'debug'] as const

const splitComma = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

// An empty value (`KEY=""` in .env.example) means "not set".
const optional = <T extends z.ZodType>(schema: T) =>
  z.union([z.literal('').transform(() => undefined), schema]).optional()
const optionalSecret = optional(z.string().trim().min(1))

const httpUrl = (fallback: string) =>
  z
    .url({ protocol: /^https?$/ })
    .default(fallback)
    .transform((value) => value.replace(/\/+$/, ''))

export const envSchema = z
  .object({
    // `test` silences the logger (Vitest sets it).
    NODE_ENV: z.enum(AppEnv),
    // Vercel runs the app as a function and sets no PORT; only `npm run dev` / `start` listen.
    PORT: z.coerce.number().int().positive().max(65535).default(3000),
    BASE_URL: z.string().default('http://localhost:3000'),
    CORS_ORIGINS: z.string().default('').transform(splitComma),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    // Daily JSON files in logs/ besides the console; never on Vercel (read-only filesystem).
    LOG_FILE: z.stringbool().default(false),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),

    // Outgoing mail and SMS (core/notification).
    EMAIL_PROVIDER: z.enum(EmailProviderName).default(EmailProviderName.CONSOLE),
    EMAIL_FROM: z.string().trim().min(1).default('Tang Pai Nai <no-reply@localhost>'),
    SMTP_URL: optional(z.url({ protocol: /^smtps?$/ })),
    SMS_PROVIDER: z.enum(SmsProviderName).default(SmsProviderName.CONSOLE),

    // `file:./data/local.db` (dev), `:memory:` (tests) or `libsql://…turso.io` (prod, + token).
    DATABASE_URL: z
      .string()
      .trim()
      .regex(/^(file:|libsql:\/\/|https?:\/\/|:memory:$)/, ERRORS.invalidField('DATABASE_URL'))
      .default('file:./data/local.db'),
    DATABASE_AUTH_TOKEN: optionalSecret,

    // The web app's origin: builds magic links and is the only `Origin` cookie routes accept.
    WEB_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .default('http://localhost:4200')
      .transform((value) => new URL(value).origin),
    // Proxies in front of the API (ng serve's dev proxy, the Vercel rewrite), so `req.ip` is the
    // client's address for rate limits.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(1),

    // Auth (docs/features/auth.md). `.env.example` holds local-only secrets (refused below).
    JWT_SECRET: z.string().min(32, ERRORS.minLength('JWT_SECRET', 32)),
    OTP_PEPPER: z.string().min(32, ERRORS.minLength('OTP_PEPPER', 32)),
    SIGNUP_ENABLED: z.stringbool().default(true),
    // Privacy rule 2: the app says it is a test version (staging).
    TEST_VERSION: z.stringbool().default(false),
    // Demo rule 1: the ทดลองใช้ Demo button and `POST /auth/demo` (staging, production).
    DEMO_ENABLED: z.stringbool().default(false),
    EMAIL_DAILY_LIMIT: z.coerce.number().int().positive().max(100_000).default(100),
    // Global cap on SMS per day (auth rule 23): caps the bill if the other limits are bypassed.
    SMS_DAILY_LIMIT: z.coerce.number().int().positive().max(100_000).default(100),
    // Breach check of new passwords (auth rule 11). The URL can point at a local stand-in.
    PASSWORD_BREACH_CHECK: z.enum(PasswordBreachCheck).default(PasswordBreachCheck.HIBP),
    HIBP_API_URL: httpUrl('https://api.pwnedpasswords.com'),
    // Google sign-in (auth rule 14) is off unless both are set. The issuer can point at the
    // local stand-in (`npm run dev:oidc`).
    GOOGLE_CLIENT_ID: optionalSecret,
    GOOGLE_CLIENT_SECRET: optionalSecret,
    GOOGLE_ISSUER: httpUrl('https://accounts.google.com'),
    // Cloudflare Turnstile bot check (auth rule 32) is off unless both are set.
    TURNSTILE_SITE_KEY: optionalSecret,
    TURNSTILE_SECRET_KEY: optionalSecret,

    // Bearer secret of the scheduled cleanups (Vercel Cron sends it); unset, they answer 404.
    CRON_SECRET: optional(z.string().trim().min(32, ERRORS.minLength('CRON_SECRET', 32))),

    // Live sync pokes (docs/features/live-sync.md): `local` is one API process only (dev, Docker),
    // `ably` needs ABLY_API_KEY (one Ably app per environment).
    LIVE_PROVIDER: z.enum(LiveProviderName).default(LiveProviderName.DISABLED),
    ABLY_API_KEY: optionalSecret,
  })
  .superRefine((env, ctx) => {
    const require = (name: string) =>
      ctx.addIssue({ code: 'custom', path: [name], message: ERRORS.requiredField(name) })
    const devOnly = (name: string, what: string) =>
      ctx.addIssue({ code: 'custom', path: [name], message: ERRORS.devOnly(what) })

    if (env.EMAIL_PROVIDER === EmailProviderName.SMTP && !env.SMTP_URL) {
      require('SMTP_URL')
    }
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      require(env.GOOGLE_CLIENT_ID ? 'GOOGLE_CLIENT_SECRET' : 'GOOGLE_CLIENT_ID')
    }
    if (Boolean(env.TURNSTILE_SITE_KEY) !== Boolean(env.TURNSTILE_SECRET_KEY)) {
      require(env.TURNSTILE_SITE_KEY ? 'TURNSTILE_SECRET_KEY' : 'TURNSTILE_SITE_KEY')
    }
    if (env.LIVE_PROVIDER === LiveProviderName.ABLY && !env.ABLY_API_KEY) {
      require('ABLY_API_KEY')
    }
    if (env.NODE_ENV === AppEnv.PRODUCTION) {
      // Console providers print OTPs to stdout, and a plain-http issuer is the local stand-in.
      if (env.EMAIL_PROVIDER === EmailProviderName.CONSOLE) {
        devOnly('EMAIL_PROVIDER', 'console')
      }
      if (env.SMS_PROVIDER === SmsProviderName.CONSOLE) {
        devOnly('SMS_PROVIDER', 'console')
      }
      if (!env.GOOGLE_ISSUER.startsWith('https://')) {
        devOnly('GOOGLE_ISSUER', 'http issuer')
      }
      for (const name of ['JWT_SECRET', 'OTP_PEPPER'] as const) {
        if (EXAMPLE_SECRETS.has(env[name])) {
          devOnly(name, 'the example secret')
        }
      }
    }
  })

export type Env = z.infer<typeof envSchema>

/**
 * Loads `.env` into `process.env`, never overriding a variable already set. Tests skip it: a
 * local `.env` (staging's keys, say) must not change what a test does.
 */
const loadEnvFile = (): void => {
  if (process.env.NODE_ENV === AppEnv.TEST) {
    return
  }
  if (!existsSync(ENV_FILE)) {
    console.info(`[Config] No ${ENV_FILE} found, using the process environment`)
    return
  }
  process.loadEnvFile(ENV_FILE)
  console.info(`[Config] Loaded ${ENV_FILE}`)
}

const parseEnv = (): Env => {
  const { success, data, error } = envSchema.safeParse(process.env)
  if (!success) {
    console.error(
      '[Config] Invalid environment variables (locally: cp .env.example .env):',
      `\n${z.prettifyError(error)}`
    )
    process.exit(1)
  }
  return data
}

loadEnvFile()
export const env = parseEnv()
