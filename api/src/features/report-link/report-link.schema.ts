import { z } from 'zod'
import { ERRORS } from '@/shared/consts'
import { REPORT_LINK_LIMITS as L } from './report-link.const'

const invalid = (name: string) => ({ error: ERRORS.invalidField(name) })

// Strict objects: whatever a device sends beside these fields is refused, not stored, because
// anyone with the link reads all of it.
const badge = {
  name: z.string(invalid('name')).min(1).max(L.NAME_MAX),
  icon: z
    .string(invalid('icon'))
    .max(L.ICON_MAX)
    .regex(/^(lucide|tpn)[A-Z][A-Za-z0-9]*$/, invalid('icon')),
  color: z.string(invalid('color')).regex(/^#[0-9a-f]{6}$/i, invalid('color')),
}
const amount = z.number(invalid('amount')).int().nonnegative().max(L.AMOUNT_MAX)
const day = z.iso.date(invalid('day'))

const report = z.strictObject({
  ...badge,
  type: z.enum(['income', 'expense'], invalid('type')),
  directOnly: z.boolean(invalid('directOnly')),
  period: z.strictObject({
    unit: z.enum(
      ['day', 'week', 'month', 'quarter', 'year', 'all', 'custom', 'future'],
      invalid('period')
    ),
    from: day,
    to: day,
  }),
  currencyCode: z.string(invalid('currency')).regex(/^[A-Z]{3}$/, invalid('currency')),
  minorUnit: z.number(invalid('minorUnit')).int().min(0).max(4),
  total: amount,
  shares: z
    .array(z.strictObject({ ...badge, amount }))
    .max(L.SHARES_MAX)
    .nullable(),
  transactions: z
    .strictObject({
      count: z.number(invalid('count')).int().nonnegative(),
      rows: z
        .array(
          z.strictObject({
            ...badge,
            occurredOn: day,
            amount,
            note: z.string(invalid('note')).max(L.NOTE_MAX),
          })
        )
        .max(L.ROWS_MAX),
    })
    .nullable(),
})

const createBody = z.object({ days: z.literal([...L.DAYS], invalid('days')), report })
const openBody = z.object({ token: z.string(invalid('token')).min(1).max(100) })
const linkParams = z.object({ id: z.uuid(invalid('link id')) })

export const reportLinkSchema = {
  create: { body: createBody },
  open: { body: openBody },
  byId: { params: linkParams },
} as const

export type CreateBody = z.infer<typeof createBody>
export type OpenBody = z.infer<typeof openBody>
export type LinkParams = z.infer<typeof linkParams>
