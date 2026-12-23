import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideArrowUpDown, lucideCheck, lucidePlus } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'

/**
 * A list's heading row with the list's own actions (DESIGN.md §6 List toolbar; mock-up
 * docs/features/mockups/list-add.html): the heading left, ⇅ (order mode, ✓ while on) and ＋ (add)
 * right, the main action last. It sticks under the app header while its list scrolls, so ＋ is
 * never a long scroll away. In order mode ＋ folds away and ⇅ slides into its place.
 *
 * The page keeps the state: `[(ordering)]`, and `addLabel` null hides ＋ (at the limit, a shared
 * book). The heading is an `h2` with `headingId`, for the list's `aria-labelledby`.
 */
@Component({
  selector: 'app-list-toolbar',
  imports: [TranslocoPipe, NgIcon, HlmButton],
  providers: [provideIcons({ lucideArrowUpDown, lucideCheck, lucidePlus })],
  host: {
    class:
      'tpn-list-toolbar sticky top-(--tpn-header-h) z-[5] -mx-4 flex min-h-13 items-center gap-3 border-b border-transparent bg-background px-4 transition-colors duration-200',
    '[class.tpn-stuck]': 'stuck()',
    '[class.border-border]': 'stuck()',
  },
  templateUrl: './list-toolbar.html',
  styleUrl: './list-toolbar.css',
})
export class ListToolbar {
  heading = input.required<string>()
  headingId = input.required<string>()
  /** ＋'s accessible name ("เพิ่มหมวดหมู่"); null hides ＋. */
  addLabel = input<string | null>(null)
  /** Shows ⇅ (two items or more). */
  canOrder = input(false)
  ordering = model(false)
  /** Offline or the server down: both buttons stay, disabled. */
  disabled = input(false)
  add = output()

  /** Stuck under the header: Classic draws a line under it, Liquid Glass a fade. */
  stuck = signal(false)

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement
    const destroyRef = inject(DestroyRef)
    afterNextRender(() => {
      // A plain listener: a signal that doesn't change schedules nothing (zoneless).
      const measure = () => {
        const top = Number.parseFloat(getComputedStyle(host).top) || 0
        this.stuck.set(window.scrollY > 0 && host.getBoundingClientRect().top <= top + 0.5)
      }
      window.addEventListener('scroll', measure, { passive: true })
      window.addEventListener('resize', measure, { passive: true })
      destroyRef.onDestroy(() => {
        window.removeEventListener('scroll', measure)
        window.removeEventListener('resize', measure)
      })
      measure()
    })
  }
}
