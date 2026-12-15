import { computed, Service, signal } from '@angular/core'
import type { AuthSession, AuthStatus, AuthUser, SessionEnd } from './auth.type'

/**
 * Who is signed in. The access token lives **in memory only** (never in storage). A start with a
 * user remembered on this device resumes at once, without a token, while the silent refresh runs
 * in the background (auth spec → Interactions); a start without one waits for that refresh.
 */
@Service()
export class AuthStore {
  accessToken = signal<string | null>(null)
  user = signal<AuthUser | null>(null)
  status = signal<AuthStatus>('unknown')
  isSignedIn = computed(() => this.status() === 'signedIn')
  /** Why the last session ended, when the API said (offline-sync rule 7 wipes on `revoked`). */
  endedBy = signal<SessionEnd | null>(null)

  setSession(session: AuthSession): void {
    this.accessToken.set(session.accessToken)
    this.user.set(session.user)
    this.status.set('signedIn')
    this.endedBy.set(null)
  }

  /** The optimistic start: the last user, signed in until the server says otherwise. */
  resume(user: AuthUser): void {
    this.user.set(user)
    this.status.set('signedIn')
    this.endedBy.set(null)
  }

  clear(endedBy: SessionEnd | null = null): void {
    this.accessToken.set(null)
    this.user.set(null)
    this.status.set('signedOut')
    this.endedBy.set(endedBy)
  }
}
