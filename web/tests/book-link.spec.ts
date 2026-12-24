import { pushRows, transactionRow } from './support/api'
import { expect, test } from './support/fixtures'

// Step 11 (tests/README.md): a book shared by link opens for someone with no account and shows
// only the days its owner chose, as they are now, until it is cancelled (book-link.md). The
// transactions are given by the API.

const day = (daysAgo: number) => {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

test('shares some days of a book by a link that a guest reads until it is cancelled', async ({
  page,
  browser,
  clientIp,
  withWallet,
}) => {
  const { book, category, wallet, token } = withWallet
  const ids = { bookId: book.id, walletId: wallet.id, categoryId: category.id }
  const push = async (daysAgo: number, amount: number, note: string) =>
    pushRows(page.request, token, [
      { table: 'transactions', row: transactionRow(ids, day(daysAgo), amount, note) },
    ])
  await push(12, 10_000, 'ก่อนทริป')
  await push(8, 20_000, 'ระหว่างทริป')
  await push(1, 40_000, 'หลังทริป')

  const url = await test.step('make a link for some days', async () => {
    await page.goto('/account/sharing')
    await page.getByRole('button', { name: 'สร้างลิงก์ดูสมุด' }).click()
    const sheet = page.getByRole('dialog')
    await sheet
      .getByRole('button', { name: /^ทั้งหมด/ })
      .first()
      .click()
    await sheet.getByRole('button', { name: 'กำหนดเอง' }).click()
    await sheet.getByLabel('ตั้งแต่').fill(day(10))
    await sheet.getByLabel('ถึง').fill(day(5))
    await sheet.getByRole('button', { name: 'สร้างลิงก์', exact: true }).click()
    const address = /https:\/\/\S+\/b\/\S+/
    const link = sheet.getByText(address)
    await expect(link).toBeVisible()
    return address.exec(await link.innerText())?.[0] ?? ''
  })

  // Someone else's browser: no session, no data.
  const guestContext = await browser.newContext({
    extraHTTPHeaders: { 'X-Forwarded-For': clientIp },
    ignoreHTTPSErrors: true,
  })
  const guest = await guestContext.newPage()

  await test.step('a guest reads those days only, without signing in', async () => {
    await guest.goto(url)
    await expect(guest.getByRole('heading', { level: 1, name: book.name })).toBeVisible()
    await expect(guest.getByText('ระหว่างทริป')).toBeVisible()
    await expect(guest.getByText('ก่อนทริป')).toBeHidden()
    await expect(guest.getByText('หลังทริป')).toBeHidden()
    // Nor the wallet it was paid from.
    await expect(guest.getByText(wallet.name)).toBeHidden()
  })

  await test.step('a later change shows when it is opened again', async () => {
    await push(7, 5_000, 'เพิ่มทีหลัง')
    await guest.reload()
    await expect(guest.getByText('เพิ่มทีหลัง')).toBeVisible()
  })

  await test.step('the owner cancels it in Account', async () => {
    await page.goto('/account/links')
    await page.getByRole('button', { name: new RegExp(book.name) }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: 'ยกเลิกลิงก์' }).click()
    // Asked once more.
    await expect(sheet.getByText('จะเปิดดูสมุดไม่ได้อีก')).toBeVisible()
    await sheet.getByRole('button', { name: 'ยกเลิกลิงก์' }).click()
    await expect(page.getByText('ไม่มีลิงก์ที่เปิดอยู่')).toBeVisible()
  })

  await test.step('the guest can no longer open it', async () => {
    await guest.reload()
    await expect(guest.getByText('ลิงก์นี้ใช้ไม่ได้แล้ว')).toBeVisible()
    await expect(guest.getByText('ระหว่างทริป')).toBeHidden()
  })
  await guestContext.close()
})
