/** POST /book-links: the only answer that ever holds the token. */
export interface CreatedBookLink {
  id: string
  token: string
  createdAt: number
  expiresAt: number
}
