import { BusinessRuleError, ConflictError, NotFoundError, TooManyRequestsError } from '@/core/error'
import { sharingPokes } from '@/core/live'
import type { LivePublisher } from '@/core/live'
import { NotificationChannel } from '@/shared/types'
import { SHARING_LIMITS as L, SHARING_MESSAGE, ShareErrorCode } from './sharing.const'
import { buildInviteMail } from './sharing.mail'
import type {
  Invite,
  MemberRow,
  BookRef,
  RowData,
  ShareRole,
  UserRef,
  WalletRef,
} from './sharing.entity'
import type { SharingRepository } from './sharing.repository'
import type { OwnerSharing, SharedBookRows, SharedWithMe, SharingMember } from './sharing.type'

type Lang = 'th' | 'en'

export interface SharingServiceDeps {
  sharingRepo: SharingRepository
  notifier: {
    send(mail: {
      channel: NotificationChannel
      to: string
      subject: string
      text: string
    }): Promise<void>
  }
  config: { webOrigin: string; emailDailyLimit: number }
  /** Rule 17: pokes the people a change concerns; none in specs that don't ask. */
  live?: Pick<LivePublisher, 'publish'>
  now?: () => number
}

export interface InviteInput {
  email: string
  role: ShareRole
  walletIds: string[]
}

const unique = (ids: string[]) => [...new Set(ids)]

const tooMany = (code: ShareErrorCode, message: string, retryAfterMs: number) =>
  new TooManyRequestsError(message, Math.max(1, Math.ceil(retryAfterMs / 1000))).withCode(code)

/** Rows of one book grouped per person (rule 1: one role per person). */
const groupMembers = (rows: MemberRow[]): SharingMember[] => {
  const people = new Map<string, SharingMember>()
  for (const row of rows) {
    const person = people.get(row.userId) ?? {
      userId: row.userId,
      displayName: row.displayName,
      email: row.email,
      role: row.role,
      walletIds: [],
      addedAt: row.addedAt,
    }
    person.walletIds.push(row.walletId)
    person.addedAt = Math.min(person.addedAt, row.addedAt)
    people.set(row.userId, person)
  }
  return [...people.values()]
}

const publicInvite = (invite: Invite) => ({
  id: invite.id,
  email: invite.email,
  role: invite.role,
  walletIds: invite.walletIds,
  createdAt: invite.createdAt,
  expiresAt: invite.expiresAt,
  lastSentAt: invite.lastSentAt,
})

/** Rows as one header and one array each (rule 9: thousands of rows in a read). */
const toColumns = (rows: RowData[]): { columns: string[]; rows: unknown[][] } => {
  const columns = Object.keys(rows.at(0) ?? {})
  return {
    columns,
    rows: rows.map((row) => columns.map((column) => row[column] ?? null)),
  }
}

/** A book gone between two reads: its id, nothing to show. */
const noBook = (id: string): BookRef => ({ id, name: '', icon: '', color: '' })

const walletView = (wallet: WalletRef, balance: number) => ({
  id: wallet.id,
  name: wallet.name,
  icon: wallet.icon,
  color: wallet.color,
  currencyCode: wallet.currencyCode,
  balance,
})

export const createSharingService = ({
  sharingRepo,
  notifier,
  config,
  live,
  now = () => Date.now(),
}: SharingServiceDeps) => {
  /** Rule 17: after the change is stored; a failed poke never fails the request (live rule 7). */
  const poke = async (userIds: (string | null | undefined)[]) => {
    const ids = userIds.filter((id): id is string => Boolean(id))
    if (live && ids.length > 0) {
      await live.publish(sharingPokes(ids))
    }
  }

  /** The signed-up user an invite's email reaches (rule 6: verified only), if any. */
  const inviteeOf = async (email: string): Promise<string | null> => {
    const user = await sharingRepo.findUserByEmail(email)
    return user?.emailVerified ? user.id : null
  }

  const requireUser = async (userId: string): Promise<UserRef> => {
    const user = await sharingRepo.findUser(userId)
    if (!user) {
      throw new NotFoundError('User', { userId })
    }
    return user
  }

  const requireOwner = async (userId: string, bookId: string) => {
    if (!(await sharingRepo.ownsBook(userId, bookId))) {
      throw new NotFoundError('Book', { bookId })
    }
  }

  /** Rule 2: the ids, without duplicates, must be open live wallets of the book. */
  const shareableWallets = async (bookId: string, ids: string[]) => {
    const wanted = unique(ids)
    const open = (await sharingRepo.openWallets(wanted)).filter((w) => w.bookId === bookId)
    if (open.length !== wanted.length) {
      throw new BusinessRuleError(SHARING_MESSAGE.WALLETS_INVALID).withCode(
        ShareErrorCode.WALLETS_INVALID
      )
    }
    return open
  }

  /** Rule 4: the owner's daily sends, then the global mail cap, then the mail itself. */
  const sendInviteMail = async (invite: Omit<Invite, 'id'>, lang: Lang, wallets: WalletRef[]) => {
    const at = now()
    const own = await sharingRepo.hitRateLimit(
      `share:invite:${invite.ownerId}:day`,
      L.SENDS_WINDOW_MS,
      at
    )
    if (own.count > L.SENDS_PER_DAY) {
      throw tooMany(
        ShareErrorCode.DAILY_LIMIT,
        SHARING_MESSAGE.DAILY_LIMIT,
        own.windowStart + L.SENDS_WINDOW_MS - at
      )
    }
    const daily = await sharingRepo.hitRateLimit(L.EMAIL_DAILY_KEY, L.EMAIL_DAILY_WINDOW_MS, at)
    if (daily.count > config.emailDailyLimit) {
      throw tooMany(
        ShareErrorCode.RATE_LIMITED,
        SHARING_MESSAGE.DAILY_LIMIT,
        daily.windowStart + L.EMAIL_DAILY_WINDOW_MS - at
      )
    }
    const owner = await requireUser(invite.ownerId)
    const mail = buildInviteMail({
      inviterName: owner.displayName,
      walletNames: wallets.map((w) => w.name),
      role: invite.role,
      email: invite.email,
      webOrigin: config.webOrigin,
      expiresAt: invite.expiresAt,
      lang,
    })
    await notifier.send({ channel: NotificationChannel.EMAIL, to: invite.email, ...mail })
  }

  /** Rule 3: not yourself, not a member, no second pending invite, at most 10 people. */
  const checkInvitee = async (owner: UserRef, bookId: string, email: string) => {
    if (email === owner.email) {
      throw new ConflictError(SHARING_MESSAGE.SELF).withCode(ShareErrorCode.SELF)
    }
    const members = groupMembers(await sharingRepo.membersOf(bookId))
    if (members.some((member) => member.email === email)) {
      throw new ConflictError(SHARING_MESSAGE.ALREADY_MEMBER).withCode(
        ShareErrorCode.ALREADY_MEMBER
      )
    }
    const invites = await sharingRepo.invitesOf(bookId, now())
    if (invites.some((invite) => invite.email === email)) {
      throw new ConflictError(SHARING_MESSAGE.INVITE_PENDING).withCode(
        ShareErrorCode.INVITE_PENDING
      )
    }
    if (members.length + invites.length >= L.PEOPLE_PER_BOOK) {
      throw new ConflictError(SHARING_MESSAGE.MEMBER_LIMIT).withCode(ShareErrorCode.MEMBER_LIMIT)
    }
  }

  // ---------- Owner ----------

  const ofBook = async (userId: string, bookId: string): Promise<OwnerSharing> => {
    await requireOwner(userId, bookId)
    const wallets = await sharingRepo.bookWallets(bookId)
    const open = new Set(wallets.filter((w) => !w.isArchived).map((w) => w.id))
    const members = groupMembers(await sharingRepo.membersOf(bookId)).map((member) => ({
      ...member,
      walletIds: member.walletIds.filter((id) => open.has(id)),
    }))
    const invites = (await sharingRepo.invitesOf(bookId, now())).map((invite) => ({
      ...publicInvite(invite),
      walletIds: invite.walletIds.filter((id) => open.has(id)),
    }))
    const shared = new Set(members.flatMap((member) => member.walletIds))
    return {
      members,
      invites,
      unsharedWalletIds: [...open].filter((id) => !shared.has(id)),
    }
  }

  const invite = async (
    userId: string,
    bookId: string,
    input: InviteInput,
    lang: Lang
  ): Promise<ReturnType<typeof publicInvite>> => {
    await requireOwner(userId, bookId)
    const owner = await requireUser(userId)
    const wallets = await shareableWallets(bookId, input.walletIds)
    await sharingRepo.deleteExpiredInvites(now())
    await checkInvitee(owner, bookId, input.email)
    const at = now()
    const fresh = {
      bookId,
      ownerId: userId,
      email: input.email,
      role: input.role,
      walletIds: wallets.map((w) => w.id),
      createdAt: at,
      expiresAt: at + L.INVITE_TTL_MS,
      lastSentAt: at,
    }
    await sendInviteMail(fresh, lang, wallets)
    const created = await sharingRepo.createInvite(fresh)
    await poke([await inviteeOf(created.email)])
    return publicInvite(created)
  }

  const ownInvite = async (userId: string, inviteId: string) => {
    const found = await sharingRepo.findInvite(inviteId, now())
    if (!found || found.ownerId !== userId) {
      throw new NotFoundError('Invite', { inviteId })
    }
    return found
  }

  const resend = async (userId: string, inviteId: string, lang: Lang) => {
    const found = await ownInvite(userId, inviteId)
    const waited = now() - found.lastSentAt
    if (waited < L.RESEND_COOLDOWN_MS) {
      throw tooMany(
        ShareErrorCode.RESEND_COOLDOWN,
        SHARING_MESSAGE.RESEND_COOLDOWN,
        L.RESEND_COOLDOWN_MS - waited
      )
    }
    const wallets = (await sharingRepo.openWallets(found.walletIds)).filter(
      (w) => w.bookId === found.bookId
    )
    await sendInviteMail(found, lang, wallets)
    await sharingRepo.markSent(found.id, now())
  }

  const cancel = async (userId: string, inviteId: string) => {
    const found = await ownInvite(userId, inviteId)
    await sharingRepo.deleteInvite(found.id)
    await poke([await inviteeOf(found.email)])
  }

  const updateMember = async (
    userId: string,
    bookId: string,
    memberId: string,
    change: { role: ShareRole; walletIds: string[] }
  ) => {
    await requireOwner(userId, bookId)
    const rows = await sharingRepo.membersOf(bookId)
    if (!rows.some((row) => row.userId === memberId)) {
      throw new NotFoundError('Member', { memberId })
    }
    const wallets = await shareableWallets(bookId, change.walletIds)
    await sharingRepo.setMembership(
      bookId,
      memberId,
      change.role,
      wallets.map((w) => w.id),
      now()
    )
    await poke([memberId])
  }

  const removeMember = async (userId: string, bookId: string, memberId: string) => {
    await requireOwner(userId, bookId)
    await sharingRepo.setMembership(bookId, memberId, 'viewer', [], now())
    await poke([memberId])
  }

  // ---------- Member ----------

  /** Rule 6: an invite to my verified email that hasn't expired. */
  const inviteToMe = async (userId: string, inviteId: string) => {
    const user = await requireUser(userId)
    const found = await sharingRepo.findInvite(inviteId, now())
    if (!found || !user.emailVerified || found.email !== user.email.toLowerCase()) {
      throw new NotFoundError('Invite', { inviteId })
    }
    return found
  }

  const withMe = async (userId: string): Promise<SharedWithMe> => {
    const user = await requireUser(userId)
    const pending = user.emailVerified
      ? await sharingRepo.invitesTo(user.email.toLowerCase(), now())
      : []
    const invites = []
    for (const found of pending) {
      const wallets = (await sharingRepo.openWallets(found.walletIds)).filter(
        (w) => w.bookId === found.bookId
      )
      const owner = await sharingRepo.findUser(found.ownerId)
      if (wallets.length > 0 && owner) {
        invites.push({
          id: found.id,
          book: (await sharingRepo.findBook(found.bookId)) ?? noBook(found.bookId),
          role: found.role,
          owner: { displayName: owner.displayName, email: owner.email },
          wallets: wallets.map((w) => ({ id: w.id, name: w.name })),
          expiresAt: found.expiresAt,
        })
      }
    }
    return { invites, shares: await sharesOf(userId) }
  }

  const sharesOf = async (userId: string): Promise<SharedWithMe['shares']> => {
    const rows = await sharingRepo.sharesOf(userId)
    const balances = await sharingRepo.balances(rows.map((row) => row.wallet.id))
    const groups = new Map<string, SharedWithMe['shares'][number]>()
    for (const { role, wallet } of rows) {
      let group = groups.get(wallet.bookId)
      if (!group) {
        const owner = await sharingRepo.findUser(wallet.ownerId)
        group = {
          bookId: wallet.bookId,
          book: (await sharingRepo.findBook(wallet.bookId)) ?? noBook(wallet.bookId),
          role,
          owner: {
            id: wallet.ownerId,
            displayName: owner?.displayName ?? '',
            email: owner?.email ?? '',
          },
          wallets: [],
        }
        groups.set(wallet.bookId, group)
      }
      group.wallets.push(walletView(wallet, balances.get(wallet.id) ?? wallet.initialBalance))
    }
    return [...groups.values()]
  }

  const accept = async (userId: string, inviteId: string) => {
    const found = await inviteToMe(userId, inviteId)
    const wallets = (await sharingRepo.openWallets(found.walletIds)).filter(
      (w) => w.bookId === found.bookId
    )
    if (wallets.length === 0) {
      await sharingRepo.deleteInvite(found.id)
      throw new ConflictError(SHARING_MESSAGE.INVITE_EMPTY).withCode(ShareErrorCode.INVITE_EMPTY)
    }
    await sharingRepo.transaction(async (repo) => {
      const kept = (await repo.membersOf(found.bookId))
        .filter((row) => row.userId === userId)
        .map((row) => row.walletId)
      const ids = unique([...kept, ...wallets.map((w) => w.id)])
      await repo.setMembership(found.bookId, userId, found.role, ids, now())
      await repo.deleteInvite(found.id)
    })
    await poke([found.ownerId, userId])
  }

  const decline = async (userId: string, inviteId: string) => {
    const found = await inviteToMe(userId, inviteId)
    await sharingRepo.deleteInvite(found.id)
    await poke([found.ownerId, userId])
  }

  const leave = async (userId: string, bookId: string) => {
    const share = (await sharingRepo.sharesOf(userId)).find((row) => row.wallet.bookId === bookId)
    await sharingRepo.setMembership(bookId, userId, 'viewer', [], now())
    await poke([share?.wallet.ownerId, userId])
  }

  /** Rule 9: a shared book's rows for the member's in-memory view. */
  const rows = async (
    userId: string,
    bookId: string,
    since: number,
    limit: number
  ): Promise<SharedBookRows> => {
    const shares = (await sharingRepo.sharesOf(userId)).filter(
      (row) => row.wallet.bookId === bookId
    )
    const first = shares.at(0)
    const book = first ? await sharingRepo.findBook(bookId) : null
    if (!first || !book) {
      throw new NotFoundError('Book', { bookId })
    }
    const ids = shares.map((row) => row.wallet.id)
    const other = await sharingRepo.otherMoney(ids)
    const wallets = (await sharingRepo.walletRows(ids)).map((row) => ({
      ...row,
      initialBalance: Number(row['initialBalance']) + (other.get(String(row['id'])) ?? 0),
      excludeFromTotal: false,
      // Credit-card rule 9: the flag is the owner's; a member has nothing to pay.
      isCreditCard: false,
    }))
    const found = await sharingRepo.transactionRows(ids, since, limit + 1)
    const page = found.slice(0, limit)
    const owner = await sharingRepo.findUser(first.wallet.ownerId)
    const people = new Map<string, string>([[first.wallet.ownerId, owner?.displayName ?? '']])
    for (const member of await sharingRepo.membersOf(bookId)) {
      people.set(member.userId, member.displayName)
    }
    return {
      book,
      role: first.role,
      owner: {
        id: first.wallet.ownerId,
        displayName: owner?.displayName ?? '',
        email: owner?.email ?? '',
      },
      people: [...people].map(([id, displayName]) => ({ id, displayName })),
      wallets,
      categories: await sharingRepo.categoryRows(bookId),
      transactions: toColumns(page),
      cursor: Number(page.at(-1)?.['changeSeq'] ?? since),
      hasMore: found.length > limit,
    }
  }

  return {
    ofBook,
    invite,
    resend,
    cancel,
    updateMember,
    removeMember,
    withMe,
    accept,
    decline,
    leave,
    rows,
  }
}

export type SharingService = ReturnType<typeof createSharingService>
