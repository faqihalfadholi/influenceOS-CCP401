import type { ReactNode } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'

export function AppShell() {

  return (
    <div className="flex h-full bg-background">
      <Sidebar />
      {/*
        flex-col so a screen's board area can claim the remaining height with
        flex-1 (see Pipeline) instead of only ever being as tall as its own
        content — that's what pins the Kanban's horizontal scrollbar to the
        bottom of the viewport rather than wherever the tallest column ends.
      */}
      <main className={`flex flex-1 flex-col overflow-y-auto bg-background`}>
        <Outlet />
      </main>
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex shrink-0 items-end justify-between gap-4 px-8 pt-7 pb-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  )
}

export function PageBody({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-8 pb-10 ${className}`}>{children}</div>
}

/**
 * A titled block of content: a heading line outside, a single hairline box
 * inside. Replaces the stack of floating cards; sections sit flat on the page.
 */
export function Section({
  title,
  count,
  description,
  action,
  className = '',
  children,
}: {
  title: string
  count?: number
  description?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={className}>
      <div className="mb-2 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-baseline gap-2 text-sm font-semibold">
            {title}
            {count !== undefined && (
              <span className="text-xs font-normal text-muted tabular-nums">{count}</span>
            )}
          </h2>
          {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="border border-border bg-surface">{children}</div>
    </section>
  )
}
