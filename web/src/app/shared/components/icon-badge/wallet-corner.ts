import { Component, input } from '@angular/core'
import { IconBadge } from './icon-badge'
import { WALLET_DEFAULT_ICON } from './user-icons'

/**
 * A wallet's 20px badge on the corner of a row's 40px badge (DESIGN.md §6 list rows), placed
 * by the parent's `relative`. A credit card's is a rounded square of the same size, so the
 * shape tells a card from other wallets where the tiny glyph can't (owner, 2026-12).
 */
@Component({
  selector: 'app-wallet-corner',
  imports: [IconBadge],
  host: { class: 'absolute -right-1 -bottom-1 inline-flex' },
  templateUrl: './wallet-corner.html',
})
export class WalletCorner {
  icon = input.required<string>()
  color = input.required<string>()
  creditCard = input(false)
  /** Read by screen readers for a credit card ("บัตรเครดิต"); empty = nothing read. */
  cardLabel = input('')

  fallback = WALLET_DEFAULT_ICON
}
