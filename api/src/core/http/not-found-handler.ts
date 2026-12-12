import { NotFoundError } from '@/core/error'

/**
 * Mounted after every route and before `errorHandler`: an unknown path, or a method the path
 * doesn't have, answers the usual JSON envelope (404) instead of Express's HTML page.
 */
export const notFoundHandler = () => {
  throw new NotFoundError('Route')
}
