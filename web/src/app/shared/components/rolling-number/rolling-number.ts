import { Component, input, linkedSignal } from '@angular/core'
import { rollCells } from './roll-cells'
import type { RollCell } from './roll-cells'

/**
 * A formatted number whose changed digits roll in on a small drum with a bounce, left to right,
 * when the value changes (owner, 2026-12); the first value shows still. Takes the text already
 * formatted (`formatMoney`, …) and the parent's font classes. Under `prefers-reduced-motion` the
 * digits only cross-fade. Screen readers get the whole value once.
 */
@Component({
  selector: 'app-rolling-number',
  templateUrl: './rolling-number.html',
  styleUrl: './rolling-number.css',
})
export class RollingNumber {
  /** The text to show, e.g. `-1,274.52`. */
  value = input.required<string>()

  cells = linkedSignal<string, RollCell[]>({
    source: this.value,
    computation: (text, previous) => rollCells(text, previous?.value ?? null),
  })
}
