import { Component, input, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'

/** The two forms ➕ switches between. */
export type FormKind = 'transaction' | 'transfer'

/**
 * [รับ/จ่าย | โอนเงิน] at the right of the ➕ sheet's header (transfer.md → Web screens, mock-up
 * finance-tab D1): the form in view in the primary colour. Goes in `[sheetActions]`, whose glass
 * capsule is its track.
 */
@Component({
  selector: 'app-form-switch',
  imports: [TranslocoPipe],
  templateUrl: './form-switch.html',
})
export class FormSwitch {
  kind = input.required<FormKind>()
  /** The other form was chosen. */
  switched = output()

  options = [
    { kind: 'transaction' as const, label: 'transactions.formTransaction' },
    { kind: 'transfer' as const, label: 'transactions.formTransfer' },
  ]

  choose(kind: FormKind): void {
    if (kind !== this.kind()) {
      this.switched.emit()
    }
  }
}
