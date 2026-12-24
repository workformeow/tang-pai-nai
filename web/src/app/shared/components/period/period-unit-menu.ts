import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideCalendarRange, lucideCheck } from '@ng-icons/lucide'

/**
 * "ดูตาม": the calendar button pinned at the end of `app-period-strip` (`stripEnd`) and its menu
 * of units (day, week, month, …), the chosen one ticked.
 */
@Component({
  selector: 'app-period-unit-menu',
  imports: [TranslocoPipe, NgIcon],
  providers: [provideIcons({ lucideCalendarRange, lucideCheck })],
  host: {
    class: 'relative block',
    '(document:click)': 'onDocumentClick($event)',
    '(keydown.escape)': 'close(true)',
  },
  templateUrl: './period-unit-menu.html',
})
export class PeriodUnitMenu<T extends string = string> {
  private host = inject<ElementRef<HTMLElement>>(ElementRef)

  units = input.required<readonly T[]>()
  unit = input.required<T>()
  chosen = output<T>()

  private button = viewChild.required<ElementRef<HTMLElement>>('button')
  private menu = viewChild<ElementRef<HTMLElement>>('menu')

  open = signal(false)

  toggle(): void {
    if (this.open()) {
      this.close(false)
      return
    }
    this.open.set(true)
    // Focus the chosen unit, like a native menu.
    setTimeout(() =>
      this.menu()?.nativeElement.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    )
  }

  close(refocus: boolean): void {
    if (!this.open()) {
      return
    }
    this.open.set(false)
    if (refocus) {
      this.button().nativeElement.focus()
    }
  }

  choose(unit: T): void {
    this.close(true)
    this.chosen.emit(unit)
  }

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !event.composedPath().includes(this.host.nativeElement)) {
      this.close(false)
    }
  }

  /** ↑ / ↓ move between the units, Home / End to the ends, Tab leaves (menu pattern). */
  onKey(event: KeyboardEvent): void {
    if (event.key === 'Tab') {
      this.close(false)
      return
    }
    const items = [
      ...(this.menu()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []),
    ]
    const index = items.indexOf(document.activeElement as HTMLElement)
    const moves: Partial<Record<string, number>> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: items.length - 1,
    }
    const next = moves[event.key]
    if (next === undefined) {
      return
    }
    event.preventDefault()
    items[(next + items.length) % items.length]?.focus()
  }
}
