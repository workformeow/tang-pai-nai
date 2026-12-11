import { Component, computed, input, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import {
  lucideArrowLeftRight,
  lucideCloud,
  lucideCreditCard,
  lucideHandCoins,
  lucidePlane,
  lucideRepeat,
  lucideUsers,
} from '@ng-icons/lucide'
import { CATEGORY_DEFAULT_ICON } from '@/core/category'
import type { EntryRow as Row } from '@/features/transactions/day-groups'
import {
  glyphColor,
  IconBadge,
  userColor,
  WALLET_DEFAULT_ICON,
} from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'
import { TagChip } from '@/shared/components/tag-chip'

/**
 * A stored row in a day card of the Transactions tab (transaction.md → Web screens): a
 * transaction (its category, the repeat / debt / event marks), a side of a transfer, or a debt
 * entry; the wallet's badge on "ทุกกระเป๋า" (and a card mark before the amount for a credit card), who else touched it, and whether it waits for sync.
 */
@Component({
  selector: 'app-entry-row',
  imports: [TranslocoPipe, NgIcon, IconBadge, TagChip],
  providers: [
    provideIcons({
      lucideArrowLeftRight,
      lucideCloud,
      lucideCreditCard,
      lucideHandCoins,
      lucidePlane,
      lucideRepeat,
      lucideUsers,
    }),
  ],
  host: { class: 'block' },
  templateUrl: './entry-row.html',
})
export class EntryRow {
  row = input.required<Row>()
  /** Tapped: the page opens its form (or its debt's page). */
  opened = output()

  categoryIcon = CATEGORY_DEFAULT_ICON as UserIcon
  walletIcon = WALLET_DEFAULT_ICON

  /** A transaction's tags (tag → Web screens): the first two, and how many more; null for none. */
  tagLine = computed(() => {
    const item = this.row().item
    if (item.kind !== 'transaction' || item.tags.length === 0) {
      return null
    }
    return { shown: item.tags.slice(0, 2), more: Math.max(0, item.tags.length - 2) }
  })

  /** A credit card's mark before the amount, in the card's own colour; null for other wallets. */
  card = computed(() => {
    const wallet = this.row().wallet
    if (!wallet?.isCreditCard) {
      return null
    }
    const fill = userColor(wallet.color)
    return { fill, glyph: glyphColor(fill) }
  })
}
