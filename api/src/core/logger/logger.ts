import { join } from 'node:path'
import { inspect } from 'node:util'
import { createLogger, format, transports } from 'winston'
import DailyRotateFile from 'winston-daily-rotate-file'
import { env } from '@/core/config'
import { AppEnv } from '@/shared/types'

const { combine, timestamp, colorize, printf, json, errors } = format

// e.g. 'boom' → boom, { id: 'a' } → { id: 'a' } (colored), undefined → 'undefined'
const toText = (value: unknown): string =>
  typeof value === 'string' ? value : inspect(value, { colors: true, depth: 5 })

const jsonFormat = combine(timestamp(), json())
const devFormat = combine(
  colorize(),
  timestamp({ format: 'HH:mm:ss' }),
  printf(({ level, message, timestamp, stack, ...meta }) => {
    // has meta → "\n{ id: 'abc' }", none → ""
    const extra = Object.keys(meta).length > 0 ? `\n${toText(meta)}` : ''
    const trace = stack ? `\n${toText(stack)}` : ''

    // 10:30:00 warn: Wallet not found
    // { id: 'abc' }
    return `${timestamp as string} ${level}: ${toText(message)}${extra}${trace}`
  })
)

// logs/2026-12-02.log (LOG_LEVEL and up) and logs/2026-12-02.error.log (errors only).
const LOG_ROOT = join(process.cwd(), 'logs')
const fileTransport = (level: string, filename: string, maxFiles: string) =>
  new DailyRotateFile({
    level,
    filename: join(LOG_ROOT, filename),
    datePattern: 'YYYY-MM-DD',
    maxFiles,
    format: jsonFormat,
  })

/**
 * Winston with the npm levels: `logger.info(message, meta)`, or `logger.log(level, message, meta)`
 * for a runtime level. `meta` is a flat object of extra fields, never secrets. On Vercel
 * (`NODE_ENV=production`) the console prints JSON, which Vercel collects; tests are silent.
 */
export const logger = createLogger({
  level: env.LOG_LEVEL,
  silent: env.NODE_ENV === AppEnv.TEST,
  format: errors({ stack: true }),
  transports: [
    new transports.Console({
      format: env.NODE_ENV === AppEnv.PRODUCTION ? jsonFormat : devFormat,
    }),
    // Off by default: Vercel's filesystem is read-only.
    ...(env.LOG_FILE
      ? [
          fileTransport(env.LOG_LEVEL, '%DATE%.log', '14d'),
          fileTransport('error', '%DATE%.error.log', '30d'),
        ]
      : []),
  ],
})
