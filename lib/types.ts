export type LatLon = { lat: number; lon: number }

export type Place = LatLon & { label: string }

export type LevelName = 'Low' | 'Moderate' | 'High' | 'Severe' | 'No Travel'

export type Checkpoint = {
  mile: number
  lat: number
  lon: number
  eta: string
  hoursFromDeparture: number
  level: number
  levelName: LevelName
  reasons: string[]
  coverageMiles: number
  windMph: number
  gustMph: number
  rainInHr: number
  snowInHr: number
  tempF: number
  weatherCode: number
}

export type RouteSegment = { level: number; coords: [number, number][] }

export type RouteOption = {
  id: string
  label: string
  via: string
  distanceMiles: number
  durationHours: number
  arrival: string
  milesByLevel: Record<LevelName, number>
  avgRisk: number
  maxLevel: number
  noTravel: boolean
  rank: number
  checkpoints: Checkpoint[]
  segments: RouteSegment[]
}

export type Bounds = [[number, number], [number, number]]

export type PlanResponse = {
  departure: string
  loadLb: number
  intervalMiles: number
  routes: RouteOption[]
  recommendedId: string
  recommendation: string
  warning: string | null
  bounds: Bounds
}

export type HeatmapResponse = {
  start: string
  hours: number
  rows: number
  cols: number
  bounds: Bounds
  frames: number[][]
}

export type PlanRequest = {
  origin: LatLon
  destination: LatLon
  departure: string
  loadLb: number
  intervalMiles: 10 | 25 | 50
}
