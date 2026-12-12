import { Component, computed, input } from '@angular/core'

/**
 * A tag's colour as a chip's background: a light tint of it over the page, so the name stays
 * readable in both themes. e.g. `tagTint('#2563eb')` → `'color-mix(in oklch, #2563eb 18%, transparent)'`
 */
export const tagTint = (color: string): string => `color-mix(in oklch, ${color} 18%, transparent)`

/**
 * A tag's text colour on its tint: the colour pulled toward the theme's text, so it passes
 * contrast on light and dark. e.g. `tagText('#2563eb')` → `'color-mix(in oklch, #2563eb 55%, var(--foreground))'`
 */
export const tagText = (color: string): string =>
  `color-mix(in oklch, ${color} 55%, var(--foreground))`

/** A small read-only tag (tag → Web screens): a dot of its colour and its name on a tint. */
@Component({
  selector: 'app-tag-chip',
  host: {
    class:
      'inline-flex max-w-32 shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-xs leading-none font-medium',
    '[style.background-color]': 'tint()',
    '[style.color]': 'text()',
  },
  templateUrl: './tag-chip.html',
})
export class TagChip {
  name = input.required<string>()
  /** `#rrggbb`. */
  color = input.required<string>()

  tint = computed(() => tagTint(this.color()))
  text = computed(() => tagText(this.color()))
}
