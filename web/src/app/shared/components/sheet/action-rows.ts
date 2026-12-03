import { Component, input, output } from '@angular/core'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideChevronRight } from '@ng-icons/lucide'

/** One row of `app-action-rows`: what it does, and why it can't when it is disabled. */
export interface ActionRow<T extends string = string> {
  id: T
  /** An icon name the parent provides (`provideIcons`). */
  icon: string
  label: string
  /** One muted line under the label: what it does, or why it can't run. */
  note: string | null
  disabled: boolean
  /** Red while it can run (delete). */
  destructive: boolean
}

/**
 * A form's "จัดการ…" group (DESIGN.md §6 Action rows): a titled list of rows, each an icon, a
 * label, one muted line and a chevron; a disabled row is faded, without the chevron, its line
 * saying why. Used by the category and wallet forms. The parent builds the rows (hidden ones
 * left out, delete last) and acts on `run`.
 */
@Component({
  selector: 'app-action-rows',
  imports: [NgIcon],
  providers: [provideIcons({ lucideChevronRight })],
  templateUrl: './action-rows.html',
})
export class ActionRows<T extends string = string> {
  heading = input.required<string>()
  /** The heading's id, unique on the page: the section is labelled by it. */
  headingId = input.required<string>()
  actions = input.required<readonly ActionRow<T>[]>()
  run = output<T>()
}
