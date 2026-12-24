import { db } from '@/core/database'
import { createBookLinkController } from './book-link.controller'
import { createBookLinkRepository } from './book-link.repository'
import { createBookLinkRouter } from './book-link.routes'
import { createBookLinkService } from './book-link.service'

const bookLinkRepo = createBookLinkRepository(db)
const bookLinkService = createBookLinkService({ bookLinkRepo })

export const bookLinkRouter = createBookLinkRouter(
  createBookLinkController(bookLinkService),
  bookLinkRepo.isDemo
)
