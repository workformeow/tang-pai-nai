import { DestroyRef, Directive, ElementRef, inject, input, output } from '@angular/core'

/**
 * Press and hold (touch, pen or mouse) for `appLongPressDelay` ms without moving: `longPressed`
 * fires, the phone buzzes once where it can, and the click that ends the press is swallowed, so
 * the element's own tap action (open the edit sheet) doesn't run as well. A move of more than
 * 10px is a scroll and cancels it. A shortcut only (DESIGN.md §8): every long-press action also
 * has a button.
 */
@Directive({
  selector: '[appLongPress]',
  host: {
    class: 'select-none',
    style: '-webkit-touch-callout: none',
    '(pointerdown)': 'start($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'cancel()',
    '(pointercancel)': 'cancel()',
    '(pointerleave)': 'cancel()',
    '(contextmenu)': 'menu($event)',
  },
})
export class LongPress {
  /** Off (`false`) where there is nothing to order, as a list of one. */
  appLongPress = input(true, { transform: (value: boolean | '') => value !== false })
  appLongPressDelay = input(500)
  longPressed = output<void>()

  private timer: ReturnType<typeof setTimeout> | null = null
  private from: { x: number; y: number } | null = null
  private fired = false

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    // Capture runs before the element's own (click) handler.
    const swallow = (event: MouseEvent): void => {
      if (this.fired) {
        this.fired = false
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    element.addEventListener('click', swallow, { capture: true })
    inject(DestroyRef).onDestroy(() => {
      element.removeEventListener('click', swallow, { capture: true })
      this.cancel()
    })
  }

  start(event: PointerEvent): void {
    if (event.button !== 0 || !this.appLongPress()) {
      return
    }
    this.cancel()
    this.fired = false
    this.from = { x: event.clientX, y: event.clientY }
    this.timer = setTimeout(() => {
      this.timer = null
      this.fired = true
      // iOS Safari has no vibrate().
      if ('vibrate' in navigator) {
        navigator.vibrate(10)
      }
      this.longPressed.emit()
    }, this.appLongPressDelay())
  }

  move(event: PointerEvent): void {
    const from = this.from
    if (this.timer && from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > 10) {
      this.cancel()
    }
  }

  cancel(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
    this.from = null
  }

  /** Android opens a context menu on a long touch; the press already did something. */
  menu(event: Event): void {
    if (this.fired || this.timer) {
      event.preventDefault()
    }
  }
}
