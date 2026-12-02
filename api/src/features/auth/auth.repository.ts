import { and, asc, desc, eq, gt, isNull, lt, ne, or, sql } from 'drizzle-orm'
import type { Database } from '@/core/database'
import {
  otpChallenges,
  passwordCredentials,
  rateLimitBuckets,
  sessions,
  userIdentities,
  users,
} from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { categories } from '@/core/database/schema/category'
import { debtEntries, debts } from '@/core/database/schema/debt'
import { events } from '@/core/database/schema/event'
import { recurringRules } from '@/core/database/schema/recurring'
import { walletInvites } from '@/core/database/schema/sharing'
import { syncState } from '@/core/database/schema/sync'
import { transactions } from '@/core/database/schema/transaction'
import { transfers } from '@/core/database/schema/transfer'
import { walletMembers, wallets } from '@/core/database/schema/wallet'
import { wrapUnexpected } from '@/core/error'
import { demoSeedSize } from './auth.demo-seed'
import type { DemoSeed } from './auth.demo-seed'
import type {
  ChallengeChannel,
  ChallengePurpose,
  CleanupResult,
  IdentityProvider,
  NewOtpChallenge,
  NewSession,
  NewUser,
  NewUserIdentity,
  OtpChallenge,
  RateLimitHit,
  Session,
  User,
  UserIdentity,
} from './auth.entity'

/** Transactions per insert of the demo seed (SQLite caps the values one statement binds). */
const SEED_SLICE = 100

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]
type Executor = Database | Transaction

type UserRow = typeof users.$inferSelect
type ChallengeRow = typeof otpChallenges.$inferSelect

export const toUser = (row: UserRow): User => ({
  id: row.id,
  email: row.email,
  displayName: row.displayName,
  avatarUrl: row.avatarUrl,
  emailVerifiedAt: row.emailVerifiedAt,
  phone: row.phone,
  phoneVerifiedAt: row.phoneVerifiedAt,
  status: row.status,
  timezone: row.timezone,
  isDemo: row.isDemo,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

export const toChallenge = (row: ChallengeRow): OtpChallenge => ({
  id: row.id,
  channel: row.channel,
  purpose: row.purpose,
  destination: row.destination,
  userId: row.userId,
  codeHash: row.codeHash,
  linkTokenHash: row.linkTokenHash,
  attempts: row.attempts,
  expiresAt: row.expiresAt,
  consumedAt: row.consumedAt,
  createdAt: row.createdAt,
})

const toSession = (row: typeof sessions.$inferSelect): Session => ({ ...row })

const toIdentity = (row: typeof userIdentities.$inferSelect): UserIdentity => ({ ...row })

const challengeFor = (
  destination: string,
  purpose: ChallengePurpose,
  channel: ChallengeChannel = 'email'
) =>
  and(
    eq(otpChallenges.channel, channel),
    eq(otpChallenges.purpose, purpose),
    eq(otpChallenges.destination, destination)
  )

/** Every query, on the database or inside a transaction. */
const createAuthQueries = (db: Executor) => {
  const run = async <T>(operation: string, work: () => Promise<T>) =>
    wrapUnexpected(work, { operation: `authRepository.${operation}` })

  return {
    findUserById: async (id: string): Promise<User | null> =>
      run('findUserById', async () => {
        const row = await db.query.users.findFirst({ where: eq(users.id, id) })
        return row ? toUser(row) : null
      }),

    findUserByEmail: async (email: string): Promise<User | null> =>
      run('findUserByEmail', async () => {
        const row = await db.query.users.findFirst({ where: eq(users.email, email) })
        return row ? toUser(row) : null
      }),

    /** The user whose verified number this is (E.164). */
    findUserByPhone: async (phone: string): Promise<User | null> =>
      run('findUserByPhone', async () => {
        const row = await db.query.users.findFirst({ where: eq(users.phone, phone) })
        return row ? toUser(row) : null
      }),

    /** Saves a verified number (`null` removes it) with `phoneVerifiedAt` = `at`. */
    setUserPhone: async (userId: string, phone: string | null, at: Date): Promise<User | null> =>
      run('setUserPhone', async () => {
        const rows = await db
          .update(users)
          .set({ phone, phoneVerifiedAt: phone ? at : null, updatedAt: at })
          .where(eq(users.id, userId))
          .returning()
        const row = rows.at(0)
        return row ? toUser(row) : null
      }),

    /** The name other people see (sharing) and the Settings tab shows. */
    setDisplayName: async (userId: string, displayName: string, at: Date): Promise<User | null> =>
      run('setDisplayName', async () => {
        const rows = await db
          .update(users)
          .set({ displayName, updatedAt: at })
          .where(eq(users.id, userId))
          .returning()
        const row = rows.at(0)
        return row ? toUser(row) : null
      }),

    createUser: async (data: NewUser): Promise<User> =>
      run('createUser', async () => {
        const [row] = await db.insert(users).values(data).returning()
        return toUser(row)
      }),

    markEmailVerified: async (userId: string, at: Date): Promise<User | null> =>
      run('markEmailVerified', async () => {
        const rows = await db
          .update(users)
          .set({ emailVerifiedAt: at })
          .where(eq(users.id, userId))
          .returning()
        const row = rows.at(0)
        return row ? toUser(row) : null
      }),

    /** Sets `avatarUrl` only while the user has none. */
    fillAvatarIfEmpty: async (userId: string, avatarUrl: string): Promise<User | null> =>
      run('fillAvatarIfEmpty', async () => {
        await db
          .update(users)
          .set({ avatarUrl })
          .where(and(eq(users.id, userId), isNull(users.avatarUrl)))
        const row = await db.query.users.findFirst({ where: eq(users.id, userId) })
        return row ? toUser(row) : null
      }),

    findIdentity: async (
      provider: IdentityProvider,
      providerSubject: string
    ): Promise<UserIdentity | null> =>
      run('findIdentity', async () => {
        const row = await db.query.userIdentities.findFirst({
          where: and(
            eq(userIdentities.provider, provider),
            eq(userIdentities.providerSubject, providerSubject)
          ),
        })
        return row ? toIdentity(row) : null
      }),

    /** The user's identity with `provider`, if linked (rule 29: at most one per provider). */
    findUserIdentity: async (
      userId: string,
      provider: IdentityProvider
    ): Promise<UserIdentity | null> =>
      run('findUserIdentity', async () => {
        const row = await db.query.userIdentities.findFirst({
          where: and(eq(userIdentities.userId, userId), eq(userIdentities.provider, provider)),
        })
        return row ? toIdentity(row) : null
      }),

    /** The user's linked identities, oldest first. */
    listIdentities: async (userId: string): Promise<UserIdentity[]> =>
      run('listIdentities', async () => {
        const rows = await db.query.userIdentities.findMany({
          where: eq(userIdentities.userId, userId),
          orderBy: [asc(userIdentities.createdAt), asc(userIdentities.id)],
        })
        return rows.map(toIdentity)
      }),

    createIdentity: async (data: NewUserIdentity): Promise<UserIdentity> =>
      run('createIdentity', async () => {
        const [row] = await db.insert(userIdentities).values(data).returning()
        return toIdentity(row)
      }),

    /** `false` when the user had no identity with that provider. */
    deleteIdentity: async (userId: string, provider: IdentityProvider): Promise<boolean> =>
      run('deleteIdentity', async () => {
        const rows = await db
          .delete(userIdentities)
          .where(and(eq(userIdentities.userId, userId), eq(userIdentities.provider, provider)))
          .returning({ id: userIdentities.id })
        return rows.length > 0
      }),

    touchIdentity: async (id: string, at: Date): Promise<void> =>
      run('touchIdentity', async () => {
        await db.update(userIdentities).set({ lastUsedAt: at }).where(eq(userIdentities.id, id))
      }),

    /** The Argon2id PHC string, or `null` when the user has no password. */
    findPasswordHash: async (userId: string): Promise<string | null> =>
      run('findPasswordHash', async () => {
        const row = await db.query.passwordCredentials.findFirst({
          where: eq(passwordCredentials.userId, userId),
        })
        return row?.passwordHash ?? null
      }),

    /** Creates or replaces the user's password. */
    savePasswordHash: async (userId: string, passwordHash: string, at: Date): Promise<void> =>
      run('savePasswordHash', async () => {
        await db
          .insert(passwordCredentials)
          .values({ userId, passwordHash, updatedAt: at })
          .onConflictDoUpdate({
            target: passwordCredentials.userId,
            set: { passwordHash, updatedAt: at },
          })
      }),

    /** `false` when there was no password. */
    deletePasswordHash: async (userId: string): Promise<boolean> =>
      run('deletePasswordHash', async () => {
        const rows = await db
          .delete(passwordCredentials)
          .where(eq(passwordCredentials.userId, userId))
          .returning({ userId: passwordCredentials.userId })
        return rows.length > 0
      }),

    /** `channel` defaults to `email`. */
    createChallenge: async (data: NewOtpChallenge): Promise<OtpChallenge> =>
      run('createChallenge', async () => {
        const [row] = await db
          .insert(otpChallenges)
          .values({ channel: 'email', ...data })
          .returning()
        return toChallenge(row)
      }),

    /** Ends every open (unconsumed, unexpired) `purpose` challenge for `destination` at `at`. */
    expireOpenChallenges: async (
      destination: string,
      purpose: ChallengePurpose,
      at: Date,
      channel?: ChallengeChannel
    ): Promise<void> =>
      run('expireOpenChallenges', async () => {
        await db
          .update(otpChallenges)
          .set({ expiresAt: at })
          .where(
            and(
              challengeFor(destination, purpose, channel),
              isNull(otpChallenges.consumedAt),
              gt(otpChallenges.expiresAt, at)
            )
          )
      }),

    findLatestChallenge: async (
      destination: string,
      purpose: ChallengePurpose,
      channel?: ChallengeChannel
    ): Promise<OtpChallenge | null> =>
      run('findLatestChallenge', async () => {
        const row = await db.query.otpChallenges.findFirst({
          where: challengeFor(destination, purpose, channel),
          orderBy: [desc(otpChallenges.createdAt), desc(otpChallenges.id)],
        })
        return row ? toChallenge(row) : null
      }),

    /** Ends every open `purpose` challenge of the user (any destination) at `at`. */
    expireOpenUserChallenges: async (
      userId: string,
      purpose: ChallengePurpose,
      at: Date
    ): Promise<void> =>
      run('expireOpenUserChallenges', async () => {
        await db
          .update(otpChallenges)
          .set({ expiresAt: at })
          .where(
            and(
              eq(otpChallenges.userId, userId),
              eq(otpChallenges.purpose, purpose),
              isNull(otpChallenges.consumedAt),
              gt(otpChallenges.expiresAt, at)
            )
          )
      }),

    /** The user's newest `purpose` challenge, whatever its destination. */
    findLatestUserChallenge: async (
      userId: string,
      purpose: ChallengePurpose
    ): Promise<OtpChallenge | null> =>
      run('findLatestUserChallenge', async () => {
        const row = await db.query.otpChallenges.findFirst({
          where: and(eq(otpChallenges.userId, userId), eq(otpChallenges.purpose, purpose)),
          orderBy: [desc(otpChallenges.createdAt), desc(otpChallenges.id)],
        })
        return row ? toChallenge(row) : null
      }),

    findChallengeByLinkTokenHash: async (linkTokenHash: string): Promise<OtpChallenge | null> =>
      run('findChallengeByLinkTokenHash', async () => {
        const row = await db.query.otpChallenges.findFirst({
          where: eq(otpChallenges.linkTokenHash, linkTokenHash),
        })
        return row ? toChallenge(row) : null
      }),

    /** Adds one wrong attempt and returns the new total (`null` if the challenge is gone). */
    recordFailedAttempt: async (id: string): Promise<number | null> =>
      run('recordFailedAttempt', async () => {
        const rows = await db
          .update(otpChallenges)
          .set({ attempts: sql`${otpChallenges.attempts} + 1` })
          .where(eq(otpChallenges.id, id))
          .returning({ attempts: otpChallenges.attempts })
        return rows.at(0)?.attempts ?? null
      }),

    /** Sets `consumedAt` only if it's still unset; `false` means someone else used it first. */
    consumeChallenge: async (id: string, at: Date): Promise<boolean> =>
      run('consumeChallenge', async () => {
        const rows = await db
          .update(otpChallenges)
          .set({ consumedAt: at })
          .where(and(eq(otpChallenges.id, id), isNull(otpChallenges.consumedAt)))
          .returning({ id: otpChallenges.id })
        return rows.length > 0
      }),

    createSession: async (data: NewSession): Promise<Session> =>
      run('createSession', async () => {
        const [row] = await db.insert(sessions).values(data).returning()
        return toSession(row)
      }),

    findSessionByTokenHash: async (tokenHash: string): Promise<Session | null> =>
      run('findSessionByTokenHash', async () => {
        const row = await db.query.sessions.findFirst({ where: eq(sessions.tokenHash, tokenHash) })
        return row ? toSession(row) : null
      }),

    /** Revokes `id` as replaced by `replacedById`, only if it isn't revoked yet. */
    markSessionRotated: async (id: string, replacedById: string, at: Date): Promise<boolean> =>
      run('markSessionRotated', async () => {
        const rows = await db
          .update(sessions)
          .set({ revokedAt: at, replacedById, lastUsedAt: at })
          .where(and(eq(sessions.id, id), isNull(sessions.revokedAt)))
          .returning({ id: sessions.id })
        return rows.length > 0
      }),

    /** Revokes every still-active session of the family; returns how many. */
    revokeFamily: async (familyId: string, at: Date): Promise<number> =>
      run('revokeFamily', async () => {
        const rows = await db
          .update(sessions)
          .set({ revokedAt: at })
          .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)))
          .returning({ id: sessions.id })
        return rows.length
      }),

    /** The family's newest session that isn't revoked (it may have expired). */
    findActiveSession: async (familyId: string): Promise<Session | null> =>
      run('findActiveSession', async () => {
        const row = await db.query.sessions.findFirst({
          where: and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)),
          orderBy: [desc(sessions.createdAt), desc(sessions.id)],
        })
        return row ? toSession(row) : null
      }),

    /** Sets `authTime` on the family's sessions that aren't revoked (step-up, rule 13). */
    setFamilyAuthTime: async (familyId: string, at: Date): Promise<void> =>
      run('setFamilyAuthTime', async () => {
        await db
          .update(sessions)
          .set({ authTime: at })
          .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)))
      }),

    /** The user's sessions that are neither revoked nor past either expiry at `at`. */
    listActiveSessions: async (userId: string, at: Date): Promise<Session[]> =>
      run('listActiveSessions', async () => {
        const rows = await db.query.sessions.findMany({
          where: and(
            eq(sessions.userId, userId),
            isNull(sessions.revokedAt),
            gt(sessions.expiresAt, at),
            gt(sessions.absoluteExpiresAt, at)
          ),
          orderBy: [desc(sessions.lastUsedAt), desc(sessions.id)],
        })
        return rows.map(toSession)
      }),

    /** Revokes every active session of the user outside `keepFamilyId`; returns how many. */
    revokeOtherFamilies: async (userId: string, keepFamilyId: string, at: Date): Promise<number> =>
      run('revokeOtherFamilies', async () => {
        const rows = await db
          .update(sessions)
          .set({ revokedAt: at })
          .where(
            and(
              eq(sessions.userId, userId),
              ne(sessions.familyId, keepFamilyId),
              isNull(sessions.revokedAt)
            )
          )
          .returning({ id: sessions.id })
        return rows.length
      }),

    // One upsert, so concurrent hits can't both read the same count.
    /** Counts one hit on `key` in a fixed window of `windowMs` (a new window starts after it). */
    hitRateLimit: async (key: string, windowMs: number, at: Date): Promise<RateLimitHit> =>
      run('hitRateLimit', async () => {
        const windowEnded = sql`${rateLimitBuckets.windowStart} <= ${at.getTime() - windowMs}`
        const [row] = await db
          .insert(rateLimitBuckets)
          .values({ key, count: 1, windowStart: at })
          .onConflictDoUpdate({
            target: rateLimitBuckets.key,
            set: {
              count: sql`CASE WHEN ${windowEnded} THEN 1 ELSE ${rateLimitBuckets.count} + 1 END`,
              windowStart: sql`CASE WHEN ${windowEnded} THEN ${at.getTime()} ELSE ${rateLimitBuckets.windowStart} END`,
            },
          })
          .returning()
        return { count: row.count, windowStart: row.windowStart }
      }),

    /** The bucket of `key` if its window is still running, without counting a hit. */
    peekRateLimit: async (key: string, windowMs: number, at: Date): Promise<RateLimitHit | null> =>
      run('peekRateLimit', async () => {
        const row = await db.query.rateLimitBuckets.findFirst({
          where: eq(rateLimitBuckets.key, key),
        })
        const running = row && row.windowStart.getTime() > at.getTime() - windowMs
        return running ? { count: row.count, windowStart: row.windowStart } : null
      }),

    // Buckets carry no window length, so one older than the longest window (a day) is stale.
    /**
     * Privacy rule 10: how many people the user's live wallets are shared with (counted once each).
     */
    countSharedPeople: async (userId: string): Promise<number> =>
      run('countSharedPeople', async () => {
        const rows = await db
          .select({ count: sql<number>`count(distinct ${walletMembers.userId})` })
          .from(walletMembers)
          .innerJoin(wallets, eq(wallets.id, walletMembers.walletId))
          .where(
            and(
              eq(wallets.userId, userId),
              isNull(wallets.deletedAt),
              ne(walletMembers.userId, userId)
            )
          )
        return Number(rows.at(0)?.count ?? 0)
      }),

    /**
     * Privacy rule 8: deletes the user (every table that references it cascades) and the rows that
     * hold the address without a user id: email challenges and invites addressed to it. `false`
     * when the user was already gone.
     */
    deleteUser: async (userId: string, email: string): Promise<boolean> =>
      run('deleteUser', async () => {
        await db
          .delete(otpChallenges)
          .where(and(eq(otpChallenges.channel, 'email'), eq(otpChallenges.destination, email)))
        await db.delete(walletInvites).where(eq(walletInvites.email, email))
        const deleted = await db
          .delete(users)
          .where(eq(users.id, userId))
          .returning({ id: users.id })
        return deleted.length > 0
      }),

    /**
     * Demo rule 4: writes the demo's seed as the user's own synced rows, each with a `changeSeq` of
     * its own, so the first pull brings them like any device's.
     */
    seedDemo: async (userId: string, seed: DemoSeed, at: Date): Promise<void> =>
      run('seedDemo', async () => {
        const count = demoSeedSize(seed)
        // A block of `changeSeq`s, as a push takes them (one counter for the whole database).
        const [state] = await db
          .update(syncState)
          .set({ lastSeq: sql`${syncState.lastSeq} + ${count}` })
          .where(eq(syncState.id, 1))
          .returning({ lastSeq: syncState.lastSeq })
        let seq = state.lastSeq - count
        const time = at.getTime()
        const sync = (createdAt = time) => ({
          userId,
          createdAt,
          updatedAt: createdAt,
          deletedAt: null,
          changeSeq: ++seq,
          updatedBy: userId,
        })
        // Parents before the rows that point at them (the FKs).
        await db.insert(books).values({ ...seed.book, ...sync() })
        await db.insert(wallets).values(seed.wallets.map((row) => ({ ...row, ...sync() })))
        // Top-level categories first: children point at them.
        const ordered = [
          ...seed.categories.filter((row) => row.parentId === null),
          ...seed.categories.filter((row) => row.parentId !== null),
        ]
        await db
          .insert(categories)
          .values(ordered.map((row) => ({ ...row, mergedIntoId: null, ...sync() })))
        await db
          .insert(events)
          .values(seed.events.map((row) => ({ ...row, isClosed: true, ...sync() })))
        await db.insert(recurringRules).values(
          seed.recurringRules.map((row) => ({
            ...row,
            kind: 'transaction',
            toWalletId: null,
            debtId: null,
            excludeFromReport: false,
            frequency: 'month',
            interval: 1,
            endOn: null,
            endCount: null,
            isPaused: false,
            ...sync(),
          }))
        )
        await db.insert(debts).values(
          seed.debts.map((row) => ({
            ...row,
            direction: 'lent',
            countAs: 'spent',
            categoryId: null,
            ...sync(),
          }))
        )
        await db.insert(debtEntries).values(
          seed.debtEntries.map(({ createdAt, ...row }) => ({
            ...row,
            recurringId: null,
            ...sync(createdAt),
          }))
        )
        await db.insert(transfers).values(
          seed.transfers.map(({ createdAt, ...row }) => ({
            ...row,
            recurringId: null,
            ...sync(createdAt),
          }))
        )
        // In slices: one statement's bound values are capped.
        for (let start = 0; start < seed.transactions.length; start += SEED_SLICE) {
          const slice = seed.transactions.slice(start, start + SEED_SLICE)
          await db.insert(transactions).values(
            slice.map(({ createdAt, ...row }) => ({
              ...row,
              debtId: null,
              addedBy: null,
              ...sync(createdAt),
            }))
          )
        }
      }),

    /** Demo rule 13: deletes demo users created before `createdBefore`; returns how many. */
    deleteExpiredDemos: async (createdBefore: Date): Promise<number> =>
      run('deleteExpiredDemos', async () => {
        // Every table that references `users` cascades (privacy rule 8); a demo holds no address
        // anyone could have invited or mailed, so nothing is left by email.
        const deleted = await db
          .delete(users)
          .where(and(eq(users.isDemo, true), lt(users.createdAt, createdBefore)))
          .returning({ id: users.id })
        return deleted.length
      }),

    /** Deletes challenges, sessions, buckets and wallet invites that ended before `before`. */
    deleteExpired: async (before: Date): Promise<Omit<CleanupResult, 'demoUsers'>> =>
      run('deleteExpired', async () => {
        const challenges = await db
          .delete(otpChallenges)
          .where(lt(otpChallenges.expiresAt, before))
          .returning({ id: otpChallenges.id })
        const ended = await db
          .delete(sessions)
          .where(
            or(
              lt(sessions.revokedAt, before),
              lt(sessions.expiresAt, before),
              lt(sessions.absoluteExpiresAt, before)
            )
          )
          .returning({ id: sessions.id })
        const buckets = await db
          .delete(rateLimitBuckets)
          .where(lt(rateLimitBuckets.windowStart, before))
          .returning({ key: rateLimitBuckets.key })
        // Sharing only drops expired invites when the book invites again, so stale ones stay here.
        const invites = await db
          .delete(walletInvites)
          .where(lt(walletInvites.expiresAt, before.getTime()))
          .returning({ id: walletInvites.id })
        return {
          challenges: challenges.length,
          sessions: ended.length,
          rateLimitBuckets: buckets.length,
          invites: invites.length,
        }
      }),
  }
}

/** The queries of one transaction. */
export type AuthQueries = ReturnType<typeof createAuthQueries>

export const createAuthRepository = (db: Database) => ({
  ...createAuthQueries(db),

  /** Runs `work` atomically, on queries bound to the transaction. */
  transaction: async <T>(work: (repo: AuthQueries) => Promise<T>): Promise<T> =>
    wrapUnexpected(async () => db.transaction(async (tx) => work(createAuthQueries(tx))), {
      operation: 'authRepository.transaction',
    }),
})

export type AuthRepository = ReturnType<typeof createAuthRepository>
