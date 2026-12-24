import { Component, input } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideLink } from '@ng-icons/lucide'

/** A link just made: its address, what it shows and until when. The only time it is shown. */
@Component({
  selector: 'app-link-card',
  imports: [TranslocoPipe, NgIcon],
  providers: [provideIcons({ lucideLink })],
  host: { class: 'block' },
  templateUrl: './link-card.html',
})
export class LinkCard {
  url = input.required<string>()
  name = input.required<string>()
  detail = input.required<string>()
  until = input.required<string>()
}
