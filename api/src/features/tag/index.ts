import { syncRegistry } from '@/core/sync'
import { tagSyncHandler } from './tag.repository'

// Tags have no REST routes: devices write them locally and sync them (tag rule 1).
syncRegistry.register(tagSyncHandler)
