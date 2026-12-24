import { Component, computed, input, output } from '@angular/core'
import { SwitchThumb } from '@/shared/components/switch-thumb'

/** One tab of `app-tab-row`: its id and the text shown, counts included ("ยืมมา (2)"). */
export interface TabRowOption<T extends string = string> {
  id: T
  label: string
}

/**
 * Tabs above a list, drawn like the segmented field (DESIGN.md §6 Segmented control): a
 * `bg-muted` track, a `bg-card` thumb sliding to the chosen tab. It switches a view, so it is a
 * `role="tablist"` of buttons, not a form control (that is `app-segmented-field`). Liquid Glass
 * styles it through `tpn-segmented`. The parent builds the labels and acts on `choose`.
 */
@Component({
  selector: 'app-tab-row',
  imports: [SwitchThumb],
  templateUrl: './tab-row.html',
})
export class TabRow<T extends string = string> {
  tabs = input.required<readonly TabRowOption<T>[]>()
  selected = input.required<T>()
  /** The tablist's accessible name ("ประเภทหมวดหมู่"). */
  label = input.required<string>()
  choose = output<T>()

  place = computed(() => this.tabs().findIndex((tab) => tab.id === this.selected()))
}
