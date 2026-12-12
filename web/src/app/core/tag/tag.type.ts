/** A tag as the device stores it (docs/features/tag.md → Data model). */
export interface Tag {
  id: string
  bookId: string
  /** 1–30 characters, unique in the book (case ignored). */
  name: string
  /** `#rrggbb`. */
  color: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  changeSeq: number | null
}

/** A tag of the manage page, with how many live transactions carry it (never money). */
export interface TagItem {
  tag: Tag
  count: number
}

/** What the tag form edits. */
export interface TagValues {
  name: string
  color: string
}

export type TagSheetState =
  | { mode: 'create' }
  | { mode: 'edit'; id: string }
  /** "Fix" of a rejected tag op, with the refused values. */
  | { mode: 'fix'; opId: string; id: string }

export const TAGS_ROUTE = '/account/tags'

export const TAG_LIMITS = {
  NAME_MAX: 30,
  /** Live tags per book (tag rule 2). */
  PER_BOOK: 50,
  /** Tags on one transaction or recurring rule (tag rule 4). */
  PER_ROW: 5,
} as const
