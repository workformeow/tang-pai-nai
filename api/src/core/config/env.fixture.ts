/**
 * Tests only: every variable `envSchema` requires (no default), with fake, low-entropy values.
 * `vitest.config.ts` loads it into `process.env`; import it by path, never through
 * `@/core/config` (the barrel runs `env.ts`, which exits before Vitest sets `test.env`).
 */
export const requiredTestEnv: Record<string, string> = {
  NODE_ENV: 'test',
  JWT_SECRET: 'test-jwt-secret-test-jwt-secret-0000',
  OTP_PEPPER: 'test-otp-pepper-test-otp-pepper-0000',
}
