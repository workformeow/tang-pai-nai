import { computed, inject, Service } from '@angular/core'
import { ApiClient, isUnreachable, toApiError } from '@/core/api'
import { skipAuthRefresh } from '@/core/auth'
import { NetworkStatusService } from '@/core/network'
import type { DayRange } from '@/core/transaction'
import type {
  BookLink,
  BookLinkView,
  CreatedBookLink,
  NewBookLink,
  OpenedBook,
} from './book-link.type'

/** How long a link may last, in days, from when it is made or renewed. */
export const BOOK_LINK_DAYS = [1, 7, 30] as const

/** A book anyone with the link may look at (docs/features/book-link.md): online only. */
@Service()
export class BookLinkService {
  private api = inject(ApiClient)
  private network = inject(NetworkStatusService)

  canCall = computed(() => this.network.isOnline() && this.network.serverReachable())

  async create(link: NewBookLink): Promise<CreatedBookLink> {
    return this.need((await this.api.post<CreatedBookLink>('/book-links', link)).data)
  }

  /** The links of every book of mine. */
  async list(): Promise<BookLink[]> {
    return (await this.api.get<BookLink[]>('/book-links')).data ?? []
  }

  /** What it shows; the address and its last day stay. */
  async update(id: string, view: BookLinkView): Promise<BookLink> {
    return this.need((await this.api.patch<BookLink>(`/book-links/${id}`, view)).data)
  }

  /** `days` from now. */
  async renew(id: string, days: number): Promise<BookLink> {
    return this.need((await this.api.patch<BookLink>(`/book-links/${id}`, { days })).data)
  }

  async cancel(id: string): Promise<void> {
    await this.api.delete(`/book-links/${id}`)
  }

  /**
   * For anyone with the link, signed in or not: the days of `range`, or everything the link shows
   * when `wholeIfShort` and that is short or has a last day.
   */
  async open(token: string, range: DayRange, wholeIfShort = false): Promise<OpenedBook> {
    const { data } = await this.api.post<OpenedBook>(
      '/book-links/open',
      { token, range, wholeIfShort },
      { context: skipAuthRefresh() }
    )
    return this.need(data)
  }

  /** The text key for a call that failed; `fallback` when nothing better is known. */
  failure(error: unknown, fallback: string): string {
    const apiError = toApiError(error)
    if (isUnreachable(apiError)) {
      return 'bookLinks.needsOnline'
    }
    if (apiError.code === 'BOOK_LINK_LIMIT') {
      return 'reports.link.limit'
    }
    if (apiError.code === 'BOOK_LINK_WALLETS_INVALID') {
      return 'bookLinks.walletsInvalid'
    }
    return fallback
  }

  private need<T>(data: T | undefined): T {
    if (!data) {
      throw new Error('The API answered without the book link')
    }
    return data
  }
}
