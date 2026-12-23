'use client'

import { useState } from 'react'
import { ArrowDownUp, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PlaceInput } from '@/components/place-input'
import type { Place, PlanRequest } from '@/lib/types'
import { cn } from '@/lib/utils'

const INTERVALS = [10, 25, 50] as const

function defaultDeparture() {
  const d = new Date(Date.now() + 60 * 60 * 1000)
  d.setMinutes(0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`
}

const DEFAULT_ORIGIN: Place = { label: 'Chicago, Illinois, United States', lat: 41.8781, lon: -87.6298 }
const DEFAULT_DEST: Place = { label: 'Denver, Colorado, United States', lat: 39.7392, lon: -104.9903 }

type Props = { loading: boolean; onSubmit: (req: PlanRequest) => void }

export function TripForm({ loading, onSubmit }: Props) {
  const [origin, setOrigin] = useState<Place | null>(DEFAULT_ORIGIN)
  const [destination, setDestination] = useState<Place | null>(DEFAULT_DEST)
  const [swapKey, setSwapKey] = useState(0)
  const [departure, setDeparture] = useState(defaultDeparture)
  const [load, setLoad] = useState('42000')
  const [interval, setInterval] = useState<(typeof INTERVALS)[number]>(25)

  const loadNum = Number(load)
  const loadValid = Number.isFinite(loadNum) && loadNum > 0 && loadNum <= 120000
  const canSubmit = origin && destination && departure && loadValid && !loading

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!canSubmit) return
        onSubmit({
          origin: { lat: origin.lat, lon: origin.lon },
          destination: { lat: destination.lat, lon: destination.lon },
          departure: new Date(departure).toISOString(),
          loadLb: loadNum,
          intervalMiles: interval,
        })
      }}
    >
      <div className="relative flex flex-col gap-3">
        <PlaceInput key={`o${swapKey}`} label="Origin" placeholder="City or address" value={origin} onChange={setOrigin} />
        <PlaceInput key={`d${swapKey}`} label="Destination" placeholder="City or address" value={destination} onChange={setDestination} />
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          className="absolute right-0 top-0 bg-card"
          aria-label="Swap origin and destination"
          onClick={() => {
            setOrigin(destination)
            setDestination(origin)
            setSwapKey((k) => k + 1)
          }}
        >
          <ArrowDownUp className="size-3.5" />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="departure" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Departure
          </Label>
          <Input
            id="departure"
            type="datetime-local"
            className="h-10 font-mono text-sm"
            value={departure}
            onChange={(e) => setDeparture(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="load" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Load (lb)
          </Label>
          <Input
            id="load"
            type="number"
            inputMode="numeric"
          min={1}
          max={120000}
          step={1}
            className="h-10 font-mono text-sm"
            value={load}
            onChange={(e) => setLoad(e.target.value)}
            aria-invalid={!loadValid}
            required
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Weather checkpoint every
        </legend>
        <div className="grid grid-cols-3 rounded-md border bg-secondary p-0.5">
          {INTERVALS.map((mi) => (
            <label
              key={mi}
              className={cn(
                'cursor-pointer rounded-[calc(var(--radius)-2px)] py-1.5 text-center font-mono text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                interval === mi ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <input
                type="radio"
                name="interval"
                value={mi}
                checked={interval === mi}
                onChange={() => setInterval(mi)}
                className="sr-only"
              />
              {mi} mi
            </label>
          ))}
        </div>
      </fieldset>

      <Button type="submit" size="lg" className="h-11" disabled={!canSubmit}>
        {loading ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            Checking forecasts…
          </>
        ) : (
          'Find safest route'
        )}
      </Button>
    </form>
  )
}
