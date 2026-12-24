import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core'
import { SwitchThumb } from '@/shared/components/switch-thumb'

/** One side of `app-sheet-switch`. */
export interface SheetSwitchOption<T extends string = string> {
  id: T
  label: string
}

/**
 * [รับ/จ่าย | โอนเงิน], [รูป | ลิงก์]: which of two forms a sheet shows, at the right of its header
 * in the title's place (`titleHidden`), a thumb in the primary colour sliding to the one in
 * view. The sides are equally wide, never less than an oval. Goes in `[sheetActions]`, whose glass
 * capsule is its track. The parent acts on `choose`.
 */
@Component({
  selector: 'app-sheet-switch',
  imports: [SwitchThumb],
  templateUrl: './sheet-switch.html',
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

  private thumb = viewChild.required<SwitchThumb, ElementRef<HTMLElement>>(SwitchThumb, {
    read: ElementRef,
  })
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
  }

  tap(id: T): void {
    if (id !== this.selected()) {
      this.choose.emit(id)
    }
  }
}
