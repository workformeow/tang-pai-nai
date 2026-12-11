import { Component, input } from '@angular/core'
import { ReactiveFormsModule } from '@angular/forms'
import type { FormControl } from '@angular/forms'
import { TranslocoPipe } from '@jsverse/transloco'
import type { Style, StyleId } from '@/core/theme'

/**
 * Style chooser, Classic or Liquid Glass (owner, 2026-12): native radios drawn as small previews
 * of each style in the current theme and mode, drawn the same whichever style is on.
 */
@Component({
  selector: 'app-style-picker',
  imports: [TranslocoPipe, ReactiveFormsModule],
  templateUrl: './style-picker.html',
  styleUrl: './style-picker.css',
})
export class StylePicker {
  control = input.required<FormControl<StyleId>>()
  styles = input.required<readonly Style[]>()
}
