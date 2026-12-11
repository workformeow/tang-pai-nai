import { formatConsoleBlock, stdoutWriter } from './console-writer'
import type { ConsoleWriter, EmailProvider } from './notification.type'

interface ConsoleEmailDeps {
  write?: ConsoleWriter
}

/** Dev provider: prints the mail's code and link instead of sending it. No account or API key. */
export const createConsoleEmailProvider = ({
  write = stdoutWriter,
}: ConsoleEmailDeps = {}): EmailProvider => ({
  name: 'console',
  send: async ({ to, subject, text }) => {
    write(formatConsoleBlock('📧 Email (not sent)', to, `· ${subject}`, text))
    return Promise.resolve()
  },
})
