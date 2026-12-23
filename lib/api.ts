import type { HeatmapResponse, PlanRequest, PlanResponse, Place } from './types'

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? `Request failed (${res.status})`)
  return data as T
}

export const fetchJson = <T>(url: string) => fetch(url).then((r) => parse<T>(r))

export async function searchPlaces(query: string): Promise<Place[]> {
  const data = await fetchJson<{ results: Place[] }>(`/api/geocode?q=${encodeURIComponent(query)}`)
  return data.results
}

export async function planTrip(_key: string, { arg }: { arg: PlanRequest }): Promise<PlanResponse> {
  const res = await fetch('/api/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(arg),
  })
  return parse<PlanResponse>(res)
}

export function heatmapKey(plan: PlanResponse | undefined) {
  if (!plan) return null
  const [[s, w], [n, e]] = plan.bounds
  const params = new URLSearchParams({
    bbox: [s, w, n, e].map((v) => v.toFixed(3)).join(','),
    departure: plan.departure,
    loadLb: String(plan.loadLb),
  })
  return `/api/heatmap?${params}`
}

export type { HeatmapResponse }
