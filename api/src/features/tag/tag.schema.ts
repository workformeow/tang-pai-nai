import { z } from 'zod'
import type { SyncValidation } from '@/core/sync'
import { ERRORS } from '@/shared/consts'
import { TAG_LIMITS, TAG_PATTERN } from './tag.const'

const epochMs = z.number().int().nonnegative()

// A pushed tag (tag rules 1–2). Server columns (`changeSeq`, `updatedBy`, `userId`) are ignored
// if sent.
const row = z.object({
  id: z.uuid({ error: ERRORS.invalidField('id') }),
  bookId: z.uuid({ error: ERRORS.invalidField('bookId') }),
  name: z
    .string({ error: ERRORS.requiredField('Name') })
    .trim()
    .min(1, ERRORS.requiredField('Name'))
    .max(TAG_LIMITS.NAME_MAX, ERRORS.maxLength('Name', TAG_LIMITS.NAME_MAX)),
  color: z
    .string({ error: ERRORS.invalidField('color') })
    .regex(TAG_PATTERN.COLOR, ERRORS.invalidField('color')),
  createdAt: epochMs,
  updatedAt: epochMs,
  deletedAt: epochMs.nullable().default(null),
})

export const validateTag = (input: unknown): SyncValidation => {
  const result = row.safeParse(input)
  if (!result.success) {
    return { ok: false, message: result.error.issues.map((issue) => issue.message).join(', ') }
  }
  return { ok: true, row: result.data }
}
