import { Router } from 'express'
import { authenticate, requireCronSecret, requireOrigin, validateRequest } from '@/core/http'
import { authSchema } from './auth.schema'
import type { AuthController } from './auth.controller'

export const createAuthRouter = (
  authController: AuthController,
  webOrigin: string,
  cronSecret?: string
): Router => {
  const router = Router()
  // Routes that act on the refresh cookie only accept the web app's own origin (rule 16).
  const sameOrigin = requireOrigin(webOrigin)

  // Rule 32: the bot check sits in front of whatever sends mail or SMS, or checks a password.
  const botGate = authController.botGate
  // Demo rule 9: credentials, mail and SMS are off for a demo (after `authenticate`).
  const noDemo = authController.demoGate

  router.post(
    '/email/start',
    botGate,
    validateRequest(authSchema.emailStart),
    authController.emailStart
  )
  router.post('/email/verify', validateRequest(authSchema.emailVerify), authController.emailVerify)
  router.post(
    '/password/sign-in',
    botGate,
    validateRequest(authSchema.passwordSignIn),
    authController.passwordSignIn
  )
  router.put(
    '/password',
    authenticate,
    noDemo,
    validateRequest(authSchema.passwordSet),
    authController.passwordSet
  )
  router.delete(
    '/password',
    authenticate,
    noDemo,
    validateRequest(authSchema.passwordRemove),
    authController.passwordRemove
  )
  router.post(
    '/reauth/start',
    authenticate,
    noDemo,
    validateRequest(authSchema.reauthStart),
    authController.reauthStart
  )
  router.post(
    '/reauth/verify',
    authenticate,
    noDemo,
    validateRequest(authSchema.reauthVerify),
    authController.reauthVerify
  )
  // Rules 21–25 (4.4b): `503` before anything else while SMS is off.
  router.use('/phone', authController.phoneGate)
  router.post(
    '/phone/start',
    botGate,
    validateRequest(authSchema.phoneStart),
    authController.phoneStart
  )
  router.post('/phone/verify', validateRequest(authSchema.phoneVerify), authController.phoneVerify)
  router.post(
    '/phone/confirm',
    authenticate,
    noDemo,
    validateRequest(authSchema.phoneConfirm),
    authController.phoneConfirm
  )
  router.post(
    '/phone',
    authenticate,
    noDemo,
    validateRequest(authSchema.phoneChange),
    authController.phoneChange
  )
  router.delete(
    '/phone',
    authenticate,
    noDemo,
    validateRequest(authSchema.phoneRemove),
    authController.phoneRemove
  )
  router.post('/refresh', sameOrigin, authController.refresh)
  router.post('/sign-out', sameOrigin, authController.signOut)
  router.get('/me', authenticate, authController.me)
  router.patch('/me', authenticate, validateRequest(authSchema.updateMe), authController.updateMe)
  // Privacy rules 5–10: what deleting takes with it, and deleting (recent auth + typed email).
  router.get('/account/deletion', authenticate, noDemo, authController.accountDeletion)
  router.delete(
    '/account',
    authenticate,
    noDemo,
    validateRequest(authSchema.accountDelete),
    authController.accountDelete
  )
  router.get('/providers', authController.providers)
  // Demo rules 4 and 12: start one (bot check like a sign-in), or end it at once.
  router.post(
    '/demo',
    authController.demoOn,
    botGate,
    validateRequest(authSchema.demoStart),
    authController.demoStart
  )
  router.delete('/demo', authenticate, authController.demoEnd)
  // Top-level navigations (no Origin check): the browser comes and goes through Google (rule 14).
  router.get('/google/start', validateRequest(authSchema.googleStart), authController.googleStart)
  router.get(
    '/google/callback',
    validateRequest(authSchema.googleCallback),
    authController.googleCallback
  )
  // Rules 29–30: linking is an API call that hands back Google's URL, not a navigation.
  router.post(
    '/google/link',
    authenticate,
    noDemo,
    validateRequest(authSchema.googleLink),
    authController.googleLink
  )
  router.delete(
    '/google/link',
    authenticate,
    noDemo,
    validateRequest(authSchema.googleUnlink),
    authController.googleUnlink
  )
  router.get('/sessions', authenticate, authController.sessions)
  router.delete('/sessions', authenticate, authController.sessionsRevokeOthers)
  router.delete(
    '/sessions/:id',
    authenticate,
    validateRequest(authSchema.sessionRevoke),
    authController.sessionRevoke
  )

  // Rule 20: the daily cleanup, called by Vercel Cron with `CRON_SECRET`.
  router.get('/cleanup', requireCronSecret(cronSecret), authController.cleanup)

  return router
}
