'use client'

import { LEVEL_BG, formatTime } from '@/lib/risk'
import type { RouteOption } from '@/lib/types'
import { cn } from '@/lib/utils'

export function CheckpointTable({ route }: { route: RouteOption }) {
  return (
    <section aria-labelledby="cp-heading" className="flex flex-col gap-2">
      <h2 id="cp-heading" className="text-sm font-semibold">
        {route.label} checkpoints
        <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">({route.checkpoints.length})</span>
      </h2>
      <div className="max-h-80 overflow-auto rounded-md border bg-card">
        <table className="w-full font-mono text-xs">
          <thead className="sticky top-0 bg-secondary text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-2 py-1.5 font-medium">Mile</th>
              <th scope="col" className="px-2 py-1.5 font-medium">ETA</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Wind</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Rain</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Snow</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Risk</th>
            </tr>
          </thead>
          <tbody>
            {route.checkpoints.map((cp) => (
              <tr key={cp.mile} className="border-t" title={cp.reasons.join('; ') || undefined}>
                <td className="px-2 py-1.5">{Math.round(cp.mile)}</td>
                <td className="whitespace-nowrap px-2 py-1.5">{formatTime(cp.eta)}</td>
                <td className="px-2 py-1.5">{Math.round(cp.windMph)}</td>
                <td className="px-2 py-1.5">{cp.rainInHr.toFixed(2)}</td>
                <td className="px-2 py-1.5">{cp.snowInHr.toFixed(1)}</td>
                <td className="px-2 py-1.5">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <span className={cn('size-2 rounded-full', LEVEL_BG[cp.level])} aria-hidden />
                    {cp.levelName}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Wind mph · rain and snow in/hr, forecast at each ETA.</p>
    </section>
  )
}
