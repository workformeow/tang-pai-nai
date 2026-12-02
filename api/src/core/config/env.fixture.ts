/**
 * Tests only: every variable `envSchema` requires (no default), with fake, low-entropy values.
 * `vitest.config.ts` loads it into `process.env`; import it by path, never through
 * `@/core/config` (the barrel runs `env.ts`, which exits before Vitest sets `test.env`).
 */
export const requiredTestEnv: Record<string, string> = {
  NODE_ENV: 'development',
  LOG_LEVEL_CONSOLE: 'error',
  LOG_LEVEL_FILE: 'error',
  LOG_LEVEL_ERROR_FILE: 'error',
  JWT_SECRET: 'test-jwt-secret-test-jwt-secret-0000',
  OTP_PEPPER: 'test-otp-pepper-test-otp-pepper-0000',
}
