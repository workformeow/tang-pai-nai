export const TAG_LIMITS = {
  NAME_MAX: 30,
  /** Live tags per book (tag rule 2). */
  PER_BOOK: 50,
  /** Tags on one transaction or recurring rule (tag rule 4). */
  PER_ROW: 5,
} as const

export const TAG_PATTERN = {
  COLOR: /^#[0-9a-f]{6}$/,
} as const

export const TAG_MESSAGE = {
  BOOK_GONE: 'The book does not exist or was deleted',
  BOOK_FIXED: 'A tag cannot move to another book',
  NAME_TAKEN: 'The book already has a tag with this name',
  LIMIT: `A book holds at most ${TAG_LIMITS.PER_BOOK} tags`,
} as const
