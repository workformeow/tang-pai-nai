import { booleanAttribute, Component, computed, input } from '@angular/core'
import { toObservable, toSignal } from '@angular/core/rxjs-interop'
import { ReactiveFormsModule } from '@angular/forms'
import type { FormControl } from '@angular/forms'
import { startWith, switchMap } from 'rxjs'
import { SwitchThumb } from '@/shared/components/switch-thumb'
import type { SelectOption } from '@/shared/types'

let nextId = 0

/**
 * Picks one of two or three short options as a segmented control (radios under the hood, a
 * thumb sliding to the chosen one), e.g. รายจ่าย / รายรับ. The label is for screen readers unless `showLabel` (a settings row, Account ›
 * การแสดงผล); a disabled control reads as locked.
 */
@Component({
  selector: 'app-segmented-field',
  imports: [ReactiveFormsModule, SwitchThumb],
  // A block, so a margin given by the page applies.
  host: { class: 'block' },
  templateUrl: './segmented-field.html',
})
export class SegmentedField {
  control = input.required<FormControl<string>>()
  label = input.required<string>()
  options = input.required<readonly SelectOption[]>()
  showLabel = input(false, { transform: booleanAttribute })

  private value = toSignal(
    toObservable(this.control).pipe(
      switchMap((control) => control.valueChanges.pipe(startWith(control.value)))
    )
  )
  place = computed(() => this.options().findIndex((option) => option.value === this.value()))

  group = `segmented-field-${nextId++}`
}
