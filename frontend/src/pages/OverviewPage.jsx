import { CinematicEntrance } from '../components/immersive/CinematicEntrance'
import { GeminiTestPanel } from '../components/dashboard/GeminiTestPanel'
import { MatchStatsPanel } from '../components/dashboard/MatchStatsPanel'
import { InvestigationPipeline } from '../components/dashboard/InvestigationPipeline'
import { ReportStatsPanel } from '../components/dashboard/ReportStatsPanel'
import { SystemStatusPanel } from '../components/dashboard/SystemStatusPanel'
import { PageHeader } from '../components/ui/PageHeader'
import { useAsync } from '../hooks/useAsync'
import { reportService } from '../services/reportService'

export function OverviewPage() {
  // Recent public reports become the floating objects of the entrance (same service the Reports page uses).
  const recent = useAsync(() => reportService.list({ page: 1, page_size: 10 }), [])
  return (
    <div className="space-y-8">
      <CinematicEntrance reports={recent.data?.items} />
      <PageHeader
        eyebrow="Investigation Console"
        title="Overview"
        description="Monitor the detective's systems and follow each case from first report to recovery."
      />
      <ReportStatsPanel />
      <MatchStatsPanel />
      <InvestigationPipeline />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <SystemStatusPanel />
        </div>
        <div className="lg:col-span-2">
          <GeminiTestPanel />
        </div>
      </div>
    </div>
  )
}
