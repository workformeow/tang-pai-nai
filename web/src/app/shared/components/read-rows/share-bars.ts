import { Component, input } from '@angular/core'
import { IconBadge } from '@/shared/components/icon-badge'
import type { UserIcon } from '@/shared/components/icon-badge'

/** A category's part of a total, its figures already text. */
export interface ShareBar {
  name: string
  icon: string
  color: string
  money: string
  /** The bar's length, 0–100. */
  size: number
  share: string
}

/** Categories with a bar each on a page opened by link: to read only. */
@Component({
  selector: 'app-share-bars',
  imports: [IconBadge],
  templateUrl: './share-bars.html',
})
export class ShareBars {
  rows = input.required<readonly ShareBar[]>()
  /** The badge of an icon this version doesn't know. */
  fallback = input.required<UserIcon>()
}
