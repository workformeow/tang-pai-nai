import { HttpStatus, SUCCESS } from '@/shared/constants'
import { createResponse } from '@/shared/utils'
import type { Request, Response } from 'express'

export const successController = async (_req: Request, res: Response): Promise<void> => {
  const response = createResponse(SUCCESS.OK)
  res.status(HttpStatus.OK).json(response)
}
