'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import useSWR from 'swr'
import useSWRMutation from 'swr/mutation'
import { Truck } from 'lucide-react'
import { CheckpointTable } from '@/components/checkpoint-table'
import { ForecastSlider } from '@/components/forecast-slider'
import { RouteList } from '@/components/route-list'
import { TripForm } from '@/components/trip-form'
import { fetchJson, heatmapKey, planTrip } from '@/lib/api'
import type { HeatmapResponse } from '@/lib/types'

const RouteMap = dynamic(() => import('@/components/route-map'), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-secondary" />,
})

export function TripPlanner() {
  const { trigger, data: plan, isMutating, error } = useSWRMutation('/api/plan', planTrip)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hour, setHour] = useState(0)
  const [showHeatmap, setShowHeatmap] = useState(true)

  const heat = useSWR<HeatmapResponse>(heatmapKey(plan), fetchJson, { revalidateOnFocus: false })

  const selected = plan?.routes.find((r) => r.id === selectedId) ?? plan?.routes.find((r) => r.id === plan.recommendedId)

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:flex-row">
      <aside className="flex flex-col border-b bg-card lg:w-[400px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <header className="flex items-center gap-2.5 border-b px-5 py-4">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Truck className="size-4" aria-hidden />
          </span>
          <div className="flex flex-col leading-tight">
            <h1 className="text-base font-semibold">Weather-Aware Truck Routing</h1>
            <p className="text-xs text-muted-foreground">Safest of three routes, by forecast at each ETA</p>
          </div>
        </header>

        <div className="flex flex-col gap-6 p-5">
          <TripForm
            loading={isMutating}
            onSubmit={async (req) => {
              try {
                const result = await trigger(req)
                setSelectedId(result.recommendedId)
                setHour(0)
              } catch {
                // surfaced through `error`
              }
            }}
          />

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              {error.message}
            </p>
          )}

          {plan && selected && (
            <>
              <RouteList plan={plan} selectedId={selected.id} onSelect={setSelectedId} />
              <CheckpointTable route={selected} />
            </>
          )}

          {!plan && !error && (
            <p className="text-pretty text-sm leading-relaxed text-muted-foreground">
              Each route is sampled at your chosen interval. Wind, rain, and snow are forecast for the hour the truck is
              expected to reach every checkpoint, then scored with your load weight. The pick minimizes Severe miles, then
              High miles, then average risk, then drive time.
            </p>
          )}
        </div>
      </aside>

      <main className="relative h-[70dvh] lg:h-auto lg:flex-1">
        <h2 className="sr-only">Route map</h2>
        <RouteMap
          plan={plan}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          heatmap={heat.data}
          hour={hour}
          showHeatmap={showHeatmap}
        />
        {plan && (
          <div className="absolute inset-x-3 bottom-3 z-[1000] sm:left-auto sm:right-3 sm:w-[440px]">
            <ForecastSlider
              heatmap={heat.data}
              loading={heat.isLoading}
              error={heat.error}
              hour={hour}
              onHourChange={setHour}
              visible={showHeatmap}
              onVisibleChange={setShowHeatmap}
            />
          </div>
        )}
      </main>
    </div>
  )
}
