import { HttpStatus, SUCCESS } from '@/shared/constants'
import { createResponse } from '@/shared/utils'
import type { Currency } from './currency.entity'
import type { CurrencyService } from './currency.service'
import type { Request, Response } from 'express'

export const createCurrencyController = (currencyService: CurrencyService) => {
  const list = async (_req: Request, res: Response): Promise<void> => {
    const data: Currency[] = await currencyService.listActive()
    const response = createResponse(SUCCESS.list('currencies'), data)
    res.status(HttpStatus.OK).json(response)
  }

  return { list }
}

export type CurrencyController = ReturnType<typeof createCurrencyController>
