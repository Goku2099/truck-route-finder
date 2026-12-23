'use client'

import { Loader2, Pause, Play } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import { LEVEL_BG, LEVEL_NAMES, formatTime } from '@/lib/risk'
import type { HeatmapResponse } from '@/lib/types'
import { cn } from '@/lib/utils'

type Props = {
  heatmap: HeatmapResponse | undefined
  loading: boolean
  error: Error | undefined
  hour: number
  onHourChange: (hour: number) => void
  visible: boolean
  onVisibleChange: (visible: boolean) => void
}

export function ForecastSlider({ heatmap, loading, error, hour, onHourChange, visible, onVisibleChange }: Props) {
  const [playing, setPlaying] = useState(false)
  const max = (heatmap?.hours ?? 49) - 1

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => onHourChange(hour >= max ? 0 : hour + 1), 450)
    return () => clearInterval(timer)
  }, [playing, hour, max, onHourChange])

  const time = heatmap ? new Date(new Date(heatmap.start).getTime() + hour * 3_600_000) : null

  return (
    <div className="flex flex-col gap-2.5 rounded-md border bg-card/95 p-3 shadow-lg backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={!heatmap}
            aria-label={playing ? 'Pause forecast animation' : 'Play forecast animation'}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          </Button>
          <div className="flex flex-col leading-tight">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Weather risk forecast</span>
            <span className="font-mono text-sm" aria-live="polite">
              {loading ? 'Loading corridor grid…' : error ? 'Heatmap unavailable' : time ? `+${hour}h · ${formatTime(time)}` : '—'}
            </span>
          </div>
          {loading && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
          <input
            type="checkbox"
            className="size-3.5 accent-primary"
            checked={visible}
            onChange={(e) => onVisibleChange(e.target.checked)}
          />
          Show heatmap
        </label>
      </div>
      <Slider
        min={0}
        max={max}
        step={1}
        value={[hour]}
        disabled={!heatmap}
        onValueChange={(v) => {
          setPlaying(false)
          onHourChange(Array.isArray(v) ? v[0] : v)
        }}
        aria-label="Forecast hour"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
          <span>0h</span>
          <span className="px-3">24h</span>
          <span>48h</span>
        </div>
        <ul className="flex flex-wrap items-center justify-end gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
          {LEVEL_NAMES.map((name, i) => (
            <li key={name} className="inline-flex items-center gap-1">
              <span className={cn('size-2 rounded-full', LEVEL_BG[i])} aria-hidden />
              {name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
