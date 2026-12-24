import { AppError } from '@/core/error'
import { ERRORS, HttpStatus, SUCCESS } from '@/shared/consts'
import { createResponse } from '@/shared/utils'
import type { OpenedReport, ReportLink } from './report-link.entity'
import type { CreateBody, LinkParams, OpenBody } from './report-link.schema'
import type { ReportLinkService } from './report-link.service'
import type { CreatedReportLink } from './report-link.type'
import type { Request, Response } from 'express'

/** `req.auth`, set by `authenticate` in front of the owner's routes. */
const userOf = (auth: Request['auth']): string => {
  if (!auth) {
    throw new AppError(ERRORS.UNAUTHORIZED, HttpStatus.UNAUTHORIZED)
  }
  return auth.userId
}

export const createReportLinkController = (reportLinkService: ReportLinkService) => {
  const create = async (req: Request<unknown, unknown, CreateBody>, res: Response) => {
    const { report, days } = req.body
    const data: CreatedReportLink = await reportLinkService.create(userOf(req.auth), report, days)
    const response = createResponse(SUCCESS.create('report link'), data)
    res.status(HttpStatus.CREATED).json(response)
  }

  const list = async (req: Request, res: Response) => {
    const data: ReportLink[] = await reportLinkService.list(userOf(req.auth))
    const response = createResponse(SUCCESS.list('report links'), data)
    res.status(HttpStatus.OK).json(response)
  }

  const open = async (req: Request<unknown, unknown, OpenBody>, res: Response) => {
    const data: OpenedReport = await reportLinkService.open(req.body.token)
    const response = createResponse(SUCCESS.get('report'), data)
    res.set('Cache-Control', 'no-store')
    res.status(HttpStatus.OK).json(response)
  }

  const remove = async (req: Request<LinkParams>, res: Response) => {
    await reportLinkService.remove(userOf(req.auth), req.params.id)
    const response = createResponse(SUCCESS.delete('report link'))
    res.status(HttpStatus.OK).json(response)
  }

  return { create, list, open, remove }
}

export type ReportLinkController = ReturnType<typeof createReportLinkController>
