import { Component, computed, input } from '@angular/core'
import { NgIcon } from '@ng-icons/core'

/** One figure under the hairline: what it reads, over what it is. */
export interface HeroFact {
  text: string
  label: string
  /** An icon the page provides (`provideIcons`). */
  icon?: string | null
  tone?: 'income' | 'expense' | 'warn'
}

/**
 * The one card at the top of a page about one thing (DESIGN.md §6 Hero card): lit from its
 * badge's corner by the thing's colour, the projected top (badge, name, figure; it brings its own
 * padding), then the facts, two to a line.
 */
@Component({
  selector: 'app-hero-card',
  imports: [NgIcon],
  host: {
    class:
      'tpn-hero relative isolate block overflow-hidden rounded-2xl border border-border bg-card text-card-foreground',
    '[style.--hero-color]': 'color()',
  },
  templateUrl: './hero-card.html',
  styleUrl: './hero-card.css',
})
export class HeroCard {
  /** A CSS colour: a user colour, or a token (`var(--brand)`). */
  color = input.required<string | null>()
  facts = input<readonly HeroFact[]>([])

  lines = computed(() => {
    const facts = this.facts()
    return facts.filter((_, index) => index % 2 === 0).map((_, i) => facts.slice(i * 2, i * 2 + 2))
  })
}
