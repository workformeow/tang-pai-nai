/** POST /report-links: the only answer that ever holds the token. */
export interface CreatedReportLink {
  id: string
  token: string
  createdAt: number
  expiresAt: number
}
