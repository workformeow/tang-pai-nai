import { TestBed } from '@angular/core/testing'
import type { ComponentFixture } from '@angular/core/testing'
import { toastState } from '@spartan-ng/brain/sonner'
import type { BookLink } from '@/core/book-link'
import th from '@/core/i18n/th.json'
import type { OwnerSharing, SharedWithMe } from '@/core/sharing'
import { envelope, NOTHING, setUpSharing } from '@/core/sharing/sharing-testing'
import { SharingPage } from './sharing-page'

const owner: OwnerSharing = {
  members: [
    {
      userId: 'bob',
      displayName: 'Bob',
      email: 'bob@example.com',
      role: 'viewer',
      walletIds: ['home'],
      addedAt: 1,
    },
  ],
  invites: [
    {
      id: 'i9',
      email: 'carol@example.com',
      role: 'editor',
      walletIds: ['home', 'cash'],
      createdAt: 1,
      expiresAt: Date.UTC(2026, 10, 23),
      lastSentAt: 1,
    },
  ],
  unsharedWalletIds: ['cash'],
}

const withMe: SharedWithMe = {
  invites: [
    {
      id: 'i1',
      book: { id: 'b1', name: 'Home', icon: 'house', color: '#22c55e' },
      role: 'editor',
      owner: { displayName: 'Alice', email: 'alice@example.com' },
      wallets: [{ id: 'w1', name: 'กองทุนเที่ยว' }],
      expiresAt: Date.UTC(2026, 10, 20),
    },
  ],
  shares: [
    {
      bookId: 'pz',
      book: { id: 'pz', name: 'งานบ้าน', icon: 'lucideHouse', color: '#000' },
      role: 'viewer',
      owner: { id: 'z', displayName: 'Zed', email: 'zed@example.com' },
      wallets: [
        {
          id: 'w2',
          name: 'ออม',
          icon: 'lucideWallet',
          color: '#000',
          currencyCode: 'THB',
          balance: 1,
        },
      ],
    },
  ],
}

const link: BookLink = {
  id: 'l1',
  bookId: 'p1',
  bookName: 'ครอบครัว',
  walletIds: ['home'],
  showTransactions: true,
  showNotes: true,
  showFrom: null,
  showTo: null,
  createdAt: new Date(2026, 11, 24).getTime(),
  expiresAt: new Date(2026, 11, 31).getTime(),
}

describe('SharingPage', () => {
  let setup: Awaited<ReturnType<typeof setUpSharing>>
  let fixture: ComponentFixture<SharingPage>
  const body = () => document.body
  const text = () => body().textContent
  const button = (label: string) =>
    [...body().querySelectorAll<HTMLButtonElement>('button')]
      .filter((b) => b.textContent.trim() === label || b.getAttribute('aria-label') === label)
      .at(-1)
  /** One of the two cards on top: its name, then what it does. */
  const card = (label: string) =>
    [...body().querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent.trim().startsWith(label)
    )
  const access = () => body().querySelector('[aria-labelledby="sharing-access"]')
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      TestBed.tick()
      await fixture.whenStable()
      await new Promise((resolve) => setTimeout(resolve))
    }
    fixture.detectChanges()
  }
  /** Answers every pending read of what is shared. */
  const answer = (mine: SharedWithMe = withMe, book: OwnerSharing = owner) => {
    setup.http.match('/api/sharing/with-me').forEach((req) => req.flush(envelope(mine)))
    setup.http.match('/api/sharing/books/p1').forEach((req) => req.flush(envelope(book)))
  }

  /** Answers the read of the links, which follows the other two. */
  const answerLinks = async (links: BookLink[] = []) => {
    await settle()
    setup.http.expectOne('/api/book-links').flush(envelope(links))
    await settle()
  }

  beforeEach(async () => {
    toastState.dismiss()
    setup = await setUpSharing()
    fixture = TestBed.createComponent(SharingPage)
    fixture.detectChanges()
    await settle()
  })

  afterEach(() => {
    toastState.dismiss()
    fixture.destroy()
  })

  it('shows invites to me, who can open the book in one list, unshared wallets and what I get', async () => {
    answer()
    await answerLinks([link, { ...link, id: 'l2', bookId: 'other' }])
    expect(text()).toContain('Alice เชิญคุณเป็นผู้แก้ไขของกระเป๋า')
    expect(text()).toContain('กองทุนเที่ยว')
    // The member, the pending invite and this book's link; another book's link isn't here.
    expect(access()?.textContent).toContain('ใครเข้าถึงสมุด ครอบครัว ได้บ้าง (3)')
    const rows = [...(access()?.querySelectorAll('li') ?? [])].map((row) =>
      row.textContent.replace(/\s+/g, ' ').trim()
    )
    expect(rows).toHaveLength(3)
    expect(rows[0]).toContain('Bob')
    expect(rows[0]).toContain('ผู้ดู · 1 กระเป๋า')
    expect(rows[1]).toContain('carol@example.com')
    expect(rows[1]).toContain(th.sharing.waiting)
    expect(rows[2]).toContain(th.bookLinks.title)
    expect(rows[2]).toContain('สร้าง 24 ธ.ค. · ถึง 31 ธ.ค. 2026')
    expect(text()).toContain('“เงินสด” ยังไม่ได้แชร์กับใคร')
    expect(text()).toContain('Zed')
    expect(text()).toContain('ออม')
  })

  it('says only you once both lists are read, not before', async () => {
    answer(NOTHING, { members: [], invites: [], unsharedWalletIds: [] })
    await settle()
    expect(text()).not.toContain(th.sharing.onlyYou)
    await answerLinks()
    expect(text()).toContain(th.sharing.onlyYou)
  })

  it('accepts an invitation and reads again (rule 6)', async () => {
    answer()
    await settle()
    button(th.sharing.accept)?.click()
    setup.http.expectOne('/api/sharing/invites/i1/accept').flush(envelope())
    await settle()
    const joined = { ...withMe.shares[0], bookId: 'b1', book: withMe.invites[0].book }
    answer({ invites: [], shares: [...withMe.shares, joined] })
    await settle()
    // Opens the book at once, a first book or not (sharing rule 6).
    const shown = toastState.toasts().find((toast) => toast.title === 'รับคำเชิญเข้าสมุด Home แล้ว')
    expect(shown?.action).toMatchObject({ label: th.sharing.openBook })
    expect(text()).not.toContain('กองทุนเที่ยว')
  })

  it('invites with every open wallet switched on (rule 2)', async () => {
    answer(NOTHING, { members: [], invites: [], unsharedWalletIds: ['home', 'cash'] })
    await settle()
    card(th.sharing.invite)?.click()
    await settle()
    expect(text()).toContain('กระเป๋าที่แชร์ (2/2)')
    const email = body().querySelector<HTMLInputElement>('hlm-drawer-content input[type="email"]')
    if (!email) {
      throw new Error('no email field')
    }
    email.value = 'dan@example.com'
    email.dispatchEvent(new Event('input'))
    await settle()
    button(th.sharing.send)?.click()
    const req = setup.http.expectOne('/api/sharing/books/p1/invites')
    expect(req.request.body).toEqual({
      email: 'dan@example.com',
      role: 'editor',
      walletIds: ['home', 'cash'],
      lang: 'th',
    })
    req.flush(envelope({ id: 'i2' }))
    await settle()
    answer(NOTHING)
    await settle()
    expect(toastState.toasts().map((toast) => toast.title)).toContain(th.sharing.sent)
  })

  it('says it needs the network and keeps invite off while offline (rule 10)', async () => {
    answer()
    await settle()
    setup.network.isOnline.set(false)
    await settle()
    expect(text()).toContain(th.sharing.needsOnline)
    expect(card(th.sharing.invite)?.disabled).toBe(true)
    expect(card(th.sharing.link)?.disabled).toBe(true)
    expect(button(th.sharing.accept)?.disabled).toBe(true)
  })
})
