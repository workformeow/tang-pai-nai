import { Component, model, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowLeftRight, lucideChevronRight, lucideReceipt } from '@ng-icons/lucide'
import { HlmDrawerImports } from '@spartan-ng/helm/drawer'
import { SheetFrame } from '@/shared/components/sheet'

/** What a new rule repeats: an income / expense, or a transfer between two wallets. */
export type RecurringAddKind = 'transaction' | 'transfer'

/**
 * "เพิ่มรายการซ้ำ": ＋ on the Recurring page asks what the new rule repeats, each choice with a
 * line of examples, then hands the kind back so the page opens that form with "ทำซ้ำ" set.
 */
@Component({
  selector: 'app-recurring-add-sheet',
  imports: [TranslocoPipe, NgIcon, HlmDrawerImports, SheetFrame],
  providers: [provideIcons({ lucideArrowLeftRight, lucideChevronRight, lucideReceipt })],
  templateUrl: './recurring-add-sheet.html',
})
export class RecurringAddSheet {
  open = model(false)
  picked = output<RecurringAddKind>()

  kinds = [
    {
      kind: 'transaction' as const,
      icon: 'lucideReceipt',
      label: 'recurring.addTransaction',
      hint: 'recurring.addTransactionHint',
    },
    {
      kind: 'transfer' as const,
      icon: 'lucideArrowLeftRight',
      label: 'recurring.addTransfer',
      hint: 'recurring.addTransferHint',
    },
  ]

  pick(kind: RecurringAddKind): void {
    this.open.set(false)
    this.picked.emit(kind)
  }
}
