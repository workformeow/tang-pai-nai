import { z } from 'zod'
import { ERRORS } from '@/shared/consts'
import { BOOK_LINK_LIMITS as L } from './book-link.const'

const invalid = (name: string) => ({ error: ERRORS.invalidField(name) })

const days = z.literal([...L.DAYS], invalid('days'))
const view = {
  walletIds: z
    .array(z.uuid(invalid('wallet id')), invalid('walletIds'))
    .min(1)
    .max(L.WALLETS_MAX),
  showTransactions: z.boolean(invalid('showTransactions')),
  showNotes: z.boolean(invalid('showNotes')),
  showFrom: z.iso.date(invalid('showFrom')).nullable(),
  showTo: z.iso.date(invalid('showTo')).nullable(),
}
const inOrder = (from: string | null, to: string | null) =>
  from === null || to === null || from <= to

const createBody = z
  .object({ bookId: z.uuid(invalid('book id')), days, ...view })
  .refine(({ showFrom, showTo }) => inOrder(showFrom, showTo), invalid('showTo'))
// Renewing sends `days` alone; saving the sheet sends the view alone.
const updateBody = z.union([
  z.strictObject({ days }),
  z
    .strictObject(view)
    .refine(({ showFrom, showTo }) => inOrder(showFrom, showTo), invalid('showTo')),
])
const openBody = z.object({
  token: z.string(invalid('token')).min(1).max(100),
  /** The days to read; null = open at that end. */
  range: z
    .object({
      from: z.iso.date(invalid('from')).nullable(),
      to: z.iso.date(invalid('to')).nullable(),
    })
    .refine(({ from, to }) => inOrder(from, to), invalid('range')),
  /** The first look: a short book, or one shown up to a day, is answered whole. */
  wholeIfShort: z.boolean(invalid('wholeIfShort')).default(false),
})
const linkParams = z.object({ id: z.uuid(invalid('link id')) })

export const bookLinkSchema = {
  create: { body: createBody },
  update: { params: linkParams, body: updateBody },
  open: { body: openBody },
  byId: { params: linkParams },
} as const

export type CreateBody = z.infer<typeof createBody>
export type UpdateBody = z.infer<typeof updateBody>
export type OpenBody = z.infer<typeof openBody>
export type LinkParams = z.infer<typeof linkParams>
