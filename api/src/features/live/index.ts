import { db } from '@/core/database'
import { liveProvider } from '@/core/live'
import { createLiveController } from './live.controller'
import { createLiveRepository } from './live.repository'
import { createLiveRouter } from './live.routes'
import { createLiveService } from './live.service'

const liveService = createLiveService({
  liveRepo: createLiveRepository(db),
  provider: liveProvider,
})

export const liveRouter = createLiveRouter(createLiveController(liveService))
