import { Avatar } from '@heroui/react'
import {
  Calendar,
  KanbanSquare,
  LayoutDashboard,
  MessagesSquare,
  Receipt,
  UserRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { ACTIVE_STAGES, isAutomatedChannel, manager } from '../lib/statuses'
import { useAppData } from '../store/AppDataContext'
import { LogoMark } from './LogoMark'

const NAV: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/pipeline', label: 'Pipeline', icon: KanbanSquare },
  { to: '/profile', label: 'Business Profile', icon: UserRound },
  { to: '/rate-card', label: 'Rate Card', icon: Receipt },
  { to: '/availability', label: 'Availability', icon: Calendar },
  { to: '/chat-log', label: 'Chat Log', icon: MessagesSquare },
]

export function Sidebar() {
  const { deals } = useAppData()
  // Counts beside the nav items, so the sidebar alone says where work is waiting.
  const counts: Record<string, { n: number; urgent?: boolean }> = {
    '/': {
      n: deals.filter(
        (d) => isAutomatedChannel(d.contactChannel) && d.aiMode === 'paused_for_human',
      ).length,
      urgent: true,
    },
    '/pipeline': { n: deals.filter((d) => ACTIVE_STAGES.includes(d.status)).length },
  }

  return (
    <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-surface-tertiary">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <LogoMark className="size-6" />
        <span className="text-sm font-semibold tracking-tight">influenceOS</span>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5 px-2 py-2">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            className={({ isActive }) =>
              [
                'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition-colors',
                isActive
                  ? 'bg-default font-medium text-foreground'
                  : 'text-muted hover:bg-default/60 hover:text-foreground',
              ].join(' ')
            }
            end={end}
            to={to}
          >
            <Icon className="size-4 shrink-0" />
            <span className="flex-1">{label}</span>
            {counts[to]?.n ? (
              <span
                className={`text-xs tabular-nums ${
                  counts[to].urgent ? 'font-medium text-warning-ink' : 'text-muted'
                }`}
              >
                {counts[to].n}
              </span>
            ) : null}
          </NavLink>
        ))}
      </nav>

      <div className="flex items-center gap-2.5 border-t border-border px-3 py-3">
        <Avatar size="sm">
          <Avatar.Fallback className="text-[11px]">{manager.initials}</Avatar.Fallback>
        </Avatar>
        <div className="min-w-0">
          <div className="truncate text-xs font-medium">{manager.name}</div>
          <div className="truncate text-[11px] text-muted">{manager.role}</div>
        </div>
      </div>
    </aside>
  )
}
