import { AppError } from '@/core/error'
import { ERRORS, HttpStatus, SUCCESS } from '@/shared/consts'
import { createResponse } from '@/shared/utils'
import type { BookLink, OpenedBook } from './book-link.entity'
import type { CreateBody, LinkParams, OpenBody, UpdateBody } from './book-link.schema'
import type { BookLinkService } from './book-link.service'
import type { CreatedBookLink } from './book-link.type'
import type { Request, Response } from 'express'

/** `req.auth`, set by `authenticate` in front of the owner's routes. */
const userOf = (auth: Request['auth']): string => {
  if (!auth) {
    throw new AppError(ERRORS.UNAUTHORIZED, HttpStatus.UNAUTHORIZED)
  }
  return auth.userId
}

export const createBookLinkController = (bookLinkService: BookLinkService) => {
  const create = async (req: Request<unknown, unknown, CreateBody>, res: Response) => {
    const { bookId, days, ...view } = req.body
    const data: CreatedBookLink = await bookLinkService.create(userOf(req.auth), bookId, view, days)
    const response = createResponse(SUCCESS.create('book link'), data)
    res.status(HttpStatus.CREATED).json(response)
  }

  const list = async (req: Request, res: Response) => {
    const data: BookLink[] = await bookLinkService.list(userOf(req.auth))
    const response = createResponse(SUCCESS.list('book links'), data)
    res.status(HttpStatus.OK).json(response)
  }

  const update = async (req: Request<LinkParams, unknown, UpdateBody>, res: Response) => {
    const userId = userOf(req.auth)
    const { id } = req.params
    const data: BookLink =
      'days' in req.body
        ? await bookLinkService.renew(userId, id, req.body.days)
        : await bookLinkService.update(userId, id, req.body)
    const response = createResponse(SUCCESS.update('book link'), data)
    res.status(HttpStatus.OK).json(response)
  }

  const open = async (req: Request<unknown, unknown, OpenBody>, res: Response) => {
    const { token, range, wholeIfShort } = req.body
    const data: OpenedBook = await bookLinkService.open(token, range, wholeIfShort)
    const response = createResponse(SUCCESS.get('book'), data)
    res.set('Cache-Control', 'no-store')
    res.status(HttpStatus.OK).json(response)
  }

  const remove = async (req: Request<LinkParams>, res: Response) => {
    await bookLinkService.remove(userOf(req.auth), req.params.id)
    const response = createResponse(SUCCESS.delete('book link'))
    res.status(HttpStatus.OK).json(response)
  }

  return { create, list, update, open, remove }
}

export type BookLinkController = ReturnType<typeof createBookLinkController>
