import { db } from '@/core/database'
import { createReportLinkController } from './report-link.controller'
import { createReportLinkRepository } from './report-link.repository'
import { createReportLinkRouter } from './report-link.routes'
import { createReportLinkService } from './report-link.service'

const reportLinkRepo = createReportLinkRepository(db)
const reportLinkService = createReportLinkService({ reportLinkRepo })

export const reportLinkRouter = createReportLinkRouter(
  createReportLinkController(reportLinkService),
  reportLinkRepo.isDemo
)
export { REPORT_LINK_BODY_LIMIT } from './report-link.const'
