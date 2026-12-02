import { asc, eq } from 'drizzle-orm'
import {
  otpChallenges,
  passwordCredentials,
  rateLimitBuckets,
  sessions,
  userIdentities,
  users,
} from '@/core/database/schema/auth'
import { books } from '@/core/database/schema/book'
import { transactions } from '@/core/database/schema/transaction'
import { createTestDatabase } from '@/core/database/test-database'
import type { TestDatabase } from '@/core/database/test-database'
import { createDrizzleAuthRepository, toChallenge, toUser } from './auth.repository.drizzle'
import type { OtpChallenge, RateLimitHit, Session, User, UserIdentity } from './auth.entity'

// Test data for the auth service and HTTP tests (docs/features/auth.md): the real repository on
// a fresh database, plus `state()` to read back what it stored.

/** Rows to insert before the test runs. */
export interface AuthSeed {
  users?: User[]
  /** userId → Argon2id PHC string. */
  passwords?: Map<string, string>
  identities?: UserIdentity[]
}

/** Everything auth stored, oldest first. */
export interface AuthState {
  users: User[]
  passwords: Map<string, string>
  identities: UserIdentity[]
  challenges: OtpChallenge[]
  sessions: Session[]
  buckets: Map<string, RateLimitHit>
}

const open: TestDatabase[] = []

/** The auth repository on a fresh database; close it with `closeAuthTestDatabases()`. */
export const createAuthTestRepository = async (seed: AuthSeed = {}) => {
  const test = await createTestDatabase('auth')
  open.push(test)
  const { db } = test
  if (seed.users?.length) {
    await db.insert(users).values(seed.users)
  }
  for (const [userId, passwordHash] of seed.passwords ?? []) {
    await db.insert(passwordCredentials).values({ userId, passwordHash, updatedAt: new Date(0) })
  }
  if (seed.identities?.length) {
    await db.insert(userIdentities).values(seed.identities)
  }

  const state = async (): Promise<AuthState> => ({
    users: (await db.select().from(users).orderBy(asc(users.createdAt), asc(users.id))).map(toUser),
    passwords: new Map(
      (await db.select().from(passwordCredentials)).map((row) => [row.userId, row.passwordHash])
    ),
    identities: await db.select().from(userIdentities).orderBy(asc(userIdentities.createdAt)),
    challenges: (
      await db
        .select()
        .from(otpChallenges)
        .orderBy(asc(otpChallenges.createdAt), asc(otpChallenges.id))
    ).map(toChallenge),
    sessions: await db.select().from(sessions).orderBy(asc(sessions.createdAt), asc(sessions.id)),
    buckets: new Map(
      (await db.select().from(rateLimitBuckets)).map(({ key, ...hit }) => [key, hit])
    ),
  })

  /** An admin disabling the user (`users.status`), outside any auth flow. */
  const disableUser = async (userId: string): Promise<void> => {
    await db.update(users).set({ status: 'disabled' }).where(eq(users.id, userId))
  }

  /** Demo rule 4: the synced rows a demo's seed wrote for `userId` (its book, transactions). */
  const demoRows = async (userId: string) => ({
    book: (await db.select().from(books).where(eq(books.userId, userId))).at(0),
    transactions: await db.select().from(transactions).where(eq(transactions.userId, userId)),
  })

  /** How many books exist at all (a deleted demo leaves none). */
  const bookCount = async (): Promise<number> => (await db.select().from(books)).length

  return Object.assign(createDrizzleAuthRepository(db), {
    db,
    state,
    disableUser,
    demoRows,
    bookCount,
  })
}

export type AuthTestRepository = Awaited<ReturnType<typeof createAuthTestRepository>>

/** Closes every database `createAuthTestRepository` opened (call it in `afterEach`). */
export const closeAuthTestDatabases = (): void => {
  for (const test of open.splice(0)) {
    test.close()
  }
}
