import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <p className="font-mono text-xs uppercase tracking-[0.14em] text-accent">404 · Trail went cold</p>
      <h1 className="text-2xl font-semibold text-fg">This page doesn&apos;t exist.</h1>
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to overview
      </Link>
    </div>
  )
}
