import { FilePlus2, GitCompareArrows, PackageCheck, ScanSearch, ShieldCheck, Workflow } from 'lucide-react'
import { Card, CardBody, CardHeader } from '../ui/Card'

const STAGES = [
  { icon: FilePlus2, title: 'Intake', text: 'Lost and found reports with photos, location and time.' },
  { icon: ScanSearch, title: 'Analysis', text: 'Gemini extracts visual and textual evidence.' },
  { icon: GitCompareArrows, title: 'Matching', text: 'Descriptions, places and timestamps are compared.' },
  { icon: ShieldCheck, title: 'Verification', text: 'AI-generated questions confirm ownership.' },
  { icon: PackageCheck, title: 'Recovery', text: 'Hand-over is coordinated with both parties.' },
]

export function InvestigationPipeline() {
  return (
    <Card>
      <CardHeader
        icon={Workflow}
        title="Investigation pipeline"
        description="How every case moves through the console."
      />
      <CardBody>
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {STAGES.map(({ icon: Icon, title, text }, index) => (
            <li key={title} className="rounded-lg border border-line bg-surface-2 p-4 sm:last:col-span-2 xl:last:col-span-1">
              <div className="flex items-center justify-between">
                <Icon className="size-4 text-accent" aria-hidden="true" />
                <span className="font-mono text-[11px] text-fg-subtle">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <p className="mt-3 text-sm font-medium text-fg">{title}</p>
              <p className="mt-1 text-[13px] leading-5 text-fg-muted">{text}</p>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  )
}
