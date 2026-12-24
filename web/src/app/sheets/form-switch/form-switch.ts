import { Component, computed, inject, input, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { SheetSwitch } from '@/shared/components/sheet'
import { FormSwap } from '@/sheets/form-swap'

/** The two forms ➕ switches between. */
export type FormKind = 'transaction' | 'transfer'

/**
 * [รับ/จ่าย | โอนเงิน] at the right of the ➕ sheet's header (transfer.md → Web screens, mock-up
 * finance-tab D1). Goes in `[sheetActions]`. Each form has its own: the one that opens over the
 * other starts from the other's side, so the thumb seems to slide across.
 */
@Component({
  selector: 'app-form-switch',
  imports: [TranslocoPipe, SheetSwitch],
  templateUrl: './form-switch.html',
})
export class FormSwitch {
  kind = input.required<FormKind>()
  /** The other form was chosen. */
  switched = output()

  private isSwapping = inject(FormSwap).isSwapping()
  slideFrom = computed<FormKind | null>(() =>
    this.isSwapping ? (this.kind() === 'transfer' ? 'transaction' : 'transfer') : null
  )
}
