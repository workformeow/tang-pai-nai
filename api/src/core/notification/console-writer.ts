import { styleText } from 'node:util'
import type { ConsoleWriter } from './notification.type'

// Dev-only providers print straight to stdout, not through the logger, so log files never hold
// OTP codes or magic links (auth spec rule 18).
export const stdoutWriter: ConsoleWriter = (text) => {
  process.stdout.write(`${text}\n`)
}

// Colours only when stdout is a terminal that takes them (NO_COLOR, piped output → plain text).
const paint = (style: Parameters<typeof styleText>[0], text: string) =>
  styleText(style, text, { stream: process.stdout })

/** The 6-digit codes in a message, e.g. `findCodes('Code 538127, valid 10 min')` → `['538127']` */
export const findCodes = (body: string): string[] => body.match(/\b\d{6}\b/g) ?? []

/** The links in a message, e.g. `findLinks('Open http://a.test/x#t=1 now')` → `['http://a.test/x#t=1']` */
export const findLinks = (body: string): string[] => body.match(/https?:\/\/\S+/g) ?? []

/**
 * A short block for the dev console: who it is to, then the code and link to copy. The full body
 * prints only when it has neither, e.g.
 * ```
 * ── 📧 Email (not sent) → a@b.test · Sign-in code for Tang Pai Nai
 *    Code  538127
 *    Link  http://localhost:4200/auth/link#token=…
 * ```
 */
export const formatConsoleBlock = (title: string, to: string, subject: string, body: string) => {
  const codes = findCodes(body)
  const links = findLinks(body)
  const heading = [title, `→ ${to}`, subject].filter(Boolean).join(' ')
  const lines =
    codes.length + links.length > 0
      ? [
          ...codes.map((code) => `   Code  ${paint(['bold', 'yellow'], code)}`),
          ...links.map((link) => `   Link  ${paint('cyan', link)}`),
        ]
      : body.split('\n').map((line) => `   ${line}`)
  return [paint('dim', `── ${heading}`), ...lines].join('\n')
}
