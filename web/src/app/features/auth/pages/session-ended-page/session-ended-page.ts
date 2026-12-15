import { Component, computed, inject } from '@angular/core'
import { ActivatedRoute, RouterLink } from '@angular/router'
import { TranslocoPipe } from '@jsverse/transloco'
import { NgIcon, provideIcons } from '@ng-icons/core'
import { lucideClock, lucideLogOut } from '@ng-icons/lucide'
import { HlmButton } from '@spartan-ng/helm/button'
import { AuthStore, safeReturnUrl, SIGN_IN_URL } from '@/core/auth'

/**
 * Why the session ended, before signing in again (auth spec rule 15). Expired keeps the device's
 * data, so sign-in comes back to where the user was; revoked wiped it, so it starts afresh.
 */
@Component({
  selector: 'app-session-ended-page',
  imports: [TranslocoPipe, NgIcon, RouterLink, HlmButton],
  providers: [provideIcons({ lucideClock, lucideLogOut })],
  templateUrl: './session-ended-page.html',
})
export class SessionEndedPage {
  private authStore = inject(AuthStore)
  private returnUrl = safeReturnUrl(inject(ActivatedRoute).snapshot.queryParamMap.get('returnUrl'))

  readonly SIGN_IN_URL = SIGN_IN_URL

  isRevoked = computed(() => this.authStore.endedBy() === 'revoked')
  signInParams = computed(() =>
    this.isRevoked() || this.returnUrl === '/' ? {} : { returnUrl: this.returnUrl }
  )
}
