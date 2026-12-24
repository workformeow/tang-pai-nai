import type { ElementRef } from '@angular/core'
import {
  afterNextRender,
  Component,
  computed,
  DOCUMENT,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core'

/** One side of `app-sheet-switch`. */
export interface SheetSwitchOption<T extends string = string> {
  id: T
  label: string
}

/**
 * [รับ/จ่าย | โอนเงิน], [รูป | ลิงก์]: which of two forms a sheet shows, at the right of its header
 * in the title's place (`titleHidden`), a thumb in the primary colour sliding to the one in
 * view. The sides are equally wide, never less than an oval. Goes in `[sheetActions]`, whose glass
 * capsule is its track. The parent acts on `choose`. The thumb moves like the bottom menu's lens
 * (a small overshoot, a squeeze on the way) but is its own: this one is a form's, in the accent.
 */
@Component({
  selector: 'app-sheet-switch',
  templateUrl: './sheet-switch.html',
  styleUrl: './sheet-switch.css',
})
export class SheetSwitch<T extends string = string> {
  options = input.required<readonly SheetSwitchOption<T>[]>()
  selected = input.required<T>()
  /** The tablist's accessible name. */
  label = input.required<string>()
  /** Where the thumb starts as it first shows, when this switch takes another's place. */
  slideFrom = input<T | null>(null)
  /** The other side was chosen; a tap on the one in view says nothing. */
  choose = output<T>()

  private window = inject(DOCUMENT).defaultView
  private thumb = viewChild.required<ElementRef<HTMLElement>>('thumb')
  private hasShown = signal(false)
  /** The side the thumb is on, or on its way to. */
  lit = computed(() => (this.hasShown() ? null : this.slideFrom()) ?? this.selected())
  place = computed(() => this.options().findIndex((option) => option.id === this.lit()))

  constructor() {
    afterNextRender(() => {
      // Lay it out where it starts, or there is nothing for the transition to start from.
      this.thumb().nativeElement.getBoundingClientRect()
      this.hasShown.set(true)
    })
    let previous = -1
    effect(() => {
      const place = this.place()
      if (previous >= 0 && place !== previous) {
        this.squeeze()
      }
      previous = place
    })
  }

  tap(id: T): void {
    if (id !== this.selected()) {
      this.choose.emit(id)
    }
  }

  /** The slide itself is a CSS transition; this only squeezes the thumb while it goes. */
  private squeeze(): void {
    const thumb = this.thumb().nativeElement
    // Neither is in the test DOM: no motion then.
    if (
      typeof this.window?.matchMedia !== 'function' ||
      this.window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof thumb.animate !== 'function'
    ) {
      return
    }
    thumb.animate(
      [
        { scale: '1 1' },
        { scale: '1.18 0.88', offset: 0.35 },
        { scale: '0.98 1.03', offset: 0.7 },
        { scale: '1 1' },
      ],
      { duration: 450, easing: 'ease-out' }
    )
  }
}
