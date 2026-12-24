import { Router } from 'express'
import { authenticate, refuseDemo, validateRequest } from '@/core/http'
import { bookLinkSchema as s } from './book-link.schema'
import type { BookLinkController } from './book-link.controller'

export const createBookLinkRouter = (
  c: BookLinkController,
  isDemo: (userId: string) => Promise<boolean>
): Router => {
  const router = Router()

  // Public. A POST with the token in the body, because request logs keep the URL.
  router.post('/open', validateRequest(s.open), c.open)

  router.get('/', authenticate, c.list)
  router.post('/', authenticate, refuseDemo(isDemo), validateRequest(s.create), c.create)
  router.patch('/:id', authenticate, refuseDemo(isDemo), validateRequest(s.update), c.update)
  router.delete('/:id', authenticate, validateRequest(s.byId), c.remove)

  return router
}
