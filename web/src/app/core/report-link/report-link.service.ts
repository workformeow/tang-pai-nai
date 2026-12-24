import { computed, inject, Service } from '@angular/core'
import { ApiClient } from '@/core/api'
import { skipAuthRefresh } from '@/core/auth'
import { NetworkStatusService } from '@/core/network'
import type { CreatedReportLink, OpenedReport, ReportLink, SharedReport } from './report-link.type'

/** How long a link may last, in days; the middle one is the usual. */
export const REPORT_LINK_DAYS = [1, 7, 30] as const
/** The most transactions one link holds (the API refuses more). */
export const REPORT_LINK_ROWS = 500

/** Category reports shared by link (docs/features/report.md): online only, nothing kept here. */
@Service()
export class ReportLinkService {
  private api = inject(ApiClient)
  private network = inject(NetworkStatusService)

  canCall = computed(() => this.network.isOnline() && this.network.serverReachable())

  async create(report: SharedReport, days: number): Promise<CreatedReportLink> {
    const { data } = await this.api.post<CreatedReportLink>('/report-links', { report, days })
    if (!data) {
      throw new Error('The API answered without the link')
    }
    return data
  }

  async list(): Promise<ReportLink[]> {
    return (await this.api.get<ReportLink[]>('/report-links')).data ?? []
  }

  async cancel(id: string): Promise<void> {
    await this.api.delete(`/report-links/${id}`)
  }

  /** For anyone with the link, signed in or not. */
  async open(token: string): Promise<OpenedReport> {
    const { data } = await this.api.post<OpenedReport>(
      '/report-links/open',
      { token },
      { context: skipAuthRefresh() }
    )
    if (!data) {
      throw new Error('The API answered without the report')
    }
    return data
  }
}
