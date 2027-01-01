import type {observations} from '../analysis.ts'
import {clock, element, format} from './controls.ts'
import {ranking} from './atlas.ts'

export const sum = (row: Float64Array) => row.reduce((a, b) => a + b, 0)
type Demand = ReturnType<typeof observations>

// Count both ends of a same-station trip. An absent hour is deliberately
// missing from the map, whereas a measured zero still has an entry.
export function stationPulse(data: Demand, id: number) {
  const outgoing = data.daily[id]
  const incoming = data.daily.map(row => row[id])
  const endpoints = new Map<number, number>()
  for (const [i, hour] of data.hours.entries()) {
    const rows = data.byHour.get(hour)!
    const arrivals = data.at[i][id]
    endpoints.set(hour, sum(rows[id]) + arrivals)
  }
  const peak = Math.max(...endpoints.values())
  return {
    origins: sum(outgoing),
    destinations: incoming.reduce((a, b) => a + b, 0),
    connections: incoming.map((n, i) => i === id ? 0 : n + outgoing[i]),
    endpoints,
    peak,
    peakHour: data.hours.find(hour => endpoints.get(hour) === peak)
  }
}

export function renderPulse(body: HTMLElement, names: string[], data: Demand, id: number, show?:(text:string)=>void) {
  const {origins, destinations, connections, endpoints, peak, peakHour} = stationPulse(data, id)
  element(body, 'h3', format(origins) + ' origins · ' + format(destinations) + ' destinations')
  const summary = peak > 0 && peakHour !== undefined
    ? 'Peak · ' + clock(peakHour) + ' · ' + format(peak) + ' endpoints'
    : 'No matching endpoints'
  show?.(summary)
  const readout = element(body, 'p', summary)
  const bars = element(body, 'div', '', 'bars')
  const lastHour = Math.max(23, ...data.hours)
  for (let hour = 0; hour <= lastHour; hour++) {
    const count = endpoints.get(hour)
    const bar = element(bars, 'button', hour % 3 === 0 ? String(hour % 24) : '')
    const height = count == null ? 0 : Math.max(1, 100 * count / (peak || 1))
    bar.style.setProperty('--height', height + '%')
    const text = clock(hour) + ' · ' + (count == null ? 'No data' : format(count) + ' endpoints')
    bar.title = text
    bar.ariaLabel = text
    bar.onfocus = bar.onclick = bar.onmouseenter = () => { readout.textContent = text; show?.(text) }
  }
  element(body, 'p', 'Both endpoints count, including two for same-station journeys. The hour groups journeys by their start or source event. It cannot establish when a rider passed through this station.')
  element(body, 'b', 'Busiest connections · both directions')
  ranking(body, names, connections)
}
