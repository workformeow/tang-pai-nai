import { DOCUMENT, inject, Service } from '@angular/core'

/**
 * The transaction and transfer forms look like one sheet (transfer.md): the switch in their header
 * trades one drawer for the other in place. While that happens (`data-sheet-swap` on `<html>`,
 * styles.css) neither drawer slides, and the page behind stays still until the last one closes.
 */
@Service()
export class FormSwap {
  private root = inject(DOCUMENT).documentElement

  /** The other form is about to open over this one. */
  start(): void {
    this.root.dataset['sheetSwap'] = 'now'
  }

  /** Whether one form is taking the other's place right now. */
  isSwapping(): boolean {
    return this.root.dataset['sheetSwap'] === 'now'
  }

  /** The form left behind is gone; the one in view slides out as usual when it closes. */
  settle(): void {
    if (this.root.dataset['sheetSwap'] === 'now') {
      this.root.dataset['sheetSwap'] = 'done'
    }
  }

  /** The form in view closes. */
  end(): void {
    delete this.root.dataset['sheetSwap']
  }
}
