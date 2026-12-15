import { DOCUMENT, effect, inject, Service } from '@angular/core'
import { ApiClient, isUnreachable, toApiError } from '@/core/api'
import { BootSplash } from '@/core/boot'
import { skipAuthRefresh } from './auth.context'
import { AuthStore } from './auth.store'
import type {
  AuthDeviceSession,
  AuthProviders,
  DeletionSummary,
  AuthSession,
  AuthStatus,
  AuthUser,
  SessionEnd,
} from './auth.type'

/** Shared by every tab, so two tabs never rotate the same refresh token at once. */
const REFRESH_LOCK = 'tpn-auth-refresh'

const NO_PROVIDERS: AuthProviders = {
  google: false,
  phone: false,
  botCheckSiteKey: null,
  testVersion: false,
  demo: false,
}

/** Rule 32: the bot check's token travels in the body, and only when there is one. */
const withBotToken = <T extends object>(body: T, botToken: string | undefined) =>
  botToken ? { ...body, botToken } : body

/**
 * A sign-out the API hasn't heard of yet (made offline, offline-sync rules 3 and 7). Until it's
 * sent, start-up never refreshes the session it was meant to end.
 */
const PENDING_SIGN_OUT = 'tpn-sign-out-pending'

/**
 * This device holds a demo (docs/features/demo.md rule 14): kept outside the session, because once
 * the demo is deleted the server can only say "expired", and a demo's data must go then.
 */
const DEMO_DEVICE = 'tpn-demo'
/** A demo ran out while away: the sign-in page says so once. */
const DEMO_EXPIRED = 'tpn-demo-expired'
/**
 * The last signed-in user (never a token): the next start opens with them at once and checks the
 * session in the background (the optimistic start). Gone once the session ends.
 */
const LAST_USER = 'tpn-auth-user'

/** The remembered user, or `null` when there is none or it doesn't look like one. */
const parseLastUser = (text: string | null): AuthUser | null => {
  if (!text) {
    return null
  }
  try {
    const user: unknown = JSON.parse(text)
    return typeof user === 'object' && user !== null && 'id' in user && typeof user.id === 'string'
      ? (user as AuthUser)
      : null
  } catch {
    return null
  }
}

/** Which refusals of `/auth/refresh` end a session for good (offline-sync rule 7). */
const sessionEnd = (code: string | undefined): SessionEnd | null => {
  if (code === 'SESSION_REVOKED' || code === 'USER_DISABLED') {
    return 'revoked'
  }
  return code === 'SESSION_EXPIRED' ? 'expired' : null
}

/**
 * Where "Continue with Google" sends the browser (the API, through the `/api` rewrite). `lang`
 * is the language of the mail an automatic link sends (rule 31).
 */
export const googleStartUrl = (returnUrl: string, lang = 'th'): string => {
  const params = new URLSearchParams()
  if (returnUrl !== '/') {
    params.set('returnUrl', returnUrl)
  }
  if (lang !== 'th') {
    params.set('lang', lang)
  }
  const query = params.toString()
  return query ? `/api/auth/google/start?${query}` : '/api/auth/google/start'
}

/** The body of a credential change under recent auth (rules 13, 29–31). */
const recentAuthBody = (lang: string, currentPassword?: string) =>
  currentPassword === undefined ? { lang } : { lang, currentPassword }

/** The auth endpoints (docs/features/auth.md, parts 4.1–4.4b) and the session they produce. */
@Service()
export class AuthService {
  private api = inject(ApiClient)
  private authStore = inject(AuthStore)
  private bootSplash = inject(BootSplash)
  private window = inject(DOCUMENT).defaultView
  private locks = this.window?.navigator.locks
  private storage = this.readStorage()

  private refreshing: Promise<void> | null = null
  private restoring: Promise<AuthStatus> | null = null
  private providersRequest: Promise<AuthProviders> | null = null

  constructor() {
    // Whoever signs in, the device remembers whether it is a demo (rule 14).
    effect(() => {
      const user = this.authStore.user()
      if (user?.isDemo) {
        this.storage?.setItem(DEMO_DEVICE, '1')
      } else if (user) {
        this.storage?.removeItem(DEMO_DEVICE)
      }
    })
    // The optimistic start's user: kept while signed in, forgotten when the session ends.
    effect(() => {
      const user = this.authStore.user()
      const status = this.authStore.status()
      if (user && status === 'signedIn') {
        this.storage?.setItem(LAST_USER, JSON.stringify(user))
      } else if (status === 'signedOut') {
        this.storage?.removeItem(LAST_USER)
      }
    })
  }

  /**
   * Demo rule 4: a demo account of its own, seeded on the server, signed in like any sign-in.
   * `lang` is the language of its book and categories.
   */
  async startDemo(lang: string, botToken?: string): Promise<void> {
    const response = await this.api.post<AuthSession>(
      '/auth/demo',
      withBotToken({ lang }, botToken),
      { context: skipAuthRefresh() }
    )
    if (response.data) {
      this.storage?.removeItem(DEMO_EXPIRED)
      this.authStore.setSession(response.data)
    }
  }

  /** Demo rule 12: จบ Demo deletes the account at once; the caller wipes this device. */
  async endDemo(): Promise<void> {
    await this.api.delete('/auth/demo')
    this.storage?.removeItem(DEMO_DEVICE)
    this.authStore.clear()
  }

  /** Demo rule 14: whether the demo this device held ran out (answered once, then forgotten). */
  takeDemoExpired(): boolean {
    const expired = this.isDemoExpired()
    this.storage?.removeItem(DEMO_EXPIRED)
    return expired
  }

  /** Whether a demo that ran out is waiting to be told on the sign-in page (not forgotten yet). */
  isDemoExpired(): boolean {
    return this.storage?.getItem(DEMO_EXPIRED) === '1'
  }

  /**
   * Which extra ways to sign in are on (`GET /auth/providers`), asked once per app start. When
   * the API can't be reached everything extra counts as off, and the next call asks again.
   */
  async providers(): Promise<AuthProviders> {
    this.providersRequest ??= this.api
      .get<AuthProviders>('/auth/providers', { context: skipAuthRefresh() })
      .then((response) => response.data ?? NO_PROVIDERS)
      .catch(() => {
        this.providersRequest = null
        return NO_PROVIDERS
      })
    return this.providersRequest
  }

  /**
   * Rule 14: leaves the app for Google. It's a full-page navigation, not an API call: the API
   * answers with redirects and comes back to `/auth/callback`.
   */
  startGoogle(returnUrl: string, lang?: string): void {
    this.window?.location.assign(googleStartUrl(returnUrl, lang))
  }

  async startEmail(email: string, lang: string, botToken?: string): Promise<void> {
    await this.api.post('/auth/email/start', withBotToken({ email, lang }, botToken), {
      context: skipAuthRefresh(),
    })
  }

  async verifyCode(email: string, code: string): Promise<void> {
    await this.verify({ email, code })
  }

  async verifyLink(token: string): Promise<void> {
    await this.verify({ token })
  }

  /** Rule 22: an SMS code to a verified number (`phone` in E.164); the API answers the same either way. */
  async startPhone(phone: string, botToken?: string): Promise<void> {
    await this.api.post('/auth/phone/start', withBotToken({ phone }, botToken), {
      context: skipAuthRefresh(),
    })
  }

  /** Rule 24: number + SMS code → a session. */
  async verifyPhone(phone: string, code: string): Promise<void> {
    const response = await this.api.post<AuthSession>(
      '/auth/phone/verify',
      { phone, code },
      { context: skipAuthRefresh() }
    )
    if (response.data) {
      this.authStore.setSession(response.data)
    }
  }

  /** Rule 25: send a `verify_phone` code to a new number (recent auth). */
  async changePhone(phone: string, currentPassword?: string): Promise<void> {
    const body = currentPassword === undefined ? { phone } : { phone, currentPassword }
    await this.api.post('/auth/phone', body)
  }

  /** Rule 25: the SMS code saves the number. */
  async confirmPhone(code: string, lang: string): Promise<void> {
    const response = await this.api.post<AuthUser>('/auth/phone/confirm', { code, lang })
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  /** Rule 25: remove the number (recent auth). */
  async removePhone(lang: string, currentPassword?: string): Promise<void> {
    const response = await this.api.delete<AuthUser>(
      '/auth/phone',
      recentAuthBody(lang, currentPassword)
    )
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  /** Rule 12: email + password → a session, like a verified code. */
  async signInWithPassword(email: string, password: string, botToken?: string): Promise<void> {
    const response = await this.api.post<AuthSession>(
      '/auth/password/sign-in',
      withBotToken({ email, password }, botToken),
      { context: skipAuthRefresh() }
    )
    if (response.data) {
      this.authStore.setSession(response.data)
    }
  }

  /**
   * Rule 13: set or change the password. Needs recent auth: a fresh sign-in, `currentPassword`,
   * or a step-up code first (`403 REAUTH_REQUIRED` otherwise). The API signs out other devices.
   */
  async setPassword(newPassword: string, lang: string, currentPassword?: string): Promise<void> {
    const body = { newPassword, ...recentAuthBody(lang, currentPassword) }
    const response = await this.api.put<AuthUser>('/auth/password', body)
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  /** Rule 13: remove the password, under the same recent-auth rule. */
  async removePassword(lang: string, currentPassword?: string): Promise<void> {
    const body = recentAuthBody(lang, currentPassword)
    const response = await this.api.delete<AuthUser>('/auth/password', body)
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  /** Privacy rule 10: what deleting the account takes with it. */
  async deletionSummary(): Promise<DeletionSummary> {
    const response = await this.api.get<DeletionSummary>('/auth/account/deletion')
    return response.data ?? { sharedWith: 0 }
  }

  /**
   * Privacy rules 6–8: delete the account at once. `email` is what the user typed; the API checks
   * it again (`ACCOUNT_EMAIL_MISMATCH`) and asks for recent auth (`REAUTH_REQUIRED`). The caller
   * wipes this device afterwards; the store is cleared here.
   */
  async deleteAccount(email: string, lang: string, currentPassword?: string): Promise<void> {
    await this.api.delete('/auth/account', { email, ...recentAuthBody(lang, currentPassword) })
    this.authStore.clear()
  }

  /**
   * Rule 29: link Google to this account (recent auth). The API hands back Google's address and
   * the browser leaves the app; it comes back to `/account/security`.
   */
  async linkGoogle(lang: string, currentPassword?: string): Promise<void> {
    const response = await this.api.post<{ authorizationUrl: string }>(
      '/auth/google/link',
      recentAuthBody(lang, currentPassword)
    )
    if (response.data) {
      this.window?.location.assign(response.data.authorizationUrl)
    }
  }

  /** Rule 30: unlink Google (recent auth). */
  async unlinkGoogle(lang: string, currentPassword?: string): Promise<void> {
    const response = await this.api.delete<AuthUser>(
      '/auth/google/link',
      recentAuthBody(lang, currentPassword)
    )
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  /** Rule 28: this account's signed-in devices, the last used first. */
  async sessions(): Promise<AuthDeviceSession[]> {
    const response = await this.api.get<AuthDeviceSession[]>('/auth/sessions')
    return response.data ?? []
  }

  /** Rule 28: sign out one other device. */
  async revokeSession(id: string): Promise<void> {
    await this.api.delete(`/auth/sessions/${encodeURIComponent(id)}`)
  }

  /** Rules 17 and 28: sign out every other device; answers how many were signed out. */
  async revokeOtherSessions(): Promise<number> {
    const response = await this.api.delete<{ revoked: number }>('/auth/sessions')
    return response.data?.revoked ?? 0
  }

  /** Mails a step-up code to the signed-in user's own email. */
  async startReauth(lang: string): Promise<void> {
    await this.api.post('/auth/reauth/start', { lang })
  }

  /** A right step-up code counts as a fresh credential check for this session. */
  async verifyReauth(code: string): Promise<void> {
    await this.api.post('/auth/reauth/verify', { code })
  }

  /**
   * Rotates the refresh cookie for a new access token. Calls in flight share one request, and a
   * Web Lock queues other tabs behind it: the browser updates the cookie before the next tab sends
   * it, so the server never sees one token twice (which it treats as theft).
   */
  async refresh(): Promise<void> {
    this.refreshing ??= this.runRefresh().finally(() => {
      this.refreshing = null
    })
    return this.refreshing
  }

  /**
   * Rule 14: back from Google the API has set the refresh cookie, so one refresh gets the
   * session.
   */
  async finishGoogleSignIn(): Promise<void> {
    await this.refresh()
  }

  /**
   * The start-up check, answered from memory once it's settled. With a user remembered on this
   * device it answers `signedIn` at once and the silent refresh runs in the background (the
   * optimistic start): a refusal then ends the session as anywhere else. Without one it waits for
   * the refresh.
   */
  async restore(): Promise<AuthStatus> {
    const status = this.authStore.status()
    if (status === 'signedIn' || status === 'signedOut') {
      return status
    }
    this.restoring ??= this.sendPendingSignOut()
      .then(async (signedOut) => {
        if (signedOut) {
          return
        }
        const lastUser = parseLastUser(this.storage?.getItem(LAST_USER) ?? null)
        if (lastUser) {
          this.authStore.resume(lastUser)
          // A refusal is handled where it lands (store, offline effects); nothing waits on it.
          this.refresh().catch(() => undefined)
          return
        }
        // docs/features/loading.md rule 2: the splash says what it waits for.
        this.bootSplash.step('auth')
        await this.refresh()
      })
      .then(() => this.authStore.status())
      .catch(() => this.authStore.status())
      .finally(() => {
        this.restoring = null
      })
    return this.restoring
  }

  /** Re-reads the signed-in user (`GET /auth/me`, an ordinary authenticated call). */
  async loadMe(): Promise<void> {
    const response = await this.api.get<AuthUser>('/auth/me')
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  /** Saves the name other people see (`PATCH /auth/me`, online only) and shows it at once. */
  async updateProfile(displayName: string): Promise<void> {
    const response = await this.api.patch<AuthUser>('/auth/me', { displayName })
    if (response.data) {
      this.authStore.user.set(response.data)
    }
  }

  async signOut(): Promise<void> {
    await this.api.post('/auth/sign-out', {}, { context: skipAuthRefresh() })
    this.authStore.clear()
  }

  /**
   * Signs out now if the API can be reached, else later: this device forgets the session at
   * once, and the next start sends the sign-out before anything else (offline-sync rules 3, 7).
   */
  async signOutOrLater(): Promise<void> {
    try {
      await this.signOut()
    } catch (error) {
      if (!isUnreachable(toApiError(error))) {
        throw error
      }
      this.storage?.setItem(PENDING_SIGN_OUT, '1')
      this.authStore.clear()
    }
  }

  /** `true` when a sign-out made offline has now reached the API (or is still waiting). */
  private async sendPendingSignOut(): Promise<boolean> {
    const storage = this.storage
    if (storage?.getItem(PENDING_SIGN_OUT) !== '1') {
      return false
    }
    try {
      await this.api.post('/auth/sign-out', {}, { context: skipAuthRefresh() })
    } catch (error) {
      if (isUnreachable(toApiError(error))) {
        this.authStore.status.set('signedOut')
        return true
      }
      // Any other answer means the session is already over.
    }
    storage.removeItem(PENDING_SIGN_OUT)
    this.authStore.clear()
    return true
  }

  private async verify(body: { email: string; code: string } | { token: string }): Promise<void> {
    const response = await this.api.post<AuthSession>('/auth/email/verify', body, {
      context: skipAuthRefresh(),
    })
    if (response.data) {
      this.authStore.setSession(response.data)
    }
  }

  private async runRefresh(): Promise<void> {
    const request = async () =>
      this.api.post<AuthSession>('/auth/refresh', {}, { context: skipAuthRefresh() })
    try {
      const response = this.locks
        ? await this.locks.request(REFRESH_LOCK, request)
        : await request()
      if (response.data) {
        this.authStore.setSession(response.data)
      }
    } catch (error) {
      if (isUnreachable(toApiError(error))) {
        // Keep whatever we had: the session may still be fine once the network is back.
        if (!this.authStore.isSignedIn()) {
          this.authStore.status.set('unreachable')
        }
      } else if (this.storage?.getItem(DEMO_DEVICE) === '1') {
        // Rule 14: the demo is gone (deleted after 24 hours): its data goes like a revoked one's.
        this.storage.removeItem(DEMO_DEVICE)
        this.storage.setItem(DEMO_EXPIRED, '1')
        this.authStore.clear('revoked')
      } else {
        this.authStore.clear(this.endOf(toApiError(error).code))
      }
      throw error
    }
  }

  /**
   * Why a refused session ended. The API answers `SESSION_EXPIRED` to a browser with no refresh
   * cookie too, so an expiry counts only on a device that knew a user; a browser that never signed
   * in just goes to sign-in, not to "session expired". Read before `clear()` forgets the user.
   */
  private endOf(code: string | undefined): SessionEnd | null {
    const end = sessionEnd(code)
    const knewUser = this.authStore.user() !== null || Boolean(this.storage?.getItem(LAST_USER))
    return end === 'expired' && !knewUser ? null : end
  }

  private readStorage(): Storage | undefined {
    try {
      return this.window?.localStorage
    } catch {
      return undefined
    }
  }
}
