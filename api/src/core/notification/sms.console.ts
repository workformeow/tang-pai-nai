import { formatConsoleBlock, stdoutWriter } from './console-writer'
import type { ConsoleWriter, SmsProvider } from './notification.type'

interface ConsoleSmsDeps {
  write?: ConsoleWriter
}

/** Dev provider: prints the SMS's code instead of sending it. No account or API key needed. */
export const createConsoleSmsProvider = ({
  write = stdoutWriter,
}: ConsoleSmsDeps = {}): SmsProvider => ({
  name: 'console',
  send: async ({ to, text }) => {
    write(formatConsoleBlock('📱 SMS (not sent)', to, '', text))
    return Promise.resolve()
  },
})
