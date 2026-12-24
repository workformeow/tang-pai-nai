import { pushRows, transactionRow } from './support/api'
import { expect, test } from './support/fixtures'

// Step 10 (tests/README.md): a category report shared by link opens for someone with no account,
// until its owner cancels it (report.md rule 19). The transaction is given by the API.

/** Today on this machine, which is also the browser's. */
const today = () => {
  const now = new Date()
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

test('shares a category report by a link that a guest opens until it is cancelled', async ({
  page,
  browser,
  clientIp,
  withWallet,
}) => {
  const { book, category, wallet, token } = withWallet
  const ids = { bookId: book.id, walletId: wallet.id, categoryId: category.id }
  const row = transactionRow(ids, today(), 25_000, 'ข้าวกล่อง')
  await pushRows(page.request, token, [{ table: 'transactions', row }])

  const url = await test.step('make a link with the transactions', async () => {
    await page.goto(`/reports/category/${category.id}`)
    await page.getByRole('button', { name: 'แชร์รายงาน' }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('tab', { name: 'ลิงก์' }).click()
    await sheet.getByRole('switch', { name: 'แสดงธุรกรรม' }).click()
    await sheet.getByRole('button', { name: 'สร้างลิงก์' }).click()
    const address = /https:\/\/\S+\/s\/\S+/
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

  await test.step('a guest reads the report, without signing in', async () => {
    await guest.goto(url)
    await expect(guest.getByRole('heading', { level: 1, name: category.name })).toBeVisible()
    await expect(guest.getByText('ข้าวกล่อง')).toBeVisible()
    await expect(guest.getByText('-250.00').first()).toBeVisible()
    // Nor the wallet it was paid from.
    await expect(guest.getByText(wallet.name)).toBeHidden()
  })

  await test.step('the owner cancels it in Account', async () => {
    await page.goto('/account/links')
    await page.getByRole('button', { name: `ยกเลิกลิงก์ ${category.name}` }).click()
    await expect(page.getByText('ไม่มีลิงก์ที่เปิดอยู่')).toBeVisible()
  })

  await test.step('the guest can no longer open it', async () => {
    await guest.reload()
    await expect(guest.getByText('ลิงก์นี้ใช้ไม่ได้แล้ว')).toBeVisible()
    await expect(guest.getByText('ข้าวกล่อง')).toBeHidden()
  })
  await guestContext.close()
})
