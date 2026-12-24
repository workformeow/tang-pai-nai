import { Component, DOCUMENT, effect, ElementRef, inject, input } from '@angular/core'

/**
 * The thumb of every switch (`app-sheet-switch`, `app-tab-row`, `app-segmented-field`, the
 * Reports view switch, the TH | EN switch): it slides to the chosen side with a small overshoot and a squeeze on the
 * way, like the bottom menu's lens. Goes first in a `relative` track whose sides are equally wide
 * with no gap, each `relative` too, so its text is above the thumb. The track gives it its colour
 * and corners.
 */
@Component({
  selector: 'app-switch-thumb',
  templateUrl: './switch-thumb.html',
  styleUrl: './switch-thumb.css',
  host: {
    'aria-hidden': 'true',
    '[style.--sides]': 'sides()',
    '[style.--place]': 'place()',
    '[style.--inset]': 'inset() + "px"',
    '[hidden]': 'place() < 0',
  },
})
export class SwitchThumb {
  /** How many options the track has. */
  sides = input.required<number>()
  /** The chosen option's index; -1 (none is chosen) hides the thumb. */
  place = input.required<number>()
  /** The track's padding, in px. */
  inset = input(4)

  private element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
  private window = inject(DOCUMENT).defaultView

  constructor() {
    let previous = -1
    effect(() => {
      const place = this.place()
      if (previous >= 0 && place >= 0 && place !== previous) {
        this.squeeze()
      }
      previous = place
    })
  }

  /** The slide itself is a CSS transition; this only squeezes the thumb while it goes. */
  private squeeze(): void {
    // Neither is in the test DOM: no motion then.
    if (
      typeof this.window?.matchMedia !== 'function' ||
      this.window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof this.element.animate !== 'function'
    ) {
      return
    }
    // The same few pixels on any width: a share of a wide thumb would stretch out of its track.
    const wider = 1 + Math.min(0.18, 12 / Math.max(this.element.offsetWidth, 1))
    this.element.animate(
      [
        { scale: '1 1' },
        { scale: `${wider} 0.88`, offset: 0.35 },
        { scale: '0.98 1.03', offset: 0.7 },
        { scale: '1 1' },
      ],
      { duration: 450, easing: 'ease-out' }
    )
  }
}
