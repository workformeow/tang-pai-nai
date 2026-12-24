import { ConflictError, NotFoundError } from '@/core/error'
import { randomToken, sha256 } from '@/core/security'
import {
  REPORT_LINK_LIMITS as L,
  REPORT_LINK_MESSAGE,
  ReportLinkErrorCode,
} from './report-link.const'
import type { OpenedReport, ReportLink, SharedReport } from './report-link.entity'
import type { ReportLinkRepository } from './report-link.repository'
import type { CreatedReportLink } from './report-link.type'

export interface ReportLinkServiceDeps {
  reportLinkRepo: ReportLinkRepository
  now?: () => number
}

export const createReportLinkService = ({
  reportLinkRepo,
  now = () => Date.now(),
}: ReportLinkServiceDeps) => {
  /** The token is answered this once: only its hash is kept. */
  const create = async (
    userId: string,
    report: SharedReport,
    days: number
  ): Promise<CreatedReportLink> => {
    const at = now()
    await reportLinkRepo.removeExpired(userId, at)
    if ((await reportLinkRepo.countLive(userId, at)) >= L.PER_USER) {
      throw new ConflictError(REPORT_LINK_MESSAGE.LIMIT).withCode(ReportLinkErrorCode.LIMIT)
    }
    const token = randomToken()
    const expiresAt = at + days * L.DAY_MS
    const id = await reportLinkRepo.create({
      userId,
      tokenHash: sha256(token),
      content: report,
      createdAt: at,
      expiresAt,
    })
    return { id, token, createdAt: at, expiresAt }
  }

  const list = async (userId: string): Promise<ReportLink[]> =>
    reportLinkRepo.listLive(userId, now())

  const open = async (token: string): Promise<OpenedReport> => {
    const found = await reportLinkRepo.findLive(sha256(token), now())
    if (!found) {
      throw new NotFoundError(REPORT_LINK_MESSAGE.NOT_FOUND)
    }
    return found
  }

  const remove = async (userId: string, id: string) => {
    if (!(await reportLinkRepo.remove(userId, id))) {
      throw new NotFoundError(REPORT_LINK_MESSAGE.NOT_FOUND)
    }
  }

  return { create, list, open, remove }
}

export type ReportLinkService = ReturnType<typeof createReportLinkService>
