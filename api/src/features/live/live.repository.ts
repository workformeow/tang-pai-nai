import type { Executor } from '@/core/database'
import { listenableBooks } from '@/core/database/live-access'

export const createLiveRepository = (db: Executor) => ({
  /** Rule 3: the books whose `book:` channel the user may hear at this moment. */
  listenableBooks: async (userId: string): Promise<string[]> => listenableBooks(db, userId),
})

export type LiveRepository = ReturnType<typeof createLiveRepository>
