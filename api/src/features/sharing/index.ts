import { env } from '@/core/config'
import { db } from '@/core/database'
import { livePublisher } from '@/core/live'
import { notifier } from '@/core/notification'
import { createSharingController } from './sharing.controller'
import { createSharingRepository } from './sharing.repository'
import { createSharingRouter } from './sharing.routes'
import { createSharingService } from './sharing.service'

const sharingRepo = createSharingRepository(db)
const sharingService = createSharingService({
  sharingRepo,
  notifier,
  live: livePublisher,
  config: { webOrigin: env.WEB_ORIGIN, emailDailyLimit: env.EMAIL_DAILY_LIMIT },
})

export const sharingRouter = createSharingRouter(
  createSharingController(sharingService),
  async (userId) => (await sharingRepo.findUser(userId))?.isDemo === true
)
