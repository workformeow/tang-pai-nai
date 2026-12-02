import type { Executor } from '@/core/database'
import { listenableBooks } from '@/core/database/live-access'
import { wrapUnexpected } from '@/core/error'

export const createLiveRepository = (db: Executor) => ({
  /** Rule 3: the books whose `book:` channel the user may hear at this moment. */
  listenableBooks: async (userId: string): Promise<string[]> =>
    wrapUnexpected(async () => listenableBooks(db, userId), {
      operation: 'liveRepository.listenableBooks',
    }),
})

export type LiveRepository = ReturnType<typeof createLiveRepository>
