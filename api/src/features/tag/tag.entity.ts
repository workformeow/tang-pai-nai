// docs/features/tag.md → Data model. A type alias (not an interface), so it fits the sync
// layer's `Record<string, unknown>` rows.
export type Tag = {
  id: string
  bookId: string
  name: string
  /** `#rrggbb`. */
  color: string
  createdAt: number
  updatedAt: number
  deletedAt: number | null
  changeSeq: number
  updatedBy: string
}
