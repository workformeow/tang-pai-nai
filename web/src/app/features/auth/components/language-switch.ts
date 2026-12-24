import { Component, computed, inject } from '@angular/core'
import { TranslocoPipe } from '@jsverse/transloco'
import { LANGUAGES, LanguageService } from '@/core/i18n'
import type { Language } from '@/core/i18n'
import { SwitchThumb } from '@/shared/components/switch-thumb'

/**
 * TH | EN, for screens before sign-in (the account page isn't reachable yet). The codes read the
 * same in either language, so someone stuck in the wrong one can still find theirs.
 */
@Component({
  selector: 'app-language-switch',
  imports: [TranslocoPipe, SwitchThumb],
  templateUrl: './language-switch.html',
})
export class LanguageSwitch {
  languageService = inject(LanguageService)
  languages = LANGUAGES
  place = computed(() =>
    this.languages.findIndex((language) => language.id === this.languageService.language().id)
  )

  select(id: Language): void {
    this.languageService.setLanguage(id).catch((error: unknown) => {
      console.error('Language switch failed', error)
    })
  }
}
