'use client'

import { useEffect, useMemo } from 'react'
import { CircleMarker, ImageOverlay, MapContainer, Pane, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet'
import type { LatLngBoundsExpression } from 'leaflet'
import { LEVEL_NAMES, formatTime, levelHex, scoreToRgba } from '@/lib/risk'
import type { Bounds, HeatmapResponse, PlanResponse, RouteOption } from '@/lib/types'

type Props = {
  plan: PlanResponse | undefined
  selectedId: string | null
  onSelect: (id: string) => void
  heatmap: HeatmapResponse | undefined
  hour: number
  showHeatmap: boolean
}

const WORLD_CENTER: [number, number] = [30, 20]

function FitBounds({ bounds }: { bounds: Bounds | undefined }) {
  const map = useMap()
  useEffect(() => {
    if (bounds) map.fitBounds(bounds as LatLngBoundsExpression, { padding: [40, 40], maxZoom: 9 })
  }, [map, bounds])
  return null
}

/** Each frame becomes a tiny PNG; the browser's bilinear upscaling produces a smooth field. */
function useHeatmapFrames(heatmap: HeatmapResponse | undefined) {
  return useMemo(() => {
    if (!heatmap || typeof document === 'undefined') return []
    const { rows, cols, frames } = heatmap
    const canvas = document.createElement('canvas')
    canvas.width = cols
    canvas.height = rows
    const ctx = canvas.getContext('2d')
    if (!ctx) return []
    return frames.map((frame) => {
      const img = ctx.createImageData(cols, rows)
      frame.forEach((score, i) => img.data.set(scoreToRgba(score), i * 4))
      ctx.putImageData(img, 0, 0)
      return canvas.toDataURL('image/png')
    })
  }, [heatmap])
}

/** Where the truck is on the selected route at the slider time, interpolated between checkpoints. */
function truckPosition(route: RouteOption, plan: PlanResponse, heatmap: HeatmapResponse, hour: number) {
  const t = (new Date(heatmap.start).getTime() + hour * 3_600_000 - new Date(plan.departure).getTime()) / 3_600_000
  const cps = route.checkpoints
  if (t < 0 || t > cps[cps.length - 1].hoursFromDeparture) return null
  const i = Math.max(0, cps.findIndex((c) => c.hoursFromDeparture >= t) - 1)
  const a = cps[i]
  const b = cps[Math.min(i + 1, cps.length - 1)]
  const span = b.hoursFromDeparture - a.hoursFromDeparture
  const f = span > 0 ? (t - a.hoursFromDeparture) / span : 0
  return [a.lat + (b.lat - a.lat) * f, a.lon + (b.lon - a.lon) * f] as [number, number]
}

function RouteLayer({ route, selected, recommended, onSelect }: {
  route: RouteOption
  selected: boolean
  recommended: boolean
  onSelect: () => void
}) {
  const handlers = { click: onSelect }
  return (
    <Pane name={`route-${route.id}`} style={{ zIndex: selected ? 460 : 420 }}>
      {route.segments.map((seg, i) => (
        <Polyline
          key={`c${i}`}
          positions={seg.coords}
          pathOptions={{ color: selected ? '#1b2436' : '#6b7486', weight: selected ? 9 : 6, opacity: selected ? 0.9 : 0.35, lineCap: 'round' }}
          eventHandlers={handlers}
        />
      ))}
      {route.segments.map((seg, i) => (
        <Polyline
          key={`s${i}`}
          positions={seg.coords}
          pathOptions={{ color: levelHex(seg.level), weight: selected ? 5 : 3, opacity: selected ? 1 : 0.55, lineCap: 'round' }}
          eventHandlers={handlers}
        >
          <Tooltip sticky className="checkpoint-tip">
            <span className="font-medium">{route.label}</span>
            {recommended ? ' · recommended' : ''}
          </Tooltip>
        </Polyline>
      ))}
      {selected &&
        route.checkpoints.map((cp) => (
          <CircleMarker
            key={cp.mile}
            center={[cp.lat, cp.lon]}
            radius={5}
            pathOptions={{ color: '#ffffff', weight: 2, fillColor: levelHex(cp.level), fillOpacity: 1 }}
          >
            <Tooltip className="checkpoint-tip" direction="top" offset={[0, -6]}>
              <div className="flex flex-col gap-0.5 font-mono text-xs">
                <span className="font-sans text-sm font-semibold">
                  Mile {Math.round(cp.mile)} · {LEVEL_NAMES[cp.level]}
                </span>
                <span>ETA {formatTime(cp.eta)}</span>
                <span>
                  Wind {Math.round(cp.windMph)} mph · gust {Math.round(cp.gustMph)}
                </span>
                <span>
                  Rain {cp.rainInHr.toFixed(2)} in/hr · Snow {cp.snowInHr.toFixed(1)} in/hr
                </span>
                <span>{Math.round(cp.tempF)}°F</span>
                {cp.reasons.length > 0 && <span className="font-sans text-muted-foreground">{cp.reasons.join('; ')}</span>}
              </div>
            </Tooltip>
          </CircleMarker>
        ))}
    </Pane>
  )
}

export default function RouteMap({ plan, selectedId, onSelect, heatmap, hour, showHeatmap }: Props) {
  const frames = useHeatmapFrames(heatmap)
  const selected = plan?.routes.find((r) => r.id === selectedId)
  const truck = plan && heatmap && selected ? truckPosition(selected, plan, heatmap, hour) : null
  const ordered = plan ? [...plan.routes].sort((a) => (a.id === selectedId ? 1 : -1)) : []

  return (
    <MapContainer center={WORLD_CENTER} zoom={2} className="size-full" zoomControl preferCanvas>
      <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds bounds={plan?.bounds} />
      {showHeatmap && heatmap && frames[hour] && (
        <ImageOverlay
          url={frames[hour]}
          bounds={heatmap.bounds as LatLngBoundsExpression}
          opacity={0.75}
          className="heatmap-layer"
          zIndex={300}
        />
      )}
      {ordered.map((route) => (
        <RouteLayer
          key={route.id}
          route={route}
          selected={route.id === selectedId}
          recommended={route.id === plan?.recommendedId}
          onSelect={() => onSelect(route.id)}
        />
      ))}
      {plan && selected && (
        <Pane name="endpoints" style={{ zIndex: 480 }}>
          {[selected.checkpoints[0], selected.checkpoints[selected.checkpoints.length - 1]].map((cp, i) => (
            <CircleMarker
              key={i}
              center={[cp.lat, cp.lon]}
              radius={8}
              pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#24439c', fillOpacity: 1 }}
            >
              <Tooltip direction="top" offset={[0, -8]} className="checkpoint-tip">
                {i === 0 ? 'Origin' : 'Destination'}
              </Tooltip>
            </CircleMarker>
          ))}
          {truck && (
            <CircleMarker center={truck} radius={9} pathOptions={{ color: '#24439c', weight: 3, fillColor: '#ffffff', fillOpacity: 1 }}>
              <Tooltip permanent direction="right" offset={[10, 0]} className="checkpoint-tip">
                Truck at forecast hour
              </Tooltip>
            </CircleMarker>
          )}
        </Pane>
      )}
    </MapContainer>
  )
}
