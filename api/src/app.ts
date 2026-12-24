import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import rateLimit from 'express-rate-limit'
import helmet from 'helmet'
import { corsOptions, env, helmetOptions, rateLimitOptions } from '@/core/config'
import { errorHandler, notFoundHandler, requestLogger } from '@/core/http'
import { REPORT_LINK_BODY_LIMIT } from '@/features/report-link'
import { mainRoutes } from '@/routes'
import type { Express } from 'express'

export const createApp = (): Express => {
  const app = express()
  // `req.ip` is the client's address behind the dev proxy / Vercel rewrite (auth rate limits).
  app.set('trust proxy', env.TRUST_PROXY_HOPS)

  app.use(cors(corsOptions))
  app.use(helmet(helmetOptions))
  app.use(rateLimit(rateLimitOptions))
  app.use(requestLogger)
  // First, so the smaller limit below finds the body already parsed.
  app.use('/report-links', express.json({ limit: REPORT_LINK_BODY_LIMIT }))
  app.use(express.json())
  app.use(cookieParser())

  app.use(mainRoutes)
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
