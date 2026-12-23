import type { LevelName } from './types'

export const LEVEL_NAMES: LevelName[] = ['Low', 'Moderate', 'High', 'Severe', 'No Travel']

/** Tailwind classes backed by the --risk-* tokens in globals.css. */
export const LEVEL_BG = ['bg-risk-0', 'bg-risk-1', 'bg-risk-2', 'bg-risk-3', 'bg-risk-4']

/** Same scale as the CSS tokens, as RGB, for Leaflet paths and the heatmap canvas. */
export const LEVEL_RGB: [number, number, number][] = [
  [52, 168, 90],
  [222, 180, 40],
  [234, 120, 40],
  [214, 48, 49],
  [128, 30, 110],
]

export const levelHex = (level: number) => {
  const [r, g, b] = LEVEL_RGB[Math.max(0, Math.min(4, level))]
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Continuous score (0-5, integer part = level) to RGBA. Low-risk areas are
 * transparent so the heatmap only draws attention where weather matters.
 */
export function scoreToRgba(score: number): [number, number, number, number] {
  const s = Math.max(0, Math.min(4.999, score))
  const lo = Math.floor(s)
  const t = s - lo
  const a = LEVEL_RGB[lo]
  const b = LEVEL_RGB[Math.min(4, lo + 1)]
  const mix = (i: number) => Math.round(a[i] + (b[i] - a[i]) * t)
  const alpha = s < 0.6 ? 0 : Math.min(200, 40 + (s - 0.6) * 60)
  return [mix(0), mix(1), mix(2), alpha]
}

export function formatDuration(hours: number) {
  const h = Math.floor(hours)
  const m = Math.round((hours - h) * 60)
  return m === 60 ? `${h + 1}h 0m` : `${h}h ${m}m`
}

const timeFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
export const formatTime = (iso: string | Date) => timeFmt.format(typeof iso === 'string' ? new Date(iso) : iso)
