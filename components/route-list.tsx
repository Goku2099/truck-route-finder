'use client'

import { AlertTriangle, ShieldCheck } from 'lucide-react'
import { LEVEL_BG, LEVEL_NAMES, formatDuration, formatTime } from '@/lib/risk'
import type { PlanResponse, RouteOption } from '@/lib/types'
import { cn } from '@/lib/utils'

type Props = {
  plan: PlanResponse
  selectedId: string
  onSelect: (id: string) => void
}

function RiskBar({ route }: { route: RouteOption }) {
  const total = route.distanceMiles || 1
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
      {LEVEL_NAMES.map((name, i) => {
        const pct = (route.milesByLevel[name] / total) * 100
        return pct > 0 ? <div key={name} className={LEVEL_BG[i]} style={{ width: `${pct}%` }} /> : null
      })}
    </div>
  )
}

function RouteCard({ route, recommended, selected, onSelect }: {
  route: RouteOption
  recommended: boolean
  selected: boolean
  onSelect: () => void
}) {
  const exposure = LEVEL_NAMES.slice(2)
    .map((name) => ({ name, miles: route.milesByLevel[name] }))
    .filter((x) => x.miles > 0)

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'flex w-full flex-col gap-3 rounded-md border bg-card p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        selected ? 'border-primary ring-1 ring-primary' : 'hover:border-foreground/25',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-semibold">{route.label}</span>
            {recommended && (
              <span className="inline-flex items-center gap-1 rounded-sm bg-primary px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-primary-foreground">
                <ShieldCheck className="size-3" aria-hidden />
                Recommended
              </span>
            )}
          </div>
          {route.via && <span className="truncate text-xs text-muted-foreground">via {route.via}</span>}
        </div>
        <div className="flex shrink-0 flex-col items-end font-mono text-sm">
          <span className="font-medium">{formatDuration(route.durationHours)}</span>
          <span className="text-xs text-muted-foreground">{Math.round(route.distanceMiles)} mi</span>
        </div>
      </div>

      <RiskBar route={route} />

      <dl className="grid grid-cols-3 gap-2 font-mono text-xs">
        <div className="flex flex-col">
          <dt className="text-muted-foreground">Arrive</dt>
          <dd>{formatTime(route.arrival)}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-muted-foreground">Avg risk</dt>
          <dd>{route.avgRisk.toFixed(2)}</dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-muted-foreground">Worst</dt>
          <dd>{LEVEL_NAMES[route.maxLevel]}</dd>
        </div>
      </dl>

      {exposure.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5 text-xs">
          {exposure.map(({ name, miles }) => (
            <li key={name} className="inline-flex items-center gap-1.5 rounded-sm bg-secondary px-1.5 py-0.5">
              <span className={cn('size-2 rounded-full', LEVEL_BG[LEVEL_NAMES.indexOf(name)])} aria-hidden />
              <span className="font-mono">{Math.round(miles)} mi</span> {name}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">No High, Severe, or No Travel miles.</p>
      )}
    </button>
  )
}

export function RouteList({ plan, selectedId, onSelect }: Props) {
  const ordered = [...plan.routes].sort((a, b) => a.rank - b.rank)
  return (
    <section aria-labelledby="routes-heading" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="routes-heading" className="text-sm font-semibold">
          {plan.routes.length} route options
        </h2>
        <p className="text-pretty text-xs leading-relaxed text-muted-foreground">{plan.recommendation}</p>
      </div>
      {plan.warning && (
        <div role="alert" className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-xs leading-relaxed text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {plan.warning}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {ordered.map((route) => (
          <RouteCard
            key={route.id}
            route={route}
            recommended={route.id === plan.recommendedId}
            selected={route.id === selectedId}
            onSelect={() => onSelect(route.id)}
          />
        ))}
      </div>
    </section>
  )
}
