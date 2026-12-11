import { describe, expect, it } from 'vitest'
import { findCodes, findLinks, formatConsoleBlock } from './console-writer'
import { createConsoleEmailProvider } from './email.console'
import { createConsoleSmsProvider } from './sms.console'

const MAIL = [
  'รหัส OTP สำหรับเข้าสู่ระบบ ตังค์ไปไหน ของคุณคือ',
  '',
  '    538127',
  '',
  'หรือเปิดลิงก์ด้านล่าง',
  'http://localhost:4200/auth/link#token=abc123',
  '',
  'ขอบคุณ',
].join('\n')

// Tests run without a terminal, so styleText adds no colours.
describe('findCodes', () => {
  it('finds 6-digit codes only', () => {
    expect(findCodes('Code 538127, valid 10 min')).toEqual(['538127'])
    expect(findCodes('1234567 and 12345')).toEqual([])
  })
})

describe('findLinks', () => {
  it('finds http and https links up to the next space', () => {
    expect(findLinks('Open http://a.test/x#t=1 now')).toEqual(['http://a.test/x#t=1'])
    expect(findLinks('none here')).toEqual([])
  })
})

describe('formatConsoleBlock', () => {
  it('prints the heading, then the code and the link instead of the body', () => {
    expect(formatConsoleBlock('📧 Email (not sent)', 'a@b.test', '· Sign in', MAIL)).toBe(
      [
        '── 📧 Email (not sent) → a@b.test · Sign in',
        '   Code  538127',
        '   Link  http://localhost:4200/auth/link#token=abc123',
      ].join('\n')
    )
  })

  it('prints the body, indented, when it has no code or link', () => {
    expect(formatConsoleBlock('📧 Email (not sent)', 'a@b.test', '', 'Changed.\nNot you?')).toBe(
      ['── 📧 Email (not sent) → a@b.test', '   Changed.', '   Not you?'].join('\n')
    )
  })
})

describe('console providers', () => {
  it('write one block per mail and SMS', async () => {
    const written: string[] = []
    const write = (text: string) => written.push(text)
    await createConsoleEmailProvider({ write }).send({ to: 'a@b.test', subject: 'Hi', text: MAIL })
    await createConsoleSmsProvider({ write }).send({ to: '+66812345678', text: 'code 123456' })
    expect(written[0]).toContain('→ a@b.test · Hi\n   Code  538127')
    expect(written[1]).toBe('── 📱 SMS (not sent) → +66812345678\n   Code  123456')
  })
})
