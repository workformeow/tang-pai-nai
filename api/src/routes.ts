import { Router } from 'express'
import { authRouter } from '@/features/auth'
import { bookLinkRouter } from '@/features/book-link'
import { currencyRouter } from '@/features/currency'
import { docsRouter } from '@/features/docs'
import { healthRouter } from '@/features/health'
import { liveRouter } from '@/features/live'
import '@/features/book'
import '@/features/category'
import '@/features/wallet'
import '@/features/transaction'
import '@/features/transfer'
import '@/features/recurring'
import '@/features/debt'
import '@/features/event'
import '@/features/tag'
import { reportLinkRouter } from '@/features/report-link'
import { sharingRouter } from '@/features/sharing'
import { syncRouter } from '@/features/sync'

const router = Router()

router.use('/health', healthRouter)
router.use('/auth', authRouter)
router.use('/currencies', currencyRouter)
router.use('/sync', syncRouter)
router.use('/sharing', sharingRouter)
router.use('/report-links', reportLinkRouter)
router.use('/book-links', bookLinkRouter)
router.use('/live', liveRouter)
router.use('/docs', docsRouter)

export const mainRoutes = router
