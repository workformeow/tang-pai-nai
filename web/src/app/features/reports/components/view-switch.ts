import { Component, input, output } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowDownLeft, lucideArrowUpRight, lucideDiff } from '@ng-icons/lucide'
import type { ReportView } from '@/core/report'

let nextGroup = 0

/**
 * What the breakdown lists, as three oval icons on its card's top right (net view, owner's
 * choice N3 / S2, round 4): รายรับ, รายจ่าย, สุทธิ. Radios, so a screen reader hears one choice
 * of three by name; the chosen one fills with its colour (green, red, the text colour) so the
 * row reads as something to press. Liquid Glass tints the thumb from `--tpn-tint`.
 */
@Component({
  selector: 'app-report-view-switch',
  imports: [TranslocoPipe, NgIcon],
  providers: [provideIcons({ lucideArrowDownLeft, lucideArrowUpRight, lucideDiff })],
  templateUrl: './view-switch.html',
})
export class ReportViewSwitch {
  view = input.required<ReportView>()
  viewChosen = output<ReportView>()

  group = `report-view-${nextGroup++}`
  options = [
    { value: 'income', icon: 'lucideArrowDownLeft', label: 'categories.income', tint: 'income' },
    { value: 'expense', icon: 'lucideArrowUpRight', label: 'categories.expense', tint: 'expense' },
    { value: 'net', icon: 'lucideDiff', label: 'reports.net', tint: 'foreground' },
  ] as const
}
